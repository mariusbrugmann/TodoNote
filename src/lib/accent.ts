import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

/* Puts the Windows accent color into CSS and keeps it up to date. Light and
   dark mode need no code: the webview reports the system's choice to CSS. */

type Accent = { light_mode: string; dark_mode: string };

/** Black or white, whichever is easier to read on `hex`. */
function inkOn(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#000000" : "#ffffff";
}

export function applyAccent(accent: Accent | null) {
  if (!accent) return;
  const { style } = document.documentElement;
  style.setProperty("--system-light", accent.light_mode);
  style.setProperty("--system-light-ink", inkOn(accent.light_mode));
  style.setProperty("--system-dark", accent.dark_mode);
  style.setProperty("--system-dark-ink", inkOn(accent.dark_mode));
}

export function followAccent() {
  invoke<Accent | null>("get_accent").then(applyAccent).catch(console.error);
  listen<Accent | null>("accent-changed", (e) => applyAccent(e.payload)).catch(console.error);
}
