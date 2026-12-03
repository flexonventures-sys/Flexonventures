import type {
  EntryOffer,
  EntryPhase,
  EntryWindow,
  FullPolicy,
  ProgressInput,
  ProgressStepKey,
  TournamentProgress,
} from '@/contract/rules';

/**
 * Whether entries are open at `now` (C-36): open from the opening date until
 * the closing date, unless the organiser closed them by hand. Every view reads
 * this one state.
 */
export function entryPhase(now: string, window: EntryWindow): EntryPhase {
  const at = Date.parse(now);
  if (window.closedByHand) return 'closed';
  if (at < Date.parse(window.opensAt)) return 'not_open';
  return at < Date.parse(window.closesAt) ? 'open' : 'closed';
}

/**
 * What a player is offered for a category: the entry dates come first, then a
 * full category offers the waitlist or says "full", as the tournament set it.
 */
export function entryOffer(phase: EntryPhase, categoryFull: boolean, whenFull: FullPolicy): EntryOffer {
  if (phase !== 'open') return phase;
  if (!categoryFull) return 'enter';
  return whenFull === 'waitlist' ? 'waitlist' : 'full';
}

const STEPS: readonly (readonly [ProgressStepKey, string, (input: ProgressInput) => boolean])[] = [
  ['published', 'Published', (i) => i.published],
  ['entries_open', 'Entries open', (i) => i.entryPhase !== 'not_open'],
  ['close_entries', 'Close entries', (i) => i.entryPhase === 'closed'],
  ['make_draw', 'Make the draw', (i) => i.drawConfirmed],
  ['publish_schedule', 'Publish the schedule', (i) => i.schedulePublished],
  ['results', 'Results', (i) => i.resultsPublished],
];

/**
 * The organiser's six steps. A step counts only when every step before it is
 * done, so the list never shows a gap; the first step not done is the next one.
 */
export function tournamentProgress(input: ProgressInput): TournamentProgress {
  const firstOpen = STEPS.findIndex(([, , isDone]) => !isDone(input));
  const done = firstOpen === -1 ? STEPS.length : firstOpen;
  return {
    steps: STEPS.map(([key, label], i) => ({
      key,
      label,
      state: i < done ? 'done' : i === done ? 'current' : 'todo',
    })),
    done,
    next: STEPS[done]?.[0] ?? null,
  };
}
