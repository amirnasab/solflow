import type { ParsedDiagram, Subgraph } from "./types";

export interface DiagramVisibility {
  /** Subgraphs rendered as clusters. */
  expanded: Subgraph[];
  /** Topmost collapsed subgraphs — the ones actually drawn as a single node. */
  collapsedRoots: Subgraph[];
}

/**
 * Builds a lookup from any node or subgraph id to the id of the box that
 * currently represents it on screen: itself when visible, otherwise the
 * outermost collapsed subgraph it's hidden inside.
 */
export function createRepresentativeResolver(
  diagram: ParsedDiagram,
  collapsedIds: Iterable<string>
): (id: string) => string {
  const collapsed = new Set(collapsedIds);
  const subgraphById = new Map(diagram.subgraphs.map((sg) => [sg.id, sg]));
  const nodeById = new Map(diagram.nodes.map((node) => [node.id, node]));
  const cache = new Map<string, string>();

  return (id: string): string => {
    const cached = cache.get(id);
    if (cached !== undefined) return cached;

    // Walk from the element up to the root, collecting the enclosing subgraphs.
    const chain: string[] = [];
    let current: string | null = subgraphById.has(id) ? id : (nodeById.get(id)?.parentId ?? null);
    while (current !== null) {
      chain.push(current);
      current = subgraphById.get(current)?.parentId ?? null;
    }

    // The outermost collapsed ancestor wins: collapsing a parent subsumes its children.
    let result = id;
    for (let i = chain.length - 1; i >= 0; i--) {
      if (collapsed.has(chain[i])) {
        result = chain[i];
        break;
      }
    }

    cache.set(id, result);
    return result;
  };
}

/** Splits subgraphs into what's actually visible once `collapsedIds` are applied. */
export function resolveVisibility(diagram: ParsedDiagram, collapsedIds: Iterable<string>): DiagramVisibility {
  const collapsed = new Set(collapsedIds);
  const representativeOf = createRepresentativeResolver(diagram, collapsed);

  const expanded: Subgraph[] = [];
  const collapsedRoots: Subgraph[] = [];

  for (const sg of diagram.subgraphs) {
    // Hidden inside some other collapsed subgraph — neither drawn nor toggleable.
    if (representativeOf(sg.id) !== sg.id) continue;
    if (collapsed.has(sg.id)) collapsedRoots.push(sg);
    else expanded.push(sg);
  }

  return { expanded, collapsedRoots };
}
