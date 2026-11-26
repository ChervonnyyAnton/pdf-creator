# PDF Creator — Client-seitiger PDF-Erzeuger

> **Typ:** Single-Page Application (SPA)  
> **Technologie:** Vanilla JS + jsPDF
> **Deployment:** Statische Website über GitHub Actions
> **GitHub Pages:** https://chervonnyyanton.github.io/pdf-creator/  
> **Architecture:** Config-driven, generisch, client-seitig

---

## 🎯 Zweck

Erstellung von PDF-Dokumenten aus Vorlagen und Mustern. Vollständig konfigurierbar über JSON-Konfiguration, die auf der Seite editiert werden kann.

## 📐 Architektur

```
┌─────────────────────────────────────────────────────────────────┐
│                         PDF Creator                              │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌─────────────────┐    ┌─────────────────────┐                │
│  │     Sidebar     │    │      Preview         │                │
│  │                 │    │                     │                │
│  │ • Config Editor │    │   A4-Preview        │                │
│  │ • Template/     │    │                     │                │
│  │   Pattern Sel.  │    │   ┌───────────────┐ │                │
│  │ • Field Groups  │    │   │               │ │                │
│  │ • Custom Fields │    │   │   Preview     │ │                │
│  │ • Disclaimer    │    │   │   Content     │ │                │
│  │ • Actions       │    │   │               │ │                │
│  │                 │    │   └───────────────┘ │                │
│  └─────────────────┘    └─────────────────────┘                │
│                                                                  │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │                    PDF Library (jsPDF)                  │  │
│  └───────────────────────────────────────────────────────────┘  │
│                                                                  │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │  Config: Embedded JSON (editable on-page)                   │  │
│  │  Schema: Templates, Patterns, Fields, Validations           │  │
│  └───────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

## 🔧 Technologien

| Komponente | Technologie | Quelle |
|------------|-------------|--------|
| PDF-Generierung | jsPDF + AutoTable | Lokale Build-Dateien |
| UI | Vanilla JS | Embedded |
| Styling | CSS (single-file) | Embedded |
| Konfiguration | JSON | Embedded + localStorage |
| Preview | Iframe (srcdoc) | Browser |
| Download | Blob URL | Browser |

## 📁 Datei-Struktur

```
apps/pdf-creator/
├── index.html              # Benutzeroberfläche
├── config.json             # Beispiel-Konfiguration
├── config-schema.json      # JSON Schema für Validierung
├── README.md               # Dokumentation
├── HOWTO.md                # Anleitung
├── R&R-CYCLE-RULES.md      # R&R Regeln
└── .gitignore              # Ignoriert lokale Config
```

## 🎨 Built-in Templates

### 1. Austrian Invoice (RECHNUNG)
- Mandatory: From Name, To Name, Invoice Number, Date, Items
- Optional: From Address, UID, Bank, Due Days, Payment, VAT
- Custom: Arbitrary key-value pairs per section
- Fields: Line Items (table), totals, VAT calculation

### 2. Report Document (BERICHT)
- Mandatory: Title, Author, Date, Content
- Optional: Sections, Subsections, Lists, Figures
- Custom: Arbitrary key-value pairs
- Fields: Text blocks, numbered sections

### 3. Blank (LEER)
- Mandatory: None
- Optional: Title, Content blocks
- Custom: Arbitrary key-value pairs
- Fields: Empty A4 page

## 📊 Config-Driven Architecture

### Config-Struktur

```json
{
  "app": {
    "name": "PDF Creator",
    "version": "1.0.0",
    "lang": "de-AT"
  },
  "disclaimer": {
    "enabled": true,
    "templates": {
      "invoice": "🚫 TEST — NICHTS EINZAHLEN!",
      "report": "⚠️ TEST — kein echter Bericht!",
      "blank": "⚠️ TEST — keine echten Zahlungsdaten!"
    },
    "pdf": {
      "position": "top",
      "margin": "auto",
      "fontSize": "7pt",
      "color": "#d32f2f",
      "bgColor": "white"
    }
  },
  "templates": {
    "invoice": {
      "id": "invoice",
      "label": "Rechnung — Österreichisches Format",
      "page": {"size": "a4", "orientation": "portrait"},
      "margin": {"top": 15, "right": 15, "bottom": 15, "left": 15},
      "sections": [
        {
          "id": "from",
          "label": "Absender",
          "order": 1,
          "fields": [
            {"id": "fromName", "type": "text", "required": true, "label": "Firma / Name *"},
            {"id": "fromAddress", "type": "text", "required": false, "label": "Adresse"},
            {"id": "fromTax", "type": "text", "required": false, "label": "UID-Nr."},
            {"id": "fromBank", "type": "text", "required": false, "label": "Bankverbindung"}
          ]
        },
        {
          "id": "to",
          "label": "Empfänger",
          "order": 2,
          "fields": [
            {"id": "toName", "type": "text", "required": true, "label": "Kunde / Firma *"},
            {"id": "toAddress", "type": "text", "required": false, "label": "Adresse"},
            {"id": "toTax", "type": "text", "required": false, "label": "Kunden-UID"}
          ]
        }
      ]
    }
  }
}
```

### Validierungs-Regeln

```json
{
  "validations": {
    "text": "^.+$",
    "email": "^[^@]+@[^@]+\\.[^@]+$",
    "phone": "^\\+?[\\d\\s\\-()]+$",
    "number": "^\\d+(\\.\\d+)?$"
  }
}
```

## 🔄 Arbeitsablauf

1. **Konfiguration laden** — Embedded JSON als Standard
2. **Template auswählen** — invoice, report, oder blank
3. **Formular anzeigen** — Dynamisch basierend auf Template-Konfiguration
4. **Felder ausfüllen** — Mit Validierung in Echtzeit
5. **Vorschau aktualisieren** — oninput-Ereignis
6. **Disclaimer aktivieren** — Checkbox
7. **PDF generieren** — jsPDF erstellt das Dokument
8. **PDF herunterladen** — Blob-basiert

## 🚀 Deployment

Lokal sind Node.js 24 und Python 3 erforderlich.

```sh
npm ci --omit=optional
npm run serve
```

Die App läuft unter [http://127.0.0.1:4173/pdf-creator/](http://127.0.0.1:4173/pdf-creator/).
`npm run build` erzeugt die statische Website in `.pages/pdf-creator/`. In GitHub unter **Settings → Pages → Source** wird **GitHub Actions** als Quelle verwendet. Der Workflow testet die gebaute Website unter dem Projektpfad, veröffentlicht sie nach einem erfolgreichen Lauf auf `main` und prüft den PDF-Download auf der Pages-URL.

Für die PDF-Ausgabetests muss Poppler (`pdftotext`) installiert sein.

```sh
npx playwright install chromium
npm test
```

Die GitHub-Workflows prüfen den PDF-Export auch mit Firefox und WebKit. Lokal lässt sich diese Prüfung nach `npx playwright install firefox webkit` mit `PDF_BROWSER_MATRIX=1 npm test` ergänzen.

## 🔐 Sicherheit

- Kein Server — alles client-seitig
- Keine externen APIs
- Bibliotheken und Schriften werden mit der Website ausgeliefert
- Config kann vom Benutzer editiert werden (auf der Seite)

---

*Ready to generate PDFs. Config-driven. Client-side. Zero server.*
