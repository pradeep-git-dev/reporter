import Image from "next/image";
import { defaultCoverTemplate } from "@/presets/cover-templates";
import { REPORT_KINDS } from "@/presets/report-kinds";
import type { ReportKind } from "@/types/report";

export function ReportPicker({ onChoose, onCancel, suggestedKind }: {
  suggestedKind?: ReportKind;
  onChoose: (kind: ReportKind) => void;
  onCancel?: () => void;
}) {
  return (
    <main className="builder report-picker">
      <h1>What are you creating?</h1>
      <p className="picker-description">Choose a report template to begin. You can customize its pages and formatting as you write.</p>
      <div className="report-kind-options">
        {REPORT_KINDS.map((kind) => (
          <button key={kind.id} type="button" className={`report-kind${suggestedKind === kind.id ? " suggested-template" : ""}`} onClick={() => onChoose(kind.id)}>
            <Image src={`/structured-covers/${defaultCoverTemplate(kind.id)}.png`} alt="" width={369} height={523} sizes="(max-width: 530px) 100px, 190px" />
            <span><strong>{kind.name}</strong><span>{kind.description}</span></span>
          </button>
        ))}
      </div>
      {onCancel && <button type="button" onClick={onCancel}>Back to draft</button>}
    </main>
  );
}
