import { MermaidFlow } from "@solflow/react";

const flowchart = `flowchart TD
  User([User]) --> CDN

  subgraph edge[Edge Layer]
    CDN[CDN] --> LB[Load Balancer]
  end

  subgraph frontend[Frontend]
    direction TB
    LB --> UI[Web UI]
    UI --> Router[Router]
    Router --> Store[(State Store)]
    subgraph widgets[Widgets]
      Chart[Chart] --> Legend[Legend]
      Table[Table]
    end
    Store --> Chart
    Store --> Table
  end

  subgraph backend[Backend]
    subgraph api[API Layer]
      Gateway[API Gateway] --> Auth{Authorized?}
      Auth -->|yes| Handler[Request Handler]
      Auth -->|no| Reject[401 Reject]
    end
    subgraph data[Data Layer]
      Handler --> Cache[(Redis)]
      Handler --> DB[(Postgres)]
      DB --> Replica[(Read Replica)]
    end
    Handler --> Queue[[Job Queue]]
  end

  subgraph workers[Workers]
    Queue --> Emailer[Emailer]
    Queue --> Reporter[Reporter]
    Reporter --> DB
  end

  Store --> Gateway
  Cache --> Metrics[Metrics]
  Emailer --> Metrics
  Metrics --> Dashboard[Ops Dashboard]
`;

const erd = `erDiagram
  CUSTOMER ||--o{ ORDER : places
  CUSTOMER ||--o{ INVOICE : receives
  CUSTOMER {
    string id PK
    string name
    string email
    string phone
    datetime created_at
  }
  ORDER ||--|{ LINE_ITEM : contains
  ORDER {
    string id PK
    string customer_id FK
    datetime placed_at
    string status
    float total
  }
  LINE_ITEM {
    string id PK
    string order_id FK
    string product_id FK
    int quantity
    float unit_price
  }
  PRODUCT ||--o{ LINE_ITEM : "appears in"
  PRODUCT {
    string id PK
    string sku
    string name
    float price
    int stock
  }
  INVOICE {
    string id PK
    string order_id FK
    datetime issued_at
    float amount
  }
  ORDER ||--|| INVOICE : generates
`;

const mindmap = `mindmap
  root((Engineering))
    Frontend
      Frameworks
        React
        Vue
        Svelte
      Styling
        CSS Modules
        Tailwind
        CSS-in-JS
      Tooling
        Vite
        Webpack
        esbuild
    Backend
      Languages
        TypeScript
        Go
        Rust
      Storage
        Postgres
        Redis
        Object Storage
      Messaging
        Kafka
        RabbitMQ
    Infrastructure
      Compute
        Kubernetes
        Serverless
        Virtual Machines
      Delivery
        CI Pipelines
        Feature Flags
        Canary Releases
      Observability
        Metrics
        Tracing
        Logging
    Practices
      Testing
        Unit
        Integration
        End to end
      Review
        Pair Programming
        Code Review
      Documentation
        Decision Records
        Runbooks
`;

export default function HomePage() {
  return (
    <main style={{ padding: "2rem", fontFamily: "system-ui, sans-serif" }}>
      <h1>Flow</h1>
      <p>Click the +/− button on a box to collapse or expand it.</p>

      <h2>Flowchart — collapse by subgraph</h2>
      <MermaidFlow source={flowchart} />

      <h2>ER diagram — collapse an entity&rsquo;s attributes</h2>
      <MermaidFlow source={erd} />

      <h2>Mindmap — collapse a branch&rsquo;s subtree</h2>
      <MermaidFlow source={mindmap} />
    </main>
  );
}
