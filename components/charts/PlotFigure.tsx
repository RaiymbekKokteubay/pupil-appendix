"use client";

import { useEffect, useRef, useState } from "react";
import { useTheme, type Theme } from "@/lib/theme";

export type PlotRender = (width: number, theme: Theme) => SVGSVGElement | HTMLElement;

interface Props {
  render: PlotRender;
  label: string;
  className?: string;
}

/**
 * Renders an Observable Plot figure into a container, re-rendering on resize and theme change.
 * `render` should be memoized (useCallback) by the caller.
 */
export default function PlotFigure({ render, label, className }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const theme = useTheme();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = Math.floor(entries[0].contentRect.width);
      setWidth((prev) => (Math.abs(prev - w) > 4 ? w : prev));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el || width === 0) return;
    const node = render(width, theme);
    el.replaceChildren(node);
    return () => node.remove();
  }, [render, width, theme]);

  return <div ref={ref} className={`plot ${className ?? ""}`} role="figure" aria-label={label} />;
}
