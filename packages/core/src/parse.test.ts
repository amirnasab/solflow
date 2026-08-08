import { describe, expect, it } from "vitest";
import { parseSubgraphs } from "./parse.js";
import { renderCollapsed } from "./render.js";

describe("parseSubgraphs", () => {
  it("finds a single subgraph with an explicit id and title", () => {
    const source = [
      "flowchart TD",
      '  subgraph sg1["Group 1"]',
      "    A --> B",
      "  end",
      "  X --> A",
    ].join("\n");

    const diagram = parseSubgraphs(source);
    expect(diagram.header).toBe("flowchart TD");
    expect(diagram.subgraphs).toHaveLength(1);
    expect(diagram.subgraphs[0]).toMatchObject({
      id: "sg1",
      title: "Group 1",
      parentId: null,
      nodeIds: expect.arrayContaining(["A", "B"]),
    });
  });

  it("assigns an auto id when only a title is given", () => {
    const source = ["flowchart TD", "  subgraph Group One", "    A --> B", "  end"].join("\n");
    const diagram = parseSubgraphs(source);
    expect(diagram.subgraphs[0].id).toBe("subGraph0");
    expect(diagram.subgraphs[0].title).toBe("Group One");
  });

  it("aggregates nested subgraph node ids up to the parent", () => {
    const source = [
      "flowchart TD",
      "  subgraph outer[Outer]",
      "    subgraph inner[Inner]",
      "      A --> B",
      "    end",
      "    B --> C",
      "  end",
    ].join("\n");

    const diagram = parseSubgraphs(source);
    const outer = diagram.subgraphs.find((sg) => sg.id === "outer")!;
    const inner = diagram.subgraphs.find((sg) => sg.id === "inner")!;
    expect(inner.parentId).toBe("outer");
    expect(inner.nodeIds.sort()).toEqual(["A", "B"]);
    expect(outer.nodeIds.sort()).toEqual(["A", "B", "C", "inner"]);
  });
});

describe("renderCollapsed", () => {
  it("collapses a subgraph and rewires boundary edges", () => {
    const source = [
      "flowchart TD",
      "  subgraph sg1[Group 1]",
      "    A --> B",
      "    B --> C",
      "  end",
      "  X --> A",
      "  C --> Y",
    ].join("\n");

    const diagram = parseSubgraphs(source);
    const result = renderCollapsed(diagram, ["sg1"]);
    const lines = result.split("\n").map((l) => l.trim());

    expect(lines).toContain('sg1["Group 1"]');
    expect(lines).toContain("X --> sg1");
    expect(lines).toContain("sg1 --> Y");
    expect(lines.some((l) => l.includes("A --> B"))).toBe(false);
    expect(lines.some((l) => l.includes("B --> C"))).toBe(false);
  });

  it("returns the original source when nothing is collapsed", () => {
    const source = ["flowchart TD", "  subgraph sg1[Group 1]", "    A --> B", "  end"].join("\n");
    const diagram = parseSubgraphs(source);
    expect(renderCollapsed(diagram, [])).toBe(source);
  });

  it("collapsing an ancestor implicitly hides its nested subgraph", () => {
    const source = [
      "flowchart TD",
      "  subgraph outer[Outer]",
      "    subgraph inner[Inner]",
      "      A --> B",
      "    end",
      "  end",
      "  X --> A",
    ].join("\n");

    const diagram = parseSubgraphs(source);
    const result = renderCollapsed(diagram, ["outer"]);
    const lines = result.split("\n").map((l) => l.trim());

    expect(lines).toContain('outer["Outer"]');
    expect(lines.some((l) => l.startsWith("inner"))).toBe(false);
    expect(lines).toContain("X --> outer");
  });

  it("does not rewrite identifiers inside labels", () => {
    const source = [
      "flowchart TD",
      "  subgraph sg1[Group 1]",
      "    A --> B",
      "  end",
      '  X["References A in a label"] --> A',
    ].join("\n");

    const diagram = parseSubgraphs(source);
    const result = renderCollapsed(diagram, ["sg1"]);
    expect(result).toContain('X["References A in a label"] --> sg1');
  });
});
