"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Icon } from "./ui-icon";

type Appearance = "light" | "dark" | "system";
const storageKey = "reporter-appearance";
const changeEvent = "reporter-appearance-change";
let sessionAppearance: Appearance = "system";

function readAppearance(): Appearance {
  try {
    const saved = localStorage.getItem(storageKey);
    return saved === "light" || saved === "dark" ? saved : "system";
  } catch {
    return sessionAppearance;
  }
}

function applyAppearance(preference: Appearance) {
  document.documentElement.dataset.theme = preference === "system"
    ? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
    : preference;
}

function subscribe(callback: () => void) {
  window.addEventListener(changeEvent, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(changeEvent, callback);
    window.removeEventListener("storage", callback);
  };
}

export function AppearanceSelector() {
  const preference = useSyncExternalStore(subscribe, readAppearance, () => "system" as Appearance);
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => applyAppearance(preference);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [preference]);

  return (
    <div className="appearance" id="appearance">
      <div className="appearance-label"><Icon name="settings" /> Appearance</div>
      <div className="theme-options" role="group" aria-label="Appearance">
        {(["light", "dark", "system"] as const).map(mode => (
          <button key={mode} type="button" aria-pressed={preference === mode} onClick={() => {
            sessionAppearance = mode;
            try { localStorage.setItem(storageKey, mode); } catch { /* Apply for this visit. */ }
            applyAppearance(mode);
            window.dispatchEvent(new Event(changeEvent));
          }}>
            <Icon name={mode === "light" ? "sun" : mode === "dark" ? "moon" : "monitor"} />
            {mode === "light" ? "Light" : mode === "dark" ? "Dark" : "System"}
          </button>
        ))}
      </div>
    </div>
  );
}
