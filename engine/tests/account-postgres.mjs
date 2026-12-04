import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, mkdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const run = promisify(execFile);

// This test starts a disposable cluster on a private Unix socket. Run as an ordinary OS user.
test('private catalogs isolate two accounts and enforce five slots across concurrent SQL sessions', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'catalog-db-'));
    const data = join(dir, 'data');
    const socket = join(dir, 'socket');
    const env = { ...process.env, PGHOST: socket, PGPORT: '5432', PGUSER: 'engine_test', PGDATABASE: 'postgres' };
    const owners = ['00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002'];
    const query = async sql => (await run('psql', ['-XAtq', '-v', 'ON_ERROR_STOP=1', '-c', sql], { env })).stdout.trim();
    const authenticated = (owner, sql) => query("set role authenticated; set request.jwt.claim.sub = '" + owner + "'; " + sql);
    const config = (name, body = []) => ({ schemaVersion: 1, name, layout: { header: [], body, footer: [] } });
    const sqlValue = value => "'" + JSON.stringify(value).replaceAll("'", "''") + "'::jsonb";
    const save = (owner, value) => authenticated(owner, 'select public.save_template(' + sqlValue(value) + ')');
    let running = false;
    try {
        await mkdir(socket);
        await run('initdb', ['-D', data, '-U', 'engine_test', '--no-locale', '-E', 'UTF8', '-A', 'trust']);
        await run('pg_ctl', ['-D', data, '-l', join(dir, 'log'), '-o', "-h '' -p 5432 -k " + socket, '-w', 'start']);
        running = true;
        await query(`create role anon;
            create role authenticated;
            create schema auth;
            create table auth.users (id uuid primary key);
            create function auth.uid() returns uuid language sql stable as $$
                select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
            $$;
            grant usage on schema auth to anon, authenticated;
            insert into auth.users values ('${owners[0]}'), ('${owners[1]}');`);
        await query(await readFile(new URL('../supabase/migrations/20261204000100_private_templates.sql', import.meta.url), 'utf8'));
        const [alice, bob] = owners;
        const id = await save(alice, config('Alice document'));
        assert.equal(await save(alice, config('Alice document', ['Updated'])), id);
        assert.equal(await authenticated(alice, "select config #>> '{layout,body,0}' from public.saved_templates"), 'Updated');
        assert.equal(await authenticated(bob, 'select count(*) from public.saved_templates'), '0');
        await authenticated(bob, "delete from public.saved_templates where id='" + id + "'");
        assert.equal(await authenticated(alice, 'select count(*) from public.saved_templates'), '1');
        await assert.rejects(query('set role anon; select * from public.saved_templates'), /permission denied/);
        await assert.rejects(query("set role anon; select public.save_template('{}')"), /permission denied/);
        await assert.rejects(authenticated(bob, "insert into public.saved_templates (owner_id, slot, config) values ('" +
            alice + "', 2, " + sqlValue(config('impersonation')) + ')'), /permission denied/);
        for (const invalid of [{ ...config('Extra payload'), pdfBytes: 'sample' }, { name: 'No sections', layout: {} },
            { ...config('Unsupported'), schemaVersion: 2 }, { ...config('Invalid fields'), fields: 'no' }]) {
            await assert.rejects(save(bob, invalid), /check constraint/);
        }
        // Generate the large input on the server to stay under the OS argv-size limit.
        await assert.rejects(authenticated(bob, `select public.save_template(jsonb_set(
            ${sqlValue(config('Oversized'))}, '{layout,body}', jsonb_build_array(repeat('x', 262145))))`), /check constraint/);
        const racers = await Promise.allSettled(Array.from({ length: 10 }, (_, n) => save(alice, config('Race ' + n))));
        assert.equal(racers.filter(outcome => outcome.status === 'fulfilled').length, 4);
        for (const failed of racers.filter(outcome => outcome.status === 'rejected')) assert.match(failed.reason.stderr, /five templates/);
        assert.equal(await authenticated(alice, 'select count(*) from public.saved_templates'), '5');
        await assert.rejects(authenticated(alice, 'insert into public.saved_templates(slot, config) values (6,' +
            sqlValue(config('Sixth')) + ')'), /check constraint/);
        await save(bob, config('Alice document'));
        assert.equal(await authenticated(bob, 'select count(*) from public.saved_templates'), '1');
        await authenticated(alice, "delete from public.saved_templates where id='" + id + "'");
        await save(alice, config('Freed slot'));
        const sameName = await Promise.all(Array.from({ length: 8 }, (_, n) => save(bob, config('same', [String(n)]))));
        assert.equal(new Set(sameName).size, 1);
        assert.equal(await authenticated(bob, 'select count(*) from public.saved_templates'), '2');
        await query("delete from auth.users where id='" + bob + "'");
        assert.equal(await query("select count(*) from public.saved_templates where owner_id='" + bob + "'"), '0');
    } finally {
        if (running) await run('pg_ctl', ['-D', data, '-m', 'fast', '-w', 'stop']);
        await rm(dir, { recursive: true, force: true });
    }
});
