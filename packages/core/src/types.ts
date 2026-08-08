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
