/**
 * Ranks a command-palette entry against a query:
 * 3 = prefix, 2 = substring, 1 = letters in order ("apb" → "AP Biology"), 0 = no match.
 * An empty query matches everything.
 */
export function fuzzyScore(query: string, label: string): number {
  if (!query) return 1;
  const text = label.toLowerCase();
  const q = query.toLowerCase();
  if (text.startsWith(q)) return 3;
  if (text.includes(q)) return 2;
  let matched = 0;
  for (const ch of text) if (ch === q[matched]) matched++;
  return matched === q.length ? 1 : 0;
}
