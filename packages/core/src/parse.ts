import { splitFrontmatter } from "./frontmatter";
import { tokenizeLine, type NodeToken } from "./tokenize";
import type { DiagramEdge, DiagramNode, ParsedDiagram, Subgraph } from "./types";

const SUBGRAPH_OPEN_RE = /^\s*subgraph\b(.*)$/;
const SUBGRAPH_END_RE = /^\s*end\s*$/i;
const DIRECTION_RE = /^\s*direction\s+(\S+)\s*$/;
const HEADER_RE = /^\s*(?:flowchart|graph)\b/;
const COMMENT_RE = /^\s*%%/;
const BARE_ID_RE = /^[A-Za-z0-9_]+$/;
const EXTRA_KEYWORDS = new Set(["style", "classdef", "class", "click", "linkstyle"]);

function stripQuotes(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function parseSubgraphHeader(content: string, autoIndex: number): { id: string; title: string } {
  const trimmed = content.trim();
  if (trimmed.length === 0) {
    return { id: `subGraph${autoIndex}`, title: "" };
  }
  const bracketMatch = trimmed.match(/^([A-Za-z0-9_]+)\s*\[(.*)\]$/);
  if (bracketMatch) {
    return { id: bracketMatch[1], title: stripQuotes(bracketMatch[2]) };
  }
  const parenMatch = trimmed.match(/^([A-Za-z0-9_]+)\s*\((.*)\)$/);
  if (parenMatch) {
    return { id: parenMatch[1], title: stripQuotes(parenMatch[2]) };
  }
  if (BARE_ID_RE.test(trimmed)) {
    return { id: trimmed, title: trimmed };
  }
  return { id: `subGraph${autoIndex}`, title: trimmed };
}

/**
 * Parses a Mermaid flowchart into nodes, edges and a subgraph tree.
 *
 * A node belongs to the subgraph it is *first* seen in; later mentions from a
 * sibling's edges never move it, which matches how Mermaid itself clusters.
 */
export function parseSubgraphs(source: string): ParsedDiagram {
  const { frontmatter, lines } = splitFrontmatter(source);

  const preamble: string[] = [...frontmatter];
  const extras: string[] = [];
  const subgraphs: Subgraph[] = [];
  const nodes = new Map<string, DiagramNode>();
  const edges: DiagramEdge[] = [];
  const stack: Subgraph[] = [];

  let header = "";
  let autoIndex = 0;

  const currentParentId = (): string | null => (stack.length > 0 ? stack[stack.length - 1].id : null);

  const registerNode = (token: NodeToken): void => {
    const existing = nodes.get(token.id);
    if (!existing) {
      nodes.set(token.id, { id: token.id, text: token.text, parentId: currentParentId() });
      return;
    }
    // Keep the richest declaration; a bare mention never overrides a shaped one.
    if (existing.text === existing.id && token.text !== token.id) {
      existing.text = token.text;
    }
  };

  for (const line of lines) {
    if (line.trim().length === 0) continue;

    if (COMMENT_RE.test(line)) {
      preamble.push(line.trim());
      continue;
    }

    if (!header && HEADER_RE.test(line)) {
      header = line.trim();
      continue;
    }

    const openMatch = line.match(SUBGRAPH_OPEN_RE);
    if (openMatch) {
      const { id, title } = parseSubgraphHeader(openMatch[1], autoIndex);
      if (!BARE_ID_RE.test(openMatch[1].trim())) autoIndex++;
      const subgraph: Subgraph = {
        id,
        title,
        parentId: currentParentId(),
        direction: null,
        nodeIds: [],
      };
      subgraphs.push(subgraph);
      stack.push(subgraph);
      continue;
    }

    if (SUBGRAPH_END_RE.test(line)) {
      stack.pop();
      continue;
    }

    const directionMatch = line.match(DIRECTION_RE);
    if (directionMatch) {
      const current = stack[stack.length - 1];
      if (current) current.direction = directionMatch[1];
      continue;
    }

    const keyword = line.trim().split(/\s+/)[0]?.toLowerCase();
    if (keyword && EXTRA_KEYWORDS.has(keyword)) {
      extras.push(line.trim());
      continue;
    }

    const tokens = tokenizeLine(line);
    if (!tokens) {
      extras.push(line.trim());
      continue;
    }

    // Tokens alternate between groups of nodes (joined by `&`) and connectors,
    // so `A & B --> C --> D` becomes A->C, B->C, C->D.
    const groups: NodeToken[][] = [];
    const connectors: string[] = [];
    let group: NodeToken[] = [];

    for (const token of tokens) {
      if (token.kind === "node") {
        registerNode(token);
        group.push(token);
      } else if (token.kind === "connector") {
        groups.push(group);
        group = [];
        connectors.push(token.text);
      }
    }
    groups.push(group);

    for (let i = 0; i < connectors.length; i++) {
      for (const from of groups[i]) {
        for (const to of groups[i + 1] ?? []) {
          edges.push({ from: from.id, to: to.id, connector: connectors[i] });
        }
      }
    }
  }

  const byId = new Map(subgraphs.map((sg) => [sg.id, sg]));
  for (const node of nodes.values()) {
    if (node.parentId === null) continue;
    byId.get(node.parentId)?.nodeIds.push(node.id);
  }

  return {
    kind: "flowchart",
    source,
    preamble,
    header: header || "flowchart TD",
    nodes: Array.from(nodes.values()),
    edges,
    subgraphs,
    extras,
  };
}
