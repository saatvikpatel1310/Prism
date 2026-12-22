/**
 * String-level helpers for reading StudentVUE's HTML and the JSON it embeds.
 *
 * StudentVUE ships most of its data as JSON literals inside inline scripts and
 * attributes of server-rendered ASP.NET pages. Prism reads those strings
 * directly instead of building a DOM: it is faster, it never executes or
 * inserts district markup, and it runs unchanged in unit tests under Node.
 */

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

export function decodeEntities(input: string): string {
  return input.replace(/&(#[xX][0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (match, body: string) => {
    if (body[0] === '#') {
      const hex = body[1] === 'x' || body[1] === 'X';
      const code = parseInt(hex ? body.slice(2) : body.slice(1), hex ? 16 : 10);
      try {
        return Number.isFinite(code) ? String.fromCodePoint(code) : match;
      } catch {
        return match;
      }
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? match;
  });
}

/** Text content of an HTML fragment: tags removed, entities decoded, whitespace collapsed. */
export const stripTags = (html: string): string =>
  decodeEntities(html.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Returns the balanced `{…}` or `[…]` literal that starts at `start`, honouring
 * double-quoted strings and escapes, or undefined if it never closes.
 */
export function sliceBalanced(source: string, start: number): string | undefined {
  const open = source[start];
  const close = open === '{' ? '}' : open === '[' ? ']' : undefined;
  if (!close) return undefined;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < source.length; i++) {
    const ch = source[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === open) depth++;
    else if (ch === close && --depth === 0) return source.slice(start, i + 1);
  }
  return undefined;
}

/**
 * Finds `marker` in the source and parses the JSON literal that follows it
 * (within a few characters, e.g. `PXP.GBFocusData = {…}`). Tries each
 * occurrence until one parses.
 */
export function findJsonAfter<T = unknown>(source: string, marker: string, opener = '{'): T | undefined {
  let from = 0;
  for (let attempt = 0; attempt < 50; attempt++) {
    const at = source.indexOf(marker, from);
    if (at < 0) return undefined;
    from = at + marker.length;
    const open = source.indexOf(opener, from);
    if (open < 0) return undefined;
    if (open - from > 12) continue;
    const literal = sliceBalanced(source, open);
    if (literal !== undefined) {
      try {
        return JSON.parse(literal) as T;
      } catch {
        /* not JSON after all; keep looking */
      }
    }
  }
  return undefined;
}

/** Every `dataSource: [...]` array literal in a script (DevExtreme grid configs). */
export function* jsonDataSources(source: string): Generator<unknown[]> {
  const re = /["']?dataSource["']?\s*:\s*\[/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(source))) {
    const literal = sliceBalanced(source, match.index + match[0].length - 1);
    if (!literal) continue;
    try {
      const parsed: unknown = JSON.parse(literal);
      if (Array.isArray(parsed)) yield parsed;
    } catch {
      /* skip malformed literals */
    }
  }
}

/** Value of an attribute in a raw tag string, entity-decoded. */
export function readAttr(tag: string, name: string): string | undefined {
  const match = tag.match(new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i'));
  return match ? decodeEntities(match[2] ?? match[3] ?? '') : undefined;
}

/** The first number anywhere in a value: "93.5%" → 93.5, "Score: 18" → 18. */
export function looseNumber(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value !== 'string') return undefined;
  const match = value.replace(/,/g, '').match(/-?\d+(?:\.\d+)?|-?\.\d+/);
  if (!match) return undefined;
  const n = parseFloat(match[0]);
  return Number.isFinite(n) ? n : undefined;
}

/** A value that is *only* a number (optionally with %): "18.5" → 18.5, "18/20" → undefined. */
export function strictNumber(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim().replace(/,/g, '');
  return /^-?(\d+(\.\d*)?|\.\d+)%?$/.test(trimmed) ? parseFloat(trimmed) : undefined;
}

/** "18 / 20" or "18 out of 20" → { earned: 18, possible: 20 }. */
export function parseScorePair(value: string | undefined): { earned?: number; possible?: number } | undefined {
  if (!value) return undefined;
  const text = stripTags(value);
  if (!text) return undefined;
  const parts = text.split(/\s*(?:\/|out of)\s*/i);
  if (parts.length < 2) return undefined;
  const earned = strictNumber(parts[0]);
  const possible = strictNumber(parts[1]);
  return {
    ...(earned !== undefined ? { earned } : {}),
    ...(possible !== undefined ? { possible } : {}),
  };
}

/**
 * Text of a grid cell. StudentVUE cells are sometimes plain strings, sometimes
 * HTML, and sometimes a JSON string like `{"value":"18/20","link":…}`.
 */
export function cellText(cell: unknown): string | undefined {
  if (cell == null) return undefined;
  if (typeof cell === 'number') return String(cell);
  if (typeof cell === 'object') {
    const value = (cell as { value?: unknown }).value;
    return typeof value === 'string' ? stripTags(value) : undefined;
  }
  if (typeof cell !== 'string') return undefined;
  const trimmed = cell.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object' && 'value' in parsed) {
        const value = (parsed as { value: unknown }).value;
        if (typeof value === 'string') return stripTags(value) || undefined;
        if (typeof value === 'number') return String(value);
      }
      return undefined;
    } catch {
      return stripTags(trimmed) || undefined;
    }
  }
  return stripTags(trimmed) || undefined;
}

/**
 * Epoch ms from any date StudentVUE uses: ASP.NET `/Date(1700000000000)/`,
 * US `M/D/YY(YY)`, ISO `YYYY-MM-DD`, or anything Date.parse accepts.
 * Calendar dates are read in local time so "due 3/14" is March 14 here.
 */
export function parseDate(value: unknown): number | undefined {
  if (value == null || value === '') return undefined;
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  const text = String(value).trim();

  const aspnet = text.match(/\/Date\((-?\d+)/);
  if (aspnet) return parseInt(aspnet[1]!, 10);

  const us = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (us) {
    let year = parseInt(us[3]!, 10);
    if (year < 100) year += year >= 70 ? 1900 : 2000;
    const date = new Date(year, parseInt(us[1]!, 10) - 1, parseInt(us[2]!, 10));
    return Number.isNaN(date.getTime()) ? undefined : date.getTime();
  }

  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    const date = new Date(parseInt(iso[1]!, 10), parseInt(iso[2]!, 10) - 1, parseInt(iso[3]!, 10));
    return Number.isNaN(date.getTime()) ? undefined : date.getTime();
  }

  const parsed = Date.parse(text);
  return Number.isNaN(parsed) ? undefined : parsed;
}
