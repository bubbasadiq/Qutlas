// Paid orders whose email has not gone out yet are kept in the browser and resent,
// so a dropped connection after payment never loses an order.
import { sendEmailForm } from './email-form';

type OutboxEntry = { reference: string; payload: Parameters<typeof sendEmailForm>[0] };
const KEY = 'qutlas-order-outbox';

function read(): OutboxEntry[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(KEY) || '[]');
    return Array.isArray(parsed) ? (parsed as OutboxEntry[]) : [];
  } catch {
    return [];
  }
}

function write(entries: OutboxEntry[]) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(entries));
  } catch {
    // Storage can be full or blocked; the order still goes out if the first send works.
  }
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Send now, retrying a few times. On failure the order stays in the outbox for the next visit.
export async function sendOrder(reference: string, payload: OutboxEntry['payload']) {
  write([...read().filter((entry) => entry.reference !== reference), { reference, payload }]);
  for (const delay of [0, 2000, 5000]) {
    await wait(delay);
    try {
      await sendEmailForm(payload);
      write(read().filter((entry) => entry.reference !== reference));
      return true;
    } catch {
      // try again
    }
  }
  return false;
}

export async function flushOutbox() {
  for (const entry of read()) {
    try {
      await sendEmailForm(entry.payload);
      write(read().filter((item) => item.reference !== entry.reference));
    } catch {
      return;
    }
  }
}
