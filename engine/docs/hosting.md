# Host the private template catalog

The browser can create, preview, edit and export PDFs locally before a user signs in. The hosted build can also connect to your Supabase project for email sign-in and private template storage. The standalone HTML embeds its PDF dependencies and excludes the account adapter and its project settings.

## Data and limits

A signed-in user can save five distinct template names. **Save current template** sends the selected configuration, including its configured field defaults and example rows. Saving a matching name updates that user's existing copy. The editable document values and PDF bytes stay in the tab. Listing fetches template names and IDs, and choosing **Load** fetches that template's configuration. **Delete** removes the selected cloud copy after confirmation.

PostgreSQL enforces five slots per owner, a 256 KiB limit on the stored JSON representation, and the version-one template envelope. Row-level security checks the authenticated user on every table operation. The save operation serializes concurrent saves for each owner. A name already in use by another owner is available in your own catalog. Deleting the Supabase Auth user also deletes that account's saved templates.

The browser keeps tokens in memory. Reloading or closing the tab ends the browser session. **Sign out** also requests revocation of that Supabase session.

## Configure Supabase

1. Select the Supabase project that should hold the catalog. In **Authentication**, enable email sign-in and configure a delivery provider for the intended recipients.
2. In the **Magic Link** email template, include `{{ .Token }}` so users receive the code the app requests. A first-time sign-in may use the **Confirm signup** template, so include the token there as well. Verify mail delivery and the complete first-time and returning-user flows with a test address. [Supabase passwordless email guide](https://supabase.com/docs/guides/auth/auth-email-passwordless) · [Email templates](https://supabase.com/docs/guides/auth/auth-email-templates)
3. Apply the migration in `supabase/migrations/20261204000100_private_templates.sql` once to the target project. The SQL editor can run the file directly. With a configured Supabase CLI project, use `supabase link --project-ref YOUR_PROJECT_REF`, inspect `supabase db push --dry-run`, then run `supabase db push`. The table and save function use the exposed `public` schema. [Database migrations](https://supabase.com/docs/guides/deployment/database-migrations)
4. Copy the project's HTTPS API URL and the `sb_publishable_` key. The browser sends the publishable key as `apikey` and supplies the signed-in user's access token for catalog requests. [API keys](https://supabase.com/docs/guides/api/api-keys)

## Configure Vercel

Import the repository as an **Other** framework project with the PDF Engine source directory as the project directory (`engine` when included in the PDF Creator repository). The supplied `vercel.json` sets the build command to `npm run build` and publishes `dist/hosted`. Configure Node.js 24 and these build-time environment variables for the desired Preview or Production environment. [Vercel build settings](https://vercel.com/docs/deployments/configure-a-build) · [Environment variables](https://vercel.com/docs/environment-variables)

| Variable | Value |
|---|---|
| `PDF_ENGINE_SUPABASE_URL` | HTTPS project origin, for example `https://PROJECT_REF.supabase.co` |
| `PDF_ENGINE_SUPABASE_PUBLISHABLE_KEY` | The project's `sb_publishable_` browser key |

Deploy after setting the variables. Their values are embedded into the hosted HTML. Omitting both produces a hosted build with the local PDF tools alone. Providing just one causes a build error. Keep database passwords, service-role credentials, and deployment tokens in their operator tools.

To test a configured hosted build locally, copy `.env.example` to `.env` and set both public variables.

```sh
npm ci
node --env-file=.env scripts/build.mjs hosted
```

Serve `dist/hosted` over HTTP. Build the independent HTML offline distribution with `npm run build -- offline` and open `dist/offline/index.html`.

## Verify the catalog

Run `node --test tests/account.test.mjs` to check requests, payloads, refresh and sign-out. With Playwright Chromium installed, run `node --test tests/account-web.mjs` for the packaged browser workflow using simulated auth and data responses. That test confirms that ordinary editing produces zero catalog requests and that a live invoice value stays out of the Save payload.

Run `node --test tests/account-postgres.mjs` as an ordinary OS user with PostgreSQL's `initdb`, `pg_ctl` and `psql` on PATH. It creates a temporary local cluster, sets up the minimal Supabase auth-role contract, applies the real migration, and opens separate database connections for concurrent writes. The checks cover ownership, anonymous access, replacement, deletion, slot reuse, the stored config shape, and the size and quota limits.

After deployment, verify real mail delivery, save and reload a template across two browser sessions, and check isolation using a second account. A successful local test uses no external email or production project.
