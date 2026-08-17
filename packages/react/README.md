# @solflow/react

A React component that renders Mermaid diagrams (`flowchart`, `erDiagram`,
`mindmap`) with collapsible/expandable regions. Hovering a subgraph, entity,
or mindmap branch reveals a +/− button that collapses or expands it in place.

## Install

```bash
npm install @solflow/react
```

Requires `react` and `react-dom` `^19.0.0` as peer dependencies.

## Usage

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

## Props

| Prop        | Type     | Description                          |
| ----------- | -------- | ------------------------------------- |
| `source`    | `string` | Mermaid diagram source (required)     |
| `className` | `string` | Optional class applied to the wrapper |

## License

MIT
