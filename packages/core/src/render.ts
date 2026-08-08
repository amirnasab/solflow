import { forEachIdentifier, replaceIdentifiers } from "./text";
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

  const byId = new Map(diagram.subgraphs.map((sg) => [sg.id, sg]));
  const idReplacement = new Map<string, string>();
  for (const root of roots) {
    for (const nodeId of root.nodeIds) idReplacement.set(nodeId, root.id);
  }

  // True if `ownerId` sits on collapsedRootId's own ancestor chain (or is it) — i.e. a
  // line written inside `ownerId` can safely keep referencing the collapsed node in place.
  const isAncestorOrSelf = (ownerId: string, collapsedRootId: string): boolean => {
    let current: string | null = collapsedRootId;
    while (current !== null) {
      if (current === ownerId) return true;
      current = byId.get(current)?.parentId ?? null;
    }
    return false;
  };

  const removedRanges = roots.map((sg) => [sg.headerLine, sg.endLine] as const);
  const isRemoved = (lineIndex: number): boolean =>
    removedRanges.some(([start, end]) => lineIndex >= start && lineIndex <= end);

  const lines = diagram.source.split(/\r?\n/);
  const output: string[] = [];
  // Edges that referenced a collapsed node from inside an unrelated sibling subgraph get
  // moved here instead of staying in place, so Mermaid doesn't cluster the collapsed node
  // into that unrelated subgraph.
  const hoisted: string[] = [];
  const anchored = new Set<string>();

  for (let i = 0; i < lines.length; i++) {
    const root = roots.find((sg) => sg.headerLine === i);
    if (root) {
      const indent = lines[i].match(/^\s*/)?.[0] ?? "";
      output.push(`${indent}${root.id}["${escapeLabel(root.title || root.id)}"]`);
    }

    if (isRemoved(i)) continue;

    const touchedRoots = new Set<string>();
    forEachIdentifier(lines[i], (id) => {
      const target = idReplacement.get(id);
      if (target) touchedRoots.add(target);
    });

    const rewritten = replaceIdentifiers(lines[i], (id) => idReplacement.get(id));

    const owner = diagram.lineOwner[i];
    const needsHoist =
      owner !== null && Array.from(touchedRoots).some((root) => !isAncestorOrSelf(owner, root));

    if (!needsHoist) {
      output.push(rewritten);
      continue;
    }

    hoisted.push(rewritten);

    // The line moved out, but any of its ids that still belong to `owner` (i.e. weren't
    // themselves collapsed) need a stand-in mention so they don't fall out of their subgraph.
    const ownerSubgraph = owner ? byId.get(owner) : undefined;
    if (ownerSubgraph) {
      const indent = `${lines[i].match(/^\s*/)?.[0] ?? ""}`;
      forEachIdentifier(lines[i], (id) => {
        if (idReplacement.has(id) || anchored.has(id)) return;
        if (ownerSubgraph.nodeIds.includes(id)) {
          anchored.add(id);
          output.push(`${indent}${id}`);
        }
      });
    }
  }

  return dedupeEdgeLines([...output, ...hoisted]).join("\n");
}
