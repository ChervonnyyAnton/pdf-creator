# Use PDF Engine from an agent

Use the CLI from any shell or run `pdf-engine mcp` from any stdio-capable MCP client. The tools process local files with the permissions of the process that launches them. Use absolute paths in tool requests to avoid depending on the client's working directory. [Install PDF Engine](../README.md#command-line)

## Shell

Run this example from the repository root with the CLI installed. Choose a fresh output filename for each run.

```sh
pdf-engine validate --template agent/certificate.yaml --values agent/values.json
pdf-engine generate --template agent/certificate.yaml --values agent/values.json --output attendance.pdf
pdf-engine inspect attendance.pdf
```

Successful work commands print JSON. Read stderr and the exit code to diagnose failures. The `generate` result includes the absolute `output` path and the template's suggested `filename`.

## Standard stdio MCP

Configure the client to run command `pdf-engine` with the single argument `mcp`, using stdio transport. A client with an `mcpServers` settings object accepts this form.

```json
{
  "mcpServers": {
    "pdf-engine": {
      "command": "pdf-engine",
      "args": ["mcp"]
    }
  }
}
```

| Tool | Inputs |
| --- | --- |
| `pdf_generate` | `output`, with optional `templatePath` or `template` and optional `valuesPath` or `values`. |
| `pdf_validate` | The same optional template and values. Renders in memory. |
| `pdf_inspect` | `input` path. Reports pages, rotated page dimensions in points, rotation and signature presence. |
| `pdf_edit` | `input`, `output`, optional `operationsPath` or `operations`, optional `configPath` or `config`, and optional `disclaimer` and `allowRemoveSignatures`. |
| `pdf_schema` | Optional `target` of `template` or `editor`. Returns the configuration schema. |
| `pdf_example` | Optional `target` of `template` or `editor` and `format` of `yaml` or `json`. |

For example, call `pdf_generate` with the arguments below and adapt the absolute paths to your checkout.

```json
{
  "templatePath": "/path/to/pdf-engine/agent/certificate.yaml",
  "values": {
    "fields": {
      "person": "Ada Example",
      "course": "yaml",
      "date": "2026-09-10"
    },
    "toggles": {
      "showDate": true
    }
  },
  "output": "/path/to/attendance.pdf"
}
```

Prefer structured tool results when your client exposes them. For generation, review values and validate the document before writing a file. For editing, call `pdf_inspect` to check page sizes and signatures. Keep `allowRemoveSignatures` false unless the document owner authorizes removal.

### OpenCode example

For OpenCode, use the same local process in `opencode.json`.

```json
{
  "mcp": {
    "pdf-engine": {
      "type": "local",
      "command": ["pdf-engine", "mcp"],
      "enabled": true
    }
  }
}
```

## Browser workflow

Open the offline HTML or a trusted hosted instance. Use the same labeled controls as a person. See the [browser controls](../llms.txt) and [template and edit-plan guide](../HOWTO.md).
