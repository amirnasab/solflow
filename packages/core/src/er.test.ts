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
      { from: "CUSTOMER", connector: "||--o{", to: "ORDER", label: "places" },
      { from: "PRODUCT", connector: "||--o{", to: "ORDER", label: '"appears in"' },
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

const grouped = [
  "erDiagram",
  "  %% group: Catalog",
  "  PRODUCT {",
  "    string id PK",
  "  }",
  "  PACK {",
  "    string id PK",
  "  }",
  "  PRODUCT ||--o{ PACK : bundles",
  "  %% endgroup",
  "  %% group: Billing",
  "  INVOICE {",
  "    string id PK",
  "  }",
  "  %% endgroup",
  "  ORDER {",
  "    string id PK",
  "  }",
  "  PACK ||--o{ ORDER : ordered",
  "  ORDER ||--o{ INVOICE : billed",
].join("\n");

describe("ER groups", () => {
  it("assigns declared entities to the enclosing group", () => {
    const diagram = parseErDiagram(grouped);

    expect(diagram.groups.map((g) => [g.id, g.title, g.entityIds])).toEqual([
      ["CATALOG", "Catalog", ["PRODUCT", "PACK"]],
      ["BILLING", "Billing", ["INVOICE"]],
    ]);
    expect(diagram.entities.find((e) => e.id === "ORDER")?.groupId).toBeNull();
  });

  it("draws a collapsed group as one box and rewires crossing relationships onto it", () => {
    const rendered = renderErDiagram(parseErDiagram(grouped), ["CATALOG"]);

    expect(rendered).toContain('CATALOG["Catalog (2)"]');
    // Members and their attributes are gone, but the outside world still connects.
    expect(rendered).not.toContain("PRODUCT {");
    expect(rendered).toContain("CATALOG ||--o{ ORDER");
    // A relationship wholly inside the group is internal, so it is dropped.
    expect(rendered).not.toContain("bundles");
  });

  it("keeps a self-relationship that was written as one", () => {
    const selfRef = ["erDiagram", "  A ||--o{ A : parent", "  A {", "    string id PK", "  }"].join("\n");
    expect(renderErDiagram(parseErDiagram(selfRef), [])).toContain("A ||--o{ A : parent");
  });

  it("merges relationships that collapse onto the same pair of boxes", () => {
    const rendered = renderErDiagram(parseErDiagram(grouped), ["CATALOG", "BILLING"]);
    const crossing = rendered.split("\n").filter((line) => line.includes("||--o{"));

    expect(crossing).toHaveLength(2);
    expect(rendered).toContain('BILLING["Billing (1)"]');
  });

  it("offers groups as regions alongside the entities still on screen", () => {
    const diagram = parseErDiagram(grouped);

    expect(collapsibleRegions(diagram, []).map((r) => [r.id, r.kind])).toEqual([
      ["CATALOG", "group"],
      ["BILLING", "group"],
      ["PRODUCT", "entity"],
      ["PACK", "entity"],
      ["INVOICE", "entity"],
      ["ORDER", "entity"],
    ]);

    // Collapsing a group takes its members off the screen and out of the list.
    expect(collapsibleRegions(diagram, ["CATALOG"]).map((r) => r.id)).toEqual([
      "CATALOG",
      "BILLING",
      "INVOICE",
      "ORDER",
    ]);
  });

  it("round-trips back to the ungrouped form", () => {
    const diagram = parseErDiagram(grouped);
    expect(renderErDiagram(diagram, ["CATALOG"])).not.toBe(renderErDiagram(diagram, []));
    expect(renderErDiagram(diagram, [])).toBe(renderErDiagram(diagram, []));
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
      { id: "CUSTOMER", title: "CUSTOMER", collapsed: true, kind: "entity" },
      { id: "ORDER", title: "ORDER", collapsed: false, kind: "entity" },
    ]);
  });

  it("lists flowchart subgraphs as regions, collapsed ones included", () => {
    const diagram = parseDiagram(
      ["flowchart TD", "  subgraph a[Alpha]", "    X --> Y", "  end", "  subgraph b[Beta]", "    Z", "  end"].join(
        "\n"
      )
    );

    expect(collapsibleRegions(diagram, ["a"])).toEqual([
      { id: "b", title: "Beta", collapsed: false, kind: "subgraph" },
      { id: "a", title: "Alpha", collapsed: true, kind: "subgraph" },
    ]);
  });

  it("renders through the dispatching entry point", () => {
    const diagram = parseDiagram(source);
    expect(renderDiagram(diagram, ["CUSTOMER"])).toBe(renderErDiagram(parseErDiagram(source), ["CUSTOMER"]));
  });
});
