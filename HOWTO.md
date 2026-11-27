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

Die folgenden Ausschnitte zeigen die Stelle in der bestehenden Konfiguration. Ergänze das Feld im vorhandenen `fields`-Array.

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

### USt-Sätze festlegen

USt-Sätze lassen sich als Dezimalzahl oder als Dezimalstring konfigurieren. Verliert ein Satz beim Einlesen an Genauigkeit, zeigt Creator einen Fehler an und behält die bisherige Konfiguration.

---

## 📐 Template-Struktur

### Template definieren

Jedes Template besteht aus:

| Element | Beschreibung |
|---------|-------------|
| `id` | Eindeutige Template-ID |
| `label` | Beschreibung der Vorlage. Die Auswahlliste bezieht ihren Anzeigenamen aus `patterns.<id>.label`. |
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
| `required` | Nein | Pflichtfeld bei `true`, andernfalls im optionalen Bereich. |
| `placeholder` | Nein | Platzhaltertext |
| `default` | Nein | Standardwert |
| `options` | Bei select | Dropdown-Optionen |
| `validation` | Nein | Regex-Validierung |

---

## 🎨 Disclaimer

Der Disclaimer ist ein wichtiges Sicherheitselement:

- **Aktiviert per Default** — Checkbox ist standardmäßig aktiviert
- **Template-spezifische Texte** — Jedes Template hat seinen eigenen Warntext
- **In Vorschau und PDF** — Disclaimer erscheint sowohl in der Vorschau als auch im generierten PDF
- **Nicht im Editor** — Die Konfiguration selbst zeigt keinen Disclaimer

### Disclaimer in PDF

Der Disclaimer wird als roter Banner oben oder unten auf jeder PDF-Seite eingefügt:

- Position: `top` (Default) oder `bottom`
- Schrift: 7pt, rot (#d32f2f)
- Hintergrund: `bgColor` akzeptiert CSS-Farben, z. B. `white` oder `#0066cc`. `opacity` zwischen 0 und 1 steuert die Deckkraft der Hintergrundfüllung. Standard sind Weiß und 0,9.
- Innenabstand: `padding` als nichtnegative Länge in `mm`, `cm`, `pt`, `px` oder `in`, standardmäßig `2mm`. Auch `"0"` ist gültig.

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
| Über 900 CSS px | Formular links, Vorschau rechts |
| Bis 900 CSS px | Formular oben, Vorschau unten |
| Bis 500 CSS px | Rechnungspositionen erscheinen zusätzlich als beschriftete Karten. |

Breite Tabellen lassen sich in der Vorschau horizontal scrollen. Im PDF verteilt Creator die Spalten bei Bedarf auf Folgeseiten und wiederholt die Positionsnummern.

---

## 🛡️ Fehlerbehandlung

Die App verwendet ein mehrschichtiges Fehlerbehandlungs-System:

1. **`safe()` Wrapper** — Fängt Errors in jeder kritischen Funktion
2. **Globale Error-Listener** — Fängt alle unhandled errors und promise rejections
3. **Toast-Benachrichtigungen** — Benutzerfreundliche Fehlermeldungen
4. **Debug-Panel** — Detaillierte Error-Logs im Debug-Modus

---

## 💾 Speicherung

- **localStorage** — „Speichern“ übernimmt die Konfiguration für spätere Sitzungen.
- **Kein Server** — Alle Daten bleiben lokal
- **Kopie als JSON** — Den Inhalt des Konfigurationseditors markieren und kopieren.

---

*Ready. Config-driven. Client-side.* 🚀
