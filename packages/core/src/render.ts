import { replaceIdentifiers } from "./text";
import type { ParsedDiagram } from "./types";
import { resolveVisibility } from "./visibility";

const EDGE_LIKE_RE = /--|==|-\.-/;

function escapeLabel(title: string): string {
  return title.replace(/"/g, "&quot;");
}

function dedupeEdgeLines(lines: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (EDGE_LIKE_RE.test(trimmed)) {
      if (seen.has(trimmed)) continue;
      seen.add(trimmed);
    }
    result.push(line);
  }
  return result;
}

/**
 * Renders `diagram.source` with the given subgraphs collapsed into single nodes.
 * Edges that crossed a collapsed subgraph's boundary are rewired to point at the
 * collapsed node instead. Collapsing an ancestor implicitly collapses its descendants.
 */
export function renderCollapsed(diagram: ParsedDiagram, collapsedIds: Iterable<string>): string {
  const { collapsedRoots: roots } = resolveVisibility(diagram, collapsedIds);
  if (roots.length === 0) return diagram.source;

  const idReplacement = new Map<string, string>();
  for (const root of roots) {
    for (const nodeId of root.nodeIds) idReplacement.set(nodeId, root.id);
  }

  const removedRanges = roots.map((sg) => [sg.headerLine, sg.endLine] as const);
  const isRemoved = (lineIndex: number): boolean =>
    removedRanges.some(([start, end]) => lineIndex >= start && lineIndex <= end);

  const lines = diagram.source.split(/\r?\n/);
  const output: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const root = roots.find((sg) => sg.headerLine === i);
    if (root) {
      const indent = lines[i].match(/^\s*/)?.[0] ?? "";
      output.push(`${indent}${root.id}["${escapeLabel(root.title || root.id)}"]`);
    }

    if (isRemoved(i)) continue;

    output.push(replaceIdentifiers(lines[i], (id) => idReplacement.get(id)));
  }

  return dedupeEdgeLines(output).join("\n");
}
