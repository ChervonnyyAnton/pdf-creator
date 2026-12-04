// Generated from editorConfigSchema with @exodus/schemasafe.
export default (function() {
'use strict'
const hasOwn = Function.prototype.call.bind(Object.prototype.hasOwnProperty);
const pattern0 = new RegExp("^\\d+pt$", "u");
const pattern1 = new RegExp("^#[0-9a-fA-F]{6}$", "u");
const pattern2 = new RegExp("^(?:0?[1-9]|[1-9][0-9])(?:pt)?$", "u");
const pointerPart = (s) => (/~\//.test(s) ? `${s}`.replace(/~/g, '~0').replace(/\//g, '~1') : s);
const ref0 = function validate(data) {
  validate.errors = null
  if (!(typeof data === "object" && data && !Array.isArray(data))) {
    validate.errors = [{ keywordLocation: "#/type", instanceLocation: "#" }]
    return false
  }
  if (!("schemaVersion" in data && hasOwn(data, "schemaVersion"))) {
    validate.errors = [{ keywordLocation: "#/required", instanceLocation: "#/schemaVersion" }]
    return false
  }
  if (!("disclaimer" in data && hasOwn(data, "disclaimer"))) {
    validate.errors = [{ keywordLocation: "#/required", instanceLocation: "#/disclaimer" }]
    return false
  }
  if (!("editor" in data && hasOwn(data, "editor"))) {
    validate.errors = [{ keywordLocation: "#/required", instanceLocation: "#/editor" }]
    return false
  }
  if (!Number.isInteger(data.schemaVersion)) {
    validate.errors = [{ keywordLocation: "#/properties/schemaVersion/type", instanceLocation: "#/schemaVersion" }]
    return false
  }
  if (!(data.schemaVersion === 1)) {
    validate.errors = [{ keywordLocation: "#/properties/schemaVersion/const", instanceLocation: "#/schemaVersion" }]
    return false
  }
  if (!(typeof data.disclaimer === "object" && data.disclaimer && !Array.isArray(data.disclaimer))) {
    validate.errors = [{ keywordLocation: "#/properties/disclaimer/type", instanceLocation: "#/disclaimer" }]
    return false
  }
  if (!("text" in data.disclaimer && hasOwn(data.disclaimer, "text"))) {
    validate.errors = [{ keywordLocation: "#/properties/disclaimer/required", instanceLocation: "#/disclaimer/text" }]
    return false
  }
  if ("enabled" in data.disclaimer && hasOwn(data.disclaimer, "enabled")) {
    if (!(typeof data.disclaimer.enabled === "boolean")) {
      validate.errors = [{ keywordLocation: "#/properties/disclaimer/properties/enabled/type", instanceLocation: "#/disclaimer/enabled" }]
      return false
    }
  }
  if (!(typeof data.disclaimer.text === "string")) {
    validate.errors = [{ keywordLocation: "#/properties/disclaimer/properties/text/type", instanceLocation: "#/disclaimer/text" }]
    return false
  }
  if ("pdf" in data.disclaimer && hasOwn(data.disclaimer, "pdf")) {
    if (!(typeof data.disclaimer.pdf === "object" && data.disclaimer.pdf && !Array.isArray(data.disclaimer.pdf))) {
      validate.errors = [{ keywordLocation: "#/properties/disclaimer/properties/pdf/type", instanceLocation: "#/disclaimer/pdf" }]
      return false
    }
    if ("position" in data.disclaimer.pdf && hasOwn(data.disclaimer.pdf, "position")) {
      if (!(typeof data.disclaimer.pdf.position === "string")) {
        validate.errors = [{ keywordLocation: "#/properties/disclaimer/properties/pdf/properties/position/type", instanceLocation: "#/disclaimer/pdf/position" }]
        return false
      }
      if (!(data.disclaimer.pdf.position === "top" || data.disclaimer.pdf.position === "bottom")) {
        validate.errors = [{ keywordLocation: "#/properties/disclaimer/properties/pdf/properties/position/enum", instanceLocation: "#/disclaimer/pdf/position" }]
        return false
      }
    }
    if ("fontSize" in data.disclaimer.pdf && hasOwn(data.disclaimer.pdf, "fontSize")) {
      if (!(typeof data.disclaimer.pdf.fontSize === "string")) {
        validate.errors = [{ keywordLocation: "#/properties/disclaimer/properties/pdf/properties/fontSize/type", instanceLocation: "#/disclaimer/pdf/fontSize" }]
        return false
      }
      if (!pattern0.test(data.disclaimer.pdf.fontSize)) {
        validate.errors = [{ keywordLocation: "#/properties/disclaimer/properties/pdf/properties/fontSize/pattern", instanceLocation: "#/disclaimer/pdf/fontSize" }]
        return false
      }
    }
    if ("color" in data.disclaimer.pdf && hasOwn(data.disclaimer.pdf, "color")) {
      if (!(typeof data.disclaimer.pdf.color === "string")) {
        validate.errors = [{ keywordLocation: "#/properties/disclaimer/properties/pdf/properties/color/type", instanceLocation: "#/disclaimer/pdf/color" }]
        return false
      }
      if (!pattern1.test(data.disclaimer.pdf.color)) {
        validate.errors = [{ keywordLocation: "#/properties/disclaimer/properties/pdf/properties/color/pattern", instanceLocation: "#/disclaimer/pdf/color" }]
        return false
      }
    }
    if ("bgColor" in data.disclaimer.pdf && hasOwn(data.disclaimer.pdf, "bgColor")) {
      if (!(typeof data.disclaimer.pdf.bgColor === "string")) {
        validate.errors = [{ keywordLocation: "#/properties/disclaimer/properties/pdf/properties/bgColor/type", instanceLocation: "#/disclaimer/pdf/bgColor" }]
        return false
      }
    }
    if ("opacity" in data.disclaimer.pdf && hasOwn(data.disclaimer.pdf, "opacity")) {
      if (!(typeof data.disclaimer.pdf.opacity === "number")) {
        validate.errors = [{ keywordLocation: "#/properties/disclaimer/properties/pdf/properties/opacity/type", instanceLocation: "#/disclaimer/pdf/opacity" }]
        return false
      }
      if (!(0 <= data.disclaimer.pdf.opacity)) {
        validate.errors = [{ keywordLocation: "#/properties/disclaimer/properties/pdf/properties/opacity/minimum", instanceLocation: "#/disclaimer/pdf/opacity" }]
        return false
      }
      if (!(1 >= data.disclaimer.pdf.opacity)) {
        validate.errors = [{ keywordLocation: "#/properties/disclaimer/properties/pdf/properties/opacity/maximum", instanceLocation: "#/disclaimer/pdf/opacity" }]
        return false
      }
    }
    if ("padding" in data.disclaimer.pdf && hasOwn(data.disclaimer.pdf, "padding")) {
      if (!(typeof data.disclaimer.pdf.padding === "string")) {
        validate.errors = [{ keywordLocation: "#/properties/disclaimer/properties/pdf/properties/padding/type", instanceLocation: "#/disclaimer/pdf/padding" }]
        return false
      }
    }
    if ("width" in data.disclaimer.pdf && hasOwn(data.disclaimer.pdf, "width")) {
      if (!(typeof data.disclaimer.pdf.width === "string")) {
        validate.errors = [{ keywordLocation: "#/properties/disclaimer/properties/pdf/properties/width/type", instanceLocation: "#/disclaimer/pdf/width" }]
        return false
      }
    }
  }
  if (!(typeof data.editor === "object" && data.editor && !Array.isArray(data.editor))) {
    validate.errors = [{ keywordLocation: "#/properties/editor/type", instanceLocation: "#/editor" }]
    return false
  }
  if ("text" in data.editor && hasOwn(data.editor, "text")) {
    if (!(typeof data.editor.text === "object" && data.editor.text && !Array.isArray(data.editor.text))) {
      validate.errors = [{ keywordLocation: "#/properties/editor/properties/text/type", instanceLocation: "#/editor/text" }]
      return false
    }
    if ("enabled" in data.editor.text && hasOwn(data.editor.text, "enabled")) {
      if (!(typeof data.editor.text.enabled === "boolean")) {
        validate.errors = [{ keywordLocation: "#/properties/editor/properties/text/properties/enabled/type", instanceLocation: "#/editor/text/enabled" }]
        return false
      }
    }
    if ("defaultFont" in data.editor.text && hasOwn(data.editor.text, "defaultFont")) {
      if (!(typeof data.editor.text.defaultFont === "string")) {
        validate.errors = [{ keywordLocation: "#/properties/editor/properties/text/properties/defaultFont/type", instanceLocation: "#/editor/text/defaultFont" }]
        return false
      }
    }
    if ("defaultSize" in data.editor.text && hasOwn(data.editor.text, "defaultSize")) {
      if (!(typeof data.editor.text.defaultSize === "string")) {
        validate.errors = [{ keywordLocation: "#/properties/editor/properties/text/properties/defaultSize/type", instanceLocation: "#/editor/text/defaultSize" }]
        return false
      }
    }
    if ("defaultColor" in data.editor.text && hasOwn(data.editor.text, "defaultColor")) {
      if (!(typeof data.editor.text.defaultColor === "string")) {
        validate.errors = [{ keywordLocation: "#/properties/editor/properties/text/properties/defaultColor/type", instanceLocation: "#/editor/text/defaultColor" }]
        return false
      }
    }
    if ("fonts" in data.editor.text && hasOwn(data.editor.text, "fonts")) {
      if (!Array.isArray(data.editor.text.fonts)) {
        validate.errors = [{ keywordLocation: "#/properties/editor/properties/text/properties/fonts/type", instanceLocation: "#/editor/text/fonts" }]
        return false
      }
      if (data.editor.text.fonts.length < 1) {
        validate.errors = [{ keywordLocation: "#/properties/editor/properties/text/properties/fonts/minItems", instanceLocation: "#/editor/text/fonts" }]
        return false
      }
      for (let i = 0; i < data.editor.text.fonts.length; i++) {
        if (i in data.editor.text.fonts && hasOwn(data.editor.text.fonts, i)) {
          if (!(data.editor.text.fonts[i] === "helvetica" || data.editor.text.fonts[i] === "times" || data.editor.text.fonts[i] === "courier")) {
            validate.errors = [{ keywordLocation: "#/properties/editor/properties/text/properties/fonts/items/enum", instanceLocation: "#/editor/text/fonts/"+i }]
            return false
          }
        }
      }
    }
    if ("sizes" in data.editor.text && hasOwn(data.editor.text, "sizes")) {
      if (!Array.isArray(data.editor.text.sizes)) {
        validate.errors = [{ keywordLocation: "#/properties/editor/properties/text/properties/sizes/type", instanceLocation: "#/editor/text/sizes" }]
        return false
      }
      if (data.editor.text.sizes.length < 1) {
        validate.errors = [{ keywordLocation: "#/properties/editor/properties/text/properties/sizes/minItems", instanceLocation: "#/editor/text/sizes" }]
        return false
      }
      for (let j = 0; j < data.editor.text.sizes.length; j++) {
        if (j in data.editor.text.sizes && hasOwn(data.editor.text.sizes, j)) {
          const sub0 = (() => {
            if (!(Number.isInteger(data.editor.text.sizes[j]))) return false
            if (!(1 <= data.editor.text.sizes[j])) return false
            if (!(99 >= data.editor.text.sizes[j])) return false
            return true
          })()
          if (!sub0) {
            const sub1 = (() => {
              if (!(typeof data.editor.text.sizes[j] === "string")) return false
              if (!(pattern2.test(data.editor.text.sizes[j]))) return false
              return true
            })()
            if (!sub1) {
              validate.errors = [{ keywordLocation: "#/properties/editor/properties/text/properties/sizes/items/anyOf", instanceLocation: "#/editor/text/sizes/"+j }]
              return false
            }
          }
        }
      }
    }
  }
  if ("annotations" in data.editor && hasOwn(data.editor, "annotations")) {
    if (!(typeof data.editor.annotations === "object" && data.editor.annotations && !Array.isArray(data.editor.annotations))) {
      validate.errors = [{ keywordLocation: "#/properties/editor/properties/annotations/type", instanceLocation: "#/editor/annotations" }]
      return false
    }
    if ("highlight" in data.editor.annotations && hasOwn(data.editor.annotations, "highlight")) {
      if (!(typeof data.editor.annotations.highlight === "object" && data.editor.annotations.highlight && !Array.isArray(data.editor.annotations.highlight))) {
        validate.errors = [{ keywordLocation: "#/properties/editor/properties/annotations/properties/highlight/type", instanceLocation: "#/editor/annotations/highlight" }]
        return false
      }
      if ("enabled" in data.editor.annotations.highlight && hasOwn(data.editor.annotations.highlight, "enabled")) {
        if (!(typeof data.editor.annotations.highlight.enabled === "boolean")) {
          validate.errors = [{ keywordLocation: "#/properties/editor/properties/annotations/properties/highlight/properties/enabled/type", instanceLocation: "#/editor/annotations/highlight/enabled" }]
          return false
        }
      }
      if ("defaultColor" in data.editor.annotations.highlight && hasOwn(data.editor.annotations.highlight, "defaultColor")) {
        if (!(typeof data.editor.annotations.highlight.defaultColor === "string")) {
          validate.errors = [{ keywordLocation: "#/properties/editor/properties/annotations/properties/highlight/properties/defaultColor/type", instanceLocation: "#/editor/annotations/highlight/defaultColor" }]
          return false
        }
        if (!pattern1.test(data.editor.annotations.highlight.defaultColor)) {
          validate.errors = [{ keywordLocation: "#/properties/editor/properties/annotations/properties/highlight/properties/defaultColor/pattern", instanceLocation: "#/editor/annotations/highlight/defaultColor" }]
          return false
        }
      }
      if ("opacity" in data.editor.annotations.highlight && hasOwn(data.editor.annotations.highlight, "opacity")) {
        if (!(typeof data.editor.annotations.highlight.opacity === "number")) {
          validate.errors = [{ keywordLocation: "#/properties/editor/properties/annotations/properties/highlight/properties/opacity/type", instanceLocation: "#/editor/annotations/highlight/opacity" }]
          return false
        }
        if (!(0 <= data.editor.annotations.highlight.opacity)) {
          validate.errors = [{ keywordLocation: "#/properties/editor/properties/annotations/properties/highlight/properties/opacity/minimum", instanceLocation: "#/editor/annotations/highlight/opacity" }]
          return false
        }
        if (!(1 >= data.editor.annotations.highlight.opacity)) {
          validate.errors = [{ keywordLocation: "#/properties/editor/properties/annotations/properties/highlight/properties/opacity/maximum", instanceLocation: "#/editor/annotations/highlight/opacity" }]
          return false
        }
      }
    }
    if ("underline" in data.editor.annotations && hasOwn(data.editor.annotations, "underline")) {
      if (!(typeof data.editor.annotations.underline === "object" && data.editor.annotations.underline && !Array.isArray(data.editor.annotations.underline))) {
        validate.errors = [{ keywordLocation: "#/properties/editor/properties/annotations/properties/underline/type", instanceLocation: "#/editor/annotations/underline" }]
        return false
      }
      if ("enabled" in data.editor.annotations.underline && hasOwn(data.editor.annotations.underline, "enabled")) {
        if (!(typeof data.editor.annotations.underline.enabled === "boolean")) {
          validate.errors = [{ keywordLocation: "#/properties/editor/properties/annotations/properties/underline/properties/enabled/type", instanceLocation: "#/editor/annotations/underline/enabled" }]
          return false
        }
      }
      if ("defaultColor" in data.editor.annotations.underline && hasOwn(data.editor.annotations.underline, "defaultColor")) {
        if (!(typeof data.editor.annotations.underline.defaultColor === "string")) {
          validate.errors = [{ keywordLocation: "#/properties/editor/properties/annotations/properties/underline/properties/defaultColor/type", instanceLocation: "#/editor/annotations/underline/defaultColor" }]
          return false
        }
        if (!pattern1.test(data.editor.annotations.underline.defaultColor)) {
          validate.errors = [{ keywordLocation: "#/properties/editor/properties/annotations/properties/underline/properties/defaultColor/pattern", instanceLocation: "#/editor/annotations/underline/defaultColor" }]
          return false
        }
      }
    }
    if ("shape" in data.editor.annotations && hasOwn(data.editor.annotations, "shape")) {
      if (!(typeof data.editor.annotations.shape === "object" && data.editor.annotations.shape && !Array.isArray(data.editor.annotations.shape))) {
        validate.errors = [{ keywordLocation: "#/properties/editor/properties/annotations/properties/shape/type", instanceLocation: "#/editor/annotations/shape" }]
        return false
      }
      if ("enabled" in data.editor.annotations.shape && hasOwn(data.editor.annotations.shape, "enabled")) {
        if (!(typeof data.editor.annotations.shape.enabled === "boolean")) {
          validate.errors = [{ keywordLocation: "#/properties/editor/properties/annotations/properties/shape/properties/enabled/type", instanceLocation: "#/editor/annotations/shape/enabled" }]
          return false
        }
      }
      if ("defaultColor" in data.editor.annotations.shape && hasOwn(data.editor.annotations.shape, "defaultColor")) {
        if (!(typeof data.editor.annotations.shape.defaultColor === "string")) {
          validate.errors = [{ keywordLocation: "#/properties/editor/properties/annotations/properties/shape/properties/defaultColor/type", instanceLocation: "#/editor/annotations/shape/defaultColor" }]
          return false
        }
        if (!pattern1.test(data.editor.annotations.shape.defaultColor)) {
          validate.errors = [{ keywordLocation: "#/properties/editor/properties/annotations/properties/shape/properties/defaultColor/pattern", instanceLocation: "#/editor/annotations/shape/defaultColor" }]
          return false
        }
      }
      if ("types" in data.editor.annotations.shape && hasOwn(data.editor.annotations.shape, "types")) {
        if (!Array.isArray(data.editor.annotations.shape.types)) {
          validate.errors = [{ keywordLocation: "#/properties/editor/properties/annotations/properties/shape/properties/types/type", instanceLocation: "#/editor/annotations/shape/types" }]
          return false
        }
        if (data.editor.annotations.shape.types.length < 1) {
          validate.errors = [{ keywordLocation: "#/properties/editor/properties/annotations/properties/shape/properties/types/minItems", instanceLocation: "#/editor/annotations/shape/types" }]
          return false
        }
        for (let k = 0; k < data.editor.annotations.shape.types.length; k++) {
          if (k in data.editor.annotations.shape.types && hasOwn(data.editor.annotations.shape.types, k)) {
            if (!(data.editor.annotations.shape.types[k] === "rect" || data.editor.annotations.shape.types[k] === "circle" || data.editor.annotations.shape.types[k] === "arrow")) {
              validate.errors = [{ keywordLocation: "#/properties/editor/properties/annotations/properties/shape/properties/types/items/enum", instanceLocation: "#/editor/annotations/shape/types/"+k }]
              return false
            }
          }
        }
      }
    }
  }
  if ("page" in data.editor && hasOwn(data.editor, "page")) {
    if (!(typeof data.editor.page === "object" && data.editor.page && !Array.isArray(data.editor.page))) {
      validate.errors = [{ keywordLocation: "#/properties/editor/properties/page/type", instanceLocation: "#/editor/page" }]
      return false
    }
    if ("navigation" in data.editor.page && hasOwn(data.editor.page, "navigation")) {
      if (!(typeof data.editor.page.navigation === "boolean")) {
        validate.errors = [{ keywordLocation: "#/properties/editor/properties/page/properties/navigation/type", instanceLocation: "#/editor/page/navigation" }]
        return false
      }
    }
    if ("zoom" in data.editor.page && hasOwn(data.editor.page, "zoom")) {
      if (!(typeof data.editor.page.zoom === "boolean")) {
        validate.errors = [{ keywordLocation: "#/properties/editor/properties/page/properties/zoom/type", instanceLocation: "#/editor/page/zoom" }]
        return false
      }
    }
    if ("rotation" in data.editor.page && hasOwn(data.editor.page, "rotation")) {
      if (!(typeof data.editor.page.rotation === "boolean")) {
        validate.errors = [{ keywordLocation: "#/properties/editor/properties/page/properties/rotation/type", instanceLocation: "#/editor/page/rotation" }]
        return false
      }
    }
    if ("defaultZoom" in data.editor.page && hasOwn(data.editor.page, "defaultZoom")) {
      if (!(data.editor.page.defaultZoom === "fit-width" || data.editor.page.defaultZoom === "0.5" || data.editor.page.defaultZoom === "0.75" || data.editor.page.defaultZoom === "1" || data.editor.page.defaultZoom === "1.25" || data.editor.page.defaultZoom === "1.5" || data.editor.page.defaultZoom === "2" || data.editor.page.defaultZoom === 0.5 || data.editor.page.defaultZoom === 0.75 || data.editor.page.defaultZoom === 1 || data.editor.page.defaultZoom === 1.25 || data.editor.page.defaultZoom === 1.5 || data.editor.page.defaultZoom === 2)) {
        validate.errors = [{ keywordLocation: "#/properties/editor/properties/page/properties/defaultZoom/enum", instanceLocation: "#/editor/page/defaultZoom" }]
        return false
      }
    }
  }
  for (const key0 of Object.keys(data)) {
    if (key0 !== "schemaVersion" && key0 !== "disclaimer" && key0 !== "editor") {
      validate.errors = [{ keywordLocation: "#/additionalProperties", instanceLocation: "#/"+pointerPart(key0) }]
      return false
    }
  }
  return true
};
return ref0})();;
