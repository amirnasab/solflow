import { describe, expect, it } from "vitest";
import { collapsibleRegions, parseDiagram, renderDiagram } from "./diagram";
import { mindmapLabel, parseMindmap, renderMindmap, visibleMindmapNodes } from "./mindmap";

const source = [
  "mindmap",
  "  root((Engineering))",
  "    Frontend",
  "      Frameworks",
  "        React",
  "        Vue",
  "      Styling",
  "        Tailwind",
  "    Backend",
  "      Storage",
  "        Postgres",
].join("\n");

/** Visible node labels, in document order. */
function labelsOf(rendered: string): string[] {
  return rendered
    .split("\n")
    .slice(1)
    .filter((line) => line.trim().length > 0)
    .map((line) => mindmapLabel(line.trim()));
}

describe("mindmapLabel", () => {
  it("strips each shape", () => {
    expect(mindmapLabel("root((Engineering))")).toBe("Engineering");
    expect(mindmapLabel("id[Square]")).toBe("Square");
    expect(mindmapLabel("id(Rounded)")).toBe("Rounded");
    expect(mindmapLabel("id{{Hexagon}}")).toBe("Hexagon");
    expect(mindmapLabel("id)Cloud(")).toBe("Cloud");
    expect(mindmapLabel("id))Bang((")).toBe("Bang");
    expect(mindmapLabel("Plain text")).toBe("Plain text");
  });
});

describe("parseMindmap", () => {
  it("builds a tree from indentation", () => {
    const diagram = parseMindmap(source);

    const root = diagram.nodes[0];
    expect(root.label).toBe("Engineering");
    expect(root.parentId).toBeNull();
    expect(root.childIds).toHaveLength(2);

    const frontend = diagram.nodes.find((n) => n.label === "Frontend")!;
    const frameworks = diagram.nodes.find((n) => n.label === "Frameworks")!;
    const react = diagram.nodes.find((n) => n.label === "React")!;

    expect(frontend.parentId).toBe(root.id);
    expect(frameworks.parentId).toBe(frontend.id);
    expect(react.parentId).toBe(frameworks.id);
    expect(react.childIds).toEqual([]);
  });

  it("re-parents correctly when indentation steps back out", () => {
    const diagram = parseMindmap(source);
    const root = diagram.nodes[0];
    const backend = diagram.nodes.find((n) => n.label === "Backend")!;
    const styling = diagram.nodes.find((n) => n.label === "Styling")!;
    const frontend = diagram.nodes.find((n) => n.label === "Frontend")!;

    // Backend dedents all the way back to a child of root, not of Styling.
    expect(backend.parentId).toBe(root.id);
    expect(styling.parentId).toBe(frontend.id);
  });

  it("attaches decorators to the node above them", () => {
    const diagram = parseMindmap(
      ["mindmap", "  root((R))", "    Origins", "    ::icon(fa fa-book)", "    Other"].join("\n")
    );

    const origins = diagram.nodes.find((n) => n.label === "Origins")!;
    expect(origins.decorators).toEqual(["    ::icon(fa fa-book)"]);
    expect(diagram.nodes.map((n) => n.label)).toEqual(["R", "Origins", "Other"]);
  });
});

describe("renderMindmap", () => {
  it("returns every node when nothing is collapsed", () => {
    expect(labelsOf(renderMindmap(parseMindmap(source), []))).toEqual([
      "Engineering",
      "Frontend",
      "Frameworks",
      "React",
      "Vue",
      "Styling",
      "Tailwind",
      "Backend",
      "Storage",
      "Postgres",
    ]);
  });

  it("hides a collapsed node's whole subtree but keeps the node", () => {
    const diagram = parseMindmap(source);
    const frontend = diagram.nodes.find((n) => n.label === "Frontend")!;

    expect(labelsOf(renderMindmap(diagram, [frontend.id]))).toEqual([
      "Engineering",
      "Frontend",
      "Backend",
      "Storage",
      "Postgres",
    ]);
  });

  it("hides a deep subtree without touching its siblings", () => {
    const diagram = parseMindmap(source);
    const frameworks = diagram.nodes.find((n) => n.label === "Frameworks")!;

    expect(labelsOf(renderMindmap(diagram, [frameworks.id]))).toEqual([
      "Engineering",
      "Frontend",
      "Frameworks",
      "Styling",
      "Tailwind",
      "Backend",
      "Storage",
      "Postgres",
    ]);
  });

  it("collapsing an ancestor subsumes an already-collapsed descendant", () => {
    const diagram = parseMindmap(source);
    const frontend = diagram.nodes.find((n) => n.label === "Frontend")!;
    const frameworks = diagram.nodes.find((n) => n.label === "Frameworks")!;

    expect(labelsOf(renderMindmap(diagram, [frontend.id, frameworks.id]))).toEqual([
      "Engineering",
      "Frontend",
      "Backend",
      "Storage",
      "Postgres",
    ]);
  });

  it("collapsing the root leaves only the root", () => {
    const diagram = parseMindmap(source);
    expect(labelsOf(renderMindmap(diagram, [diagram.nodes[0].id]))).toEqual(["Engineering"]);
  });

  it("keeps indentation valid so the tree still parses", () => {
    const diagram = parseMindmap(source);
    const frameworks = diagram.nodes.find((n) => n.label === "Frameworks")!;
    const reparsed = parseMindmap(renderMindmap(diagram, [frameworks.id]));

    const styling = reparsed.nodes.find((n) => n.label === "Styling")!;
    const frontend = reparsed.nodes.find((n) => n.label === "Frontend")!;
    expect(styling.parentId).toBe(frontend.id);
    expect(reparsed.nodes.find((n) => n.label === "Frameworks")!.childIds).toEqual([]);
  });

  it("lists visible nodes in the same order they are emitted", () => {
    const diagram = parseMindmap(source);
    const frameworks = diagram.nodes.find((n) => n.label === "Frameworks")!;

    // Mermaid numbers its `node_<i>` elements by this order, so it has to line
    // up with the rendered output exactly.
    for (const collapsed of [[], [frameworks.id]]) {
      const visible = visibleMindmapNodes(diagram, collapsed);
      expect(visible.map((n) => n.label)).toEqual(labelsOf(renderMindmap(diagram, collapsed)));
    }
  });

  it("round-trips back to the full tree", () => {
    const diagram = parseMindmap(source);
    const expanded = renderMindmap(diagram, []);
    expect(renderMindmap(diagram, [diagram.nodes[1].id])).not.toBe(expanded);
    expect(renderMindmap(diagram, [])).toBe(expanded);
  });
});

describe("mindmap through the dispatching entry point", () => {
  it("picks the mindmap parser", () => {
    expect(parseDiagram(source).kind).toBe("mindmap");
    expect(renderDiagram(parseDiagram(source), [])).toBe(renderMindmap(parseMindmap(source), []));
  });

  it("offers only branches, never leaves", () => {
    const diagram = parseDiagram(source);
    expect(collapsibleRegions(diagram, []).map((r) => r.title)).toEqual([
      "Engineering",
      "Frontend",
      "Frameworks",
      "Styling",
      "Backend",
      "Storage",
    ]);
  });

  it("drops regions that a collapsed ancestor has taken off screen", () => {
    const diagram = parseDiagram(source);
    const frontend = parseMindmap(source).nodes.find((n) => n.label === "Frontend")!;

    const regions = collapsibleRegions(diagram, [frontend.id]);
    expect(regions.map((r) => r.title)).toEqual(["Engineering", "Frontend", "Backend", "Storage"]);
    expect(regions.find((r) => r.title === "Frontend")!.collapsed).toBe(true);
  });
});
