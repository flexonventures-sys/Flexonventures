/**
 * The live-score ticker (SYS-012): while it is on, every live match that no scoring device holds gets a
 * plausible rally now and then, through the same scoring path a referee's tap takes. The randomness depends
 * only on the seed and the step, so the same seed gives the same matches on every device and in every test.
 */
import type { AuditEntry, Side } from '../../contract';
import { createRandom } from '../../lib/random';
import { resultOf } from '../../lib/scoring';

import type { Ctx } from './ctx';
import { applyScore, completeMatch, isHeld, scorerState } from './domain/play';
import { scoreOf } from './views';

/** One step: at most one rally or change of ends for each live match, and the confirmation of a match that ended a step ago. */
export function tick(ctx: Ctx): void {
  const { db } = ctx;
  const { seed, step } = db.runtime.ticker;
  const random = createRandom(seed * 1_000_003 + step);
  db.runtime.ticker.step = step + 1;
  const live = db.matches.filter((m) => m.status === 'live').sort((a, b) => (a.id < b.id ? -1 : 1));
  for (const match of live) {
    // Both numbers are drawn for every match, so who is skipped never shifts the others' rallies.
    const [plays, serve] = [random(), random()];
    if (isHeld(ctx, match.id)) continue;
    const referee: AuditEntry['actor'] = { role: 'referee', userId: null, name: db.courts.find((c) => c.number === match.court)?.refereeName ?? 'Referee', court: match.court };
    const state = scoreOf(db, match);
    const result = resultOf(state);
    if (result) {
      // Nobody is at the scorer: the court's referee confirms, so the court comes free (C-33).
      completeMatch(ctx, match, result, { action: 'confirm', by: referee.name, actor: referee });
      continue;
    }
    if (plays < 0.4) continue;
    const seq = (scorerState(ctx, match).lastSeq ?? -1) + 1;
    // The players are at the wrong ends (a game ended, or the end-change point): the referee changes them first (21.B).
    if (state.endChangeDue) {
      applyScore(ctx, match, [{ type: 'end_change', clientId: `tick-${match.id}-${seq}`, seq, at: ctx.at }], referee);
      continue;
    }
    const other: Side = state.server === 0 ? 1 : 0;
    applyScore(ctx, match, [{ type: 'rally', winner: serve < 0.54 ? state.server : other, clientId: `tick-${match.id}-${seq}`, seq, at: ctx.at }], referee);
  }
}
