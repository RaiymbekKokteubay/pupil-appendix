"use client";

import { useEffect, useState } from "react";

// Reference palette (dataviz skill). Categorical slots 1-3 validate all-pairs in both modes;
// charts never show more than three categorical series at once.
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
  series: [string, string, string]; // blue, orange, aqua
}

export const LIGHT: Theme = {
  dark: false,
  surface: "#fcfcfb",
  ink: "#0b0b0b",
  ink2: "#52514e",
  muted: "#898781",
  grid: "#e1e0d9",
  axis: "#c3c2b7",
  neutral: "#d6d5ce",
  gap: "#f0efec",
  series: ["#2a78d6", "#eb6834", "#1baf7a"],
};

export const DARK: Theme = {
  dark: true,
  surface: "#1a1a19",
  ink: "#f0efec",
  ink2: "#c3c2b7",
  muted: "#898781",
  grid: "#2c2c2a",
  axis: "#383835",
  neutral: "#4a4a46",
  gap: "#262624",
  series: ["#3987e5", "#d95926", "#199e70"],
};

export function useTheme(): Theme {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => {
      const forced = document.documentElement.dataset.theme;
      setDark(forced ? forced === "dark" : mq.matches);
    };
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return dark ? DARK : LIGHT;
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
