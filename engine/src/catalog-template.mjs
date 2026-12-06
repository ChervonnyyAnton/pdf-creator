import { templateSchema, validateTemplate } from './templates.mjs';

export function validateCatalogTemplate(source) {
    const config = validateTemplate(source);
    if (Object.keys(config).some(key => !Object.hasOwn(templateSchema.properties, key))) {
        throw new Error('Save only a template configuration using the documented template keys.');
    }
    // The database stores at most 256 KiB of jsonb text, which spaces out keys and items compared with JSON.stringify.
    if (new TextEncoder().encode(JSON.stringify(config)).length > 192 * 1024) {
        throw new Error('Saved templates must not exceed 192 KiB.');
    }
    return config;
}
