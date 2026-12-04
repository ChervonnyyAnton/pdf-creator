import { converter, parse } from 'culori';
import { StandardFonts, rgb } from 'pdf-lib';
import validateConfig from './edit-validator.mjs';

function freeze(value) {
    if (value && typeof value === 'object') {
        Object.values(value).forEach(freeze);
        Object.freeze(value);
    }
    return value;
}

export const editorConfig = freeze({
  "schemaVersion": 1,
  "disclaimer": {
    "enabled": true,
    "text": "🚫 TEST — DO NOT USE!",
    "pdf": {
      "position": "top",
      "fontSize": "7pt",
      "color": "#d32f2f",
      "bgColor": "white",
      "opacity": 0.9,
      "padding": "2mm",
      "width": "100%"
    }
  },
  "editor": {
    "text": {
      "enabled": true,
      "defaultFont": "helvetica",
      "defaultSize": "10pt",
      "defaultColor": "#000000",
      "fonts": ["helvetica", "times", "courier"],
      "sizes": ["8pt", "9pt", "10pt", "11pt", "12pt", "14pt", "16pt", "18pt", "20pt"]
    },
    "annotations": {
      "highlight": {
        "enabled": true,
        "defaultColor": "#ffff00",
        "opacity": 0.4
      },
      "underline": {
        "enabled": true,
        "defaultColor": "#0000ff"
      },
      "shape": {
        "enabled": true,
        "types": ["rect", "circle", "arrow"],
        "defaultColor": "#000000"
      }
    },
    "page": {
      "navigation": true,
      "zoom": true,
      "rotation": true,
      "defaultZoom": "fit-width"
    }
  }
});

export const editorConfigSchema = freeze({
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "PDF Editor Configuration Schema",
  "description": "Settings and optional metadata for PDF Editor.",
  "type": "object",
  "required": ["schemaVersion", "disclaimer", "editor"],
  "additionalProperties": false,
  "properties": {
    "schemaVersion": {"type": "integer", "const": 1},
    "disclaimer": {
      "type": "object",
      "required": ["text"],
      "properties": {
        "enabled": {"type": "boolean"},
        "text": {"type": "string", "description": "An empty string suppresses the disclaimer."},
        "pdf": {
          "type": "object",
          "properties": {
            "position": {"type": "string", "enum": ["top", "bottom"]},
            "fontSize": {"type": "string", "pattern": "^\\d+pt$"},
            "color": {"type": "string", "pattern": "^#[0-9a-fA-F]{6}$"},
            "bgColor": {"type": "string"},
            "opacity": {"type": "number", "minimum": 0, "maximum": 1},
            "padding": {"type": "string"},
            "width": {"type": "string"}
          }
        }
      }
    },
    "editor": {
      "type": "object",
      "properties": {
        "text": {
          "type": "object",
          "properties": {
            "enabled": {"type": "boolean"},
            "defaultFont": {"type": "string"},
            "defaultSize": {"type": "string"},
            "defaultColor": {"type": "string"},
            "fonts": {"type": "array", "minItems": 1, "items": {"enum": ["helvetica", "times", "courier"]}},
            "sizes": {
              "type": "array",
              "minItems": 1,
              "items": {"anyOf": [
                {"type": "integer", "minimum": 1, "maximum": 99},
                {"type": "string", "pattern": "^(?:0?[1-9]|[1-9][0-9])(?:pt)?$"}
              ]}
            }
          }
        },
        "annotations": {
          "type": "object",
          "properties": {
            "highlight": {
              "type": "object",
              "properties": {
                "enabled": {"type": "boolean"},
                "defaultColor": {"type": "string", "pattern": "^#[0-9a-fA-F]{6}$"},
                "opacity": {"type": "number", "minimum": 0, "maximum": 1}
              }
            },
            "underline": {
              "type": "object",
              "properties": {
                "enabled": {"type": "boolean"},
                "defaultColor": {"type": "string", "pattern": "^#[0-9a-fA-F]{6}$"}
              }
            },
            "shape": {
              "type": "object",
              "properties": {
                "enabled": {"type": "boolean"},
                "defaultColor": {"type": "string", "pattern": "^#[0-9a-fA-F]{6}$"},
                "types": {"type": "array", "minItems": 1, "items": {"enum": ["rect", "circle", "arrow"]}}
              }
            }
          }
        },
        "page": {
          "type": "object",
          "properties": {
            "navigation": {"type": "boolean"},
            "zoom": {"type": "boolean"},
            "rotation": {"type": "boolean"},
            "defaultZoom": {
              "enum": ["fit-width", "0.5", "0.75", "1", "1.25", "1.5", "2", 0.5, 0.75, 1, 1.25, 1.5, 2]
            }
          }
        }
      }
    }
  }
});

export const fonts = Object.freeze({ helvetica: StandardFonts.Helvetica, times: StandardFonts.TimesRoman, courier: StandardFonts.Courier });
export const pointsPerUnit = { pt: 1, px: 0.75, mm: 72 / 25.4, cm: 72 / 2.54, in: 72 };
export const isHexColor = value => typeof value === 'string' && /^#[\da-f]{6}$/i.test(value);
export const colorValue = (value, fallback) => isHexColor(value) ? value : fallback;
export const pdfColor = value => rgb(...value.slice(1).match(/../g).map(component => parseInt(component, 16) / 255));
export const clamp = value => Math.min(1, Math.max(0, value));

export function normalizedConfig(config = editorConfig) {
    if (!validateConfig(config)) throw new Error('Invalid setting at ' + validateConfig.errors[0].instanceLocation);
    const supplied = config.editor;
    const base = editorConfig.editor;
    return {
        editor: {
            text: { ...base.text, ...supplied.text },
            annotations: Object.fromEntries(Object.entries(base.annotations)
                .map(([name, settings]) => [name, { ...settings, ...supplied.annotations?.[name] }])),
            page: { ...base.page, ...supplied.page },
        },
        disclaimer: { ...config.disclaimer, pdf: { ...editorConfig.disclaimer.pdf, ...config.disclaimer.pdf } },
    };
}

function lengthInPoints(value) {
    const match = typeof value === 'string' && /^(\d+(?:\.\d+)?)\s*(pt|px|mm|cm|in)$/i.exec(value.trim());
    if (!match) return undefined;
    const points = Number(match[1]) * pointsPerUnit[match[2].toLowerCase()];
    return Number.isFinite(points) ? points : undefined;
}

const toRgb = converter('rgb');

export function disclaimerSettings(disclaimer, setting) {
    const enabled = setting === 'on' || setting === 'default' && disclaimer.enabled !== false;
    const text = enabled ? disclaimer.text.trim() : '';
    if (!text) return { text };
    const { pdf } = disclaimer;
    const { r, g, b, alpha = 1 } = toRgb(parse(pdf.bgColor.trim())) ?? { r: 1, g: 1, b: 1 };
    const percent = /^(\d+(?:\.\d+)?)%$/.exec(pdf.width?.trim() ?? '');
    return {
        text,
        color: colorValue(pdf.color, '#d32f2f'),
        background: rgb(...[r, g, b].map(channel => Math.round(clamp(channel ?? 0) * 255) / 255)),
        bottom: pdf.position === 'bottom',
        size: Math.min(48, Math.max(4, parseInt(pdf.fontSize) || 7)),
        opacity: (pdf.opacity ?? 0.9) * Math.round(clamp(alpha) * 255) / 255,
        padding: lengthInPoints(pdf.padding) ?? 4,
        widthPoints: lengthInPoints(pdf.width),
        widthFraction: percent && Number(percent[1]) > 0 ? Math.min(1, Number(percent[1]) / 100) : 1,
    };
}
