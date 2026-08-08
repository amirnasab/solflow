import type { ErDiagram, ErEntity } from "./types";

const HEADER_RE = /^erDiagram\b/;
const COMMENT_RE = /^%%/;
/** `CUSTOMER {` or `CUSTOMER["Customer"] {` — the `$` keeps relationship lines out. */
const ENTITY_OPEN_RE = /^([A-Za-z0-9_-]+)(\[[^\]]*\])?\s*\{\s*$/;
const BLOCK_CLOSE_RE = /^\}\s*$/;
/** `CUSTOMER ||--o{ ORDER : places` */
const RELATIONSHIP_RE = /^([A-Za-z0-9_-]+)\s+([|}{o][|}{o.\-]*)\s+([A-Za-z0-9_-]+)\s*:\s*(.+)$/;
const STANDALONE_ENTITY_RE = /^([A-Za-z0-9_-]+)(\[[^\]]*\])?\s*$/;

export function parseErDiagram(source: string): ErDiagram {
  const preamble: string[] = [];
  const extras: string[] = [];
  const relationships: string[] = [];
  const entities = new Map<string, ErEntity>();

  let header = "";
  let openEntity: ErEntity | null = null;

  const entityFor = (id: string, headerText?: string): ErEntity => {
    const existing = entities.get(id);
    if (existing) {
      // A later alias declaration wins over a bare mention from a relationship.
      if (headerText && headerText !== id && existing.headerText === id) {
        existing.headerText = headerText;
      }
      return existing;
    }
    const created: ErEntity = { id, headerText: headerText ?? id, attributes: [] };
    entities.set(id, created);
    return created;
  };

  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.length === 0) continue;

    if (openEntity) {
      if (BLOCK_CLOSE_RE.test(line)) openEntity = null;
      else openEntity.attributes.push(line);
      continue;
    }

    if (COMMENT_RE.test(line)) {
      preamble.push(line);
      continue;
    }

    if (!header && HEADER_RE.test(line)) {
      header = line;
      continue;
    }

    const open = ENTITY_OPEN_RE.exec(line);
    if (open) {
      openEntity = entityFor(open[1], `${open[1]}${open[2] ?? ""}`);
      continue;
    }

    const relationship = RELATIONSHIP_RE.exec(line);
    if (relationship) {
      entityFor(relationship[1]);
      entityFor(relationship[3]);
      relationships.push(line);
      continue;
    }

    const standalone = STANDALONE_ENTITY_RE.exec(line);
    if (standalone) {
      entityFor(standalone[1], `${standalone[1]}${standalone[2] ?? ""}`);
      continue;
    }

    extras.push(line);
  }

  return {
    kind: "er",
    source,
    preamble,
    header: header || "erDiagram",
    entities: Array.from(entities.values()),
    relationships,
    extras,
  };
}

/**
 * Re-emits the diagram with the given entities shrunk to a bare box.
 * Relationships are untouched — an entity keeps its identity when collapsed,
 * so every line between entities still lands exactly where it did before.
 */
export function renderErDiagram(diagram: ErDiagram, collapsedIds: Iterable<string>): string {
  const collapsed = new Set(collapsedIds);
  const indent = "  ";
  const out: string[] = [...diagram.preamble, diagram.header];

  for (const entity of diagram.entities) {
    if (entity.attributes.length === 0 || collapsed.has(entity.id)) {
      out.push(`${indent}${entity.headerText}`);
      continue;
    }
    out.push(`${indent}${entity.headerText} {`);
    for (const attribute of entity.attributes) out.push(`${indent}${indent}${attribute}`);
    out.push(`${indent}}`);
  }

  for (const relationship of diagram.relationships) out.push(`${indent}${relationship}`);
  for (const extra of diagram.extras) out.push(`${indent}${extra}`);

  return out.join("\n");
}
