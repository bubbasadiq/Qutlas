// Run the order server on any machine with Node 22 or later, for example a Nobus instance:
//   PAYSTACK_SECRET_KEY=... RESEND_API_KEY=... FROM_EMAIL="Qutlas <orders@qutlas.com>" node server/src/node.ts
// Put it behind HTTPS (for example Caddy or nginx) before pointing the site at it.
import { createServer } from 'node:http';
import { handle, type Env } from './app.ts';

const port = Number(process.env.PORT || 8787);

createServer(async (incoming, outgoing) => {
  const chunks: Buffer[] = [];
  for await (const chunk of incoming) chunks.push(chunk as Buffer);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const headers = new Headers();
  for (const [key, value] of Object.entries(incoming.headers)) if (typeof value === 'string') headers.set(key, value);
  const request = new Request(`http://${incoming.headers.host || 'localhost'}${incoming.url}`, {
    method: incoming.method,
    headers,
    body: incoming.method === 'GET' || incoming.method === 'HEAD' ? undefined : body,
  });
  const response = await handle(request, process.env as Env);
  outgoing.writeHead(response.status, Object.fromEntries(response.headers));
  outgoing.end(Buffer.from(await response.arrayBuffer()));
}).listen(port, () => console.log(`Qutlas order server on port ${port}`));
