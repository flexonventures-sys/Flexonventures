/** The last word of a name: "Arjun Sen" is "Sen". */
export function lastName(fullName: string): string {
  const words = fullName.trim().split(/\s+/);
  return words[words.length - 1] as string;
}

/** A pair by last names, as the prototype writes it: "Sen / Mehta". One player: "Malhotra". */
export function pairName(fullNames: readonly string[]): string {
  return fullNames.map(lastName).join(' / ');
}

/** The name of a knockout round by its distance from the final. */
function roundName(round: number, totalRounds: number): { one: string; many: string; numbered: boolean } {
  const fromFinal = totalRounds - round;
  if (fromFinal <= 0) return { one: 'Final', many: 'Final', numbered: false };
  if (fromFinal === 1) return { one: 'Semi-final', many: 'Semi-finals', numbered: true };
  if (fromFinal === 2) return { one: 'Quarter-final', many: 'Quarter-finals', numbered: true };
  const size = `Round of ${2 ** (fromFinal + 1)}`;
  return { one: size, many: size, numbered: false };
}

/**
 * A knockout match: "Quarter-final 3", "Semi-final 1", "Final", "Round of 16,
 * match 5". `round` and `index` are 1-based, as in a bracket; without `index`
 * it is the round alone ("Quarter-final").
 */
export function roundLabel(round: number, totalRounds: number, index?: number): string {
  const name = roundName(round, totalRounds);
  if (index === undefined || name.one === 'Final') return name.one;
  return name.numbered ? `${name.one} ${index}` : `${name.one}, match ${index}`;
}

/** A whole knockout round: "Quarter-finals", "Semi-finals", "Final", "Round of 16". */
export function roundTitle(round: number, totalRounds: number): string {
  return roundName(round, totalRounds).many;
}

/** "Group A" for group 0. Past Z the groups are numbered. */
export function groupLabel(groupIndex: number): string {
  return `Group ${groupIndex < 26 ? String.fromCharCode(65 + groupIndex) : groupIndex + 1}`;
}

/** An Indian mobile in E.164 as "+91 98300 12345". Anything else is returned as it is. */
export function formatPhone(phone: string): string {
  const parts = /^\+91(\d{5})(\d{5})$/.exec(phone);
  return parts ? `+91 ${parts[1]} ${parts[2]}` : phone;
}
