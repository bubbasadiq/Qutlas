// Counts the sign-in codes sent today, so they never use up the emails that orders need.
import { DurableObject } from 'cloudflare:workers';
import { now, type Env } from './shared.ts';

export class Post extends DurableObject<Env> {
  async take(): Promise<boolean> {
    const most = Number(this.env.CODES_A_DAY) || Infinity;
    const day = Math.floor(now() / 86400);
    const kept = await this.ctx.storage.get<{ day: number; sent: number }>('sent');
    const sent = kept?.day === day ? kept.sent : 0;
    if (sent >= most) return false;
    await this.ctx.storage.put('sent', { day, sent: sent + 1 });
    return true;
  }
}
