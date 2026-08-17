const FENCE_RE = /^---\s*$/;

export interface SplitSource {
  /** The `---` fenced YAML block, fences included, or empty when there is none. */
  frontmatter: string[];
  /** Everything after it. */
  lines: string[];
}

/**
 * Peels off Mermaid's YAML frontmatter (`---` … `---`, carrying `title:` and
 * `config:`). It has to be re-emitted ahead of the diagram header, and its
 * contents must never be parsed as diagram syntax.
 */
export function splitFrontmatter(source: string): SplitSource {
  const lines = source.split(/\r?\n/);

  const start = lines.findIndex((line) => line.trim().length > 0);
  if (start === -1 || !FENCE_RE.test(lines[start].trim())) {
    return { frontmatter: [], lines };
  }

  const end = lines.findIndex((line, i) => i > start && FENCE_RE.test(line.trim()));
  if (end === -1) return { frontmatter: [], lines };

  return {
    frontmatter: lines.slice(start, end + 1).map((line) => line.trimEnd()),
    lines: lines.slice(end + 1),
  };
}
