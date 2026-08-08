"use client";

import { collapsibleRegions, parseDiagram, renderDiagram, type Diagram } from "@flow/core";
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
  id: string,
  collapsed: boolean
): SVGGElement | null {
  const candidates = Array.from(svgEl.querySelectorAll<SVGGElement>("g[id]"));

  if (diagram.kind === "er") {
    return candidates.find((el) => new RegExp(`(^|-)entity-${id}(-|$)`).test(el.id)) ?? null;
  }

  // An expanded subgraph is a cluster; a collapsed one is drawn as a plain node.
  return collapsed
    ? (candidates.find((el) => el.id.includes(`-flowchart-${id}-`)) ?? null)
    : (candidates.find((el) => el.classList.contains("cluster") && el.id.endsWith(`-${id}`)) ?? null);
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

    for (const region of collapsibleRegions(diagram, collapsedIds)) {
      const target = findRegionElement(svgEl, diagram, region.id, region.collapsed);
      if (target) addToggleButton(target, region.collapsed ? "+" : "−", () => toggle(region.id));
    }
  }, [svg, diagram, collapsedIds]);

  return (
    <div className={className} ref={containerRef}>
      {error ? <pre role="alert">{error}</pre> : <div dangerouslySetInnerHTML={{ __html: svg }} />}
    </div>
  );
}
