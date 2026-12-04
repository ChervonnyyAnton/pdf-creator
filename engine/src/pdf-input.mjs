export function validatePdfSize(length) {
    if (!length || length > 50 * 1024 ** 2) {
        throw new Error('The input PDF must be between 1 byte and 50 MiB.');
    }
}
