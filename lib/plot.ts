import type { Theme } from "./theme";

/** Shared Plot options: theme colors, system font, recessive axes. */
export function base(theme: Theme, width: number, height: number) {
  return {
    width,
    height,
    style: {
      background: "transparent",
      color: theme.ink2,
      fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
      fontSize: "12px",
      overflow: "visible",
    } as Partial<CSSStyleDeclaration>,
  };
}

export const fmtInt = (n: number) => n.toLocaleString("en-US");
export const fmtPct = (x: number, digits = 0) => `${(x * 100).toFixed(digits)}%`;
export const fmt = (x: number, digits: number) => x.toFixed(digits);
