/**
 * Joins with no-break spaces the words that must stay on one line, so wrapping never strands half a value:
 * an Indian mobile number, "at least", a number and its unit ("3 matches", "40%"), and a word and the small number
 * after it ("Court 2", "Game 3"), except "to" and "least" ("24 to 25 Oct" may break).
 */
export function keepTogether(text: string): string {
  return text
    .replace(/\+91 (\d{5}) (\d{5})(?!\d)/g, '+91 $1 $2')
    .replace(/\b([Aa]t) least\b/g, '$1 least')
    .replace(/(\d) (?=[\p{L}%])/gu, '$1 ')
    .replace(/(\p{L}+) (?=\d{1,2}(?!\d))/gu, (whole, word: string) =>
      word === 'to' || word === 'least' ? whole : `${word} `,
    );
}
