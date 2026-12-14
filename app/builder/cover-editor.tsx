"use client";

import { useState } from "react";
import { coverField, coverTemplate } from "@/presets/cover-templates";
import { editableCover } from "@/presets/cover-draft";
import type { AcademicDetails, CoverElement, CoverSection, CoverTextStyle, ReportKind, ReportPage } from "@/types/report";
import { alignments, Check, Choice, fonts, Group, NumberField } from "./format-fields";
import { LogoField } from "./logo-field";
import { RichEditor } from "./rich-editor";

function AdvancedTypography({ style, onChange }: {
  style: CoverTextStyle;
  onChange: (patch: CoverTextStyle) => void;
}) {
  return <div className="fields">
    <Choice label="Font family" value={style.font ?? ""} options={[["", "Inherit"], ...fonts]}
      onChange={(value) => onChange({ font: value || undefined })} />
    <NumberField label="Line spacing" value={style.lineHeight ?? 1.17} min={1} max={2.5} step={0.05}
      onChange={(lineHeight) => onChange({ lineHeight })} />
  </div>;
}

function ElementEditor({ item, inherited, academic, onChange, onRemove }: {
  item: CoverElement;
  inherited: CoverTextStyle;
  academic: AcademicDetails;
  onChange: (patch: Partial<CoverElement>) => void;
  onRemove?: () => void;
}) {
  const style = { ...inherited, ...item.style };
  const format = (patch: CoverTextStyle) => onChange({ style: { ...item.style, ...patch } });
  return (
    <div className="cover-element">
      {item.id.startsWith("custom-") && <label>Text label
        <input value={item.label} onChange={(event) => onChange({ label: event.target.value })} maxLength={120} />
      </label>}
      {item.rich
        ? <RichEditor content={item.rich} academicFields onChange={(rich) => onChange({ rich })} />
        : <label>{item.label}
          <textarea rows={3} maxLength={8000} value={item.text ?? (item.field ? coverField(item.field, academic) : "")}
            onChange={(event) => onChange({ text: event.target.value })} />
        </label>}
      {item.field && item.text !== undefined && <button type="button" className="quiet-button" onClick={() => onChange({ text: undefined })}>
        Use academic details
      </button>}
      <div className="fields">
        <NumberField label="Font size" value={style.size ?? 11} min={8} max={48} onChange={(size) => format({ size })} />
        <Choice label="Alignment" value={style.align ?? "center"} options={alignments} onChange={(align) => format({ align })} />
      </div>
      <div className="toolbar">
        <Check label="Bold" value={style.bold ?? false} onChange={(bold) => format({ bold })} />
        <Check label="Italic" value={style.italic ?? false} onChange={(italic) => format({ italic })} />
        <Check label="Underline" value={style.underline ?? false} onChange={(underline) => format({ underline })} />
      </div>
      <Group label="More text formatting"><AdvancedTypography style={item.style ?? {}} onChange={format} /></Group>
      {onRemove && <button type="button" className="quiet-button" onClick={onRemove}>Remove this text</button>}
    </div>
  );
}

export function CoverEditor({ page, academic, kind, onChange }: {
  page: ReportPage; academic: AcademicDetails; kind: ReportKind; onChange: (patch: Partial<ReportPage> | ((page: ReportPage, academic: AcademicDetails) => Partial<ReportPage>)) => void;
}) {
  const { id, sections } = editableCover(page, kind, academic);
  const defaults = coverTemplate(id);
  const [active, setActive] = useState<string>();
  const [activeElement, setActiveElement] = useState<string>();
  const [dragging, setDragging] = useState<string>();
  const store = (next: CoverSection[]) => onChange({ coverTemplate: id, coverSections: next, content: undefined });
  const update = (key: string, patch: Partial<CoverSection>) => store(sections.map((item) => item.id === key ? { ...item, ...patch } : item));

  function move(key: string, to: number) {
    const from = sections.findIndex(({ id }) => id === key);
    if (from < 0 || to < 0 || to >= sections.length || from === to) return;
    const ordered = [...sections];
    ordered.splice(to, 0, ...ordered.splice(from, 1));
    store(ordered);
  }

  return (
    <div className="cover-editor">
      <p>Edits here apply only to the cover. Use Academic details to update the rest of the report.</p>
      <ul className="report-page-list cover-section-list">
        {sections.map((section, index) => {
          const expanded = active === section.id;
          const logo = section.logo;
          const current = section.elements.find((item) => item.id === activeElement);
          const updateElement = (itemId: string, patch: Partial<CoverElement>) => update(section.id, {
            elements: section.elements.map((item) => item.id === itemId ? { ...item, ...patch } : item),
          });
          return (
            <li key={section.id} onDragOver={(event) => {
              if (dragging) event.preventDefault();
            }} onDrop={(event) => {
              if (!dragging) return;
              event.preventDefault();
              move(dragging, index);
              setDragging(undefined);
            }}>
              <div className="report-page-row cover-section-row">
                <span draggable className="cover-drag" title="Drag to reorder" aria-hidden="true" onDragStart={(event) => {
                  event.dataTransfer.setData("text/plain", section.id);
                  event.dataTransfer.effectAllowed = "move";
                  setDragging(section.id);
                }} onDragEnd={() => setDragging(undefined)}>⠿</span>
                <label className="check"><input type="checkbox" checked={section.enabled} aria-label={`Include ${section.label} on cover`}
                  onChange={(event) => update(section.id, { enabled: event.target.checked })} />{section.label}</label>
                <button type="button" disabled={index === 0} aria-label={`Move ${section.label} up`} onClick={() => move(section.id, index - 1)}>↑</button>
                <button type="button" disabled={index + 1 === sections.length} aria-label={`Move ${section.label} down`} onClick={() => move(section.id, index + 1)}>↓</button>
                <button type="button" aria-expanded={expanded} className="quiet-button" aria-label={`${expanded ? "Close" : "Edit"} ${section.label} section`} onClick={() => {
                  setActive(expanded ? undefined : section.id);
                  setActiveElement(section.elements[0]?.id);
                }}>{expanded ? "Close" : "Edit"}</button>
              </div>
              {expanded && <div className="cover-section-body">
                {section.id.startsWith("custom-") && <label>Section name<input value={section.label} maxLength={120}
                  onChange={(event) => update(section.id, { label: event.target.value })} /></label>}
                {logo && <>
                  <LogoField compact name={logo.source === "organization" ? "organization logo" : "college logo"} academic={{ ...academic, collegeLogo: (logo.image ?? (logo.source === "college" ? academic.collegeLogo : undefined)) || undefined }}
                    onChange={({ collegeLogo }) => onChange((currentPage, currentAcademic) => {
                      const current = editableCover(currentPage, kind, currentAcademic);
                      return {
                        coverTemplate: current.id,
                        content: undefined,
                        coverSections: current.sections.map(item =>
                          item.id === section.id && item.logo ? { ...item, logo: { ...item.logo, image: collegeLogo ?? "" } } : item),
                      };
                    })} />
                  <div className="fields">
                    <Choice label="Logo size" value={logo.size ?? "medium"} options={[["small", "Small"], ["medium", "Medium"], ["large", "Large"]]}
                      onChange={(size) => update(section.id, { logo: { ...logo, size, fit: undefined } })} />
                    <Choice label="Logo alignment" value={logo.align ?? "center"} options={alignments}
                      onChange={(align) => update(section.id, { logo: { ...logo, align } })} />
                  </div>
                </>}
                {section.id === "students" && <><Choice label="Team Layout" value={section.teamLayout ?? "vertical"}
                  options={[["vertical", "Vertical"], ["table", "Table"], ["dotted", "Dotted"]]}
                  onChange={(teamLayout) => update(section.id, { teamLayout })} />
                  {section.teamLayout === "table" && <Check label="Show table headings" value={section.teamTableHeadings ?? false}
                    onChange={(teamTableHeadings) => update(section.id, { teamTableHeadings })} />}
                </>}
                {(section.id === "guide" || section.id === "reviewed") && <div className="fields">
                  <Choice label="Faculty arrangement" value={page.coverFacultyLayout ?? "stacked"}
                    options={[["stacked", "Stacked"], ["side-by-side", "Side-by-side"]]}
                    onChange={(coverFacultyLayout) => onChange({ coverFacultyLayout })} />
                  <Choice label="Section alignment" value={section.style?.align ?? defaults.style.align ?? "center"} options={alignments}
                    onChange={(align) => update(section.id, { style: { ...section.style, align } })} />
                </div>}
                {!logo && current && <>
                  <Choice label="Text to edit" value={current.id} options={section.elements.map((item) => [item.id, item.label])} onChange={setActiveElement} />
                  <ElementEditor key={current.id} item={current} academic={academic} inherited={{ ...defaults.style, ...current.defaults, ...section.style }}
                    onChange={(patch) => updateElement(current.id, patch)}
                    onRemove={current.id.startsWith("custom-") ? () => {
                      const elements = section.elements.filter((item) => item.id !== current.id);
                      update(section.id, { elements });
                      setActiveElement(elements[0]?.id);
                    } : undefined} />
                </>}
                {!logo && <button type="button" disabled={section.elements.length >= 40} onClick={() => {
                  const id = `custom-${crypto.randomUUID()}`;
                  update(section.id, { elements: [...section.elements, { id, label: "Additional text", text: "" }] });
                  setActiveElement(id);
                }}>Add text</button>}
                <Group label="Section settings">
                  <Check label="Set space before this section" value={section.spacing !== undefined}
                    onChange={(on) => update(section.id, { spacing: on ? 12 : undefined })} />
                  {section.spacing !== undefined && <NumberField label="Space before (pt)" value={section.spacing} min={0} max={120}
                    onChange={(spacing) => update(section.id, { spacing })} />}
                  {!logo && <AdvancedTypography style={section.style ?? {}} onChange={(patch) => update(section.id, { style: { ...section.style, ...patch } })} />}
                </Group>
                {section.id.startsWith("custom-") && <button type="button" className="quiet-button" onClick={() => {
                  if (!window.confirm("Remove this custom cover section?")) return;
                  store(sections.filter((item) => item.id !== section.id));
                  setActive(undefined);
                }}>Remove custom section</button>}
              </div>}
            </li>
          );
        })}
      </ul>
      <div className="toolbar cover-actions">
        <button type="button" disabled={sections.length >= 30} onClick={() => {
          const id = `custom-${crypto.randomUUID()}`;
          const item = { id: `custom-${crypto.randomUUID()}`, label: "Additional text", text: "" };
          store([...sections, { id, label: "Custom section", enabled: true, elements: [item] }]);
          setActive(id);
          setActiveElement(item.id);
        }}>Add custom section</button>
        <button type="button" className="quiet-button" onClick={() => {
          if (!window.confirm("Restore the selected template’s default layout and cover text?")) return;
          onChange({ coverTemplate: id, coverSections: undefined, coverFacultyLayout: undefined, content: undefined });
          setActive(undefined);
          setActiveElement(undefined);
        }}>Restore default layout</button>
      </div>
    </div>
  );
}
