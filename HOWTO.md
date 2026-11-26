# HOWTO — PDF Creator

> **Zweck:** Kurzanleitung zur Nutzung des PDF Creators

---

## 🚀 Schnellstart

1. **Öffne die App** — [GitHub Pages](https://chervonnyyanton.github.io/pdf-creator/) oder lokal mit `npm run serve`
2. **Template wählen** — Rechnung, Bericht oder Leer
3. **Felder ausfüllen** — Pflichtfelder mit * markiert
4. **Vorschau prüfen** — Aktualisiert sich automatisch
5. **Disclaimer aktivieren** — Checkbox (empfohlen für Tests)
6. **PDF erstellen** — Button klicken → Download beginnt

---

## 📋 Konfiguration bearbeiten

Die Konfiguration ist auf der Seite eingebettet und kann direkt editiert werden:

1. Klicke auf **"⚙️ Konfiguration bearbeiten"** in der Sidebar
2. Das Konfigurations-Editor-Fenster öffnet sich
3. Ändere Templates, Patterns, Felder oder Validierungen
4. Klicke auf **"✅ Konfiguration speichern"**
5. Die Validierung prüft das JSON — bei Fehlern wird eine Warnung angezeigt
6. Die UI aktualisiert sich automatisch mit den neuen Einstellungen

### Beispiel: Neues Feld hinzufügen

```json
{
  "templates": {
    "invoice": {
      "sections": [
        {
          "id": "from",
          "fields": [
            {
              "id": "fromEmail",
              "type": "email",
              "required": false,
              "label": "E-Mail",
              "optional": true,
              "validation": "^[^@]+@[^@]+\\.[^@]+$"
            }
          ]
        }
      ]
    }
  }
}
```

### Beispiel: Disclaimer-Text ändern

```json
{
  "disclaimer": {
    "text": {
      "invoice": "🚫 DEMO — NICHT VERWENDEN!",
      "report": "⚠️ DEMO — Kein offizieller Bericht!"
    }
  }
}
```

---

## 📐 Template-Struktur

### Template definieren

Jedes Template besteht aus:

| Element | Beschreibung |
|---------|-------------|
| `id` | Eindeutige Template-ID |
| `label` | Anzeigename im Select |
| `page` | Seite (Größe, Ausrichtung) |
| `margin` | Ränder in mm |
| `header` | Titel, Absender/Empfänger anzeigen |
| `sections` | Feldgruppen mit Feldern |
| `lineItems` | Positionstabelle aktivieren/deaktivieren |
| `footer` | Footer-Inhalte steuern |

### Feld-Typen

| Typ | UI-Komponente | Beispiel |
|-----|---------------|----------|
| `text` | Eingabefeld | Name, Adresse |
| `textarea` | Textfeld (mehrzeilig) | Beschreibung, Notiz |
| `number` | Zahleneingabe | Menge, Preis |
| `date` | Datumsauswahl | Rechnungsdatum |
| `select` | Dropdown | USt-Satz, Zahlungsart |

### Feld-Eigenschaften

| Eigenschaft | Pflicht | Beschreibung |
|-------------|---------|-------------|
| `id` | Ja | Eindeutige ID |
| `type` | Ja | Feldtyp |
| `label` | Ja | Anzeigelabel |
| `required` | Ja | Ist das Feld obligatorisch? |
| `placeholder` | Nein | Platzhaltertext |
| `default` | Nein | Standardwert |
| `options` | Bei select | Dropdown-Optionen |
| `validation` | Nein | Regex-Validierung |
| `optional` | Nein | Toggle-Button für optionale Felder |

---

## 🎨 Disclaimer

Der Disclaimer ist ein wichtiges Sicherheitselement:

- **Aktiviert per Default** — Checkbox ist standardmäßig aktiviert
- **Template-spezifische Texte** — Jedes Template hat seinen eigenen Warntext
- **In Vorschau und PDF** — Disclaimer erscheint sowohl in der Vorschau als auch im generierten PDF
- **Nicht im Editor** — Die Konfiguration selbst zeigt keinen Disclaimer

### Disclaimer in PDF

Der Disclaimer wird als roter Banner oben oder unten auf der ersten Seite eingefügt:

- Position: `top` (Default) oder `bottom`
- Schrift: 7pt, rot (#d32f2f)
- Hintergrund: Weiß, 90% Deckkraft
- Padding: 2mm

---

## 🔍 Debug-Modus

Debug-Modus aktivieren für Entwickler-Insights:

1. **Button-Klick** — "🐛 Debug" in der Header-Leiste
2. **URL-Parameter** — `?debug=true` am Ende der URL hinzufügen

Im Debug-Modus:
- Interner Debug-Panel zeigt alle Aktionen
- Console.log-Ausgaben im Browser
- Error-Logging mit Stack-Trace
- Konfigurations-Validierungsdetails

---

## 🔄 Reset

Formular zurücksetzen:

1. Klicke auf **"🔄 Zurücksetzen"**
2. Alle Felder werden auf Standardwerte zurückgesetzt
3. Template wechselt zurück auf Default
4. Toast-Benachrichtigung bestätigt den Reset

---

## 📱 Responsives Verhalten

| Screen-Größe | Verhalten |
|--------------|-----------|
| > 1024px | Sidebar links, Vorschau rechts |
| 768px–1024px | Sidebar oben, Vorschau unten |
| < 768px | Vollbild-Layout, Scrollen |

---

## 🛡️ Fehlerbehandlung

Die App verwendet ein mehrschichtiges Fehlerbehandlungs-System:

1. **`safe()` Wrapper** — Fängt Errors in jeder kritischen Funktion
2. **Globale Error-Listener** — Fängt alle unhandled errors und promise rejections
3. **Toast-Benachrichtigungen** — Benutzerfreundliche Fehlermeldungen
4. **Debug-Panel** — Detaillierte Error-Logs im Debug-Modus

Fehler führen **niemals** zum Crash der App — der Benutzer sieht immer eine klare Fehlermeldung.

---

## 💾 Speicherung

- **localStorage** — Konfiguration wird automatisch im Browser gespeichert
- **Kein Server** — Alle Daten bleiben lokal
- **Manueller Export** — Konfiguration kann als JSON exportiert werden (in Entwicklung)

---

*Ready. Config-driven. Client-side.* 🚀
