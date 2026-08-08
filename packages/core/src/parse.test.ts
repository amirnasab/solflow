import { describe, expect, it } from "vitest";
import { parseSubgraphs } from "./parse";
import { renderCollapsed } from "./render";

/** Edges of a rendered diagram, as `from connector to` strings. */
function edgesOf(rendered: string): string[] {
  return rendered
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => /(--|==|-\.|\.-|~~)/.test(line) && !line.startsWith("subgraph"));
}

/** Maps each subgraph id to the ids declared directly inside its block. */
function membersOf(rendered: string): Map<string, string[]> {
  const result = new Map<string, string[]>();
  const stack: string[] = [];

  for (const raw of rendered.split("\n")) {
    const line = raw.trim();
    const open = line.match(/^subgraph\s+([A-Za-z0-9_]+)/);
    if (open) {
      stack.push(open[1]);
      result.set(open[1], []);
      continue;
    }
    if (line === "end") {
      stack.pop();
      continue;
    }
    const declaration = line.match(/^([A-Za-z0-9_]+)(?:[[({>]|$)/);
    const current = stack[stack.length - 1];
    if (declaration && current && !/(--|==|-\.|\.-|~~)/.test(line)) {
      result.get(current)!.push(declaration[1]);
    }
  }
  return result;
}

const demo = [
  "flowchart TD",
  "  subgraph frontend[Frontend]",
  "    UI --> Store",
  "    Store --> API",
  "  end",
  "  subgraph backend[Backend]",
  "    API --> DB",
  "    API --> Cache",
  "  end",
  "  User --> UI",
  "  DB --> Report",
].join("\n");

describe("parseSubgraphs", () => {
  it("reads ids, titles and direct membership", () => {
    const diagram = parseSubgraphs(demo);
    expect(diagram.header).toBe("flowchart TD");

    const frontend = diagram.subgraphs.find((sg) => sg.id === "frontend")!;
    const backend = diagram.subgraphs.find((sg) => sg.id === "backend")!;
    expect(frontend.title).toBe("Frontend");
    expect(frontend.parentId).toBeNull();
    // API is first seen inside frontend, so it stays a frontend member.
    expect(frontend.nodeIds).toEqual(["UI", "Store", "API"]);
    expect(backend.nodeIds).toEqual(["DB", "Cache"]);
  });

  it("assigns an auto id when only a title is given", () => {
    const diagram = parseSubgraphs(["flowchart TD", "  subgraph Group One", "    A --> B", "  end"].join("\n"));
    expect(diagram.subgraphs[0].id).toBe("subGraph0");
    expect(diagram.subgraphs[0].title).toBe("Group One");
  });

  it("records nesting as a tree", () => {
    const diagram = parseSubgraphs(
      [
        "flowchart TD",
        "  subgraph outer[Outer]",
        "    subgraph inner[Inner]",
        "      A --> B",
        "    end",
        "    B --> C",
        "  end",
      ].join("\n")
    );

    const outer = diagram.subgraphs.find((sg) => sg.id === "outer")!;
    const inner = diagram.subgraphs.find((sg) => sg.id === "inner")!;
    expect(inner.parentId).toBe("outer");
    expect(outer.parentId).toBeNull();
    expect(inner.nodeIds).toEqual(["A", "B"]);
    expect(outer.nodeIds).toEqual(["C"]);
  });

  it("keeps node shapes and edge labels", () => {
    const diagram = parseSubgraphs(
      ["flowchart LR", '  A["Start"] -->|yes| B{Choice}', "  B -.-> C((Done))"].join("\n")
    );

    expect(diagram.nodes.map((n) => n.text)).toEqual(['A["Start"]', "B{Choice}", "C((Done))"]);
    expect(diagram.edges).toEqual([
      { from: "A", to: "B", connector: "-->|yes|" },
      { from: "B", to: "C", connector: "-.->" },
    ]);
  });

  it("normalises inline edge labels and expands chains and & groups", () => {
    const diagram = parseSubgraphs(
      ["flowchart TD", "  A -- go --> B --> C", "  D & E --> F"].join("\n")
    );

    expect(diagram.edges).toEqual([
      { from: "A", to: "B", connector: "-->|go|" },
      { from: "B", to: "C", connector: "-->" },
      { from: "D", to: "F", connector: "-->" },
      { from: "E", to: "F", connector: "-->" },
    ]);
  });

  it("captures a subgraph's direction", () => {
    const diagram = parseSubgraphs(
      ["flowchart TD", "  subgraph a[A]", "    direction LR", "    X --> Y", "  end"].join("\n")
    );
    expect(diagram.subgraphs[0].direction).toBe("LR");
  });
});

describe("renderCollapsed", () => {
  it("keeps every node and edge when nothing is collapsed", () => {
    const rendered = renderCollapsed(parseSubgraphs(demo), []);
    const members = membersOf(rendered);

    expect(members.get("frontend")).toEqual(["UI", "Store", "API"]);
    expect(members.get("backend")).toEqual(["DB", "Cache"]);
    expect(edgesOf(rendered)).toEqual([
      "UI --> Store",
      "Store --> API",
      "API --> DB",
      "API --> Cache",
      "User --> UI",
      "DB --> Report",
    ]);
  });

  it("redirects both incoming and outgoing edges to the collapsed box", () => {
    const rendered = renderCollapsed(parseSubgraphs(demo), ["frontend"]);

    // Incoming: User pointed at UI, which is now inside the frontend box.
    // Outgoing: API pointed at DB and Cache, so the arrows now leave frontend.
    expect(edgesOf(rendered)).toEqual([
      "frontend --> DB",
      "frontend --> Cache",
      "User --> frontend",
      "DB --> Report",
    ]);
  });

  it("draws the collapsed subgraph as a node outside any sibling cluster", () => {
    const rendered = renderCollapsed(parseSubgraphs(demo), ["frontend"]);
    const members = membersOf(rendered);

    expect(members.has("frontend")).toBe(false);
    expect(rendered).toContain('frontend["Frontend"]');
    // backend keeps its own members and does not swallow the collapsed box.
    expect(members.get("backend")).toEqual(["DB", "Cache"]);
  });

  it("drops edges that are internal to a collapsed subgraph", () => {
    const rendered = renderCollapsed(parseSubgraphs(demo), ["frontend"]);
    expect(rendered).not.toContain("UI");
    expect(rendered).not.toContain("Store");
  });

  it("merges edges that collapse onto the same pair", () => {
    const source = [
      "flowchart TD",
      "  subgraph sg[Group]",
      "    A --> B",
      "  end",
      "  A --> Out",
      "  B --> Out",
    ].join("\n");

    expect(edgesOf(renderCollapsed(parseSubgraphs(source), ["sg"]))).toEqual(["sg --> Out"]);
  });

  it("collapsing a parent subsumes its nested subgraphs", () => {
    const source = [
      "flowchart TD",
      "  subgraph outer[Outer]",
      "    subgraph inner[Inner]",
      "      A --> B",
      "    end",
      "  end",
      "  X --> A",
    ].join("\n");

    const rendered = renderCollapsed(parseSubgraphs(source), ["outer"]);
    expect(rendered).not.toContain("inner");
    expect(edgesOf(rendered)).toEqual(["X --> outer"]);
  });

  it("collapses a nested subgraph in place, inside its still-expanded parent", () => {
    const source = [
      "flowchart TD",
      "  subgraph outer[Outer]",
      "    subgraph inner[Inner]",
      "      A --> B",
      "    end",
      "    B --> C",
      "  end",
      "  X --> A",
    ].join("\n");

    const rendered = renderCollapsed(parseSubgraphs(source), ["inner"]);
    // The inner box stays clustered within outer rather than escaping to the top level.
    expect(membersOf(rendered).get("outer")).toEqual(["C", "inner"]);
    expect(edgesOf(rendered)).toEqual(["inner --> C", "X --> inner"]);
  });

  it("preserves edge labels and connector styles when rewiring", () => {
    const source = [
      "flowchart TD",
      "  subgraph sg[Group]",
      "    A --> B",
      "  end",
      "  X -.->|retry| A",
      "  B ==> Y",
    ].join("\n");

    expect(edgesOf(renderCollapsed(parseSubgraphs(source), ["sg"]))).toEqual([
      "X -.->|retry| sg",
      "sg ==> Y",
    ]);
  });

  it("keeps a node's shape when it is not collapsed", () => {
    const source = ["flowchart TD", "  subgraph sg[Group]", "    A --> B", "  end", '  Out["Result"] --> A'].join(
      "\n"
    );

    const rendered = renderCollapsed(parseSubgraphs(source), ["sg"]);
    expect(rendered).toContain('Out["Result"]');
    expect(edgesOf(rendered)).toEqual(["Out --> sg"]);
  });

  it("round-trips back to the original structure when re-expanded", () => {
    const diagram = parseSubgraphs(demo);
    const collapsed = renderCollapsed(diagram, ["frontend"]);
    const reexpanded = renderCollapsed(diagram, []);

    expect(collapsed).not.toBe(reexpanded);
    expect(reexpanded).toBe(renderCollapsed(parseSubgraphs(demo), []));
    expect(membersOf(reexpanded).get("frontend")).toEqual(["UI", "Store", "API"]);
  });

  it("rewires edges across three levels of nesting", () => {
    const source = [
      "flowchart TD",
      "  subgraph backend[Backend]",
      "    subgraph api[API Layer]",
      "      Gateway --> Handler",
      "    end",
      "    subgraph data[Data Layer]",
      "      Handler --> DB",
      "    end",
      "    Handler --> Queue",
      "  end",
      "  Store --> Gateway",
      "  DB --> Report",
    ].join("\n");

    const diagram = parseSubgraphs(source);

    // Collapsing the innermost box only pulls in its own members. Handler belongs
    // to api, so its edge into DB now crosses into the collapsed data box.
    expect(edgesOf(renderCollapsed(diagram, ["data"]))).toEqual([
      "Gateway --> Handler",
      "Handler --> data",
      "Handler --> Queue",
      "Store --> Gateway",
      "data --> Report",
    ]);

    // Collapsing the outermost swallows every descendant, inside and out.
    expect(edgesOf(renderCollapsed(diagram, ["backend"]))).toEqual([
      "Store --> backend",
      "backend --> Report",
    ]);

    // A sibling collapse leaves the other branch fully intact.
    expect(edgesOf(renderCollapsed(diagram, ["api"]))).toEqual([
      "api --> DB",
      "api --> Queue",
      "Store --> api",
      "DB --> Report",
    ]);
  });

  it("keeps a collapsed box nested in its grandparent", () => {
    const source = [
      "flowchart TD",
      "  subgraph backend[Backend]",
      "    subgraph data[Data Layer]",
      "      DB --> Replica",
      "    end",
      "    Queue",
      "  end",
    ].join("\n");

    const members = membersOf(renderCollapsed(parseSubgraphs(source), ["data"]));
    expect(members.get("backend")).toEqual(["Queue", "data"]);
    expect(members.has("data")).toBe(false);
  });

  it("drops styling that targets hidden nodes but keeps the rest", () => {
    const source = [
      "flowchart TD",
      "  subgraph sg[Group]",
      "    A --> B",
      "  end",
      "  X --> A",
      "  style A fill:#f00",
      "  style X fill:#0f0",
      "  linkStyle 0 stroke:#00f",
    ].join("\n");

    const rendered = renderCollapsed(parseSubgraphs(source), ["sg"]);
    expect(rendered).not.toContain("style A");
    expect(rendered).not.toContain("linkStyle");
    expect(rendered).toContain("style X fill:#0f0");
  });
});
