// The little of Cloudflare's own types this server uses.
declare module 'cloudflare:workers' {
  type Row = Record<string, string | number | ArrayBuffer | null>;
  export type State = {
    id: { toString: () => string };
    storage: {
      sql: { exec: (query: string, ...values: (string | number | ArrayBuffer | null)[]) => { toArray: () => Row[] } };
      transactionSync: <T>(work: () => T) => T;
      getAlarm: () => Promise<number | null>; setAlarm: (at: number) => Promise<void>; deleteAll: () => Promise<void>;
    };
  };
  export class DurableObject<E = unknown> { constructor(ctx: State, env: E); protected ctx: State; protected env: E }
}
