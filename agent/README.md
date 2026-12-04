# Browser workflow for agents

A browser agent can upload a template file, fill in its form and save the generated PDF through the browser's download controls. The app processes the file and form values in the browser. The agent uses the same UI and validation as a person.

See [llms.txt](../llms.txt) for UI labels and status messages, and the [JSON schema](../config-schema.json) for the YAML and JSON template format.

## Run the example

Install Node.js 24 and Python 3, then start the app from the repository root.

```sh
npm ci --omit=optional
npx playwright install chromium
npm run serve
```

In a second terminal at the repository root, run the example.

```sh
node agent/create-pdf.mjs agent/certificate.yaml agent/values.json /tmp/attendance-certificate.pdf
```

The script opens Chromium, uploads the template file, fills a select and an optional date field, sets a checkbox and waits for page 1 of the PDF preview. It saves the download to the supplied path. Use a fresh output path for each run.

Set `APP_URL` to target a trusted PDF Creator instance. Set `CHROMIUM_PATH` to use an existing Chromium installation. Confirm you have the intended app address before loading files.

## Supply your own values

Keys under `fields` are the IDs used in the template. For a select field, specify the option's `value`. Dates use `YYYY-MM-DD`. Keys under `toggles` are checkbox IDs mapped to booleans. Omit a key to keep its template default. Agents can add table rows and extra name-value pairs through the controls listed in [llms.txt](../llms.txt).
