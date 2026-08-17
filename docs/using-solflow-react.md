# Using `@solflow/react` in a React app

`@solflow/react` renders Mermaid `flowchart`, `erDiagram`, and `mindmap`
diagrams with hover-revealed +/− buttons that collapse or expand a subgraph,
an entity's attributes, or a mindmap branch in place. This guide covers
installing and using it in any React app (Next.js, Vite, Create React App,
etc.) that isn't part of this monorepo.

## Install

```bash
npm install @solflow/react
```

`@solflow/core` is pulled in automatically as a dependency — you don't need
to install it separately unless you want its parsing/rendering functions
directly (see [Using `@solflow/core` directly](#using-solflowcore-directly)).

Peer dependencies — install if your app doesn't already have them:

```bash
npm install react@^19.0.0 react-dom@^19.0.0
```

## Basic usage

```tsx
import { MermaidFlow } from "@solflow/react";

const source = `flowchart TD
  subgraph frontend[Frontend]
    UI --> Router
  end
  Router --> API
`;

export function Diagram() {
  return <MermaidFlow source={source} />;
}
```

Every `subgraph` in a flowchart, every entity in an `erDiagram`, and every
branch (any node with children) in a `mindmap` gets a hover-revealed +/−
toggle. Clicking it collapses that region to a single box, or expands it back.

### Props

| Prop        | Type     | Required | Description                                    |
| ----------- | -------- | -------- | ----------------------------------------------- |
| `source`    | `string` | yes      | Raw Mermaid diagram source.                      |
| `className` | `string` | no       | Applied to the component's outer `<div>`.        |

## Framework notes

**Next.js (App Router):** `MermaidFlow` is a client component (it uses
`useState`/`useEffect` and manipulates the rendered SVG directly), so any
file that renders it — or the component itself if you re-export it — needs
the `"use client"` directive:

```tsx
"use client";
import { MermaidFlow } from "@solflow/react";
```

Mermaid itself is loaded via a dynamic `import("mermaid")` inside the
component, so it never runs during SSR — no extra config needed beyond the
`"use client"` boundary.

**Vite / Create React App:** works with no extra setup — just install and
import.

## ER diagrams: grouping entities

Mermaid's `erDiagram` has no native clustering syntax, so entity groups are a
Flow-only convention carried in comments — the diagram stays valid Mermaid
whether or not `@solflow` reads the comments:

```
erDiagram
  %% group: Billing & Settlement
  INVOICE { string id PK }
  PAYMENT { string id PK }
  %% endgroup

  CUSTOMER { string id PK }
  CUSTOMER ||--o{ INVOICE : receives
```

When a diagram has groups, `MermaidFlow` renders a small toolbar above the
diagram with one toggle button per group plus "Collapse all" / "Expand all",
in addition to the in-diagram hover buttons. Collapsing a group draws every
entity in it as a single box and rewires any relationship that crossed the
group boundary onto that box.

## Styling

- The toolbar above ER diagrams (group buttons, "Collapse all"/"Expand all")
  lives in a `<div className="flow-groups">` — target it with your own CSS
  to restyle the buttons.
- The in-diagram +/− toggle buttons are plain SVG (`<g class="flow-toggle">`
  containing a `<circle>` and `<text>`) drawn with inline attributes. Override
  them with a CSS rule such as:

  ```css
  .flow-toggle circle {
    fill: #1a1a1a;
    stroke: #666;
  }
  .flow-toggle text {
    fill: #fff;
  }
  ```

## Using `@solflow/core` directly

If you're building a custom renderer (not React, or a different rendering
strategy), use `@solflow/core` on its own:

```bash
npm install @solflow/core
```

```ts
import { parseDiagram, renderDiagram, collapsibleRegions } from "@solflow/core";

const diagram = parseDiagram(source); // source is Mermaid text
const collapsedIds = new Set<string>(["someSubgraphId"]);

const mermaidSource = renderDiagram(diagram, collapsedIds); // feed this to mermaid.render()
const regions = collapsibleRegions(diagram, collapsedIds); // what's collapsible + its current state
```

`parseDiagram` auto-detects `flowchart`, `erDiagram`, or `mindmap` sources and
returns a `Diagram` union typed accordingly. See the
[`@solflow/core` README](https://www.npmjs.com/package/@solflow/core) for the
full API.

## Troubleshooting

- **Nothing renders / blank diagram:** check the browser console — parse or
  render errors from Mermaid are caught and shown as a `<pre role="alert">`
  inside the component instead of thrown, so look there first.
- **Peer dependency warnings on install:** make sure your app's `react` and
  `react-dom` versions are `^19.0.0`; `@solflow/react` doesn't support React 18.
- **Toggle buttons don't appear:** they're revealed on hover over a
  subgraph/entity/branch — make sure nothing in your CSS sets
  `pointer-events: none` on the SVG.
