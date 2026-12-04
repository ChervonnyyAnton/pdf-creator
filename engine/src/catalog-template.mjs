import { templateSchema, validateTemplate } from './templates.mjs';

export function validateCatalogTemplate(source) {
    const config = validateTemplate(source);
    if (Object.keys(config).some(key => !Object.hasOwn(templateSchema.properties, key))) {
        throw new Error('Save only a template configuration using the documented template keys.');
    }
    return config;
}
