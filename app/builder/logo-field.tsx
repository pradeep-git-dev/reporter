"use client";

import { useRef, useState } from "react";
import type { AcademicDetails } from "@/types/report";

export function LogoField({ academic, onChange, compact, name = "college logo" }: {
  academic: AcademicDetails;
  compact?: boolean;
  name?: string;
  onChange: (changes: Partial<AcademicDetails>) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const attempt = useRef(0);
  const [error, setError] = useState("");

  async function upload(file: File) {
    const current = ++attempt.current;
    setError("");
    try {
      if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024) {
        throw new Error("Choose a PNG, JPEG, or WebP image up to 10 MB.");
      }
      const bitmap = await createImageBitmap(file);
      try {
        const canvas = document.createElement("canvas");
        const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height));
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const context = canvas.getContext("2d");
        if (!context) throw new Error("This browser could not process the logo.");
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        let encoded = canvas.toDataURL("image/png");
        // Photographic JPEG uploads can remain JPEG; transparent logos retain PNG.
        if (file.type === "image/jpeg") {
          const jpeg = canvas.toDataURL("image/jpeg", 0.92);
          if (jpeg.length < encoded.length) encoded = jpeg;
        }
        if (current === attempt.current) onChange({ collegeLogo: encoded });
      } finally {
        bitmap.close();
      }
    } catch (cause) {
      if (current === attempt.current) setError(cause instanceof Error ? cause.message : "Could not read the logo.");
    }
  }

  return (
    <>
      <div className="toolbar">
        <button type="button" className="logo-upload" onClick={() => input.current?.click()}>
          {academic.collegeLogo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={academic.collegeLogo} alt={`Replace ${name}`} />
          ) : "Add logo"}
        </button>
        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" aria-label={`Upload ${name}`} hidden onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void upload(file);
        }} />
        {academic.collegeLogo && <button type="button" onClick={() => {
          attempt.current++;
          onChange({ collegeLogo: undefined });
        }}>Remove logo</button>}
      </div>
      {error && <p role="alert">{error}</p>}
      {!compact && academic.collegeLogo && <div className="fields">
        {(["logoWidthPt", "logoHeightPt"] as const).map((key) => (
          <label key={key}>{key === "logoWidthPt" ? "Maximum logo width (pt)" : "Maximum logo height (pt)"}
            <input type="number" min={16} max={144} value={academic[key] ?? 70} onChange={(event) => {
              const value = event.target.valueAsNumber;
              if (Number.isFinite(value)) onChange({ [key]: value });
            }} />
          </label>
        ))}
      </div>}
    </>
  );
}
