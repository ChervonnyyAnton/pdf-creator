# PDF Creator and Editor 2.1.0 reference outputs

The reference PDFs came from the released 2.1.0 CLI packages. The new engine reads the inputs beside them. All names, addresses and identifiers are synthetic. Invoice and dispatch dates are fixed explicitly.

| Package | SHA-256 of released `.tgz` |
| --- | --- |
| [PDF Creator Local 2.1.0](https://github.com/ChervonnyyAnton/pdf-creator/releases/download/v2.1.0/pdf-creator-local-2.1.0.tgz) | `08adabacc7e44f35456949184fb2d1c0f0557426092d58fbd54bc52091f56c17` |
| [PDF Editor Local 2.1.0](https://github.com/ChervonnyyAnton/pdf-editor/releases/download/v2.1.0/pdf-editor-local-2.1.0.tgz) | `f1656b59eea9e0284f03d9f7d598f3a3bf585d747e443fe1093a85c54f7c1858` |

## Reproduce the reference outputs

From this directory, install the two exact release artifacts in a temporary directory. The old CLIs use the Chromium version pinned by those packages. Keep newly generated files in the temporary directory.

```sh
refdir=$(mktemp -d)
npm install --prefix "$refdir" \
  https://github.com/ChervonnyyAnton/pdf-creator/releases/download/v2.1.0/pdf-creator-local-2.1.0.tgz \
  https://github.com/ChervonnyyAnton/pdf-editor/releases/download/v2.1.0/pdf-editor-local-2.1.0.tgz
creator="$refdir/node_modules/.bin/pdf-creator"
editor="$refdir/node_modules/.bin/pdf-editor"
"$creator" install-browser
"$creator" create --values invoice-values.yaml --output "$refdir/invoice.pdf"
"$editor" edit "$refdir/invoice.pdf" "$refdir/edited.pdf" --operations editor-plan.json --disclaimer off
"$creator" create --template dispatch.yaml --values dispatch-values.yaml --output "$refdir/dispatch.pdf"
```

| Captured file | SHA-256 |
| --- | --- |
| `invoice.pdf` | `2d7da042252f2e0b8758515ab76034d4d089a90cb779730683242ddc1efa81c1` |
| `edited.pdf` | `671ec989b5a1a5f5d359a79e72e29c96d044e22df966ddffdb583d776eda5d8c` |
| `dispatch.pdf` | `e1ad385471abc79f2a0791aa60fe7183c50a33d15798258e34e86962fce887db` |

## Compare a new engine output

Install Poppler (`poppler-utils` on Debian or Ubuntu). From the repository root, run `node --test tests/parity.mjs`. Each test runs Poppler against both the frozen and freshly generated PDFs using the same installed version. The original measurements used Poppler 25.03.0. The comparison covers every page, including the dispatch sheet's repeated table headings and its final link.

- `pdftotext -layout` checks all text and reading order. `pdftotext -bbox` checks each word's coordinates and page size. `pdfinfo -url` checks link targets and pages.
- `pdftoppm -r 72` checks all page pixels. Both Creator documents match exactly. For the Editor composite, the old browser's normalized pointer positions round through a CSS viewport. At 72 dpi the measured difference was 48 RGB components out of 1,505,496, with a maximum difference of 24/255. The two added words moved by 0.000754 pt on one axis. Test tolerances are 200 changed components, 32/255 per component and 0.01 pt for word positions.
- A repeated generation must yield identical bytes for the same fixed input, as must a repeated edit. An empty edit plan with the disclaimer off must return the original file byte for byte. Release 2.1 embeds its creation timestamp and file ID, so a fresh capture is compared by document content and rendering.

The 17-digit invoice reference is intentionally quoted in both formats. The dispatch values exercise safe numeric YAML scalars, select labels, accents, an optional section, and pagination.

`form-stamp.pdf` is a synthetic 300 × 200 pt page with an opaque white `/Stamp` at `[30 60 210 140]`. Its appearance invokes a nested Form XObject with `q /Ink Do Q`. The inner form paints `q 1 1 1 rg 0 0 180 80 re f Q`. Running the 2.1.0 Editor on this file with `--operations covered-text.json --disclaimer off` rejects the covered text before downloading. The corresponding parity test verifies the error.

`stamp-normal.pdf`, `stamp-faded.pdf` and `stamp-multiply.pdf` reuse this placement with a direct rectangular fill and an explicit `/ExtGState`. The 2.1.0 CLI rejected normal blending at opacity 1, but allowed normal blending at 0.35 and Multiply blending at 1. The accepted files had visible raster changes. All three use `covered-text.json` as their edit plan.
- `../v3.0.0/invoice.pdf` replaces the 2.1.0 invoice reference from 3.0 on, because the 3.0 starter invoice uses wider single-line blocks and right-aligned amounts. It was produced by the 3.0 browser app through `local/cli.mjs create --values invoice-values.yaml`, so the engine is still compared with the browser output.
