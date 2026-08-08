export interface NodeToken {
  kind: "node";
  id: string;
  text: string;
}

export interface ConnectorToken {
  kind: "connector";
  text: string;
}

export interface AmpToken {
  kind: "amp";
}

export type LineToken = NodeToken | ConnectorToken | AmpToken;

const IDENT_CHAR = /[A-Za-z0-9_]/;
const SHAPE_OPENERS = "([{>";
const CONNECTOR_STARTS = "-=<~.";

/** `A -- label --> B` — a label sitting between two connector halves. */
const INLINE_LABEL_RE = /^(--|-\.|==)\s+(.+?)\s+(-{2,}[>ox]?|\.-+[>ox]?|={2,}[>ox]?)/;
/** `A --> B`, `A -.-> B`, `A ==> B`, `A --x B`, `A -->|label| B`. */
const PLAIN_CONNECTOR_RE = /^<?(?:-{2,}|={2,}|-\.+-|\.{2,}-|~{2,})[>ox]?(?:\|[^|]*\|)?/;

/**
 * Finds the index just past a node's shape, e.g. for `A[[Text]]` starting at the
 * first `[`. Counts depth on the opening bracket's own family so nested and
 * doubled delimiters (`[[…]]`, `[(…)]`, `[/…\]`) close correctly, and skips
 * anything inside double quotes.
 */
function findShapeEnd(line: string, start: number): number {
  const open = line[start];
  if (open === ">") {
    const close = line.indexOf("]", start);
    return close === -1 ? -1 : close + 1;
  }

  const closers: Record<string, string> = { "(": ")", "[": "]", "{": "}" };
  const close = closers[open];
  let depth = 0;
  let inQuote = false;

  for (let i = start; i < line.length; i++) {
    const char = line[i];
    if (inQuote) {
      if (char === '"') inQuote = false;
      continue;
    }
    if (char === '"') {
      inQuote = true;
      continue;
    }
    if (char === open) depth++;
    else if (char === close && --depth === 0) return i + 1;
  }
  return -1;
}

/**
 * Splits a flowchart statement into node, connector and `&` tokens.
 * Returns null when the line isn't a node/edge statement, so callers can pass
 * it through untouched rather than mangling it.
 */
export function tokenizeLine(line: string): LineToken[] | null {
  const tokens: LineToken[] = [];
  let i = 0;

  while (i < line.length) {
    const char = line[i];

    if (/\s/.test(char)) {
      i++;
      continue;
    }

    if (char === "&") {
      tokens.push({ kind: "amp" });
      i++;
      continue;
    }

    if (CONNECTOR_STARTS.includes(char)) {
      const rest = line.slice(i);
      const inline = INLINE_LABEL_RE.exec(rest);
      if (inline) {
        // Normalise `-- label -->` to the equivalent `-->|label|` form.
        tokens.push({ kind: "connector", text: `${inline[3]}|${inline[2]}|` });
        i += inline[0].length;
        continue;
      }
      const plain = PLAIN_CONNECTOR_RE.exec(rest);
      if (plain) {
        tokens.push({ kind: "connector", text: plain[0] });
        i += plain[0].length;
        continue;
      }
      return null;
    }

    if (IDENT_CHAR.test(char)) {
      let end = i;
      while (end < line.length && IDENT_CHAR.test(line[end])) end++;
      const id = line.slice(i, end);

      let text = id;
      // A shape only counts when it's flush against the id, which keeps `A>Tag]`
      // distinguishable from the `>` of a connector.
      if (end < line.length && SHAPE_OPENERS.includes(line[end])) {
        const shapeEnd = findShapeEnd(line, end);
        if (shapeEnd === -1) return null;
        text = line.slice(i, shapeEnd);
        end = shapeEnd;
      }

      tokens.push({ kind: "node", id, text });
      i = end;
      continue;
    }

    return null;
  }

  return tokens.length > 0 ? tokens : null;
}
