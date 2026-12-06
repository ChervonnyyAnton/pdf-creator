# PDF Creator agent instructions

`index.html` contains the executable code and the built-in configuration. `config-schema.json` describes the public settings, and `config.json` is the example. The public artifact builds to `.pages/pdf-creator/` and is published under `/pdf-creator/`.

- Read [CONTRIBUTING.md](CONTRIBUTING.md) for the repository map, setup, checks and pull request rules that apply to every contributor, human or AI.
- After moving functions in the app source, run `node tests/update-function-map.mjs` and add rows for any new definitions.
- Before reviewing or editing, identify the affected `C-Fxx`, `C-Nxx`, and `QA-Nxx` requirements. [Specification](docs/specification.md) · [Common requirements](docs/common-requirements.md) · [Function map](docs/function-map.md)
- Follow the [Review & Remediation Rules](docs/review-and-remediation.md) when looking for and fixing defects.
- Follow the [Validation & Verification Rules](docs/validation-and-verification.md) for acceptance, testing, and deployment verification.
- `tests/requirements-app.json` and `tests/requirements-common.json` list the scenarios for each requirement. The [test evidence guide](docs/test-evidence.md) documents commands and machine-readable evidence formats.

Reports must include the revision, checked requirements, observed results, and open issues. Maintain 100% Istanbul coverage of functions, lines, statements, and branch outcomes in first-party browser code.
