/**
 * Tests only: a builder draft filled in the way an organiser types it. The builder itself starts blank (no
 * presets, Part A rule 3); these are the categories, venue and league values the tests were written against.
 */
import type { SportKey, TournamentType } from '@/contract';
import { sportOf } from '@/lib/sports';

import { category, createDraft, type WizardDraft } from './draft';

export function starterDraft(type: TournamentType, clientId: string, today: string, sport: SportKey = 'pickleball'): WizardDraft {
  return fillStarters(createDraft(type, clientId, today, sport));
}

/** The draft with the categories (or the league's fee, squads and matches) and the venue typed in. */
export function fillStarters(draft: WizardDraft): WizardDraft {
  const pairsOnly = !sportOf(draft.sport).hasSingles;
  const categories =
    draft.type === 'singles'
      ? [category('ms', "Men's singles", 'singles', 'men', 32, 800, 'player'), category('ws', "Women's singles", 'singles', 'women', 16, 800, 'player')]
      : draft.type === 'doubles'
        ? [
            category('md', "Men's doubles", 'doubles', 'men', 24, 1400, 'pair'),
            category('wd', "Women's doubles", 'doubles', 'women', 16, 1400, 'pair'),
            category('xd', 'Mixed doubles', 'mixed', 'mixed', 24, 1400, 'pair'),
          ]
        : [];
  return {
    ...draft,
    venueName: draft.venueName || 'Flexon Arena, Salt Lake',
    categories: draft.categories.length > 0 ? draft.categories : categories,
    league: draft.league
      ? {
          ...draft.league,
          fee: draft.league.fee || '9600',
          squadMin: draft.league.squadMin || '6',
          squadMax: draft.league.squadMax || '10',
          tieMatches: draft.league.tieMatches.length > 0 ? draft.league.tieMatches : pairsOnly ? ['md', 'wd', 'xd'] : ['md', 'wd', 'xd'],
        }
      : null,
  };
}
