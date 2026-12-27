import type { Person } from './person.ts';
import type { Post } from './post.ts';
import type { Room } from './room.ts';

type Limit = { limit: (options: { key: string }) => Promise<{ success: boolean }> };
export type Env = { PERSON: DurableObjectNamespace<Person>; ROOM: DurableObjectNamespace<Room>; POST: DurableObjectNamespace<Post>; CODES_A_DAY?: string; CODE_LIMIT?: Limit; MAKE_LIMIT?: Limit; RESEND_API_KEY?: string; MAIL_URL?: string; FROM_EMAIL?: string; ALLOWED_ORIGINS?: string };

export type Can = 'change' | 'note' | 'look';
export const rank: Record<Can, number> = { look: 0, note: 1, change: 2 };
export type Listed = { room: string; title: string; at: number; can: Can; mine: boolean; link: string | null };

const letters = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // nothing that needs care in a link
export const secret = (length: number) => { let out = ''; while (out.length < length) for (const byte of crypto.getRandomValues(new Uint8Array(length))) if (byte < letters.length * 4 && out.length < length) out += letters[byte % letters.length]; return out; };
export async function hash(text: string) { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map((byte) => byte.toString(16).padStart(2, '0')).join(''); }
export const words = (value: unknown, most: number) => (typeof value === 'string' ? value.replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, most) : '');
export const now = () => Math.floor(Date.now() / 1000);
