import { forEachIdentifier } from "./text";
import type { ParsedDiagram, Subgraph } from "./types";

const SUBGRAPH_OPEN_RE = /^\s*subgraph\b(.*)$/;
const SUBGRAPH_END_RE = /^\s*end\s*$/;
const BARE_ID_RE = /^[A-Za-z0-9_]+$/;
const DIRECTIVE_KEYWORDS = new Set(["style", "class", "classdef", "click", "linkstyle", "direction"]);

interface OpenSubgraph {
  id: string;
  title: string;
  parentId: string | null;
  headerLine: number;
  nodeIds: Set<string>;
}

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

export function parseSubgraphs(source: string): ParsedDiagram {
  const lines = source.split(/\r?\n/);
  const header = lines.find((line) => line.trim().length > 0)?.trim() ?? "";

  const stack: OpenSubgraph[] = [];
  const finished: Subgraph[] = [];
  const lineOwner: Array<string | null> = [];
  // A node belongs to whichever subgraph first references it; later mentions from a
  // sibling subgraph's edges don't relocate it, matching how Mermaid itself clusters nodes.
  const nodeOwner = new Map<string, string>();
  let autoIndex = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    lineOwner.push(stack.length > 0 ? stack[stack.length - 1].id : null);

    const openMatch = line.match(SUBGRAPH_OPEN_RE);
    if (openMatch) {
      const { id, title } = parseSubgraphHeader(openMatch[1], autoIndex);
      if (!BARE_ID_RE.test(openMatch[1].trim())) autoIndex++;
      stack.push({
        id,
        title,
        parentId: stack.length > 0 ? stack[stack.length - 1].id : null,
        headerLine: i,
        nodeIds: new Set(),
      });
      continue;
    }

    if (SUBGRAPH_END_RE.test(line)) {
      const open = stack.pop();
      if (!open) continue;
      finished.push({
        id: open.id,
        title: open.title,
        parentId: open.parentId,
        headerLine: open.headerLine,
        endLine: i,
        nodeIds: Array.from(open.nodeIds),
      });
      const parent = stack[stack.length - 1];
      if (parent) {
        for (const nodeId of open.nodeIds) parent.nodeIds.add(nodeId);
        parent.nodeIds.add(open.id);
      }
      continue;
    }

    if (stack.length === 0) continue;

    const firstWord = line.trim().split(/\s+/)[0]?.toLowerCase();
    if (firstWord && DIRECTIVE_KEYWORDS.has(firstWord)) continue;

    forEachIdentifier(line, (id) => {
      if (nodeOwner.has(id)) return;
      nodeOwner.set(id, stack[stack.length - 1].id);
      stack[stack.length - 1].nodeIds.add(id);
    });
  }

  finished.sort((a, b) => a.headerLine - b.headerLine);

  return { source, header, subgraphs: finished, lineOwner };
}
