"use client";

import {
  collapsibleRegions,
  parseDiagram,
  renderDiagram,
  visibleMindmapNodes,
  type CollapsibleRegion,
  type Diagram,
} from "@solflow/core";
import { useEffect, useId, useMemo, useRef, useState } from "react";

export interface MermaidFlowProps {
  source: string;
  className?: string;
}

const SVG_NS = "http://www.w3.org/2000/svg";

function addToggleButton(target: SVGGElement, symbol: string, onToggle: () => void): void {
  const bbox = target.getBBox();

  const button = document.createElementNS(SVG_NS, "g");
  button.setAttribute("class", "flow-toggle");
  button.setAttribute("transform", `translate(${bbox.x + bbox.width}, ${bbox.y})`);
  button.style.cursor = "pointer";

  const circle = document.createElementNS(SVG_NS, "circle");
  circle.setAttribute("r", "8");
  circle.setAttribute("fill", "#ffffff");
  circle.setAttribute("stroke", "#666666");
  button.appendChild(circle);

  const label = document.createElementNS(SVG_NS, "text");
  label.textContent = symbol;
  label.setAttribute("text-anchor", "middle");
  label.setAttribute("dominant-baseline", "central");
  label.setAttribute("font-size", "12");
  label.setAttribute("font-family", "sans-serif");
  label.setAttribute("fill", "#333333");
  button.appendChild(label);

  button.addEventListener("click", (event) => {
    event.stopPropagation();
    onToggle();
  });

  target.appendChild(button);
}

/**
 * Locates the group Mermaid drew for a region. Ids are namespaced per render
 * (`flow-<n>-…`), so match on the trailing id rather than the whole string.
 */
function findRegionElement(
  svgEl: SVGSVGElement,
  diagram: Diagram,
  region: CollapsibleRegion,
  mindmapIndices: ReadonlyMap<string, number>
): SVGGElement | null {
  if (diagram.kind === "mindmap") {
    const index = mindmapIndices.get(region.id);
    if (index === undefined) return null;
    return svgEl.querySelector<SVGGElement>(`g[id$="-node_${index}"]`);
  }

  const candidates = Array.from(svgEl.querySelectorAll<SVGGElement>("g[id]"));

  if (diagram.kind === "er") {
    // An expanded group is not drawn at all, so it has no element to pin to.
    if (region.kind === "group" && !region.collapsed) return null;
    return candidates.find((el) => new RegExp(`(^|-)entity-${region.id}(-|$)`).test(el.id)) ?? null;
  }

  // An expanded subgraph is a cluster; a collapsed one is drawn as a plain node.
  return region.collapsed
    ? (candidates.find((el) => el.id.includes(`-flowchart-${region.id}-`)) ?? null)
    : (candidates.find((el) => el.classList.contains("cluster") && el.id.endsWith(`-${region.id}`)) ??
        null);
}

export function MermaidFlow({ source, className }: MermaidFlowProps) {
  const diagram = useMemo<Diagram>(() => parseDiagram(source), [source]);
  const [collapsedIds, setCollapsedIds] = useState<ReadonlySet<string>>(() => new Set());
  const renderedSource = useMemo(() => renderDiagram(diagram, collapsedIds), [diagram, collapsedIds]);

  const diagramId = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [svg, setSvg] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    import("mermaid").then(async ({ default: mermaid }) => {
      mermaid.initialize({ startOnLoad: false });
      try {
        const result = await mermaid.render(`flow-${diagramId}`, renderedSource);
        if (!cancelled) {
          setSvg(result.svg);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err));
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [renderedSource, diagramId]);

  function toggle(id: string) {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  useEffect(() => {
    const svgEl = containerRef.current?.querySelector("svg");
    if (!svgEl) return;

    // Effects re-run on the same SVG in development, so start from a clean slate.
    for (const stale of svgEl.querySelectorAll(".flow-toggle")) stale.remove();

    const mindmapIndices = new Map<string, number>(
      diagram.kind === "mindmap"
        ? visibleMindmapNodes(diagram, collapsedIds).map((node, index) => [node.id, index])
        : []
    );

    for (const region of collapsibleRegions(diagram, collapsedIds)) {
      const target = findRegionElement(svgEl, diagram, region, mindmapIndices);
      if (target) addToggleButton(target, region.collapsed ? "+" : "−", () => toggle(region.id));
    }
  }, [svg, diagram, collapsedIds]);

  const groups = diagram.kind === "er" ? diagram.groups : [];

  function setAllGroups(collapsedState: boolean) {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      for (const group of groups) {
        if (collapsedState) next.add(group.id);
        else next.delete(group.id);
      }
      return next;
    });
  }

  return (
    <div className={className}>
      {groups.length > 0 && (
        <div className="flow-groups">
          {groups.map((group) => {
            const isCollapsed = collapsedIds.has(group.id);
            return (
              <button
                key={group.id}
                type="button"
                aria-pressed={isCollapsed}
                onClick={() => toggle(group.id)}
              >
                {isCollapsed ? "+" : "−"} {group.title}
              </button>
            );
          })}
          <button type="button" onClick={() => setAllGroups(true)}>
            Collapse all
          </button>
          <button type="button" onClick={() => setAllGroups(false)}>
            Expand all
          </button>
        </div>
      )}
      <div ref={containerRef}>
        {error ? <pre role="alert">{error}</pre> : <div dangerouslySetInnerHTML={{ __html: svg }} />}
      </div>
    </div>
  );
}
