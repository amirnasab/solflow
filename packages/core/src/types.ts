export interface Subgraph {
  id: string;
  title: string;
  parentId: string | null;
  headerLine: number;
  endLine: number;
  /** Node ids declared directly in this subgraph or in any of its nested subgraphs. */
  nodeIds: string[];
}

export interface ParsedDiagram {
  source: string;
  header: string;
  subgraphs: Subgraph[];
}
