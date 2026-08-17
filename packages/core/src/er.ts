import { splitFrontmatter } from "./frontmatter";
import type { ErDiagram, ErEntity, ErGroup, ErRelationship } from "./types";

const HEADER_RE = /^erDiagram\b/;
const COMMENT_RE = /^%%/;
/** Entity names start with a letter or underscore, so `---` can't become one. */
const ENTITY_NAME = "[A-Za-z_][A-Za-z0-9_-]*";
/** `CUSTOMER {` or `CUSTOMER["Customer"] {` — the `$` keeps relationship lines out. */
const ENTITY_OPEN_RE = new RegExp(`^(${ENTITY_NAME})(\\[[^\\]]*\\])?\\s*\\{\\s*$`);
const BLOCK_CLOSE_RE = /^\}\s*$/;
/** `CUSTOMER ||--o{ ORDER : places` */
const RELATIONSHIP_RE = new RegExp(
  `^(${ENTITY_NAME})\\s+([|}{o][|}{o.\\-]*)\\s+(${ENTITY_NAME})\\s*:\\s*(.+)$`
);
const STANDALONE_ENTITY_RE = new RegExp(`^(${ENTITY_NAME})(\\[[^\\]]*\\])?\\s*$`);
/** `%% group: Billing & Settlement` opens a band; `%% endgroup` closes it. */
const GROUP_OPEN_RE = /^%%\s*group\s*:\s*(.+?)\s*$/i;
const GROUP_CLOSE_RE = /^%%\s*endgroup\s*$/i;

function slugify(title: string): string {
  return title.replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "").toUpperCase() || "GROUP";
}

export function parseErDiagram(source: string): ErDiagram {
  const { frontmatter, lines } = splitFrontmatter(source);
  const preamble: string[] = [...frontmatter];
  const extras: string[] = [];
  const relationships: ErRelationship[] = [];
  const entities = new Map<string, ErEntity>();
  const groups = new Map<string, ErGroup>();

  let header = "";
  let openEntity: ErEntity | null = null;
  let openGroup: ErGroup | null = null;

  const entityFor = (id: string, headerText?: string): ErEntity => {
    const existing = entities.get(id);
    if (existing) {
      // A later alias declaration wins over a bare mention from a relationship.
      if (headerText && headerText !== id && existing.headerText === id) {
        existing.headerText = headerText;
      }
      return existing;
    }
    const created: ErEntity = { id, headerText: headerText ?? id, attributes: [], groupId: null };
    entities.set(id, created);
    return created;
  };

  /** Only a declaration joins a group — a bare mention in a relationship doesn't. */
  const declare = (id: string, headerText: string): ErEntity => {
    const entity = entityFor(id, headerText);
    if (openGroup && entity.groupId === null) {
      entity.groupId = openGroup.id;
      openGroup.entityIds.push(id);
    }
    return entity;
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (line.length === 0) continue;

    if (openEntity) {
      if (BLOCK_CLOSE_RE.test(line)) openEntity = null;
      else openEntity.attributes.push(line);
      continue;
    }

    const groupOpen = GROUP_OPEN_RE.exec(line);
    if (groupOpen) {
      const title = groupOpen[1];
      let id = slugify(title);
      // The group is emitted as an entity when collapsed, so it needs a free name.
      while (entities.has(id) || groups.has(id)) id = `${id}_GROUP`;
      openGroup = { id, title, entityIds: [] };
      groups.set(id, openGroup);
      continue;
    }

    if (GROUP_CLOSE_RE.test(line)) {
      openGroup = null;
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
      openEntity = declare(open[1], `${open[1]}${open[2] ?? ""}`);
      continue;
    }

    const relationship = RELATIONSHIP_RE.exec(line);
    if (relationship) {
      entityFor(relationship[1]);
      entityFor(relationship[3]);
      relationships.push({
        from: relationship[1],
        connector: relationship[2],
        to: relationship[3],
        label: relationship[4],
      });
      continue;
    }

    const standalone = STANDALONE_ENTITY_RE.exec(line);
    if (standalone) {
      declare(standalone[1], `${standalone[1]}${standalone[2] ?? ""}`);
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
    groups: Array.from(groups.values()),
    relationships,
    extras,
  };
}

function escapeLabel(title: string): string {
  return title.replace(/"/g, "&quot;");
}

/**
 * Maps any entity id to the box that currently stands for it: itself when
 * visible, or the collapsed group hiding it.
 */
export function createErRepresentativeResolver(
  diagram: ErDiagram,
  collapsedIds: Iterable<string>
): (id: string) => string {
  const collapsed = new Set(collapsedIds);
  const groupOf = new Map(diagram.entities.map((entity) => [entity.id, entity.groupId]));

  return (id: string): string => {
    const groupId = groupOf.get(id) ?? null;
    return groupId !== null && collapsed.has(groupId) ? groupId : id;
  };
}

/**
 * Re-emits the diagram with the given entities shrunk to a bare box and the
 * given groups drawn as a single entity each.
 *
 * A collapsed entity keeps its identity, so its relationships land exactly
 * where they did before. A collapsed group replaces its members, so every
 * relationship endpoint inside it is rewired onto the group box; relationships
 * with both ends in the same box are internal and dropped.
 */
export function renderErDiagram(diagram: ErDiagram, collapsedIds: Iterable<string>): string {
  const collapsed = new Set(collapsedIds);
  const representativeOf = createErRepresentativeResolver(diagram, collapsed);
  const groupById = new Map(diagram.groups.map((group) => [group.id, group]));
  const indent = "  ";
  const out: string[] = [...diagram.preamble, diagram.header];

  const emittedGroups = new Set<string>();
  for (const entity of diagram.entities) {
    const box = representativeOf(entity.id);
    if (box !== entity.id) {
      // Hidden inside a collapsed group: the group box stands in, once.
      if (emittedGroups.has(box)) continue;
      emittedGroups.add(box);
      const group = groupById.get(box);
      if (group) {
        const label = `${group.title} (${group.entityIds.length})`;
        out.push(`${indent}${group.id}["${escapeLabel(label)}"]`);
      }
      continue;
    }

    if (entity.attributes.length === 0 || collapsed.has(entity.id)) {
      out.push(`${indent}${entity.headerText}`);
      continue;
    }
    out.push(`${indent}${entity.headerText} {`);
    for (const attribute of entity.attributes) out.push(`${indent}${indent}${attribute}`);
    out.push(`${indent}}`);
  }

  const seen = new Set<string>();
  for (const relationship of diagram.relationships) {
    const from = representativeOf(relationship.from);
    const to = representativeOf(relationship.to);
    if (from === to && from !== relationship.from) continue;

    // Many crossing relationships collapse onto the same pair of boxes.
    const key = `${from} ${relationship.connector} ${to}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const label = from === relationship.from && to === relationship.to ? relationship.label : '""';
    out.push(`${indent}${key} : ${label}`);
  }

  for (const extra of diagram.extras) out.push(`${indent}${extra}`);

  return out.join("\n");
}
