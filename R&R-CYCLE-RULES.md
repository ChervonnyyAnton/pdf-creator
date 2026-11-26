# R&R + V&V Rules — PDF Creator

> **Cycle ID:** RR-PDF-CREATOR-001
> **Artifact:** `apps/pdf-creator/index.html`
> **Reference:** `apps/pdf-creator/config.json`, `apps/pdf-creator/config-schema.json`
> **Method:** Verification (structural checks) + Validation (manual test scenarios)
> **Ruleset:** Version 1.0.0

---

## 1. Verification Gates (Structural Checks)

### VG-01: Static GitHub Pages Build
| Check | Expected | Verification |
|-------|----------|--------------|
| Static output | Application and pinned browser assets in the Pages artifact | Run `npm run build` |
| Valid HTML5 | DOCTYPE, head, body present | File starts with `<!DOCTYPE html>` |
| CSS embedded | All styles in `<style>` | No external CSS references |
| JavaScript paths | Browser assets use project-relative URLs | Run `npm test` against the Pages artifact |

### VG-02: Config-Driven Architecture
| Check | Expected | Verification |
|-------|----------|--------------|
| Config embedded | JSON object in JS | `grep` for config variable |
| Config editable | Editor UI present | `grep` for "Konfiguration bearbeiten" |
| Config saved to localStorage | Persistence works | Check `localStorage.setItem` |
| Config validated on save | Schema validation | Check `JSON Schema` validation code |
| Dynamic UI from config | No hardcoded form | `grep` for dynamic form generation |

### VG-03: Three Built-in Templates
| Check | Expected | Verification |
|-------|----------|--------------|
| Invoice template | Austrian format | Config contains `invoice` template |
| Report template | Text-based | Config contains `report` template |
| Blank template | Empty page | Config contains `blank` template |
| Template rendering | All 3 work | Manual test per template |

### VG-04: Mandatory/Optional/Custom Fields
| Check | Expected | Verification |
|-------|----------|--------------|
| Mandatory fields | `required: true` enforced | Form validation on submit |
| Optional fields | Toggle button present | `.optional-fields` toggle |
| Custom fields | Add/remove dynamically | `addCustomField`/`removeCustomField` functions |
| Field types | text, textarea, number, date, select | All types in config and UI |
| Field validation | Regex validation | `validation` property used |

### VG-05: Disclaimer System
| Check | Expected | Verification |
|-------|----------|--------------|
| Disclaimer checkbox | Activate/deactivate | `<input type="checkbox">` for disclaimer |
| Template-specific text | Different text per template | Config `disclaimer.text` object |
| Preview disclaimer | Red banner in preview | `renderPreview` includes disclaimer |
| PDF disclaimer | Red banner in PDF | PDF drawer includes disclaimer |
| No disclaimer in editor | Sidebar clean | No disclaimer in form area |

### VG-06: Preview System
| Check | Expected | Verification |
|-------|----------|--------------|
| Live preview | Updates on input | `oninput`/`onchange` triggers preview |
| Preview matches PDF | Same rendering logic | Preview and PDF use similar style |
| A4 format preview | Correct dimensions | Preview paper is 210mm × 297mm |

### VG-07: PDF Generation (jsPDF)
| Check | Expected | Verification |
|-------|----------|--------------|
| jsPDF loaded | Local asset | `jspdf.umd.min.js` in `<head>` |
| PDF creation | `new jsPDF()` instance | `generatePDF()` creates PDF |
| PDF download | Blob + save | `doc.save()` or blob URL download |
| A4 page size | Correct dimensions | `new jsPDF('p', 'mm', 'a4')` |

### VG-08: Error Handling
| Check | Expected | Verification |
|-------|----------|--------------|
| `safe()` wrapper | Critical functions wrapped | `function safe(fn, name)` defined |
| Global error listener | `window.addEventListener('error')` | Error listener registered |
| Unhandled rejection | `window.addEventListener('unhandledrejection')` | Rejection listener registered |
| Toast notifications | `showToast()` for errors | Toast appears on error |
| No silent failures | All errors logged | Console + debug panel |

### VG-09: Debug Mode
| Check | Expected | Verification |
|-------|----------|--------------|
| Debug toggle | Button in header | `toggleDebug()` function |
| Debug panel | Internal panel | `#debugPanel` element |
| URL param | `?debug=true` | URLSearchParams check |
| Dual output | Panel + console.log | `logDebug()` writes both |

### VG-10: Accessibility
| Check | Expected | Verification |
|-------|----------|--------------|
| ARIA labels | All interactive elements | `aria-label` on inputs, buttons, selects |
| Skip link | "Zum Inhalt springen" | Skip link present |
| Focus-visible | Outline on focus | `:focus-visible` CSS rule |
| Semantic roles | `role` attributes | `role="form"`, `role="main"` |
| Screen reader | Labels on all inputs | `<label for="...">` present |

---

## 2. Validation Scenarios (Manual Tests)

### VS-01: Invoice Template — Basic Flow
| Step | Expected | Result |
|------|----------|--------|
| 1. Load app | No errors, invoice template active | |
| 2. Fill mandatory fields | fromName, toName, invNumber, invDate | |
| 3. Fill optional fields | fromAddress, fromTax, fromBank, dueDays | |
| 4. Add line items | Description, qty, unit, price, VAT | |
| 5. Preview updates | Live preview shows changes | |
| 6. Activate disclaimer | Red banner appears | |
| 7. Download PDF | PDF file downloads | |
| 8. Check PDF | Disclaimer present, correct data | |

### VS-02: Report Template — Basic Flow
| Step | Expected | Result |
|------|----------|--------|
| 1. Switch to report | Report fields shown | |
| 2. Fill mandatory fields | title, author, date | |
| 3. Fill optional fields | summary, body text | |
| 4. Preview updates | Report preview shown | |
| 5. Download PDF | Report PDF with disclaimer | |

### VS-03: Blank Template — Basic Flow
| Step | Expected | Result |
|------|----------|--------|
| 1. Switch to blank | Minimal fields shown | |
| 2. Leave all empty | Valid (no mandatory fields) | |
| 3. Preview shows empty page | Blank A4 page | |
| 4. Download PDF | Empty PDF with disclaimer | |

### VS-04: Custom Fields
| Step | Expected | Result |
|------|----------|--------|
| 1. Click "Feld hinzufügen" | New row with name/value inputs | |
| 2. Fill custom field | Name: "Projekt", Value: "ABC123" | |
| 3. Preview shows custom field | Custom field rendered | |
| 4. Download PDF | Custom field in PDF | |
| 5. Remove custom field | Row removed | |

### VS-05: Config Editing
| Step | Expected | Result |
|------|----------|--------|
| 1. Click "Konfiguration bearbeiten" | Editor opens | |
| 2. Edit disclaimer text | New text entered | |
| 3. Save config | Validation passes or shows errors | |
| 4. Check localStorage | Config persisted | |
| 5. Refresh page | Config reloaded from localStorage | |

### VS-06: Disclaimer System
| Step | Expected | Result |
|------|----------|--------|
| 1. Disclaimer off | No red banner in preview/PDF | |
| 2. Disclaimer on | Red banner appears | |
| 3. Switch template | Different disclaimer text per template | |
| 4. Download PDF | Disclaimer visible in PDF | |

### VS-07: Error Handling
| Step | Expected | Result |
|------|----------|--------|
| 1. Leave mandatory fields empty | Validation error on PDF attempt | |
| 2. Enter invalid email (if type=email) | Validation error | |
| 3. Simulate jsPDF failure | Error toast, no crash | |
| 4. Config with invalid JSON | Validation error shown | |

### VS-08: Debug Mode
| Step | Expected | Result |
|------|----------|--------|
| 1. Click debug button | Panel appears | |
| 2. `?debug=true` URL | Debug active on load | |
| 3. Fill form | Log entries in panel | |
| 4. Check console | Log entries in browser console | |

### VS-09: Reset Form
| Step | Expected | Result |
|------|----------|--------|
| 1. Modify several fields | Changes visible | |
| 2. Click reset | All fields reset to defaults | |
| 3. Toast notification | Success toast shown | |
| 4. Preview updates | Default preview shown | |

### VS-10: Accessibility
| Step | Expected | Result |
|------|----------|--------|
| 1. Keyboard navigation | Tab order logical | |
| 2. Screen reader | Labels announced | |
| 3. Focus-visible | Outline visible | |
| 4. Skip link | Skips to preview | |
| 5. ARIA labels | All interactive elements labeled | |

---

## 3. Quality Gates Summary

| Gate | Weight | Status |
|------|--------|--------|
| Single-File Architecture | 10 | |
| Config-Driven | 15 | |
| Three Templates | 10 | |
| Field System | 15 | |
| Disclaimer | 10 | |
| Preview | 5 | |
| PDF Generation | 10 | |
| Error Handling | 10 | |
| Debug Mode | 5 | |
| Accessibility | 10 | |
| **Total** | **100** | |

**Pass Criteria:** 80/100 gates PASS, no critical gates failing.

---

## 4. Cycle Log

| Cycle | Date | Checks | Issues | Status |
|-------|------|--------|--------|--------|
| 001 | TBD | TBD | TBD | TBD |

---

*Config-driven. Client-side. Zero server.* ✅
