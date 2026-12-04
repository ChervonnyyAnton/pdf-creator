# Working on PDF Engine

The library in `src/` owns template and editor validation, layout, and PDF serialization. The UI in `web/`, CLI in `bin/pdf-engine.mjs`, and stdio MCP server in `bin/mcp.mjs` use that code. Keep the same effective request behavior across all three entry points.

- Keep generated PDFs, imported PDF bytes, entered values and edit plans on the user's device. The optional same-origin catalog backend may forward an explicitly saved template configuration and its defaults to Supabase. Keep provider settings server-side.
- Preserve the standalone bundle's operation when opened as a local file with the network disabled. The preview renders the bytes used for downloads.
- Preserve exact numeric validation for YAML and JSON. Keep visible page coordinates, rotation order and signature handling consistent across editing entry points.
- Give CLI and MCP writes a fresh output path and preserve structured results. Keep stdout reserved for JSON-RPC when serving MCP.
- Update the schema and example when changing a configuration contract. Check public command names against `bin/pdf-engine.mjs` and `bin/mcp.mjs`.
- Verify library changes with `npm test`. For browser work, install the Playwright browsers, build with `npm run build`, and run `npm run test:web`. Use `npm pack` and an installed CLI smoke test for package changes.

[Template and editing guide](HOWTO.md) · [MCP guide](agent/README.md) · [Hosting guide](docs/hosting.md)
