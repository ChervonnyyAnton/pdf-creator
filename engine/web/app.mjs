import { createTemplateCatalog, defaultDocumentValues, editPdf, exportTemplate, generatePdf, inspectPdf } from '../src/index.mjs';
import { openPdfPreview } from './pdf-viewer.mjs';
import { normalizedConfig } from '../src/edit-config.mjs';
import { validatePdfSize } from '../src/pdf-input.mjs';
import { exactDecimalNumber, parseConfigInput } from '../src/config-input.mjs';
import { calcTotals } from '../src/templates.mjs';
import { supportedCurrencies } from '../src/templates-locale.mjs';

const $ = id => document.getElementById(id);
const select = $('template-select');
const createForm = $('create-form');
const preview = $('preview');
const viewer = $('viewer');
const canvas = $('page-canvas');
const canvasWrap = $('canvas-wrap');
const zoom = $('zoom');
const refresh = $('refresh');
const download = $('download');
const previewStatus = $('preview-status');
const sourceInput = $('source-file');
const editTool = $('edit-tool');
const placementHelp = $('placement-help');
const color = $('edit-color');
const fillShape = $('fill-shape');
const fillColor = $('fill-color');

function node(tag, properties = {}, children = []) {
  const element = document.createElement(tag);
  Object.assign(element, properties);
  element.append(...children);
  return element;
}

function status(element, message = '', state = '') {
  element.textContent = message;
  element.dataset.state = state;
  element.hidden = !message;
}

function messageFor(error) {
  if (error?.name === 'PasswordException') return 'This PDF is password protected. Choose an unlocked copy.';
  return error?.message || 'Something went wrong. Please try again.';
}

const catalog = createTemplateCatalog();
const drafts = new Map();
const create = { revision: 0, output: null, page: 1, zoom: '1' };
const edit = { source: null, revision: 0, output: null, page: 1, zoom: '1', config: undefined, settings: normalizedConfig() };
let selected = 'starter';
let templateRequest = 0;
let mode = 'create';
let previewRevision = 0;
let previewTask = null;
let pdf = null;
let renderTask = null;
let canvasReady = false;
let renderRevision = 0;
let documentCount = 0;
let busy = false;
let sourceUpload = null;
let settingsUpload = null;
let armed = false;
let drag = null;
let lastViewerWidth = 0;

function templateEntry() {
  const entry = catalog.get(selected);
  let values = drafts.get(selected);
  if (!values) {
    const defaults = defaultDocumentValues(entry.template);
    values = {
      fields: Object.assign(Object.create(null), defaults.fields),
      toggles: Object.assign(Object.create(null), defaults.toggles),
      rows: defaults.rows ?? [],
      customFields: Object.assign(Object.create(null), defaults.customFields),
      deliveryNote: { enabled: false, number: '', date: '', address: '', remark: '' },
    };
    drafts.set(selected, values);
  }
  return { ...entry, values };
}

function viewState() { return mode === 'edit' ? edit : create; }

function updateSelect() {
  select.replaceChildren(...catalog.list().map(({ id, label }) => node('option', { value: id, textContent: label })));
  select.value = selected;
  $('remove-template').hidden = selected === 'starter';
}

function chooseTemplate(id) {
  selected = id;
  create.revision++;
  create.output = null;
  create.page = 1;
  updateSelect();
  renderForm();
  if (mode === 'create') {
    ++actionRequest;
    setBusy(false);
    status(previewStatus);
    void showView(null);
  }
}

export const accountCatalog = {
  container: $('account'),
  getTemplate: () => catalog.get(selected).template,
  loadTemplate: template => {
    ++templateRequest;
    const imported = catalog.add(template);
    chooseTemplate(imported.id);
    status($('template-status'), `Loaded ${imported.label}.`);
  },
};

$('template-file').addEventListener('change', async event => {
  const [file] = event.currentTarget.files;
  event.currentTarget.value = '';
  if (!file) return;
  const request = ++templateRequest;
  status($('template-status'), `Reading ${file.name}…`);
  try {
    const format = /\.json$/i.test(file.name) ? 'json' : /\.ya?ml$/i.test(file.name) ? 'yaml' : undefined;
    const imported = catalog.add(await file.text(), format);
    if (request === templateRequest) {
      chooseTemplate(imported.id);
      const message = imported.label === imported.template.name ? `Loaded ${imported.label}.` :
        `A template already uses that name. Loaded a separate copy as ${imported.label}.`;
      status($('template-status'), message);
    } else updateSelect();
  } catch (error) {
    if (request === templateRequest) status($('template-status'), messageFor(error), 'error');
  }
});
select.addEventListener('change', () => {
  ++templateRequest;
  chooseTemplate(select.value);
  status($('template-status'));
});
$('remove-template').addEventListener('click', () => {
  const { id, label } = catalog.get(selected);
  if (!catalog.remove(id)) return;
  ++templateRequest;
  drafts.delete(id);
  chooseTemplate('starter');
  status($('template-status'), `Removed ${label} from this session.`);
  select.focus();
});

function fieldControl(field, key, initial, changed) {
  const id = `field-${key}`;
  const label = node('label', { htmlFor: id, textContent: field.label });
  const marker = node('span', { className: 'required-mark', textContent: '*' });
  marker.setAttribute('aria-hidden', 'true');
  const caption = field.required ? node('div', { className: 'field-label' }, [label, marker]) : label;
  let control;
  if (field.type === 'select') {
    control = node('select', { id });
    if (!field.options.some(option => String(option.value) === '')) control.append(node('option', { value: '', textContent: 'Choose…' }));
    for (const option of field.options) control.append(node('option', { value: String(option.value), textContent: option.label }));
  } else if (field.type === 'textarea') {
    control = node('textarea', { id, rows: 2 });
  } else {
    control = node('input', { id, type: field.type === 'phone' ? 'tel' : field.type });
  }
  control.dataset.fieldLabel = field.label;
  control.required = Boolean(field.required);
  if (field.placeholder !== undefined) control.placeholder = field.placeholder;
  if (field.type === 'number') {
    control.step = field.step ?? 'any';
    if (field.min !== undefined) control.min = field.min;
    if (field.max !== undefined) control.max = field.max;
  }
  control.value = initial == null ? '' : String(initial);
  const onInput = () => {
    control.removeAttribute('aria-invalid');
    delete control.dataset.inputError;
    if (control.validity.badInput) control.dataset.inputError = 'true';
    changed(control.value);
    invalidate(create);
  };
  control.addEventListener(control.tagName === 'SELECT' ? 'change' : 'input', onInput);
  return node('div', { className: field.type === 'textarea' ? 'field-wide' : '' }, [caption, control]);
}

function card(title, children, extra) {
  const heading = node('h2', { textContent: title });
  const section = node('section', { className: 'card', ariaLabel: title }, [
    node('div', { className: 'card-heading' }, extra ? [heading, extra] : [heading]), ...children,
  ]);
  return section;
}

function addButton(label, action) {
  const button = node('button', { type: 'button', textContent: label, className: 'secondary' });
  button.addEventListener('click', action);
  return button;
}

function repeaterRows(container, rows, rowName, controls, add) {
  const groups = rows.map((row, index) => {
    const remove = addButton('Remove', () => {
      rows.splice(index, 1);
      invalidate(create);
      rerender();
      (container.children[index]?.querySelector('button') ?? container.lastElementChild?.querySelector('button') ?? add).focus();
    });
    remove.classList.add('row-remove');
    remove.setAttribute('aria-label', `Remove ${rowName.toLowerCase()} ${index + 1}`);
    return node('fieldset', { className: 'group-row' }, [
      node('legend', { textContent: `${rowName} ${index + 1}` }),
      node('div', { className: 'fields' }, controls(row, index)), remove,
    ]);
  });
  container.replaceChildren(...groups);
  container.hidden = rows.length === 0;
  if (add.dataset.limit) add.disabled = rows.length >= Number(add.dataset.limit);
  function rerender() { repeaterRows(container, rows, rowName, controls, add); }
}

function repeater({ title, rowName, addLabel, rows, controls, newRow, limit, custom }) {
  const container = node('div', { className: 'repeater' });
  const showRows = () => repeaterRows(container, rows, rowName, controls, add);
  const add = addButton(addLabel, () => {
    rows.push(newRow());
    invalidate(create);
    showRows();
    container.lastElementChild.querySelector('input, textarea, select').focus();
  });
  if (limit) add.dataset.limit = limit;
  showRows();
  if (!custom) {
    container.classList.add('table-rows');
    return card(title, [container], add);
  }
  return node('div', { className: 'custom-area' }, [
    node('div', { className: 'card-heading' }, [node('h3', { textContent: title }), add]), container,
  ]);
}

function newTableRow(table) {
  const probe = { ...templateEntry().template, table: { ...table, rows: [{}] } };
  return defaultDocumentValues(probe).rows?.[0] ?? Object.create(null);
}

function renderForm() {
  const { template, values } = templateEntry();
  const sections = template.sections ?? [{ id: 'documentFields', label: 'Document fields', fields: template.fields ?? [] }];
  const settings = [];
  for (const [sectionIndex, section] of sections.entries()) {
    const fields = section.fields.map((field, index) => fieldControl(field,
      `doc-${sectionIndex}-${index}`, values.fields[field.id], value => { values.fields[field.id] = value; }));
    const children = fields.length ? [node('div', { className: 'fields' }, fields)] : [];
    const custom = template.customFields;
    if (custom?.enabled && (!custom.sectionIds || custom.sectionIds.includes(section.id))) {
      const rows = values.customFields[section.id] ??= [];
      children.push(repeater({ title: 'Custom fields', addLabel: 'Add field', rowName: 'Custom field', rows, custom: true,
        limit: custom.maxFields ?? 10, newRow: () => ({ name: '', value: '' }),
        controls: (row, index) => [
          fieldControl({ label: custom.nameLabel ?? 'Name', type: 'text' }, `custom-${sectionIndex}-${index}-name`, row.name, value => { row.name = value; }),
          fieldControl({ label: custom.valueLabel ?? 'Value', type: 'text' }, `custom-${sectionIndex}-${index}-value`, row.value, value => { row.value = value; }),
        ],
      }));
    }
    if (children.length) settings.push(card(section.label, children));
  }
  if (template.table) {
    const table = template.table;
    settings.push(repeater({ title: table.label ?? 'Table', addLabel: 'Add row', rowName: 'Row', rows: values.rows,
      newRow: () => newTableRow(table),
      controls: (row, index) => table.columns.map((column, columnIndex) => fieldControl(column,
        `row-${index}-${columnIndex}`, row[column.id], value => { row[column.id] = value; })),
    }));
  }
  if (template.table?.invoice) {
    if (values.currency === undefined) {
      values.currency = template.table.currency === null ? '' : (template.table.currency ?? 'EUR');
    }
    const currencyControl = fieldControl({
      label: 'Currency',
      type: 'select',
      options: [{ value: '', label: 'No currency' }, ...supportedCurrencies().map(code => ({ value: code, label: code }))]
    }, 'invoice-currency', values.currency, value => { values.currency = value; });
    const totals = values.totals ??= { auto: true, subtotal: '', tax: '', total: '' };
    const autoCheck = node('input', { type: 'checkbox', id: 'totals-auto', checked: totals.auto !== false });
    const fieldsBox = node('div', { id: 'manual-totals-fields', className: 'fields', hidden: autoCheck.checked }, [
      fieldControl({ label: 'Subtotal', type: 'number', step: '0.01', placeholder: 'Auto' }, 'manual-subtotal', totals.subtotal, value => { totals.subtotal = value; }),
      fieldControl({ label: 'VAT', type: 'number', step: '0.01', placeholder: 'Auto' }, 'manual-tax', totals.tax, value => { totals.tax = value; }),
      fieldControl({ label: 'Grand total', type: 'number', step: '0.01', placeholder: 'Auto' }, 'manual-total', totals.total, value => { totals.total = value; }),
    ]);
    autoCheck.addEventListener('change', () => {
      totals.auto = autoCheck.checked;
      fieldsBox.hidden = totals.auto;
      if (!totals.auto) {
        const computed = calcTotals(values.rows.map(row => ({
          ...row,
          qty: row.qty === '' ? null : exactDecimalNumber(String(row.qty)),
          price: row.price === '' ? null : exactDecimalNumber(String(row.price)),
          quantityDecimal: String(row.qty ?? ''),
          priceDecimal: String(row.price ?? ''),
        })));
        const taxSum = computed.taxes.reduce((sum, [, amount]) => sum + amount, 0);
        const defaults = computed.invalidRow < 0 ? [computed.subtotal.toFixed(2), taxSum.toFixed(2), computed.total.toFixed(2)] : ['', '', ''];
        for (const [index, [key, fieldId]] of [['subtotal', 'field-manual-subtotal'], ['tax', 'field-manual-tax'], ['total', 'field-manual-total']].entries()) {
          totals[key] = defaults[index];
          fieldsBox.querySelector(`#${fieldId}`).value = defaults[index];
        }
      }
      invalidate(create);
    });
    settings.push(card('Invoice totals', [
      currencyControl,
      node('label', { className: 'check field-wide' }, [autoCheck, node('span', { textContent: 'Calculate totals automatically' })]),
      fieldsBox,
    ]));
  }
  const toggles = Object.entries(template.toggles ?? {}).map(([id, option]) => {
    const input = node('input', { type: 'checkbox', checked: Boolean(values.toggles[id]) });
    input.addEventListener('change', () => { values.toggles[id] = input.checked; invalidate(create); });
    return node('label', { className: 'check' }, [input, node('span', { textContent: option.label })]);
  });
  if (toggles.length) settings.push(card('Document options', toggles));
  const delivery = values.deliveryNote ??= { enabled: false, number: '', date: '', address: '', remark: '' };
  const deliveryCheck = node('input', { type: 'checkbox', id: 'delivery-note-enabled', checked: Boolean(delivery.enabled) });
  deliveryCheck.addEventListener('change', () => { delivery.enabled = deliveryCheck.checked; invalidate(create); });
  settings.push(card('Delivery note (Lieferschein)', [
    node('label', { className: 'check field-wide' }, [deliveryCheck, node('span', { textContent: 'Add Lieferschein page' })]),
    node('div', { className: 'fields' }, [
      fieldControl({ label: 'Delivery note number', type: 'text', placeholder: 'Auto: LS-number' }, 'delivery-note-number', delivery.number, value => { delivery.number = value; }),
      fieldControl({ label: 'Delivery date', type: 'date' }, 'delivery-note-date', delivery.date, value => { delivery.date = value; }),
      fieldControl({ label: 'Delivery address (if different)', type: 'textarea', placeholder: 'Leave blank to use recipient address' }, 'delivery-note-address', delivery.address, value => { delivery.address = value; }),
      fieldControl({ label: 'Delivery remarks', type: 'textarea', placeholder: 'e.g. Teillieferung' }, 'delivery-note-remark', delivery.remark, value => { delivery.remark = value; }),
    ]),
  ]));
  createForm.replaceChildren(...settings);
}

function invalidate(state) {
  state.revision++;
  if (state !== viewState()) return;
  if (state.output && !state.output.original) status(previewStatus, 'Update the preview to see your changes.');
  updateActions();
}

function workPending() { return busy || (mode === 'edit' && (sourceUpload !== null || settingsUpload !== null)); }

function updateActions() {
  const editing = mode === 'edit';
  const pending = workPending();
  viewer.setAttribute('aria-busy', String(pending));
  refresh.disabled = pending || (editing && !edit.source);
  $('editor-config-file').disabled = editing && pending;
  $('reset-editor-config').disabled = editing && pending;
  $('disclaimer').disabled = editing && pending;
  $('signature-consent').disabled = editing && pending;
  download.disabled = pending || (editing && !edit.source);
  $('undo').disabled = pending || !edit.source?.operations.length;
  $('place').disabled = pending || !canvasReady || !editTool.value;
  $('rotate').disabled = pending || !canvasReady || edit.settings.editor.page.rotation === false;
  $('coordinate-form').querySelector('button').disabled = pending || !canvasReady || !editTool.value;
  pageControls();
  $('canvas-wrap').classList.toggle('placing', armed);
}

function setBusy(next) {
  busy = next;
  updateActions();
}

function pageControls() {
  $('page-controls').hidden = !documentCount;
  const navigationDisabled = mode === 'edit' && edit.settings.editor.page.navigation === false;
  const pending = workPending();
  $('previous').disabled = pending || navigationDisabled || viewState().page <= 1;
  $('next').disabled = pending || navigationDisabled || viewState().page >= documentCount;
  zoom.disabled = pending || (mode === 'edit' && edit.settings.editor.page.zoom === false);
  $('page-count').textContent = documentCount ? `Page ${viewState().page} of ${documentCount}` : '';
}

function disposeTask(task) {
  if (task) void task.destroy().catch(() => {});
}

function resetCanvas() {
  renderTask?.cancel();
  canvasReady = false;
  canvasWrap.hidden = true;
  $('preview-empty').hidden = false;
  documentCount = 0;
  pageControls();
}

async function showView(output) {
  if (output && pdf && output === shownOutput) return true;
  const request = ++previewRevision;
  ++renderRevision;
  resetCanvas();
  const previousTask = previewTask;
  previewTask = null;
  pdf = null;
  shownOutput = null;
  disposeTask(previousTask);
  updateActions();
  if (!output) return true;
  let task;
  try {
    task = openPdfPreview(output.bytes);
    previewTask = task;
    const document = await task.promise;
    if (request !== previewRevision) return false;
    pdf = document;
    shownOutput = output;
    documentCount = pdf.numPages;
    viewState().page = Math.min(viewState().page, documentCount);
    pageControls();
    const rendered = await renderPage();
    updateActions();
    return request === previewRevision && (rendered || canvasReady || Boolean(renderTask));
  } catch (error) {
    if (request !== previewRevision) return false;
    pdf = null;
    shownOutput = null;
    previewTask = null;
    disposeTask(task);
    resetCanvas();
    status(previewStatus, messageFor(error), 'error');
    updateActions();
    return false;
  }
}

let shownOutput = null;

async function renderPage() {
  if (!pdf) return false;
  const document = pdf;
  const request = ++renderRevision;
  canvasReady = false;
  updateActions();
  const previousRender = renderTask;
  previousRender?.cancel();
  if (previousRender) await previousRender.promise.catch(() => {});
  const pageNumber = viewState().page;
  try {
    const page = await document.getPage(pageNumber);
    if (request !== renderRevision) return false;
    lastViewerWidth = viewer.clientWidth;
    const nativeSize = page.getViewport({ scale: 1 });
    const style = getComputedStyle(viewer);
    const width = Math.max(100, viewer.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - 2);
    const scale = width / nativeSize.width * Number(viewState().zoom);
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const viewport = page.getViewport({ scale });
    const resolution = Math.min(ratio, Math.sqrt(32000000 / (viewport.width * viewport.height)), 8192 / Math.max(viewport.width, viewport.height));
    canvas.width = Math.max(1, Math.floor(viewport.width * resolution));
    canvas.height = Math.max(1, Math.floor(viewport.height * resolution));
    canvas.style.width = `${viewport.width}px`;
    canvas.style.height = `${viewport.height}px`;
    const task = page.render({ canvas, viewport, transform: [resolution, 0, 0, resolution, 0, 0], background: '#ffffff' });
    renderTask = task;
    await task.promise;
    if (request !== renderRevision) return false;
    canvas.setAttribute('aria-label', `PDF preview, page ${pageNumber} of ${documentCount}`);
    $('preview-empty').hidden = true;
    canvasWrap.hidden = false;
    canvasReady = true;
    return true;
  } catch (error) {
    if (request !== renderRevision || error?.name === 'RenderingCancelledException') return false;
    status(previewStatus, messageFor(error), 'error');
    return false;
  } finally {
    if (request === renderRevision) {
      renderTask = null;
      updateActions();
    }
  }
}

function save(output, type = 'application/pdf') {
  const url = URL.createObjectURL(new Blob([output.bytes], { type }));
  const link = node('a', { href: url, download: output.filename });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function validateVisibleInputs() {
  const badInput = createForm.querySelector('[data-input-error]');
  if (badInput) throw new Error(`Check field: ${badInput.dataset.fieldLabel}`);
}

function markFieldError(message) {
  const exact = message.match(/^Check field: (.+)$/);
  const row = message.match(/row (\d+)/i);
  if (!exact && !row) return;
  const selector = exact ? '[data-field-label]' : '.table-rows .group-row';
  const matches = [...createForm.querySelectorAll(selector)];
  const control = exact ? matches.find(input => input.dataset.fieldLabel === exact[1]) :
    matches[Number(row[1]) - 1]?.querySelector('input, textarea, select');
  control?.setAttribute('aria-invalid', 'true');
}

let actionRequest = 0;

async function perform({ downloadFile = false, operations, silent = false, scrollOnReady = false } = {}) {
  if (workPending()) return;
  const request = ++actionRequest;
  const state = viewState();
  const currentMode = mode;
  const ready = state.output?.revision === state.revision && !state.output.original && !operations;
  const source = state.source;
  if (currentMode === 'edit' && !source) return;
  const operationList = operations ?? source?.operations;
  const revision = state.revision;
  setBusy(true);
  status(previewStatus, ready ? '' : 'Preparing PDF…');
  try {
    let output = ready ? state.output : null;
    if (!output && currentMode === 'create') {
      validateVisibleInputs();
      const { template, values } = templateEntry();
      const { fields, toggles, customFields, rows, deliveryNote, totals, currency } = values;
      const deliveryValues = deliveryNote?.enabled ? {
        deliveryNote: { number: deliveryNote.number, date: deliveryNote.date, address: deliveryNote.address, remark: deliveryNote.remark }
      } : {};
      const manualTotals = template.table?.invoice && totals && !totals.auto ? {
        totals: {
          subtotal: String(totals.subtotal ?? '').trim() || null,
          tax: String(totals.tax ?? '').trim() || null,
          total: String(totals.total ?? '').trim() || null,
        }
      } : {};
      const selectedCurrency = template.table?.invoice && currency !== undefined ? { currency } : {};
      output = await generatePdf({ template, values: { fields, toggles, customFields, ...(template.table ? { rows } : {}), ...deliveryValues, ...manualTotals, ...selectedCurrency } });
    } else if (!output) {
      const result = await editPdf({ input: source.bytes, operations: operationList,
        config: edit.config, disclaimer: $('disclaimer').value, allowRemoveSignatures: $('signature-consent').checked });
      output = { bytes: result.bytes, filename: source.outputName, signaturesRemoved: result.signaturesRemoved };
    }
    if (request !== actionRequest || revision !== state.revision) return;
    const previousOutput = state.output;
    if (!await showView(output)) {
      if (request === actionRequest && currentMode === 'edit' && previousOutput && previousOutput !== output) void showView(previousOutput);
      return;
    }
    if (request !== actionRequest || revision !== state.revision) return;
    if (operations) {
      source.operations = operations;
      state.revision++;
      updateEditSummary();
    }
    output.revision = state.revision;
    state.output = output;
    status(previewStatus, output.signaturesRemoved ? 'Preview ready. This version has no digital signatures.' : '');
    if (downloadFile) save(output);
    if (scrollOnReady) goToPreview({ focus: false });
  } catch (error) {
    if (request !== actionRequest || revision !== state.revision) return;
    const message = messageFor(error);
    status(previewStatus, message, 'error');
    if (currentMode === 'create' && !silent) markFieldError(message);
    if (operations) status(placementHelp, message, 'error');
  } finally {
    if (request === actionRequest) setBusy(false);
  }
}

function clearPlacement() {
  armed = false;
  drag = null;
  $('placement-box').hidden = true;
  $('place').setAttribute('aria-pressed', 'false');
  if (previewStatus.dataset.placement === 'true') status(previewStatus);
  delete previewStatus.dataset.placement;
  status(placementHelp);
  updateActions();
}

function openMode(next) {
  const changed = next !== mode;
  if (changed) {
    ++actionRequest;
    clearPlacement();
  }
  mode = next;
  const editing = mode === 'edit';
  for (const name of ['create', 'edit']) {
    const active = name === next;
    $(name).hidden = !active;
    $(`${name}-intro`).hidden = !active;
    const tab = $(`${name}-tab`);
    if (active) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  }
  $('preview-caption').textContent = editing ? 'Place edits on the page and review the result.' : 'Review the PDF before downloading it.';
  $('empty-copy').textContent = editing ? 'Choose a PDF to see its pages.' : 'Select Update preview to see your document.';
  zoom.value = viewState().zoom;
  if (changed) {
    if (editing && sourceUpload) edit.page = sourceUpload.previousPage;
    setBusy(false);
    status(previewStatus);
    void showView(viewState().output);
  }
  updateActions();
}

function goToPreview({ focus = true } = {}) {
  if (!matchMedia('(max-width: 760px)').matches) return;
  if (focus) preview.focus({ preventScroll: true });
  preview.scrollIntoView({ block: 'start' });
}

function currentRoute() { return location.hash === '#edit' ? 'edit' : 'create'; }
for (const tab of document.querySelectorAll('.top a[href="#create"], .top a[href="#edit"]')) {
  tab.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button) return;
    event.preventDefault();
    const path = tab.getAttribute('href');
    if (location.hash !== path) history.pushState(null, '', path);
    openMode(currentRoute());
  });
}
window.addEventListener('hashchange', () => {
  if (location.hash === '#edit' || location.hash === '#create' || !location.hash) openMode(currentRoute());
});
refresh.addEventListener('click', () => { clearPlacement(); void perform({ scrollOnReady: true }); });
download.addEventListener('click', () => { clearPlacement(); void perform({ downloadFile: true, scrollOnReady: true }); });
$('jump-preview').addEventListener('click', () => goToPreview());
createForm.addEventListener('submit', event => { event.preventDefault(); goToPreview(); void perform({ scrollOnReady: true }); });

function changePage(delta) {
  clearPlacement();
  viewState().page += delta;
  pageControls();
  viewer.scrollTo(0, 0);
  void renderPage();
}
$('previous').addEventListener('click', () => changePage(-1));
$('next').addEventListener('click', () => changePage(1));
zoom.addEventListener('change', () => {
  clearPlacement();
  viewState().zoom = zoom.value;
  viewer.scrollTo(0, 0);
  void renderPage();
});
let resizeFrame;
new ResizeObserver(() => {
  if (resizeFrame !== undefined || !pdf || lastViewerWidth === viewer.clientWidth) return;
  // Rendering changes the observed layout, so defer it until the next frame.
  resizeFrame = requestAnimationFrame(() => {
    resizeFrame = undefined;
    if (pdf && lastViewerWidth !== viewer.clientWidth) void renderPage();
  });
}).observe(viewer);

function updateEditSummary() {
  const count = edit.source?.operations.length ?? 0;
  $('edit-summary').textContent = count ? `${count} staged ${count === 1 ? 'change' : 'changes'}` : 'No staged changes';
  updateActions();
}

sourceInput.addEventListener('change', async event => {
  const [file] = event.currentTarget.files;
  event.currentTarget.value = '';
  if (!file) return;
  const pending = sourceUpload;
  let finish;
  const settled = new Promise(resolve => { finish = resolve; });
  const upload = { previousPage: pending?.previousPage ?? edit.page, settled, finish };
  sourceUpload = upload;
  pending?.finish();
  ++actionRequest;
  const notice = $('source-status');
  clearPlacement();
  setBusy(false);
  status(notice, `Opening ${file.name}…`);
  const previous = edit.output;
  if (pending && mode === 'edit') {
    edit.page = upload.previousPage;
    void showView(previous);
  }
  try {
    validatePdfSize(file.size);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const info = await inspectPdf(bytes);
    if (sourceUpload !== upload) return;
    const name = file.name.replace(/\.pdf$/i, '') || 'document';
    const output = { bytes, filename: file.name, original: true };
    while (mode === 'edit') {
      const currentAction = actionRequest;
      edit.page = 1;
      status(previewStatus);
      const shown = await showView(output);
      if (sourceUpload !== upload) return;
      if (currentAction !== actionRequest) continue;
      if (shown) break;
      throw new Error('This PDF could not be displayed. Choose another PDF.');
    }
    if (sourceUpload !== upload) return;
    edit.source = { bytes, info, operations: [], outputName: `${name}-edited.pdf` };
    edit.output = output;
    edit.page = 1;
    edit.revision++;
    $('source-name').textContent = `${file.name} · ${info.pages} ${info.pages === 1 ? 'page' : 'pages'}`;
    $('signature-consent').checked = false;
    $('signature-warning').hidden = !info.signed;
    $('editing-controls').hidden = false;
    $('edit-text').value = '';
    $('disclaimer').value = 'default';
    updateEditSummary();
    status(notice);
  } catch (error) {
    if (sourceUpload !== upload) return;
    if (mode === 'edit') {
      edit.page = upload.previousPage;
      await showView(previous);
    }
    if (sourceUpload === upload) status(notice, messageFor(error), 'error');
  } finally {
    if (sourceUpload === upload) {
      sourceUpload = null;
      updateActions();
    }
    upload.finish();
  }
});

let colorByTool = {};
const canFill = type => type === 'rectangle' || type === 'ellipse';
const updateFillControl = () => { fillColor.disabled = !canFill(editTool.value) || !fillShape.checked; };
color.addEventListener('input', () => { colorByTool[editTool.value] = color.value; });
fillShape.addEventListener('change', updateFillControl);
function updateToolFields() {
  clearPlacement();
  const text = editTool.value === 'text';
  $('text-options').hidden = !text;
  $('shape-options').hidden = !canFill(editTool.value);
  updateFillControl();
  $('end-coordinates').hidden = text;
  $('position-end-x').disabled = text;
  $('position-end-y').disabled = text;
  color.value = colorByTool[editTool.value] ?? '#000000';
  $('edit-color').disabled = !editTool.value;
  status($('no-mark-tools'), editTool.value ? '' : 'The current settings disable all text and markup tools.');
  updateActions();
}
editTool.addEventListener('change', updateToolFields);

function canEdit() {
  if (workPending() || !edit.source || !canvasReady) return false;
  if (edit.source.info.signed && !$('signature-consent').checked) {
    status(placementHelp, 'Allow signature removal in Output options before placing edits.', 'error');
    return false;
  }
  if (edit.output?.revision !== edit.revision && !edit.output?.original) {
    status(placementHelp, 'Update the preview before placing another edit.', 'error');
    return false;
  }
  if (edit.source.operations.length && edit.output?.original) {
    status(placementHelp, 'Update the preview to restore the staged changes before adding another edit.', 'error');
    return false;
  }
  return true;
}

function draftOperation() {
  const type = editTool.value;
  const base = { type, page: edit.page, color: color.value };
  if (type !== 'text') return canFill(type) && fillShape.checked ? { ...base, fillColor: fillColor.value } : base;
  const text = $('edit-text').value;
  const size = Number($('edit-size').value);
  if (!text.trim()) throw new Error('Enter the text you want to add.');
  if (!Number.isInteger(size) || size < 1 || size > 99) throw new Error('Use a whole font size between 1 and 99 points.');
  return { ...base, text, size, font: $('edit-font').value };
}

function checkDraft() {
  if (!canEdit()) return null;
  try { return draftOperation(); }
  catch (error) {
    status(placementHelp, messageFor(error), 'error');
    return null;
  }
}

$('place').addEventListener('click', () => {
  if (armed) { clearPlacement(); return; }
  const draft = checkDraft();
  if (!draft) return;
  armed = true;
  $('place').setAttribute('aria-pressed', 'true');
  const instruction = (draft.type === 'text' ? 'Click or tap the page to place your text.' : 'Drag across the page to place your mark.') +
    ' To use the keyboard, open Enter position by percentage.';
  status(placementHelp, `${instruction} Press Escape or select Place on page again to cancel.`);
  status(previewStatus, instruction);
  previewStatus.dataset.placement = 'true';
  updateActions();
  goToPreview({ focus: false });
});

function position(event) {
  const rect = canvas.getBoundingClientRect();
  const clamp = amount => Math.max(0, Math.min(1, amount));
  return [clamp((event.clientX - rect.left) / rect.width), clamp((event.clientY - rect.top) / rect.height)];
}

function placedOperation(draft, from, to) {
  if (draft.type !== 'text' && Math.hypot((from[0] - to[0]) * canvas.clientWidth, (from[1] - to[1]) * canvas.clientHeight) < 3) {
    const message = 'Choose two different positions for the mark.';
    status(placementHelp, message, 'error');
    status(previewStatus, message, 'error');
    return;
  }
  const operation = draft.type === 'text' ? { ...draft, at: from } : { ...draft, from, to };
  clearPlacement();
  void perform({ operations: [...edit.source.operations, operation] });
}

canvas.addEventListener('pointerdown', event => {
  if (!armed || workPending() || drag || event.button !== 0 || !event.isPrimary) return;
  const draft = checkDraft();
  if (!draft) return;
  event.preventDefault();
  drag = { id: event.pointerId, from: position(event), draft };
  try { canvas.setPointerCapture(event.pointerId); } catch { clearPlacement(); }
});
canvas.addEventListener('pointermove', event => {
  if (drag?.id !== event.pointerId || drag.draft.type === 'text') return;
  const [x, y] = position(event);
  const [startX, startY] = drag.from;
  const box = $('placement-box');
  box.hidden = false;
  box.style.left = `${Math.min(x, startX) * 100}%`;
  box.style.top = `${Math.min(y, startY) * 100}%`;
  box.style.width = `${Math.abs(x - startX) * 100}%`;
  box.style.height = `${Math.abs(y - startY) * 100}%`;
});
canvas.addEventListener('pointerup', event => {
  if (drag?.id !== event.pointerId) return;
  const { from, draft } = drag;
  drag = null;
  $('placement-box').hidden = true;
  placedOperation(draft, from, position(event));
});
canvas.addEventListener('pointercancel', clearPlacement);
canvas.addEventListener('lostpointercapture', event => {
  if (drag?.id === event.pointerId) clearPlacement();
});
window.addEventListener('keydown', event => { if (event.key === 'Escape' && armed) clearPlacement(); });

$('coordinate-form').addEventListener('submit', event => {
  event.preventDefault();
  const draft = checkDraft();
  if (!draft) return;
  const point = (x, y) => [$(x).valueAsNumber / 100, $(y).valueAsNumber / 100];
  const from = point('position-x', 'position-y');
  const to = draft.type === 'text' ? from : point('position-end-x', 'position-end-y');
  placedOperation(draft, from, to);
});
$('rotate').addEventListener('click', () => {
  clearPlacement();
  if (!canEdit()) return;
  void perform({ operations: [...edit.source.operations, { type: 'rotate', page: edit.page, degrees: 90 }] });
});
$('undo').addEventListener('click', () => {
  clearPlacement();
  if (!edit.source?.operations.length) return;
  void perform({ operations: edit.source.operations.slice(0, -1) });
});
$('disclaimer').addEventListener('change', () => {
  clearPlacement();
  invalidate(edit);
  if (mode === 'edit') void perform();
});
$('signature-consent').addEventListener('change', () => {
  clearPlacement();
  const source = edit.source;
  if (!$('signature-consent').checked && source && edit.output?.signaturesRemoved) {
    invalidate(edit);
    edit.output = { bytes: source.bytes, filename: source.outputName, original: true };
    status(previewStatus, 'Showing the original signed PDF. Allow signature removal to preview staged changes.');
    if (mode === 'edit') void showView(edit.output);
  }
});

function updateEditorSettings() {
  const { text, annotations, page } = edit.settings.editor;
  const shapes = { rectangle: 'rect', ellipse: 'circle', arrow: 'arrow' };
  const options = [['text', 'Text'], ['highlight', 'Highlight'], ['underline', 'Underline'],
    ['rectangle', 'Rectangle'], ['ellipse', 'Ellipse'], ['arrow', 'Arrow']];
  const previousTool = editTool.value;
  editTool.replaceChildren(...options.filter(([type]) => {
    if (type === 'text') return text.enabled !== false;
    if (type in shapes) return annotations.shape.enabled !== false && annotations.shape.types.includes(shapes[type]);
    return annotations[type].enabled !== false;
  }).map(([value, name]) => node('option', { value, textContent: name })));
  if ([...editTool.options].some(option => option.value === previousTool)) editTool.value = previousTool;
  editTool.disabled = !editTool.options.length;
  $('coordinate-form').closest('details').hidden = !editTool.value;
  const preferred = (options, value) => options.includes(value) ? value : options[0];
  const fontNames = { helvetica: 'Sans serif', times: 'Serif', courier: 'Monospace' };
  const font = $('edit-font');
  const size = $('edit-size');
  const sizes = [...new Set(text.sizes.map(value => Number.parseInt(value, 10)))];
  font.replaceChildren(...[...new Set(text.fonts)].map(value => node('option', { value, textContent: fontNames[value] })));
  font.value = preferred(text.fonts, text.defaultFont);
  size.replaceChildren(...sizes.map(value => node('option', { value, textContent: String(value) })));
  size.value = preferred(sizes, Number.parseInt(text.defaultSize, 10));
  colorByTool = { text: /^#[\da-f]{6}$/i.test(text.defaultColor) ? text.defaultColor : '#000000',
    highlight: annotations.highlight.defaultColor, underline: annotations.underline.defaultColor,
    ...Object.fromEntries(Object.keys(shapes).map(key => [key, annotations.shape.defaultColor])) };
  edit.zoom = page.defaultZoom === 'fit-width' ? '1' : String(page.defaultZoom);
  if (mode === 'edit') zoom.value = edit.zoom;
  if (page.navigation === false) edit.page = 1;
  updateToolFields();
}

async function loadEditorSettings(file) {
  const notice = $('editor-config-status');
  const request = {};
  settingsUpload = request;
  clearPlacement();
  status(notice, file ? `Reading ${file.name}…` : '');
  try {
    let config;
    if (file) {
      const text = await file.text();
      if (settingsUpload !== request) return;
      config = parseConfigInput(text, /\.json$/i.test(file.name) ? 'json' : 'yaml');
      if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error('Editor settings must be an object.');
    }
    const settings = normalizedConfig(config);
    while (settingsUpload === request) {
      if (sourceUpload) {
        await sourceUpload.settled;
        continue;
      }
      const source = edit.source;
      try {
        if (source?.operations.length) {
          await editPdf({ input: source.bytes, operations: source.operations, config, disclaimer: 'off',
            allowRemoveSignatures: $('signature-consent').checked });
        }
      } catch (error) {
        if (sourceUpload || source !== edit.source) continue;
        throw error;
      }
      if (sourceUpload || source !== edit.source) continue;
      break;
    }
    if (settingsUpload !== request) return;
    edit.config = config;
    edit.settings = settings;
    updateEditorSettings();
    $('editor-config-name').textContent = config ? `Using ${file.name}.` : 'Using default settings.';
    $('reset-editor-config').hidden = !config;
    status(notice, 'Settings applied.');
    invalidate(edit);
    if (mode === 'edit' && pdf) void renderPage();
  } catch (error) {
    if (settingsUpload === request) status(notice, messageFor(error), 'error');
  } finally {
    if (settingsUpload === request) {
      settingsUpload = null;
      updateActions();
    }
  }
}

$('editor-config-file').addEventListener('change', event => {
  const [file] = event.currentTarget.files;
  event.currentTarget.value = '';
  if (file) void loadEditorSettings(file);
});
$('reset-editor-config').addEventListener('click', () => { void loadEditorSettings(); });

for (const format of ['yaml', 'json']) {
  $(`export-${format}`).addEventListener('click', () => {
    const { template } = templateEntry();
    const filename = template.name.trim().replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'template';
    save({ bytes: exportTemplate(template, format), filename: `${filename}.${format}` }, `application/${format}`);
  });
}

updateSelect();
renderForm();
updateEditorSettings();
openMode(currentRoute());
if (mode === 'create') void perform({ silent: true });
