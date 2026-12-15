// Cloudflare Workers entry point.
import { handle, type Env } from './app.ts';

const worker = {
  fetch: (request: Request, env: Env) => handle(request, env),
};

export default worker;
