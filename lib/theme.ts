// Chart palette. One light theme: white paper, black ink, and a blue / red / gold triad for series.
// The triad was run through the dataviz skill's validator (light mode, white surface, all pairs):
// lightness band, chroma floor, colour-vision separation and normal-vision floor all pass. Gold is
// below 3:1 against white, which the validator allows only with relief: every chart that uses it
// also has a legend, a distinct marker shape or dash, and a table view.
// These values are mirrored by the CSS custom properties in app/globals.css.
export interface Theme {
  dark: boolean;
  surface: string;
  ink: string;
  ink2: string;
  muted: string;
  grid: string;
  axis: string;
  neutral: string; // "the rest" fill, e.g. dropped windows
  gap: string; // missing-bin shading
  series: [string, string, string]; // blue, red, gold
}

export const LIGHT: Theme = {
  dark: false,
  surface: "#ffffff",
  ink: "#000000",
  ink2: "#3d3d3d",
  muted: "#6b6b6b",
  grid: "#e4e4e4",
  axis: "#b8b8b8",
  neutral: "#cfcfcf",
  gap: "#ececec",
  series: ["#1d4ed8", "#dc2f1c", "#d99a00"],
};

/** The site has a single theme; charts still take it as an argument so the palette lives in one place. */
export function useTheme(): Theme {
  return LIGHT;
}

export const MODEL_LABEL: Record<string, string> = {
  ppca: "PPCA",
  vae: "VAE",
  vae_seed17: "VAE seed 17",
  vae_seed29: "VAE seed 29",
  vae_seed43: "VAE seed 43",
  vae_mean: "VAE (seed mean)",
  masked_rank4: "Masked rank four",
};

/** Fixed entity -> slot mapping, so a model keeps its color when others are toggled off. */
export function modelColor(theme: Theme, model: string): string {
  if (model === "ppca") return theme.series[0];
  if (model.startsWith("vae")) return theme.series[1];
  return theme.series[2];
}
