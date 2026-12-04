import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { initializeWorker, resources } from 'pdf-engine:preview';

class EmbeddedResources {
    async fetch({ kind, filename }) {
        const name = kind + '/' + filename;
        const resource = Object.hasOwn(resources, name) ? resources[name] : null;
        if (!resource) throw new Error('Missing built-in PDF preview resource.');
        return Uint8Array.from(atob(resource), character => character.charCodeAt(0));
    }
}

export function openPdfPreview(bytes) {
    initializeWorker(GlobalWorkerOptions);
    return getDocument({
        data: Uint8Array.from(bytes),
        BinaryDataFactory: EmbeddedResources,
        useWorkerFetch: false,
        disableWorkerRendering: true,
        isEvalSupported: false,
        enableXfa: false,
        useSystemFonts: false
    });
}
