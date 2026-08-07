export interface Subgraph {
  id: string;
  title: string;
  bodyStart: number;
  bodyEnd: number;
  nodeIds: string[];
}

export interface ParsedDiagram {
  source: string;
  subgraphs: Subgraph[];
}

export function parseSubgraphs(_source: string): ParsedDiagram {
  throw new Error("not implemented");
}

export function collapseSubgraph(_diagram: ParsedDiagram, _subgraphId: string): string {
  throw new Error("not implemented");
}

export function expandSubgraph(_diagram: ParsedDiagram, _subgraphId: string): string {
  throw new Error("not implemented");
}
