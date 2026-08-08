export interface Subgraph {
  id: string;
  title: string;
  parentId: string | null;
  /** `direction` declared inside this subgraph, if any. */
  direction: string | null;
  /** Node ids declared directly in this subgraph (not in nested ones). */
  nodeIds: string[];
}

export interface DiagramNode {
  id: string;
  /** Full declaration text, e.g. `A["Label"]`, or just the id when it has no shape. */
  text: string;
  /** Innermost subgraph the node was first seen in, or null when top-level. */
  parentId: string | null;
}

export interface DiagramEdge {
  from: string;
  to: string;
  /** The connector as it should be emitted, e.g. `-->`, `-.->`, `-->|label|`. */
  connector: string;
}

export interface ParsedDiagram {
  kind: "flowchart";
  source: string;
  /** Lines that must precede the diagram header, e.g. `%%{init: ...}%%`. */
  preamble: string[];
  /** e.g. `flowchart TD`. */
  header: string;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  subgraphs: Subgraph[];
  /** Lines passed through untouched, e.g. `style`, `classDef`, `click`. */
  extras: string[];
}

export interface ErEntity {
  id: string;
  /** The entity as written, e.g. `CUSTOMER` or `CUSTOMER["Customer"]`. */
  headerText: string;
  /** Attribute lines, kept verbatim, e.g. `string name PK`. */
  attributes: string[];
}

/**
 * ER diagrams have no subgraphs — the collapsible unit is an entity's
 * attribute block, so collapsing shrinks an entity to a bare box while its
 * relationships stay exactly as they were.
 */
export interface ErDiagram {
  kind: "er";
  source: string;
  preamble: string[];
  /** e.g. `erDiagram`. */
  header: string;
  entities: ErEntity[];
  /** Relationship lines, kept verbatim. */
  relationships: string[];
  extras: string[];
}

export interface MindmapNode {
  /** Synthetic but stable for a given source: mindmap nodes have no real ids. */
  id: string;
  /** The line exactly as written, indentation included. */
  raw: string;
  /** The node without its shape delimiters, for display. */
  label: string;
  /** Leading-whitespace width, used to rebuild the tree. */
  indent: number;
  parentId: string | null;
  childIds: string[];
  /** `::icon(...)` / `:::class` lines that decorate this node, kept verbatim. */
  decorators: string[];
}

/**
 * Mindmaps are a pure indentation tree — no subgraphs, no explicit edges.
 * The collapsible unit is any node with children, and collapsing hides its
 * whole subtree.
 */
export interface MindmapDiagram {
  kind: "mindmap";
  source: string;
  preamble: string[];
  /** e.g. `mindmap`. */
  header: string;
  nodes: MindmapNode[];
}

export type Diagram = ParsedDiagram | ErDiagram | MindmapDiagram;
