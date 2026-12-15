// Order and request references, for example QS-261215-7KQ2.
export function makeReference(prefix: string, now = new Date()) {
  const date = `${String(now.getFullYear()).slice(2)}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  const random = Array.from(crypto.getRandomValues(new Uint8Array(4)), (byte) => '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ'[byte % 34]).join('');
  return `${prefix}-${date}-${random}`;
}
