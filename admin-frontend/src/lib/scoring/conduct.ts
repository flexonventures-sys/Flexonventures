import type { Conduct, PenaltyApplied, PenaltyLevel } from '@/contract/rules';

/**
 * What a penalty counts as, given the side's record in the match.
 *
 * - One verbal warning a side a match (22.B): a second is a technical warning.
 * - A second technical warning is a technical foul (22.D.7).
 * - One technical warning and one technical foul, or three technical
 *   warnings, forfeit the game (22.F.1).
 * - A second technical foul, or any warning or foul after a conduct game
 *   forfeit, forfeits the match (22.I.7).
 */
export function escalate(conduct: Conduct, level: PenaltyLevel): PenaltyApplied {
  const assessed = level === 'verbal' && conduct.verbal >= 1 ? 'technical_warning' : level;
  if (assessed === 'verbal') return 'verbal';
  if (conduct.gameForfeit) return 'match_forfeit';
  const { technicalWarnings: warnings, technicalFouls: fouls } = conduct;
  if (assessed === 'technical_warning') {
    if (fouls === 0 && warnings === 0) return 'technical_warning';
    return fouls === 0 && warnings === 1 ? 'technical_foul' : 'game_forfeit';
  }
  if (fouls >= 1) return 'match_forfeit';
  return warnings >= 1 ? 'game_forfeit' : 'technical_foul';
}

/** The side's record after a penalty: the assessed level is always counted. */
export function recordPenalty(conduct: Conduct, level: PenaltyLevel, applied: PenaltyApplied): Conduct {
  const warning = applied !== 'verbal' && (level === 'technical_warning' || level === 'verbal');
  const foul = level === 'technical_foul' || applied === 'technical_foul';
  return {
    verbal: conduct.verbal + (applied === 'verbal' ? 1 : 0),
    technicalWarnings: conduct.technicalWarnings + (warning ? 1 : 0),
    technicalFouls: conduct.technicalFouls + (foul ? 1 : 0),
    gameForfeit: conduct.gameForfeit || applied === 'game_forfeit',
  };
}
