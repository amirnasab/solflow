import { parseErDiagram, renderErDiagram } from "./er";
import { parseMindmap, renderMindmap } from "./mindmap";
import { parseSubgraphs } from "./parse";
import { renderCollapsed } from "./render";
import type { Diagram } from "./types";
import { resolveVisibility } from "./visibility";

/** A box the user can shrink or expand: a flowchart subgraph, or an ER entity. */
export interface CollapsibleRegion {
  id: string;
  title: string;
  collapsed: boolean;
}

export function parseDiagram(source: string): Diagram {
  if (/^\s*erDiagram\b/m.test(source)) return parseErDiagram(source);
  if (/^\s*mindmap\b/m.test(source)) return parseMindmap(source);
  return parseSubgraphs(source);
}

export function renderDiagram(diagram: Diagram, collapsedIds: Iterable<string>): string {
  switch (diagram.kind) {
    case "er":
      return renderErDiagram(diagram, collapsedIds);
    case "mindmap":
      return renderMindmap(diagram, collapsedIds);
    default:
      return renderCollapsed(diagram, collapsedIds);
  }
}

/** The regions currently on screen, so a caller can put a toggle on each one. */
export function collapsibleRegions(diagram: Diagram, collapsedIds: Iterable<string>): CollapsibleRegion[] {
  const collapsed = new Set(collapsedIds);

  if (diagram.kind === "er") {
    // An entity with no attributes has nothing to hide.
    return diagram.entities
      .filter((entity) => entity.attributes.length > 0)
      .map((entity) => ({ id: entity.id, title: entity.id, collapsed: collapsed.has(entity.id) }));
  }

  if (diagram.kind === "mindmap") {
    const byId = new Map(diagram.nodes.map((node) => [node.id, node]));
    const hiddenByAncestor = (id: string): boolean => {
      let parentId = byId.get(id)?.parentId ?? null;
      while (parentId !== null) {
        if (collapsed.has(parentId)) return true;
        parentId = byId.get(parentId)?.parentId ?? null;
      }
      return false;
    };

    // A leaf has nothing to hide, and a node inside a collapsed subtree isn't on screen.
    return diagram.nodes
      .filter((node) => node.childIds.length > 0 && !hiddenByAncestor(node.id))
      .map((node) => ({ id: node.id, title: node.label, collapsed: collapsed.has(node.id) }));
  }

  const { expanded, collapsedRoots } = resolveVisibility(diagram, collapsed);
  return [
    ...expanded.map((sg) => ({ id: sg.id, title: sg.title || sg.id, collapsed: false })),
    ...collapsedRoots.map((sg) => ({ id: sg.id, title: sg.title || sg.id, collapsed: true })),
  ];
}
