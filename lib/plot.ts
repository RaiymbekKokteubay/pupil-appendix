import type { Theme } from "./theme";

/** Shared Plot options: theme colors, the page's typeface, recessive axes. */
export function base(theme: Theme, width: number, height: number) {
  return {
    width,
    height,
    // Room for the axis titles, so they clear the tick labels.
    marginTop: 30,
    marginBottom: 46,
    style: {
      background: "transparent",
      color: theme.ink2,
      fontFamily: 'var(--font-archivo), "Helvetica Neue", Arial, sans-serif',
      fontSize: "12px",
      overflow: "visible",
    } as Partial<CSSStyleDeclaration>,
  };
}

export const fmtInt = (n: number) => n.toLocaleString("en-US");
export const fmtPct = (x: number, digits = 0) => `${(x * 100).toFixed(digits)}%`;
export const fmt = (x: number, digits: number) => x.toFixed(digits);
