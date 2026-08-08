const PROTECTED_SPAN_RE = /\[[^\]]*\]|\([^)]*\)|\{[^}]*\}|>[^\]]*\]|\|[^|]*\||"[^"]*"/g;
const IDENTIFIER_RE = /[A-Za-z0-9_]+/g;

function protectedRanges(line: string): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  for (const match of line.matchAll(PROTECTED_SPAN_RE)) {
    const start = match.index ?? 0;
    ranges.push([start, start + match[0].length]);
  }
  return ranges;
}

function isInsideRanges(index: number, ranges: Array<[number, number]>): boolean {
  return ranges.some(([start, end]) => index >= start && index < end);
}

/** Visits identifier tokens in a line, skipping ones that sit inside labels ([...], (...), {...}, |...|, "..."). */
export function forEachIdentifier(line: string, callback: (id: string) => void): void {
  const ranges = protectedRanges(line);
  for (const match of line.matchAll(IDENTIFIER_RE)) {
    const start = match.index ?? 0;
    if (!isInsideRanges(start, ranges)) {
      callback(match[0]);
    }
  }
}

/**
 * Rewrites identifier tokens outside of labels. `transform` returns the replacement,
 * or undefined to leave the token untouched.
 */
export function replaceIdentifiers(line: string, transform: (id: string) => string | undefined): string {
  const ranges = protectedRanges(line);
  let result = "";
  let cursor = 0;
  for (const match of line.matchAll(IDENTIFIER_RE)) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    if (isInsideRanges(start, ranges)) continue;
    const replacement = transform(match[0]);
    if (replacement === undefined) continue;
    result += line.slice(cursor, start) + replacement;
    cursor = end;
  }
  result += line.slice(cursor);
  return result;
}
