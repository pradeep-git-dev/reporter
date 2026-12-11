import { applyPresetFormatting, FORMATTING_PRESETS } from "@/presets";
import type { FormattingSettings, PageNumberingSettings } from "@/types/report";

const sizes = [
  ["bodyFontSize", "Body font (pt)", 8, 20, 1],
  ["tableFontSize", "Table font (pt)", 7, 16, 1],
  ["lineHeight", "Line height", 1, 2.5, 0.05],
  ["paragraphSpacingPt", "Paragraph spacing (pt)", 0, 36, 1],
] as const;

function NumberField({ label, value, min, max, step, onChange }: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}) {
  return (
    <label>{label}
      <input type="number" min={min} max={max} step={step} value={value} onChange={(event) => {
        const number = event.target.valueAsNumber;
        if (Number.isFinite(number)) onChange(number);
      }} />
    </label>
  );
}

export function FormatFields({ format, numbering, onFormat, onNumbering }: {
  format: FormattingSettings;
  numbering: PageNumberingSettings;
  onFormat: (format: FormattingSettings) => void;
  onNumbering: (numbering: PageNumberingSettings) => void;
}) {
  return (
    <>
      <h2>Formatting</h2>
      <div className="fields">
        <label>Formatting preset
          <select value={format.presetId} onChange={(event) => onFormat(applyPresetFormatting(event.target.value))}>
            {FORMATTING_PRESETS.map((preset) => <option key={preset.id} value={preset.id}>{preset.name}</option>)}
          </select>
        </label>
        <label>Report font
          <select value={format.fontFamily} onChange={(event) => onFormat({ ...format, fontFamily: event.target.value as FormattingSettings["fontFamily"] })}>
            <option value="LiberationSerif">Liberation Serif</option><option value="LiberationSans">Liberation Sans</option>
            <option value="Roboto">Roboto</option><option value="LiberationMono">Liberation Mono</option>
          </select>
        </label>
        <label>Text alignment
          <select value={format.textAlign} onChange={(event) => onFormat({ ...format, textAlign: event.target.value as FormattingSettings["textAlign"] })}>
            <option value="justify">Justified</option><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option>
          </select>
        </label>
        {sizes.map(([key, label, min, max, step]) => (
          <NumberField key={key} label={label} value={format[key]} min={min} max={max} step={step} onChange={(value) => onFormat({ ...format, [key]: value })} />
        ))}
        {(["top", "right", "bottom", "left"] as const).map((key) => (
          <NumberField key={key} label={`${key[0].toUpperCase()}${key.slice(1)} margin (in)`} value={format.marginsIn[key]} min={0.4} max={2.5} step={0.05} onChange={(value) => onFormat({
            ...format, marginsIn: { ...format.marginsIn, [key]: value },
          })} />
        ))}
        <label>Page number position
          <select value={numbering.position} onChange={(event) => onNumbering({ ...numbering, position: event.target.value as PageNumberingSettings["position"] })}>
            <option value="header">Header</option><option value="footer">Footer</option>
          </select>
        </label>
      </div>
      <div className="toolbar">
        <label className="check"><input type="checkbox" checked={format.pageBorder.enabled} onChange={(event) => onFormat({
          ...format, pageBorder: { ...format.pageBorder, enabled: event.target.checked },
        })} /> Page border</label>
        <label className="check"><input type="checkbox" checked={format.chapterPageBreak} onChange={(event) => onFormat({
          ...format, chapterPageBreak: event.target.checked,
        })} /> Start chapters on new pages</label>
        <label className="check"><input type="checkbox" checked={numbering.enabled} onChange={(event) => onNumbering({
          ...numbering, enabled: event.target.checked,
        })} /> Show page numbers</label>
      </div>
    </>
  );
}
