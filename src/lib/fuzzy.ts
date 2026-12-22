/**
 * Ranks a command-palette entry against a query:
 * 3 = prefix, 2 = substring, 1 = letters in order and close together
 * ("apbio" → "AP Biology"), 0 = no match. An empty query matches everything.
 *
 * "Close together" matters: without it, "chem" would match "Focus: wHat
 * mattErs Most" and every long label would match every short query.
 */
export function fuzzyScore(query: string, label: string): number {
  if (!query) return 1;
  const text = label.toLowerCase();
  const q = query.toLowerCase();
  if (text.startsWith(q)) return 3;
  if (text.includes(q)) return 2;
  const maxSpan = q.length * 3;
  for (let start = text.indexOf(q[0]!); start >= 0; start = text.indexOf(q[0]!, start + 1)) {
    let matched = 0;
    for (let i = start; i < text.length && i - start < maxSpan; i++) {
      if (text[i] === q[matched] && ++matched === q.length) return 1;
    }
  }
  return 0;
}
