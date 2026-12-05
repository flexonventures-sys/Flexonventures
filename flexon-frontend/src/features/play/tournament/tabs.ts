import type { TournamentView } from '../shared/types';

export type TournamentTab = 'overview' | 'schedule' | 'standings' | 'bracket' | 'rules';

/**
 * C-23: Standings and Bracket appear once a draw exists (a league's table once its schedule is out). A league
 * played to playoffs has a Bracket once the API reports its ties (`hasDraw`, D-C32; ORG-054 step 3).
 */
export function tabsFor(t: Pick<TournamentView, 'type' | 'categories' | 'schedulePublishedAt'> & { format: Pick<TournamentView['format'], 'stage'> }): TournamentTab[] {
  const hasDraw = t.categories.some((c) => c.hasDraw);
  if (t.type === 'league') {
    const playoffs: TournamentTab[] = hasDraw && t.format.stage === 'rr_playoffs' ? ['bracket'] : [];
    return t.schedulePublishedAt ? ['overview', 'schedule', 'standings', ...playoffs, 'rules'] : ['overview', 'schedule', ...playoffs, 'rules'];
  }
  return hasDraw ? ['overview', 'schedule', 'standings', 'bracket', 'rules'] : ['overview', 'schedule', 'rules'];
}

/** NEW-008: the tab that fits the state; a tab named in the URL always wins. */
export function defaultTab(t: Pick<TournamentView, 'status'>): TournamentTab {
  return t.status === 'live' ? 'schedule' : 'overview';
}
