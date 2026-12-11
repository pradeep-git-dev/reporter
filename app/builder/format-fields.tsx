import { useState, type ReactNode } from "react";
import { applyPresetFormatting, FORMATTING_PRESETS } from "@/presets";
import type { ChapterItem, FormattingSettings, PageNumberingSettings, ReportPage, RunningLine, RunningMatter } from "@/types/report";

export const fonts = [
  ["LiberationSerif", "Liberation Serif"], ["LiberationSans", "Liberation Sans"],
  ["Roboto", "Roboto"], ["LiberationMono", "Liberation Mono"],
] as const;
export const alignments = [["left", "Left"], ["center", "Centre"], ["right", "Right"]] as const;
export const bodyAlignments = [...alignments, ["justify", "Justified"]] as const;

export function Group({ label, children, open }: { label: string; children: ReactNode; open?: boolean }) {
  return <details className="setting-group" open={open}><summary>{label}</summary>{children}</details>;
}

export function Choice<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
}) {
  return (
    <label>{label}
      <select aria-label={label} value={value} onChange={(event) => onChange(event.target.value as T)}>
        {options.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select>
    </label>
  );
}

export function Check({ label, value, onChange }: { label: string; value: boolean; onChange: (value: boolean) => void }) {
  return <label className="check"><input type="checkbox" checked={value} onChange={(event) => onChange(event.target.checked)} /> {label}</label>;
}

export function NumberField({ label, value, min, max, step = 1, onChange }: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string>();
  return (
    <label>{label}
      <input type="number" min={min} max={max} step={step} value={draft ?? value} onChange={(event) => {
        setDraft(event.target.value);
        const number = event.target.valueAsNumber;
        if (Number.isFinite(number) && number >= min && number <= max) {
          onChange(step === 1 ? Math.round(number) : number);
        }
      }} onBlur={() => setDraft(undefined)} />
    </label>
  );
}

const defaultLine: RunningLine = {
  enabled: false, text: "", alignment: "center", separator: false, fontSize: 10, spacingPt: 8, hideOnCover: true,
};

function RunningFields({ slot, value, onChange }: {
  slot: "header" | "footer"; value?: RunningMatter; onChange: (value: RunningMatter) => void;
}) {
  const matter = value ?? { preliminary: defaultLine, main: defaultLine };
  return (
    <>
      <p>Use tokens such as {"{{collegeName}}, {{department}}, {{projectTitle}}, {{chapterName}}, {{pageNumber}}"} in the text.</p>
      {(["preliminary", "main"] as const).map((part) => {
        const line = matter[part];
        const update = (changes: Partial<RunningLine>) => onChange({ ...matter, [part]: { ...line, ...changes } });
        return (
          <fieldset key={part}>
            <legend>{part === "preliminary" ? "Preliminary pages" : "Main and back matter"}</legend>
            <Check label={`Enable ${part} ${slot}`} value={line.enabled} onChange={(enabled) => update({ enabled })} />
            {line.enabled && <>
              <div className="fields">
                <label>{part === "preliminary" ? "Preliminary" : "Main"} {slot} text
                  <input value={line.text} maxLength={240} onChange={(event) => update({ text: event.target.value })} />
                </label>
                <Choice label="Alignment" value={line.alignment} options={alignments} onChange={(alignment) => update({ alignment })} />
                <NumberField label="Font size (pt)" min={7} max={18} value={line.fontSize} onChange={(fontSize) => update({ fontSize })} />
                <NumberField label="Spacing (pt)" min={0} max={20} value={line.spacingPt} onChange={(spacingPt) => update({ spacingPt })} />
              </div>
              <Check label="Separator line" value={line.separator} onChange={(separator) => update({ separator })} />
              {part === "preliminary" && <Check label="Exclude cover" value={line.hideOnCover} onChange={(hideOnCover) => update({ hideOnCover })} />}
            </>}
          </fieldset>
        );
      })}
    </>
  );
}

const units = { in: 1, cm: 2.54, mm: 25.4 } as const;
const numberStyles = [["roman", "Roman"], ["arabic", "Arabic"]] as const;

export function FormatFields({ format, numbering, pages, chapters, onFormat, onNumbering, pageSettings }: {
  format: FormattingSettings;
  numbering: PageNumberingSettings;
  pages: ReportPage[];
  chapters: ChapterItem[];
  onFormat: (format: FormattingSettings) => void;
  onNumbering: (numbering: PageNumberingSettings) => void;
  pageSettings: ReactNode;
}) {
  const [unit, setUnit] = useState<keyof typeof units>("in");
  const scale = units[unit];
  const update = (changes: Partial<FormattingSettings>) => onFormat({ ...format, ...changes });
  const numbers = (changes: Partial<PageNumberingSettings>) => onNumbering({ ...numbering, ...changes });
  const border = (changes: Partial<FormattingSettings["pageBorder"]>) => update({ pageBorder: { ...format.pageBorder, ...changes } });
  const toc = (changes: Partial<PageNumberingSettings["toc"]>) => numbers({ toc: { ...numbering.toc, ...changes } });
  const target = numbering.arabicStartTarget;
  const enabledPages = pages.filter((page) => page.enabled);
  const startOptions: [string, string][] = [
    ["first_chapter", "First chapter"],
    ...enabledPages.map((page): [string, string] => [`page:${page.id}`, page.title]),
    ...chapters.map((chapter): [string, string] => [`chapter:${chapter.id}`, chapter.title]),
  ];

  return (
    <>
      <div className="fields basic-format">
        <Choice label="Formatting preset" value={format.presetId} options={FORMATTING_PRESETS.map((preset) => [preset.id, preset.name])} onChange={(id) => {
          const { headers, footers, headingLevels, headingNumberStyle } = format;
          onFormat({ ...applyPresetFormatting(id), headers, footers, headingLevels, headingNumberStyle });
        }} />
        <Choice label="Font" value={format.fontFamily} options={fonts} onChange={(fontFamily) => update({ fontFamily })} />
        <NumberField label="Font size" value={format.bodyFontSize} min={8} max={20} onChange={(bodyFontSize) => update({ bodyFontSize })} />
        <NumberField label="Line spacing" value={format.lineHeight} min={1} max={2.5} step={0.05} onChange={(lineHeight) => update({ lineHeight })} />
        <Check label="Show page numbers" value={numbering.enabled} onChange={(enabled) => numbers({ enabled })} />
        <Check label="Show page border" value={format.pageBorder.enabled} onChange={(enabled) => border({ enabled, scope: format.pageBorder.scope ?? "all" })} />
      </div>
      <Group label="Advanced settings">
        <Group label="Margins">
          <div className="fields">
            <Choice label="Margin unit" value={unit} options={[["in", "Inches"], ["cm", "Centimetres"], ["mm", "Millimetres"]]} onChange={setUnit} />
            {(["top", "bottom", "left", "right"] as const).map((key) => (
              <NumberField key={`${key}-${unit}`} label={`${key[0].toUpperCase()}${key.slice(1)} margin (${unit})`}
                value={Number((format.marginsIn[key] * scale).toFixed(4))} min={0.4 * scale} max={2.5 * scale} step={0.01}
                onChange={(value) => update({ marginsIn: { ...format.marginsIn, [key]: value / scale } })} />
            ))}
          </div>
          <Check label="Start chapters on new pages" value={format.chapterPageBreak} onChange={(chapterPageBreak) => update({ chapterPageBreak })} />
        </Group>
        <Group label="Text and spacing">
          <div className="fields">
            <Choice label="Text alignment" value={format.textAlign} options={bodyAlignments} onChange={(textAlign) => update({ textAlign })} />
            {([
              ["tableFontSize", "Table font size", 7, 16, 0.5], ["paragraphSpacingPt", "Space between paragraphs (pt)", 0, 36, 1],
            ] as const).map(([key, label, min, max, step]) => (
              <NumberField key={key} label={label} value={format[key]} min={min} max={max} step={step} onChange={(value) => update({ [key]: value })} />
            ))}
          </div>
        </Group>
        <Group label="Headings and numbering">
          <div className="fields">
            <Choice label="Chapter heading style" value={format.chapterHeadingStyle} options={[
              ["chapter_prefix_centered", "Chapter label, centred"], ["chapter_prefix_left", "Chapter label, left"],
              ["numbered_uppercase", "Uppercase"], ["numbered_titlecase", "Title case"],
            ]} onChange={(chapterHeadingStyle) => update({ chapterHeadingStyle })} />
            <Choice label="Section heading numbering" value={format.headingNumberStyle ?? (format.autoNumberSections && format.autoNumberChapters ? "multilevel" : "none")} options={[
              ["none", "No numbering"], ["chapter", "Chapter-based"], ["multilevel", "Multilevel"], ["sequential", "Sequential"],
            ]} onChange={(headingNumberStyle) => update({ headingNumberStyle })} />
            {([["chapterHeadingSize", "Chapter heading (pt)", 12, 32], ["sectionHeadingSize", "Section heading (pt)", 10, 26], ["subsectionHeadingSize", "Subsection heading (pt)", 9, 22]] as const)
              .map(([key, label, min, max]) => <NumberField key={key} label={label} value={format[key]} min={min} max={max} onChange={(value) => update({ [key]: value })} />)}
          </div>
          <Check label="Number chapter titles" value={format.autoNumberChapters} onChange={(autoNumberChapters) => update({ autoNumberChapters })} />
          {[2, 3, 4].map((level) => {
            const levels = format.headingLevels ?? [2, 3, 4];
            return <Check key={level} label={`Number heading level ${level}`} value={levels.includes(level)}
              onChange={(enabled) => update({ headingLevels: enabled ? [...levels, level] : levels.filter((item) => item !== level) })} />;
          })}
        </Group>
        <Group label="Page number placement and style">
          <Check label="Hide cover number" value={numbering.hideCover ?? pages.some((page) => page.type === "cover" && numbering.hiddenPageIds.includes(page.id))}
            onChange={(hideCover) => numbers({ hideCover, hiddenPageIds: numbering.hiddenPageIds.filter((id) => !pages.some((page) => page.type === "cover" && page.id === id)) })} />
          <div className="fields">
            <Choice label="Page number position" value={numbering.position} options={[["header", "Top"], ["footer", "Bottom"]]} onChange={(position) => numbers({ position })} />
            <Choice label="Page number alignment" value={numbering.alignment} options={alignments} onChange={(alignment) => numbers({ alignment })} />
            <NumberField label="Page number size (pt)" min={7} max={18} value={numbering.fontSize ?? Math.max(9, format.bodyFontSize - 1)} onChange={(fontSize) => numbers({ fontSize })} />
            <Choice label="Preliminary style" value={numbering.preliminaryStyle ?? "roman"} options={numberStyles} onChange={(preliminaryStyle) => numbers({ preliminaryStyle })} />
            <Choice label="Preliminary numbering starts at" value={numbering.romanStartPageId ?? ""} options={[
              ["", "No preliminary sequence"], ...enabledPages.filter((page) => page.placement === "front").map((page): [string, string] => [page.id, page.title]),
            ]} onChange={(id) => numbers({ romanStartPageId: id || null })} />
            <NumberField label="Preliminary start number" min={1} max={100} value={numbering.romanStartNumber} onChange={(romanStartNumber) => numbers({ romanStartNumber })} />
            <Choice label="Main numbering style" value={numbering.mainStyle ?? "arabic"} options={numberStyles} onChange={(mainStyle) => numbers({ mainStyle })} />
            <Choice label="Main numbering starts at" value={target.kind === "first_chapter" ? target.kind : target.kind === "page" ? `page:${target.pageId}` : `chapter:${target.chapterId}`}
              options={startOptions} onChange={(value) => {
                const [kind, id] = value.split(":");
                numbers({ arabicStartTarget: kind === "page" ? { kind, pageId: id } : kind === "chapter" ? { kind, chapterId: id } : { kind: "first_chapter" } });
              }} />
            <NumberField label="Main start number" min={1} max={500} value={numbering.arabicStartNumber} onChange={(arabicStartNumber) => numbers({ arabicStartNumber })} />
          </div>
          {enabledPages.filter((page) => page.type !== "cover").map((page) => (
            <Check key={page.id} label={`Hide number on ${page.title}`} value={numbering.hiddenPageIds.includes(page.id)} onChange={(hidden) => numbers({
              hiddenPageIds: hidden ? [...numbering.hiddenPageIds, page.id] : numbering.hiddenPageIds.filter((id) => id !== page.id),
            })} />
          ))}
        </Group>
        <Group label="Headers and footers">
          <Group label="Header"><RunningFields slot="header" value={format.headers} onChange={(headers) => update({ headers })} /></Group>
          <Group label="Footer"><RunningFields slot="footer" value={format.footers} onChange={(footers) => update({ footers })} /></Group>
        </Group>
        <Group label="Borders">
          <div className="fields">
            <Choice label="Border style" value={format.pageBorder.enabled ? format.pageBorder.style : "none"} options={[
              ["none", "None"], ["single", "Single"], ["double", "Double"], ["dashed", "Dashed"], ["dotted", "Dotted"],
            ]} onChange={(style) => border(style === "none" ? { enabled: false } : { style, enabled: true, scope: format.pageBorder.scope ?? "all" })} />
            <Choice label="Apply border to" value={format.pageBorder.scope ?? "all"} options={[
              ["all", "All pages"], ["cover", "Cover"], ["preliminary", "Preliminary pages"], ["main", "Main chapters"],
            ]} onChange={(scope) => border({ scope })} />
            <NumberField label="Thickness (pt)" min={0.25} max={4} step={0.25} value={format.pageBorder.widthPt} onChange={(widthPt) => border({ widthPt })} />
            <NumberField label="Offset (pt)" min={8} max={56} value={format.pageBorder.insetPt} onChange={(insetPt) => border({ insetPt })} />
            <label>Border colour<input type="color" value={format.pageBorder.color} onChange={(event) => border({ color: event.target.value })} /></label>
          </div>
        </Group>
        <Group label="Table of contents">
          <Choice label="TOC style" value={numbering.toc.style ?? (numbering.toc.dotLeader ? "dotted" : "list")} options={[
            ["table", "Table"], ["list", "List"], ["dotted", "Dotted leaders"],
          ]} onChange={(style) => toc({ style })} />
          {([["includeFrontMatter", "Include preliminary sections"], ["includeBackMatter", "Include back matter"],
            ["includeSubsections", "Include section headings"], ["includeSubSubsections", "Include subsection headings"]] as const)
            .map(([key, label]) => <Check key={key} label={label} value={numbering.toc[key]} onChange={(checked) => toc({ [key]: checked })} />)}
        </Group>
        <Group label="Page-specific formatting">{pageSettings}</Group>
      </Group>
    </>
  );
}
