import { describe, expect, it } from "vitest";
import { collapsibleRegions, parseDiagram, renderDiagram } from "./diagram";
import { parseErDiagram, renderErDiagram } from "./er";

const source = [
  "erDiagram",
  "  CUSTOMER ||--o{ ORDER : places",
  "  CUSTOMER {",
  "    string id PK",
  "    string name",
  "  }",
  "  ORDER {",
  "    string id PK",
  "    float total",
  "  }",
  '  PRODUCT ||--o{ ORDER : "appears in"',
].join("\n");

describe("parseErDiagram", () => {
  it("reads entities, attributes and relationships", () => {
    const diagram = parseErDiagram(source);

    expect(diagram.header).toBe("erDiagram");
    expect(diagram.entities.map((e) => e.id)).toEqual(["CUSTOMER", "ORDER", "PRODUCT"]);
    expect(diagram.entities[0].attributes).toEqual(["string id PK", "string name"]);
    // Mentioned only by relationships, so it has no attribute block.
    expect(diagram.entities[2].attributes).toEqual([]);
    expect(diagram.relationships).toEqual([
      "CUSTOMER ||--o{ ORDER : places",
      'PRODUCT ||--o{ ORDER : "appears in"',
    ]);
  });

  it("does not mistake a relationship's cardinality braces for an attribute block", () => {
    const diagram = parseErDiagram(["erDiagram", "  A ||--o{ B : has"].join("\n"));
    expect(diagram.relationships).toHaveLength(1);
    expect(diagram.entities.every((e) => e.attributes.length === 0)).toBe(true);
  });

  it("keeps an entity alias", () => {
    const diagram = parseErDiagram(
      ["erDiagram", '  CUSTOMER["Customer Account"] {', "    string id PK", "  }"].join("\n")
    );
    expect(diagram.entities[0].headerText).toBe('CUSTOMER["Customer Account"]');
  });
});

describe("renderErDiagram", () => {
  it("keeps every attribute when nothing is collapsed", () => {
    const rendered = renderErDiagram(parseErDiagram(source), []);
    expect(rendered).toContain("string name");
    expect(rendered).toContain("float total");
  });

  it("shrinks a collapsed entity to a bare box but keeps its relationships", () => {
    const rendered = renderErDiagram(parseErDiagram(source), ["CUSTOMER"]);

    expect(rendered).not.toContain("string name");
    expect(rendered).toContain("CUSTOMER\n");
    // The other entity is untouched, and both relationships still stand.
    expect(rendered).toContain("float total");
    expect(rendered).toContain("CUSTOMER ||--o{ ORDER : places");
    expect(rendered).toContain('PRODUCT ||--o{ ORDER : "appears in"');
  });

  it("round-trips back to the expanded form", () => {
    const diagram = parseErDiagram(source);
    const expanded = renderErDiagram(diagram, []);

    expect(renderErDiagram(diagram, ["CUSTOMER"])).not.toBe(expanded);
    expect(renderErDiagram(diagram, [])).toBe(expanded);
  });
});

describe("parseDiagram", () => {
  it("picks the ER parser for an erDiagram header", () => {
    expect(parseDiagram(source).kind).toBe("er");
  });

  it("picks the flowchart parser otherwise", () => {
    expect(parseDiagram("flowchart TD\n  A --> B").kind).toBe("flowchart");
  });

  it("offers only entities that actually have attributes", () => {
    const diagram = parseDiagram(source);
    expect(collapsibleRegions(diagram, []).map((r) => r.id)).toEqual(["CUSTOMER", "ORDER"]);
  });

  it("reports which regions are collapsed", () => {
    const diagram = parseDiagram(source);
    expect(collapsibleRegions(diagram, ["CUSTOMER"])).toEqual([
      { id: "CUSTOMER", title: "CUSTOMER", collapsed: true },
      { id: "ORDER", title: "ORDER", collapsed: false },
    ]);
  });

  it("lists flowchart subgraphs as regions, collapsed ones included", () => {
    const diagram = parseDiagram(
      ["flowchart TD", "  subgraph a[Alpha]", "    X --> Y", "  end", "  subgraph b[Beta]", "    Z", "  end"].join(
        "\n"
      )
    );

    expect(collapsibleRegions(diagram, ["a"])).toEqual([
      { id: "b", title: "Beta", collapsed: false },
      { id: "a", title: "Alpha", collapsed: true },
    ]);
  });

  it("renders through the dispatching entry point", () => {
    const diagram = parseDiagram(source);
    expect(renderDiagram(diagram, ["CUSTOMER"])).toBe(renderErDiagram(parseErDiagram(source), ["CUSTOMER"]));
  });
});
