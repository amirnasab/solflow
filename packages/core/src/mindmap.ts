import { splitFrontmatter } from "./frontmatter";
import type { MindmapDiagram, MindmapNode } from "./types";

const HEADER_RE = /^mindmap\b/;
const COMMENT_RE = /^%%/;
/** `::icon(fa fa-book)` and `:::className` decorate the node above them. */
const DECORATOR_RE = /^::/;

/** Longest delimiters first, so `((circle))` isn't mistaken for `(rounded)`. */
const SHAPES: Array<[open: string, close: string]> = [
  ["))", "(("],
  ["((", "))"],
  ["{{", "}}"],
  ["[[", "]]"],
  [")", "("],
  ["[", "]"],
  ["(", ")"],
];

/** Strips a node's shape delimiters: `root((Engineering))` -> `Engineering`. */
export function mindmapLabel(text: string): string {
  for (const [open, close] of SHAPES) {
    const start = text.indexOf(open);
    if (start === -1 || !text.endsWith(close)) continue;
    const inner = text.slice(start + open.length, text.length - close.length).trim();
    if (inner.length > 0) return inner;
  }
  return text.trim();
}

export function parseMindmap(source: string): MindmapDiagram {
  const { frontmatter, lines } = splitFrontmatter(source);
  const preamble: string[] = [...frontmatter];
  const nodes: MindmapNode[] = [];
  const byId = new Map<string, MindmapNode>();
  /** Open ancestors, shallowest first. */
  const stack: MindmapNode[] = [];

  let header = "";

  for (const raw of lines) {
    if (raw.trim().length === 0) continue;
    const trimmed = raw.trim();

    if (COMMENT_RE.test(trimmed)) {
      preamble.push(trimmed);
      continue;
    }

    if (!header && HEADER_RE.test(trimmed)) {
      header = trimmed;
      continue;
    }

    if (DECORATOR_RE.test(trimmed)) {
      nodes[nodes.length - 1]?.decorators.push(raw);
      continue;
    }

    const indent = raw.length - raw.trimStart().length;
    while (stack.length > 0 && stack[stack.length - 1].indent >= indent) stack.pop();

    const parent = stack[stack.length - 1] ?? null;
    const node: MindmapNode = {
      id: `m${nodes.length}`,
      raw,
      label: mindmapLabel(trimmed),
      indent,
      parentId: parent?.id ?? null,
      childIds: [],
      decorators: [],
    };

    parent?.childIds.push(node.id);
    nodes.push(node);
    byId.set(node.id, node);
    stack.push(node);
  }

  return { kind: "mindmap", source, preamble, header: header || "mindmap", nodes };
}

/**
 * The nodes still on screen, in the order they are emitted. Mermaid numbers
 * mindmap nodes sequentially (`node_0`, `node_1`, …) in that same order, so a
 * node's position here is what ties it to its rendered element.
 */
export function visibleMindmapNodes(
  diagram: MindmapDiagram,
  collapsedIds: Iterable<string>
): MindmapNode[] {
  const collapsed = new Set(collapsedIds);
  const byId = new Map(diagram.nodes.map((node) => [node.id, node]));

  const hiddenByAncestor = (node: MindmapNode): boolean => {
    let parentId = node.parentId;
    while (parentId !== null) {
      if (collapsed.has(parentId)) return true;
      parentId = byId.get(parentId)?.parentId ?? null;
    }
    return false;
  };

  return diagram.nodes.filter((node) => !hiddenByAncestor(node));
}

/**
 * Re-emits the mindmap with the given nodes' subtrees hidden. A collapsed node
 * stays visible — only its descendants drop out — and since whole subtrees are
 * removed the remaining lines keep a consistent indentation tree.
 */
export function renderMindmap(diagram: MindmapDiagram, collapsedIds: Iterable<string>): string {
  const out: string[] = [...diagram.preamble, diagram.header];
  for (const node of visibleMindmapNodes(diagram, collapsedIds)) {
    out.push(node.raw);
    out.push(...node.decorators);
  }
  return out.join("\n");
}
