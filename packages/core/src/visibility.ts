import type { ParsedDiagram, Subgraph } from "./types";

export interface DiagramVisibility {
  /** Subgraphs rendered as expanded clusters. */
  expanded: Subgraph[];
  /** Topmost collapsed subgraphs — the ones actually rendered as a single node. */
  collapsedRoots: Subgraph[];
}

/** Splits subgraphs into what's actually visible once `collapsedIds` are applied. */
export function resolveVisibility(diagram: ParsedDiagram, collapsedIds: Iterable<string>): DiagramVisibility {
  const collapsedSet = new Set(collapsedIds);
  const byId = new Map(diagram.subgraphs.map((sg) => [sg.id, sg]));

  const hasCollapsedAncestor = (sg: Subgraph): boolean => {
    let parentId = sg.parentId;
    while (parentId !== null) {
      const parent = byId.get(parentId);
      if (!parent) return false;
      if (collapsedSet.has(parent.id)) return true;
      parentId = parent.parentId;
    }
    return false;
  };

  const expanded: Subgraph[] = [];
  const collapsedRoots: Subgraph[] = [];
  for (const sg of diagram.subgraphs) {
    if (hasCollapsedAncestor(sg)) continue;
    if (collapsedSet.has(sg.id)) collapsedRoots.push(sg);
    else expanded.push(sg);
  }
  return { expanded, collapsedRoots };
}
