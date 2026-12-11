import { useState } from "react";
import { defaultTemplateContent, templateParagraphs } from "@/lib/pdf/template-content";
import { numberedHeadingCount } from "@/lib/pdf/heading-labels";
import { alignments, bodyAlignments, Check, Choice, fonts, Group, NumberField } from "./format-fields";
import type { ChapterItem, FormattingSettings, ReportPage } from "@/types/report";
import { RichEditor } from "./rich-editor";
import { createDefaultReportConfig } from "@/presets";

const defaults = Object.fromEntries(createDefaultReportConfig().pages.map((page) => [page.id, page]));
const inherit = ["", "Use report default"] as const;

function TemplateStyleFields({ style, format, coverLayout, hasBody, onChange }: {
  style: NonNullable<ReportPage["style"]>;
  format: FormattingSettings;
  coverLayout: boolean;
  hasBody: boolean;
  onChange: (style: NonNullable<ReportPage["style"]>) => void;
}) {
  return (
    <div className="fields">
      <Choice label="Template font" value={style.fontFamily ?? ""} options={[inherit, ...fonts]} onChange={(value) => onChange({ ...style, fontFamily: value || undefined })} />
      {hasBody && <>
        <Choice label="Template alignment" value={style.textAlign ?? ""} options={[inherit, ...bodyAlignments]} onChange={(value) => onChange({ ...style, textAlign: value || undefined })} />
        <NumberField label="Template paragraph spacing (pt)" min={0} max={36} value={style.paragraphSpacingPt ?? format.paragraphSpacingPt} onChange={(paragraphSpacingPt) => onChange({ ...style, paragraphSpacingPt })} />
      </>}
      <NumberField label="Template font size (pt)" min={8} max={20} value={style.bodyFontSize ?? format.bodyFontSize} onChange={(bodyFontSize) => onChange({ ...style, bodyFontSize })} />
      {!coverLayout && <>
        <Choice label="Heading alignment" value={style.headingAlign ?? ""} options={[inherit, ...alignments]} onChange={(value) => onChange({ ...style, headingAlign: value || undefined })} />
        <NumberField label="Template heading size (pt)" min={12} max={32} value={style.headingSize ?? format.chapterHeadingSize} onChange={(headingSize) => onChange({ ...style, headingSize })} />
        <Check label="Uppercase template heading" value={style.uppercaseHeading ?? true} onChange={(uppercaseHeading) => onChange({ ...style, uppercaseHeading })} />
      </>}
      <Check label="Exclude report header on this template" value={style.hideHeader ?? false} onChange={(hideHeader) => onChange({ ...style, hideHeader })} />
      <Check label="Exclude report footer on this template" value={style.hideFooter ?? false} onChange={(hideFooter) => onChange({ ...style, hideFooter })} />
      <Check label="Exclude report border on this template" value={style.hideBorder ?? false} onChange={(hideBorder) => onChange({ ...style, hideBorder })} />
    </div>
  );
}

export function Templates({ pages, format, onChange }: {
  pages: ReportPage[];
  format: FormattingSettings;
  onChange: (pages: ReportPage[]) => void;
}) {
  const [resetKeys, setResetKeys] = useState<Record<string, number>>({});
  function update(id: string, changes: Partial<ReportPage>) {
    onChange(pages.map((page) => page.id === id ? { ...page, ...changes } : page));
  }

  return (
    <>
      <h2>Report templates</h2>
      {pages.map((page) => (
        <fieldset key={page.id}>
          <legend>{page.title}</legend>
          <label className="check"><input type="checkbox" checked={page.enabled} onChange={(event) => update(page.id, { enabled: event.target.checked })} /> Include {page.title}</label>
          {page.enabled && page.type === "cover" && !page.content && (
            <label>Cover style
              <select value={page.coverVariant} onChange={(event) => update(page.id, { coverVariant: event.target.value as ReportPage["coverVariant"] })}>
                <option value="classic">Classic</option><option value="bordered">Bordered</option>
                <option value="modern">Modern</option><option value="university">University</option>
              </select>
            </label>
          )}
          {page.enabled && (
            <Group label={`Customize ${page.title.toLowerCase()}`}>
              <label>Template title<input value={page.title} maxLength={160} onChange={(event) => update(page.id, { title: event.target.value })} /></label>
              <TemplateStyleFields format={format} coverLayout={page.type === "cover" || page.type === "title"} hasBody={page.type in templateParagraphs && (Boolean(page.content) || (page.type !== "cover" && page.type !== "title"))} style={page.style ?? {}} onChange={(style) => update(page.id, { style })} />
              {page.type in templateParagraphs && <>
                {page.type !== "cover" && page.type !== "title" && <Check label="Use only the heading and edited content" value={page.replaceLayout ?? false} onChange={(replaceLayout) => update(page.id, { replaceLayout })} />}
                <p>Use {"{{studentName}}, {{rollNumber}}, {{students}}, {{projectTitle}}, {{guideName}}, {{collegeName}}"} to insert report details.</p>
                {(page.type === "cover" || page.type === "title") && <p>Editing the text creates a custom layout. Reset the template to restore its built-in layout.</p>}
                <RichEditor key={resetKeys[page.id] ?? 0} content={page.content ?? defaultTemplateContent(page.type)} onChange={(content) => update(page.id, { content })} />
              </>}
              <button type="button" onClick={() => {
                update(page.id, { title: defaults[page.id]?.title ?? page.title, content: undefined, style: undefined, replaceLayout: undefined, coverVariant: defaults[page.id]?.coverVariant });
                setResetKeys((keys) => ({ ...keys, [page.id]: (keys[page.id] ?? 0) + 1 }));
              }}>Reset template to default</button>
            </Group>
          )}
        </fieldset>
      ))}
    </>
  );
}

export function Chapters({ chapters, format, onChange }: {
  format: FormattingSettings;
  chapters: ChapterItem[];
  onChange: (chapters: ChapterItem[]) => void;
}) {
  function update(id: string, changes: Partial<ChapterItem>) {
    onChange(chapters.map((chapter) => chapter.id === id ? { ...chapter, ...changes } : chapter));
  }

  function move(index: number, offset: number) {
    const reordered = [...chapters];
    [reordered[index], reordered[index + offset]] = [reordered[index + offset], reordered[index]];
    onChange(reordered);
  }

  return (
    <>
      <h2>Chapters</h2>
      {chapters.map((chapter, index) => (
        <fieldset key={chapter.id}>
          <legend>Chapter {index + 1}</legend>
          <label>Chapter title
            <input maxLength={200} value={chapter.title} onChange={(event) => update(chapter.id, { title: event.target.value })} />
          </label>
          <RichEditor heading={{ format, chapter: index + 1, offset: chapters.slice(0, index).reduce((total, item) => total + numberedHeadingCount(item.content, format), 0) }} content={chapter.content} onChange={(content) => update(chapter.id, { content })} />
          <div className="toolbar">
            <button type="button" disabled={index === 0} onClick={() => move(index, -1)}>Move up</button>
            <button type="button" disabled={index === chapters.length - 1} onClick={() => move(index, 1)}>Move down</button>
            <button type="button" onClick={() => onChange(chapters.filter((item) => item.id !== chapter.id))}>Remove chapter</button>
          </div>
        </fieldset>
      ))}
      <button type="button" disabled={chapters.length >= 30} onClick={() => onChange([
        ...chapters, { id: crypto.randomUUID(), title: "New chapter", content: { type: "doc", content: [] } },
      ])}>Add chapter</button>
    </>
  );
}
