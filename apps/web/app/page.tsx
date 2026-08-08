import { MermaidFlow } from "@flow/react";

const sample = `flowchart TD
  subgraph frontend[Frontend]
    UI --> Store
    Store --> API
  end
  subgraph backend[Backend]
    API --> DB
    API --> Cache
  end
  User --> UI
  DB --> Report
`;

export default function HomePage() {
  return (
    <main>
      <h1>Flow</h1>
      <p>Click the +/− button on a subgraph to collapse or expand it.</p>
      <MermaidFlow source={sample} />
    </main>
  );
}
