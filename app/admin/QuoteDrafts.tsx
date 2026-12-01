'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { parseQuoteTemplate, previewQuoteTemplate, type QuoteTemplate } from '../lib/quote-template';
import type { RectangleQuote } from '../lib/rectangle-quote';
import styles from './admin.module.css';

type Draft = { id: string; created_at: string; template: QuoteTemplate };
type Values = Record<string, string>;

const fields = [
  ['name', 'Template name'], ['grade', 'Material grade'], ['thicknessMm', 'Thickness (whole mm)'],
  ['currency', 'Currency (3 letters)'], ['region', 'Delivery region'], ['validityHours', 'Quote validity (hours)'],
  ['stockWidthMm', 'Stock width (mm)'], ['stockLengthMm', 'Stock length (mm)'],
  ['edgeMarginMm', 'Edge margin (mm)'], ['kerfMm', 'Cut kerf (mm)'], ['maxQuantity', 'Maximum pieces'],
  ['maxCutLengthMm', 'Maximum total cut length (mm)'], ['sheetPriceMinor', 'Price per sheet (minor units)'],
  ['cutPriceMinorPerMetre', 'Cutting price per metre (minor units)'], ['setupPriceMinor', 'Setup charge (minor units)'],
  ['deliveryPriceMinor', 'Delivery charge (minor units)'], ['minimumSubtotalMinor', 'Minimum work subtotal (minor units)'],
  ['taxBps', 'Tax (basis points)'],
] as const;
const rateFields = new Set(['stockWidthMm', 'stockLengthMm', 'edgeMarginMm', 'kerfMm', 'maxQuantity', 'maxCutLengthMm', 'sheetPriceMinor', 'cutPriceMinorPerMetre', 'setupPriceMinor', 'deliveryPriceMinor', 'minimumSubtotalMinor', 'taxBps']);
const moneyFields = new Set(['sheetPriceMinor', 'cutPriceMinorPerMetre', 'setupPriceMinor', 'deliveryPriceMinor', 'minimumSubtotalMinor']);
const textFields = new Set(['name', 'grade', 'currency', 'region']);

function buildTemplate(values: Values): QuoteTemplate {
  const rate: Record<string, string | number | boolean> = {};
  const result: Record<string, unknown> = { material: values.material, terms: values.terms };
  for (const [key, label] of fields) {
    const raw = values[key]?.trim() ?? '';
    if (!raw) throw new Error(`${label} is required. Enter 0 explicitly when applicable.`);
    const value = textFields.has(key) || moneyFields.has(key) ? raw : Number(raw);
    if (rateFields.has(key)) rate[key] = value;
    else result[key] = value;
  }
  if (values.allowRotation !== 'yes' && values.allowRotation !== 'no') throw new Error('Choose whether rotation is allowed.');
  rate.allowRotation = values.allowRotation === 'yes';
  return parseQuoteTemplate({ ...result, rate });
}

function formValues(template: QuoteTemplate): Values {
  const result: Values = {
    material: template.material, terms: template.terms,
    allowRotation: template.rate.allowRotation ? 'yes' : 'no',
  };
  for (const [key] of fields) {
    const source: Record<string, unknown> = rateFields.has(key) ? { ...template.rate } : { ...template };
    result[key] = String(source[key]);
  }
  return result;
}

export default function QuoteDrafts({ token }: { token: string }) {
  const [values, setValues] = useState<Values>({});
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [preview, setPreview] = useState<RectangleQuote | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const response = await fetch('/api/admin/quote-drafts', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
    const body: unknown = await response.json();
    if (!response.ok) {
      throw new Error(typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string' ? body.error : 'Could not load quotation drafts.');
    }
    if (typeof body !== 'object' || body === null || !('drafts' in body) || !Array.isArray(body.drafts)) throw new Error('Invalid draft response.');
    setDrafts(body.drafts as Draft[]);
  }, [token]);

  useEffect(() => {
    void load().catch((loadError: unknown) => setError(loadError instanceof Error ? loadError.message : 'Could not load drafts.'));
  }, [load]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const template = buildTemplate(values);
      const response = await fetch('/api/admin/quote-drafts', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(template),
      });
      const result: unknown = await response.json();
      if (!response.ok) throw new Error(typeof result === 'object' && result !== null && 'error' in result && typeof result.error === 'string' ? result.error : 'Could not save draft.');
      await load();
      setNotice('Draft saved. It is not approved or available to customers.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save draft.');
    } finally { setBusy(false); }
  }

  function calculate() {
    setError('');
    setPreview(null);
    try {
      const template = buildTemplate(values);
      if (!values.previewWidth?.trim() || !values.previewLength?.trim() || !values.previewQuantity?.trim()) throw new Error('Enter preview dimensions and quantity.');
      setPreview(previewQuoteTemplate(template, { widthMm: Number(values.previewWidth), lengthMm: Number(values.previewLength), quantity: Number(values.previewQuantity) }));
    } catch (previewError) { setError(previewError instanceof Error ? previewError.message : 'Could not calculate preview.'); }
  }

  function update(key: string, value: string) {
    setValues((current) => ({ ...current, [key]: value }));
    setPreview(null);
  }

  return <section className={styles.quoteDrafts}>
    <h2>Quotation rule drafts</h2>
    <p>Prepare and review rectangular cutting rates. Drafts cannot be published, reserve stock or issue binding quotes yet.</p>
    {error && <p className={styles.error} role="alert">{error}</p>}
    {notice && <p className={styles.notice} role="status">{notice}</p>}
    <form className={styles.quoteForm} onSubmit={save}>
      <label>Material<select required value={values.material ?? ''} onChange={(event) => update('material', event.target.value)}><option value="">Choose material</option><option value="steel">Steel</option><option value="wood">Wood</option><option value="granite">Granite</option></select></label>
      {fields.map(([key, label]) => <label key={key}>{label}<input required type={textFields.has(key) ? 'text' : 'number'} min={textFields.has(key) ? undefined : '0'} step={textFields.has(key) ? undefined : '1'} value={values[key] ?? ''} onChange={(event) => update(key, event.target.value)} /></label>)}
      <label>Allow piece rotation<select required value={values.allowRotation ?? ''} onChange={(event) => update('allowRotation', event.target.value)}><option value="">Choose</option><option value="yes">Yes</option><option value="no">No</option></select></label>
      <label className={styles.wide}>Binding quote terms<textarea required maxLength={4000} value={values.terms ?? ''} onChange={(event) => update('terms', event.target.value)} /></label>
      <div className={styles.wide}><button className={styles.button} disabled={busy}>Save new draft version</button></div>
      <label>Preview piece width (mm)<input type="number" min="1" step="1" value={values.previewWidth ?? ''} onChange={(event) => update('previewWidth', event.target.value)} /></label>
      <label>Preview piece length (mm)<input type="number" min="1" step="1" value={values.previewLength ?? ''} onChange={(event) => update('previewLength', event.target.value)} /></label>
      <label>Preview quantity<input type="number" min="1" step="1" value={values.previewQuantity ?? ''} onChange={(event) => update('previewQuantity', event.target.value)} /></label>
      <div className={styles.wide}><button type="button" className={styles.button} onClick={calculate}>Calculate preview</button></div>
      {preview && <p className={styles.wide} role="status">Preview only: {preview.sheets} sheets, {preview.cutLengthMm} mm of cutting, subtotal {preview.subtotalMinor}, tax {preview.taxMinor}, total {preview.totalMinor} minor units ({values.currency?.toUpperCase()}).</p>}
    </form>
    <h3>Saved draft versions</h3>
    {!drafts.length && <p>No drafts found.</p>}
    {drafts.map((draft) => <div className={styles.draft} key={draft.id}><span>{draft.template.name} · {draft.template.material} · {new Date(draft.created_at).toLocaleString()} · Draft</span><button type="button" className={styles.button} onClick={() => { setValues(formValues(draft.template)); setPreview(null); setNotice('Draft loaded. Save changes as a new version.'); }}>Review or copy</button></div>)}
  </section>;
}
