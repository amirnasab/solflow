"use client";

import { parseSubgraphs, renderCollapsed, type ParsedDiagram } from "@flow/core";
import { useEffect, useId, useMemo, useState } from "react";

export interface MermaidFlowProps {
  source: string;
  className?: string;
}

export function MermaidFlow({ source, className }: MermaidFlowProps) {
  const diagram = useMemo<ParsedDiagram>(() => parseSubgraphs(source), [source]);
  const [collapsedIds, setCollapsedIds] = useState<ReadonlySet<string>>(() => new Set());
  const renderedSource = useMemo(() => renderCollapsed(diagram, collapsedIds), [diagram, collapsedIds]);

  const diagramId = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [svg, setSvg] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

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

  return (
    <div className={className}>
      {diagram.subgraphs.length > 0 && (
        <ul>
          {diagram.subgraphs.map((sg) => (
            <li key={sg.id}>
              <label>
                <input type="checkbox" checked={collapsedIds.has(sg.id)} onChange={() => toggle(sg.id)} />
                {sg.title || sg.id}
              </label>
            </li>
          ))}
        </ul>
      )}
      {error ? <pre role="alert">{error}</pre> : <div dangerouslySetInnerHTML={{ __html: svg }} />}
    </div>
  );
}
