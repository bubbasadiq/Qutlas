'use client';

import { useEffect, useMemo, useState } from 'react';
import { apiUrl, businessEmail, makeReference } from '../../lib/email-form';
import { flushOutbox, sendOrder } from '../../lib/order-outbox';
import { paystackPublicKey, whatsappLink, whatsappNumber } from '../../lib/site-config';
import {
  formatDay, formatNaira, kindNames, lineErrors, quoteOrder, sections, sheetGauges,
  type CutLine, type LengthLine, type OrderOptions, type SectionKind, type SheetLine, type StockKind,
} from '../../lib/steel';
import { steelRates } from '../../lib/steel-rates';
import { canOrder as orderIsPlaceable, costCheck, orderText as describeOrder, partPrices, type Customer } from '../../lib/steel-order';

type PaystackTransaction = { reference: string };
type PaystackCallbacks = { onSuccess: (transaction: PaystackTransaction) => void; onCancel: () => void; onError: (error: { message?: string }) => void };
type PaystackPopup = { newTransaction: (options: Record<string, unknown>) => void; resumeTransaction: (accessCode: string, callbacks: PaystackCallbacks) => void };
declare global {
  interface Window { PaystackPop?: new () => PaystackPopup }
}

const kinds: StockKind[] = ['sheet', 'angle', 'flat', 'tube', 'pipe'];

const firstSection = (kind: SectionKind) => sections.find((section) => section.kind === kind)!.id;

const newSheet = (): SheetLine => ({ type: 'sheet', thickness: 2, shape: 'rectangle', width: 500, length: 1000, holes: 0, holeDiameter: 10, bends: 0, quantity: 1 });
const newLength = (kind: SectionKind): LengthLine => ({ type: 'length', sectionId: firstSection(kind), length: 1000, ends: 'square', holes: 0, quantity: 1 });

const toNumber = (value: string) => (value.trim() === '' ? NaN : Number(value));

function loadPaystack() {
  return new Promise<void>((resolve, reject) => {
    if (window.PaystackPop) return resolve();
    const script = document.createElement('script');
    script.src = 'https://js.paystack.co/v2/inline.js';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Paystack did not load. Check your connection and try again.'));
    document.body.appendChild(script);
  });
}

type Stage = { kind: 'idle' } | { kind: 'paying' } | { kind: 'sending' } | { kind: 'done'; reference: string; paid: boolean; summary: string; emailFailed?: boolean; confirming?: boolean } | { kind: 'error'; message: string };
type ServerOrder = { reference: string; summary: string; paying: boolean; accessCode?: string; error?: string };

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Asks the order server whether Paystack has the full amount for this order.
async function confirmPayment(reference: string) {
  for (const delay of [0, 2500, 5000]) {
    await wait(delay);
    const response = await fetch(`${apiUrl}/api/steel/orders/${encodeURIComponent(reference)}/payment`).catch(() => null);
    const result = (await response?.json().catch(() => null)) as { paid?: boolean } | null;
    if (result?.paid) return true;
  }
  return false;
}

const SAVED = 'qutlas-steel-cut-list';

export default function SteelPricer() {
  const [kind, setKind] = useState<StockKind>('sheet');
  const [draft, setDraft] = useState<CutLine>(newSheet());
  const [lines, setLines] = useState<CutLine[]>([]);
  const [options, setOptions] = useState<OrderOptions>({ primer: false, delivery: 'abuja' });
  const [customer, setCustomer] = useState<Customer>({ name: '', email: '', phone: '', address: '', notes: '' });
  const [stage, setStage] = useState<Stage>({ kind: 'idle' });
  const [now, setNow] = useState<Date | null>(null);

  // Dates depend on the visitor's clock, so they are only shown once the page is running in the browser.
  // Keep the cut list if the visitor reloads or comes back later, and resend any order email that did not go out.
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    void Promise.resolve().then(() => {
      try {
        const saved = JSON.parse(window.localStorage.getItem(SAVED) || 'null') as { lines?: CutLine[]; options?: OrderOptions } | null;
        if (saved?.lines?.length && saved.lines.every((line) => lineErrors(line).length === 0)) setLines(saved.lines);
        if (saved?.options?.delivery) setOptions(saved.options);
      } catch {
        // ignore a damaged or blocked store
      }
      const asked = new URLSearchParams(window.location.search).get('kind');
      if (asked === 'angle' || asked === 'flat' || asked === 'tube' || asked === 'pipe') {
        setKind(asked);
        setDraft(newLength(asked));
      }
      setRestored(true);
      return flushOutbox();
    });
  }, []);
  useEffect(() => {
    if (!restored) return;
    try {
      window.localStorage.setItem(SAVED, JSON.stringify({ lines, options }));
    } catch {
      // storage blocked: the list just will not survive a reload
    }
  }, [lines, options, restored]);

  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const timer = window.setInterval(tick, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const draftErrors = lineErrors(draft);
  const order = useMemo(() => quoteOrder(lines, options, now ?? new Date()), [lines, options, now]);
  // The price this part would show in the cut list once added.
  const draftPrice = useMemo(() => {
    if (draftErrors.length) return null;
    const prices = partPrices(quoteOrder([...lines, draft], options, now ?? new Date())).prices;
    return prices[prices.length - 1];
  }, [draft, draftErrors.length, lines, options, now]);
  const { partsTotal, prices: shown } = useMemo(() => partPrices(order), [order]);

  const chooseKind = (next: StockKind) => {
    setKind(next);
    setDraft(next === 'sheet' ? newSheet() : newLength(next));
  };
  const update = (patch: Partial<SheetLine> | Partial<LengthLine>) => setDraft((current) => ({ ...current, ...patch } as CutLine));

  const addLine = () => {
    if (draftErrors.length) return;
    setLines((current) => [...current, draft]);
    setDraft(kind === 'sheet' ? { ...newSheet(), thickness: (draft as SheetLine).thickness } : { ...newLength(kind as SectionKind), sectionId: (draft as LengthLine).sectionId });
    setStage({ kind: 'idle' });
  };
  const removeLine = (index: number) => setLines((current) => current.filter((_, position) => position !== index));

  const orderText = (reference: string) => describeOrder(order, options, reference);

  const canOrder = orderIsPlaceable(order, lines.length);
  // With the order server, payment always goes through it; without it, through the public key.
  const takesPayment = Boolean(apiUrl || paystackPublicKey);

  const record = (reference: string, paystackReference: string | null) => {
    const summary = orderText(reference);
    return sendOrder(reference, {
      kind: 'project',
      reference,
      subject: `${paystackReference ? 'Paid' : 'New'} steel order ${reference}, ${formatNaira(order.total)}`,
      replyTo: customer.email,
      fields: {
        Order: reference,
        Payment: paystackReference ? `Paid on Paystack, reference ${paystackReference}. Check the amount in the Paystack dashboard before cutting.` : 'Not paid. Confirm with the customer and send a payment link.',
        Name: customer.name,
        Phone: customer.phone,
        Email: customer.email,
        'Delivery address': options.delivery === 'abuja' ? customer.address : 'Collecting from the workshop',
        Notes: customer.notes,
        'Cut list': summary,
        'Cost check': costCheck(order),
      },
      autoresponse: `Thank you for your order with Qutlas.\n\n${summary}\n\n${paystackReference ? 'Your payment has been received.' : 'We will call you to confirm the order and send a payment link.'} Questions? Reply to this email${whatsappNumber ? ' or message us on WhatsApp' : ''}.`,
    });
  };

  const [showMissing, setShowMissing] = useState(false);
  const missing = [
    !customer.name.trim() && 'your name',
    !/^\S+@\S+\.\S+$/.test(customer.email.trim()) && 'a valid email',
    customer.phone.replace(/\D/g, '').length < 10 && 'a phone number',
    options.delivery === 'abuja' && !customer.address.trim() && 'the delivery address',
  ].filter(Boolean) as string[];

  const pay = async () => {
    if (!canOrder) return;
    if (missing.length) {
      setShowMissing(true);
      return;
    }
    if (apiUrl) return payThroughServer();
    const reference = makeReference('QS');
    const summary = orderText(reference);
    if (!paystackPublicKey) {
      setStage({ kind: 'sending' });
      const sent = await record(reference, null);
      if (sent) {
        setStage({ kind: 'done', reference, paid: false, summary });
        setLines([]);
      } else {
        setStage({ kind: 'error', message: `We could not send your order just now. Please try again${whatsappNumber ? ', or send it on WhatsApp' : `, or email ${businessEmail}`}.` });
      }
      return;
    }
    setStage({ kind: 'paying' });
    try {
      await loadPaystack();
      const popup = new window.PaystackPop!();
      popup.newTransaction({
        key: paystackPublicKey,
        email: customer.email,
        amount: Math.round(order.total * 100),
        currency: 'NGN',
        reference,
        metadata: { order: reference, custom_fields: [{ display_name: 'Order', variable_name: 'order', value: reference }, { display_name: 'Phone', variable_name: 'phone', value: customer.phone }] },
        onSuccess: async (transaction: PaystackTransaction) => {
          setStage({ kind: 'sending' });
          const sent = await record(reference, transaction.reference || reference);
          setStage({ kind: 'done', reference, paid: true, summary, emailFailed: !sent });
          setLines([]);
        },
        onCancel: () => setStage({ kind: 'idle' }),
        onError: (error: { message?: string }) => setStage({ kind: 'error', message: error?.message || 'Payment could not start. Please try again.' }),
      });
    } catch (error) {
      setStage({ kind: 'error', message: error instanceof Error ? error.message : 'Payment could not start. Please try again.' });
    }
  };

  // With the order server, the server prices the order, records it before payment and confirms payment with Paystack.
  // A retry with the same cut list and details reuses the order instead of creating a second one.
  const [placed, setPlaced] = useState<{ key: string; order: ServerOrder } | null>(null);
  const payThroughServer = async () => {
    const payload = JSON.stringify({ lines, options, customer });
    setStage({ kind: 'sending' });
    let current = placed?.key === payload ? placed.order : null;
    if (!current) {
      const response = await fetch(`${apiUrl}/api/steel/orders`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload }).catch(() => null);
      const result = (await response?.json().catch(() => null)) as ServerOrder | null;
      if (!response?.ok || !result?.reference) {
        setStage({ kind: 'error', message: result?.error || `We could not place your order just now. Please try again${whatsappNumber ? ', or send it on WhatsApp' : `, or email ${businessEmail}`}.` });
        return;
      }
      current = result;
      setPlaced({ key: payload, order: result });
    }
    const placedOrder = current;
    if (!placedOrder.paying || !placedOrder.accessCode) {
      setStage({ kind: 'done', reference: placedOrder.reference, paid: false, summary: placedOrder.summary });
      setLines([]);
      setPlaced(null);
      return;
    }
    setStage({ kind: 'paying' });
    try {
      await loadPaystack();
      new window.PaystackPop!().resumeTransaction(placedOrder.accessCode, {
        onSuccess: async () => {
          setStage({ kind: 'sending' });
          const confirmed = await confirmPayment(placedOrder.reference);
          setStage({ kind: 'done', reference: placedOrder.reference, paid: true, summary: placedOrder.summary, confirming: !confirmed });
          setLines([]);
          setPlaced(null);
        },
        onCancel: () => setStage({ kind: 'idle' }),
        onError: (error) => setStage({ kind: 'error', message: error?.message || 'Payment could not start. Please try again.' }),
      });
    } catch (error) {
      setStage({ kind: 'error', message: error instanceof Error ? error.message : 'Payment could not start. Please try again.' });
    }
  };

  const askLink = whatsappLink(lines.length ? `Hello Qutlas, I have a question about this steel order:\n\n${orderText('(not placed yet)')}` : 'Hello Qutlas, I have a question about steel cut to size.');

  if (stage.kind === 'done') {
    return (
      <section className="steel-done" aria-live="polite">
        <h2>{stage.confirming ? 'Thank you. We are confirming your payment.' : stage.paid ? 'Payment received. Your steel is in the queue.' : 'Order sent. We will call you to confirm.'}</h2>
        <p>Your order number is <strong>{stage.reference}</strong>. {stage.confirming ? `Paystack is still clearing it. We email ${customer.email} as soon as it does.` : stage.emailFailed ? 'Paystack will email you a payment receipt.' : stage.paid ? `A receipt is on its way to ${customer.email}.` : `We will confirm it by phone and send a payment link to ${customer.email}.`}</p>
        {stage.emailFailed && <p className="steel-error">Your payment went through, but your connection dropped before the order details reached us. We will try again the next time you open this page. To be safe, {whatsappNumber ? 'send the order to us on WhatsApp now' : `email your order number to ${businessEmail}`}.</p>}
        <div className="steel-done-actions">
          {whatsappNumber && <a className="primary-button" href={whatsappLink(`Hello Qutlas, here is my ${stage.paid ? 'paid ' : ''}order.\n\n${stage.summary}`)} target="_blank" rel="noreferrer">{stage.emailFailed ? 'Send the order on WhatsApp' : 'Follow up on WhatsApp'}</a>}
          <button type="button" className="secondary-button" onClick={() => setStage({ kind: 'idle' })}>Price another order</button>
        </div>
      </section>
    );
  }

  const sheet = draft.type === 'sheet' ? draft : null;
  const length = draft.type === 'length' ? draft : null;

  return (
    <div className="steel-pricer">
      <div className="steel-main">
        <section className="steel-card" aria-labelledby="steel-add">
          <h2 id="steel-add">Add a part</h2>
          <div className="steel-kinds" role="group" aria-label="What do you need">
            {kinds.map((item) => (
              <button key={item} type="button" aria-pressed={kind === item} className={kind === item ? 'is-on' : ''} onClick={() => chooseKind(item)}>{kindNames[item]}</button>
            ))}
          </div>

          {sheet && (
            <div className="steel-fields">
              <label className="steel-field">Thickness
                <select value={sheet.thickness} onChange={(event) => update({ thickness: Number(event.target.value) })}>
                  {sheetGauges.map((gauge) => <option key={gauge.thickness} value={gauge.thickness}>{gauge.label}</option>)}
                </select>
              </label>
              <label className="steel-field">Shape
                <select value={sheet.shape} onChange={(event) => update({ shape: event.target.value as SheetLine['shape'], bends: 0 })}>
                  <option value="rectangle">Rectangle</option>
                  <option value="disc">Disc</option>
                </select>
              </label>
              {sheet.shape === 'rectangle' ? (
                <>
                  <NumberField label="Width" unit="mm" value={sheet.width} onChange={(value) => update({ width: value })} />
                  <NumberField label="Length" unit="mm" value={sheet.length} onChange={(value) => update({ length: value })} />
                </>
              ) : (
                <NumberField label="Diameter" unit="mm" value={sheet.width} onChange={(value) => update({ width: value })} />
              )}
              <NumberField label="Holes in each part" value={sheet.holes} onChange={(value) => update({ holes: value })} />
              {sheet.holes > 0 && <NumberField label="Hole diameter" unit="mm" value={sheet.holeDiameter} onChange={(value) => update({ holeDiameter: value })} />}
              {sheet.shape === 'rectangle' && sheet.thickness <= steelRates.maxBendThickness && <NumberField label="Bends in each part" value={sheet.bends} onChange={(value) => update({ bends: value })} />}
              <NumberField label="Quantity" value={sheet.quantity} onChange={(value) => update({ quantity: value })} />
            </div>
          )}

          {length && (
            <div className="steel-fields">
              <label className="steel-field steel-wide">Size
                <select value={length.sectionId} onChange={(event) => update({ sectionId: event.target.value })}>
                  {sections.filter((section) => section.kind === kind).map((section) => <option key={section.id} value={section.id}>{section.label}</option>)}
                </select>
              </label>
              <NumberField label="Length of each piece" unit="mm" value={length.length} onChange={(value) => update({ length: value })} />
              <NumberField label="Quantity" value={length.quantity} onChange={(value) => update({ quantity: value })} />
              <label className="steel-field">Ends
                <select value={length.ends} onChange={(event) => update({ ends: event.target.value as LengthLine['ends'] })}>
                  <option value="square">Square</option>
                  <option value="mitre-one">One end at 45°</option>
                  <option value="mitre-both">Both ends at 45°</option>
                </select>
              </label>
              <NumberField label="Drilled holes in each piece" value={length.holes} onChange={(value) => update({ holes: value })} />
            </div>
          )}

          <div className="steel-add-row" aria-live="polite">
            {draftErrors.length ? <p className="steel-error">{draftErrors[0]}</p> : draftPrice !== null && (
              <p className="steel-line-price"><strong>{formatNaira(draftPrice)}</strong> for {draft.quantity === 1 ? 'this part' : `these ${draft.quantity} parts`}</p>
            )}
            <button type="button" className="primary-button" onClick={addLine} disabled={draftErrors.length > 0}>Add to cut list</button>
          </div>
        </section>

        <section className="steel-card" aria-labelledby="steel-list">
          <h2 id="steel-list">Your cut list</h2>
          {lines.length === 0 ? <p className="steel-empty">Add parts above. Each one is priced the moment you enter it.</p> : (
            <ul className="steel-lines">
              {order.lines.map((line, index) => (
                <li key={index}>
                  <div>
                    <h3>{line.title}</h3>
                    <p>{line.detail}</p>
                  </div>
                  <div className="steel-line-end">
                    <strong>{formatNaira(shown[index] ?? line.price)}</strong>
                    <button type="button" onClick={() => removeLine(index)} aria-label={`Remove ${line.title}`}>Remove</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <fieldset className="steel-options">
            <legend>Finish</legend>
            <label><input type="radio" name="finish" checked={!options.primer} onChange={() => setOptions({ ...options, primer: false })} /> As supplied</label>
            <label><input type="radio" name="finish" checked={options.primer} onChange={() => setOptions({ ...options, primer: true })} /> Red oxide primer, one extra day</label>
          </fieldset>
          <fieldset className="steel-options">
            <legend>Delivery</legend>
            <label><input type="radio" name="delivery" checked={options.delivery === 'abuja'} onChange={() => setOptions({ ...options, delivery: 'abuja' })} /> Deliver in Abuja (FCT)</label>
            <label><input type="radio" name="delivery" checked={options.delivery === 'collect'} onChange={() => setOptions({ ...options, delivery: 'collect' })} /> Collect from our workshop</label>
          </fieldset>
          <p className="steel-note">Outside Abuja? Build your cut list, then {whatsappNumber ? <a href={askLink} target="_blank" rel="noreferrer">send it on WhatsApp</a> : <a href={`mailto:${businessEmail}`}>email it to us</a>} for a delivery price.</p>
        </section>
      </div>

      <aside className="steel-summary" aria-labelledby="steel-total">
        <h2 id="steel-total">Your price</h2>
        {lines.length === 0 ? <p className="steel-empty">Your total and delivery date appear here.</p> : (
          <>
            <p className="steel-big">{formatNaira(order.total)}</p>
            {now && <p className="steel-date">{options.delivery === 'abuja' ? 'Delivered by' : 'Ready to collect by'} <strong>{formatDay(order.arrivalDate)}</strong></p>}
            <dl>
              <div><dt>Parts</dt><dd>{formatNaira(partsTotal)}</dd></div>
              {options.primer && <div><dt>Primer</dt><dd>{formatNaira(order.primer)}</dd></div>}
              <div><dt>{options.delivery === 'abuja' ? 'Delivery' : 'Collection'}</dt><dd>{order.delivery === null ? 'Ask us' : order.delivery ? formatNaira(order.delivery) : 'Free'}</dd></div>
            </dl>
            <p className="steel-note">VAT included. Offcuts come with your order. If we cannot buy your steel at this price, we refund you in full.</p>
            {order.belowMinimum && <p className="steel-error">The smallest order is {formatNaira(steelRates.minimumOrder)}. Add more parts to continue.</p>}
            {order.delivery === null && <p className="steel-error">This order is over 1 tonne. Send it on WhatsApp or by email and we will price delivery.</p>}
          </>
        )}

        {canOrder && (
          <form className="steel-checkout" onSubmit={(event) => { event.preventDefault(); void pay(); }}>
            <label className="steel-field">Full name<input autoComplete="name" value={customer.name} onChange={(event) => setCustomer({ ...customer, name: event.target.value })} required /></label>
            <label className="steel-field">Email<input type="email" autoComplete="email" value={customer.email} onChange={(event) => setCustomer({ ...customer, email: event.target.value })} required /></label>
            <label className="steel-field">Phone<input type="tel" autoComplete="tel" value={customer.phone} onChange={(event) => setCustomer({ ...customer, phone: event.target.value })} required /></label>
            {options.delivery === 'abuja' && <label className="steel-field">Delivery address in Abuja<textarea rows={2} autoComplete="street-address" value={customer.address} onChange={(event) => setCustomer({ ...customer, address: event.target.value })} required /></label>}
            <label className="steel-field">Notes for the workshop, optional<textarea rows={2} value={customer.notes} onChange={(event) => setCustomer({ ...customer, notes: event.target.value })} /></label>
            <button type="submit" className="primary-button steel-pay" disabled={stage.kind === 'paying' || stage.kind === 'sending'}>
              {stage.kind === 'paying' ? 'Opening payment' : stage.kind === 'sending' ? 'Sending your order' : takesPayment ? `Pay ${formatNaira(order.total)}` : 'Place order'}
            </button>
            <p className="steel-note">{takesPayment ? <>Card, bank transfer or USSD, secured by Paystack. We buy your steel once payment clears. By paying you agree to our <a href="/terms">terms of sale</a>.</> : 'We will call to confirm, then send a payment link. We buy your steel once you pay.'}</p>
            {showMissing && missing.length > 0 && <p className="steel-error" role="alert">Please add {missing.join(', ')}.</p>}
            {stage.kind === 'error' && <p className="steel-error" role="alert">{stage.message}</p>}
          </form>
        )}
        {askLink && <a className="steel-ask" href={askLink} target="_blank" rel="noreferrer">Questions? Ask on WhatsApp</a>}
      </aside>
    </div>
  );
}

function NumberField({ label, unit, value, onChange }: { label: string; unit?: string; value: number; onChange: (value: number) => void }) {
  const [text, setText] = useState(Number.isFinite(value) ? String(value) : '');
  const [shown, setShown] = useState(value);
  // Follow the value when the part is reset from outside, without fighting the visitor's typing.
  if (value !== shown && !(Number.isNaN(value) && Number.isNaN(shown))) {
    setShown(value);
    if (toNumber(text) !== value) setText(Number.isFinite(value) ? String(value) : '');
  }
  return (
    <label className="steel-field">{label}
      <span className="steel-input">
        <input inputMode="decimal" value={text} onChange={(event) => { setText(event.target.value); onChange(toNumber(event.target.value)); }} />
        {unit && <span>{unit}</span>}
      </span>
    </label>
  );
}
