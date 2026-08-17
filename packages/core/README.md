# @solflow/core

Framework-agnostic parsing and collapse-engine for Mermaid diagrams. It parses
`flowchart`, `erDiagram`, and `mindmap` sources into a semantic model, tracks
which regions (subgraphs, entities, branches) are collapsed, and re-renders
back to Mermaid source with collapsed regions replaced by single nodes.

If you're building with React, use [`@solflow/react`](https://www.npmjs.com/package/@solflow/react)
instead — it wraps this package with a ready-to-use component.

## Install

```bash
npm install @solflow/core
```

## Usage

```ts
import { parseDiagram, renderDiagram, collapsibleRegions } from "@solflow/core";

const diagram = parseDiagram(source); // source is Mermaid text
const collapsed = new Set<string>(["someSubgraphId"]);

const mermaidSource = renderDiagram(diagram, collapsed);
const regions = collapsibleRegions(diagram, collapsed);
```

## License

MIT
