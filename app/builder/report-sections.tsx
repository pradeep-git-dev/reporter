import { useState } from "react";
import Image from "next/image";
import { LogoField } from "./logo-field";
import { defaultTemplateContent, templateParagraphs } from "@/lib/pdf/template-content";
import { numberedHeadingCount } from "@/lib/pdf/heading-labels";
import { alignments, bodyAlignments, Check, Choice, fonts, Group, NumberField } from "./format-fields";
import type { AcademicDetails, ChapterItem, CoverVariant, FormattingSettings, PageNumberingSettings, ReportKind, ReportPage } from "@/types/report";
import { RichEditor } from "./rich-editor";
import { createDefaultReportConfig } from "@/presets";
import { createReport } from "@/presets/report-kinds";

const defaults = {
  academic: createReport("academic").pages,
  internship: createReport("internship").pages,
  seminar: createReport("seminar").pages,
};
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

export function PageFormatting({ page, format, onChange }: {
  page: ReportPage;
  format: FormattingSettings;
  onChange: (changes: Partial<ReportPage>) => void;
}) {
  const coverLayout = page.type === "cover" || page.type === "title";
  return (
    <>
      {page.type !== "toc" && <label>Page title<input value={page.title} maxLength={160} onChange={(event) => onChange({ title: event.target.value })} /></label>}
      <TemplateStyleFields
        style={page.style ?? {}}
        format={format}
        coverLayout={coverLayout}
        hasBody={page.type in templateParagraphs && (!coverLayout || Boolean(page.content))}
        onChange={(style) => onChange({ style })}
      />
    </>
  );
}

export function ReportPageSettings({ pages, format, onChange }: {
  pages: ReportPage[];
  format: FormattingSettings;
  onChange: (pages: ReportPage[]) => void;
}) {
  const [pageId, setPageId] = useState(pages[0]?.id);
  const eligible = pages.filter((item) => item.type !== "toc");
  const page = eligible.find((item) => item.id === pageId) ?? eligible[0];
  if (!page) return <p>No report pages have been added.</p>;
  return (
    <>
      <Choice label="Page to format" value={page.id} options={eligible.map((item) => [item.id, item.title])} onChange={setPageId} />
      <PageFormatting key={page.id} page={page} format={format} onChange={(changes) => {
        onChange(pages.map((item) => item.id === page.id ? { ...item, ...changes } : item));
      }} />
    </>
  );
}

const covers: { id: CoverVariant; label: string }[] = [
  { id: "classic", label: "Classic" },
  { id: "bordered", label: "Bordered" },
  { id: "modern", label: "Modern" },
  { id: "university", label: "University" },
];

function ContentsSettings({ page, numbering, onTitle, onNumbering }: {
  page: ReportPage;
  numbering: PageNumberingSettings;
  onTitle: (title: string) => void;
  onNumbering: (numbering: PageNumberingSettings) => void;
}) {
  const toc = numbering.toc;
  const update = (changes: Partial<PageNumberingSettings["toc"]>) => onNumbering({ ...numbering, toc: { ...toc, ...changes } });
  return (
    <>
      <div className="fields">
        <label>TOC title<input value={page.title} maxLength={160} onChange={(event) => onTitle(event.target.value)} /></label>
        <Choice label="TOC style" value={toc.style ?? (toc.dotLeader ? "dotted" : "list")} options={[
          ["table", "Table"], ["list", "List"], ["dotted", "Dotted leaders"],
        ]} onChange={(style) => update({ style })} />
      </div>
      {([["includeFrontMatter", "Include preliminary pages"], ["includeBackMatter", "Include back matter"],
        ["includeSubsections", "Include section headings"], ["includeSubSubsections", "Include subsection headings"]] as const)
        .map(([key, label]) => <Check key={key} label={label} value={toc[key]} onChange={(checked) => update({ [key]: checked })} />)}
    </>
  );
}

export function Templates({ academic, kind, pages, format, numbering, onNumbering, onAcademic, onChange }: {
  academic: AcademicDetails;
  kind: ReportKind;
  pages: ReportPage[];
  format: FormattingSettings;
  onAcademic: (changes: Partial<AcademicDetails>) => void;
  numbering: PageNumberingSettings;
  onNumbering: (numbering: PageNumberingSettings) => void;
  onChange: (pages: ReportPage[]) => void;
}) {
  const [selected, setSelected] = useState<string>();
  const [resetKey, setResetKey] = useState(0);
  const cover = pages.find((page) => page.type === "cover");

  function update(id: string, changes: Partial<ReportPage>) {
    onChange(pages.map((page) => page.id === id ? { ...page, ...changes } : page));
  }

  return (
    <>
      {cover?.enabled && <fieldset className="cover-picker">
        <legend>Cover design</legend>
        <div className="cover-options">
          {covers.map(({ id, label }) => (
            <label className="cover-option" key={id}>
              <input type="radio" name="cover-design" checked={(cover.coverVariant ?? "classic") === id} onChange={() => update(cover.id, { coverVariant: id })} />
              <Image src={`/covers/${id}.png`} alt="" width={369} height={523} sizes="(max-width: 540px) 35vw, 150px" />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>}
      <ul className="report-page-list">
        {pages.map((page) => {
          const editable = page.type in templateParagraphs;
          const open = selected === page.id;
          const toc = page.type === "toc";
          const certificate = page.certificate ?? { showCollege: true, showDepartment: true, showLogo: true };
          return (
            <li key={page.id}>
              <div className="report-page-row">
                <label className="check">
                  <input type="checkbox" aria-label={`Include ${page.title}`} checked={page.enabled} onChange={(event) => update(page.id, { enabled: event.target.checked })} />
                  {page.title}
                </label>
                {!editable && <span className="meta-text">Automatic</span>}
                {(editable || toc) && <button type="button" className="quiet-button" aria-expanded={open}
                  aria-controls={`edit-${page.id}`} aria-label={`${open ? "Close" : "Edit"} ${page.title}`}
                  onClick={() => setSelected(open ? undefined : page.id)}>{open ? "Close" : "Edit"}</button>}
              </div>
              {open && (editable || toc) && (
                <section className="page-edit" id={`edit-${page.id}`} aria-label={`Edit ${page.title}`}>
                  {toc ? <ContentsSettings page={page} numbering={numbering} onTitle={(title) => update(page.id, { title })} onNumbering={onNumbering} /> : <>
                  {page.type === "cover" && <>
                    <Group label="College logo (optional)"><LogoField academic={academic} onChange={onAcademic} /></Group>
                    <div className="fields">
                      <Choice label="Logo position" value={page.coverLogoPosition ?? "below"} options={[
                        ["below", "Below college name"], ["above", "Above college name"],
                        ["top-left", "Top left"], ["top-right", "Top right"], ["hidden", "Hidden"],
                      ]} onChange={(coverLogoPosition) => update(page.id, { coverLogoPosition })} />
                      <Choice label="Logo size" value={page.coverLogoSize ?? "medium"} options={[
                        ["small", "Small"], ["medium", "Medium"], ["large", "Large"],
                      ]} onChange={(coverLogoSize) => update(page.id, { coverLogoSize })} />
                    </div>
                  </>}
                  {page.type === "bonafide" && !page.replaceLayout && <div className="toolbar">
                    {([["showCollege", "Show college name"], ["showDepartment", "Show department"], ["showLogo", "Show college logo"]] as const).map(([key, label]) => (
                      <Check key={key} label={label} value={certificate[key]} onChange={(value) => update(page.id, {
                        certificate: { ...certificate, [key]: value },
                      })} />
                    ))}
                  </div>}
                  <RichEditor key={`${page.id}-${resetKey}`} academicFields content={page.content ?? defaultTemplateContent(page.type)}
                    onChange={(content) => update(page.id, { content })} />
                  </>}
                  <Group label="Advanced settings">
                    <PageFormatting page={page} format={format} onChange={(changes) => update(page.id, changes)} />
                    {page.type !== "cover" && page.type !== "title" && <Check label="Show only the heading and edited text"
                      value={page.replaceLayout ?? false} onChange={(replaceLayout) => update(page.id, { replaceLayout })} />}
                    <button type="button" className="quiet-button" onClick={() => {
                      if (!window.confirm("Restore this page’s default text and formatting?")) return;
                      const original = defaults[kind].find((item) => item.id === page.id);
                      update(page.id, {
                        title: original?.title ?? page.title, content: original?.content, style: undefined,
                        replaceLayout: undefined, certificate: undefined, coverLogoPosition: undefined, coverLogoSize: undefined, coverVariant: original?.coverVariant ?? page.coverVariant,
                      });
                      if (toc) onNumbering({ ...numbering, toc: createDefaultReportConfig().numbering.toc });
                      setResetKey((key) => key + 1);
                    }}>Restore default page</button>
                  </Group>
                </section>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

export function Chapters({ chapters, format, onChange }: {
  format: FormattingSettings;
  chapters: ChapterItem[];
  onChange: (chapters: ChapterItem[]) => void;
}) {
  const [selection, setSelection] = useState(chapters[0]?.id);
  const index = Math.max(0, chapters.findIndex((chapter) => chapter.id === selection));
  const chapter = chapters[index];
  const earlier = chapters.slice(0, index).filter((item) => item.enabled !== false);

  function update(changes: Partial<ChapterItem>) {
    onChange(chapters.map((item) => item.id === chapter.id ? { ...item, ...changes } : item));
  }

  function move(offset: number) {
    const reordered = [...chapters];
    [reordered[index], reordered[index + offset]] = [reordered[index + offset], reordered[index]];
    setSelection(chapter.id);
    onChange(reordered);
  }

  return (
    <>
      <div className="chapter-switch">
        {chapter && <Choice label="Editing chapter" value={chapter.id} options={chapters.map((item, position) => [item.id, `${position + 1}. ${item.title || "Untitled"}`])} onChange={setSelection} />}
        <button type="button" disabled={chapters.length >= 30} onClick={() => {
          const id = crypto.randomUUID();
          onChange([...chapters, { id, title: "New chapter", content: { type: "doc", content: [] } }]);
          setSelection(id);
        }}>Add chapter</button>
      </div>
      {chapter && <section aria-label={`Chapter ${index + 1}`}>
        <label>Chapter title<input maxLength={200} value={chapter.title} onChange={(event) => update({ title: event.target.value })} /></label>
        <Check label="Include this chapter" value={chapter.enabled !== false} onChange={(enabled) => update({ enabled })} />
        <RichEditor key={chapter.id} heading={{ format, chapter: earlier.length + 1, offset: earlier.reduce((total, item) => total + numberedHeadingCount(item.content, format), 0) }}
          content={chapter.content} onChange={(content) => update({ content })} />
        <details className="action-menu">
          <summary>Chapter options</summary>
          <div className="menu-content">
            <button type="button" disabled={index === 0} onClick={() => move(-1)}>Move up</button>
            <button type="button" disabled={index === chapters.length - 1} onClick={() => move(1)}>Move down</button>
            <button type="button" onClick={() => {
              if (!window.confirm(`Remove “${chapter.title}” from this report?`)) return;
              setSelection((chapters[index + 1] ?? chapters[index - 1])?.id);
              onChange(chapters.filter((item) => item.id !== chapter.id));
            }}>Remove chapter</button>
          </div>
        </details>
      </section>}
    </>
  );
}
