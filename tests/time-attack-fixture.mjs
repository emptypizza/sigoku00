// Local-only entry point. Seed a *previous*, already disconnected visit.
// No production URL, client message or flag can select a different duration.
export { default, TempleRoom, SupportBook } from '../worker/src/index.mjs';
import { MeritLedger as Ledger } from '../worker/src/index.mjs';
import { openProfile, closeProfile, recordAction, checkpoint } from '../worker/src/merit-store.mjs';

export class MeritLedger extends Ledger {
  connectPlayer(id, retry) {
    const kv = this.ctx.storage.kv;
    if (!kv.get('seeded')) {
      const exit = Date.now();
      const start = exit - 61 * 60_000 + 15_000;
      openProfile(kv, 'previous', start);
      recordAction(kv, 'strike', 'previous', start + 5000);
      for (let at = start + 60000; at < exit; at += 60000) checkpoint(kv, 'previous', at);
      closeProfile(kv, 'previous', exit);
      kv.put('seeded', true);
    }
    return super.connectPlayer(id, retry);
  }
}
