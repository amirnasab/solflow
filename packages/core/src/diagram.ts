import { parseErDiagram, renderErDiagram } from "./er";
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
  return /^\s*erDiagram\b/m.test(source) ? parseErDiagram(source) : parseSubgraphs(source);
}

export function renderDiagram(diagram: Diagram, collapsedIds: Iterable<string>): string {
  return diagram.kind === "er"
    ? renderErDiagram(diagram, collapsedIds)
    : renderCollapsed(diagram, collapsedIds);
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

  const { expanded, collapsedRoots } = resolveVisibility(diagram, collapsed);
  return [
    ...expanded.map((sg) => ({ id: sg.id, title: sg.title || sg.id, collapsed: false })),
    ...collapsedRoots.map((sg) => ({ id: sg.id, title: sg.title || sg.id, collapsed: true })),
  ];
}
