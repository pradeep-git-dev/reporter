import { documentFont, documentFontSize } from "@/lib/text-format";
import { headingLabeler, headingLevel } from "./heading-labels";
import type { Content, TableCell } from "pdfmake/interfaces";
import type {
  FormattingSettings,
  ScreenshotSizePreset,
  TipTapDoc,
  TipTapMark,
  TipTapNode,
} from "@/types/report";
import { sanitizeLinkUrl, sanitizePlainText } from "@/lib/validation/sanitize";
import { inchesToPt, withNodeId } from "./units";

import {FigureImageError} from "./figure-images";

export interface ExtractedHeading {
  id: string;
  level: 2 | 3 | 4;
  numberLabel: string;
  title: string;
}

export interface ExtractedFigure {
  id: string;
  numberLabel: string;
  caption: string;
}

export interface ExtractedTable {
  id: string;
  numberLabel: string;
  caption: string;
}

export interface ConversionResult {
  content: Content[];
  headings: ExtractedHeading[];
  figures: ExtractedFigure[];
  tables: ExtractedTable[];
  blankPageIds: string[];
}

export interface ConversionContext {
  idPrefix: string;
  chapterNumber?: number;
  headingChapter?: number;
  headingOffset?: number;
  formatting: FormattingSettings;
  printableWidthPt: number;
  printableHeightPt: number;
  figureCounterStart?: number;
  tableCounterStart?: number;
}

function getPlainText(node: TipTapNode): string {
  if (node.type === "text") return node.text ?? "";
  if (node.type === "hardBreak") return "\n";
  if (!Array.isArray(node.content)) return "";
  return node.content.map(getPlainText).join("");
}

function buildFallbackTextContent(
  text: string,
  baseLeaf: Record<string, unknown>,
  activeFont: string
): Content | Content[] {
  if (activeFont === "Roboto" || !text.includes("₹")) {
    return { ...baseLeaf, text } as unknown as Content;
  }
  const parts = text.split(/(₹)/g).filter((part) => part.length > 0);
  if (parts.length <= 1 && parts[0] === "₹") {
    return { ...baseLeaf, text: "₹", font: "Roboto" } as unknown as Content;
  }
  return parts.map((part) =>
    part === "₹"
      ? ({ ...baseLeaf, text: "₹", font: "Roboto" } as unknown as Content)
      : ({ ...baseLeaf, text: part } as unknown as Content)
  );
}

function applyMarksToLeaf(
  rawText: string,
  marks: TipTapMark[] | undefined,
  bodyFontSize: number,
  fontFamily: FormattingSettings["fontFamily"]
): Content | Content[] {
  const text = sanitizePlainText(rawText);
  if (!marks || marks.length === 0) {
    return buildFallbackTextContent(text, {}, fontFamily);
  }

  const leaf: Record<string, unknown> = {};
  const decorations: string[] = [];
  let effectiveFont: string = fontFamily;

  for (const mark of marks) {
    switch (mark.type) {
      case "bold":
        leaf.bold = true;
        break;
      case "italic":
        leaf.italics = true;
        break;
      case "underline":
        decorations.push("underline");
        break;
      case "strike":
        decorations.push("lineThrough");
        break;
      case "textStyle": {
        const fontSize = documentFontSize(mark.attrs?.fontSize);
        const font = documentFont(mark.attrs?.fontFamily);
        if (fontSize) leaf.fontSize = fontSize;
        if (font) {
          leaf.font = font;
          effectiveFont = font;
        }
        break;
      }
      case "code":
        leaf.font = "LiberationMono";
        effectiveFont = "LiberationMono";
        leaf.fontSize = Math.max(8, bodyFontSize - 1);
        leaf.background = "#F1F5F9";
        break;
      case "link": {
        const safeHref = sanitizeLinkUrl(mark.attrs?.href);
        if (safeHref) {
          leaf.link = safeHref;
          leaf.color = "#1D4ED8";
          if (!decorations.includes("underline")) {
            decorations.push("underline");
          }
        }
        break;
      }
      default:
        break;
    }
  }

  if (decorations.length === 1) {
    leaf.decoration = decorations[0];
  } else if (decorations.length > 1) {
    leaf.decoration = decorations;
  }

  return buildFallbackTextContent(text, leaf, effectiveFont);
}

function convertInlineNodes(
  nodes: TipTapNode[] | undefined,
  bodyFontSize: number,
  fontFamily: FormattingSettings["fontFamily"]
): Content[] {
  if (!Array.isArray(nodes) || nodes.length === 0) return [];
  const inlines: Content[] = [];

  for (const child of nodes) {
    if (child.type === "text") {
      const converted = applyMarksToLeaf(
        child.text ?? "",
        child.marks,
        bodyFontSize,
        fontFamily
      );
      if (Array.isArray(converted)) {
        inlines.push(...converted);
      } else {
        inlines.push(converted);
      }
    } else if (child.type === "hardBreak") {
      inlines.push({ text: "\n" });
    } else if (Array.isArray(child.content)) {
      inlines.push(...convertInlineNodes(child.content, bodyFontSize, fontFamily));
    }
  }

  return inlines;
}

function resolveAlignment(
  attrAlign: unknown,
  fallback: FormattingSettings["textAlign"]
): "left" | "center" | "right" | "justify" {
  if (
    attrAlign === "left" ||
    attrAlign === "center" ||
    attrAlign === "right" ||
    attrAlign === "justify"
  ) {
    return attrAlign;
  }
  return fallback;
}

function computePlaceholderHeightPt(
  preset: ScreenshotSizePreset,
  customHeightInches: number | undefined,
  printableHeightPt: number
): number {
  const maxAvailable = Math.max(120, printableHeightPt - 58);
  switch (preset) {
    case "quarter":
      return Math.round(Math.min(maxAvailable, printableHeightPt * 0.25));
    case "half":
      return Math.round(Math.min(maxAvailable, printableHeightPt * 0.45));
    case "full":
      return Math.round(Math.min(maxAvailable, printableHeightPt * 0.82));
    case "custom": {
      const requested = inchesToPt(customHeightInches ?? 3.5);
      return Math.round(Math.min(maxAvailable, Math.max(72, requested)));
    }
  }
}

export function convertTipTapToPdfMake(
  doc: TipTapDoc,
  ctx: ConversionContext
): ConversionResult {
  const { formatting, idPrefix, chapterNumber } = ctx;
  const content: Content[] = [];
  const headings: ExtractedHeading[] = [];
  const figures: ExtractedFigure[] = [];
  const tables: ExtractedTable[] = [];
  const blankPageIds: string[] = [];

  const labelHeading = headingLabeler(formatting, ctx.headingChapter ?? chapterNumber, ctx.headingOffset);
  let headingSeq = 0;
  let figureSeq = ctx.figureCounterStart ?? 0;
  let tableSeq = ctx.tableCounterStart ?? 0;
  let blankSeq = 0;
  let pendingPageBreak = false;

  const attachPendingBreak = (node: Content): Content => {
    if (!pendingPageBreak) return node;
    pendingPageBreak = false;
    if (typeof node === "object" && node !== null && !Array.isArray(node)) {
      return {
        ...(node as unknown as Record<string, unknown>),
        pageBreak: "before",
      } as unknown as Content;
    }
    return { text: String(node), pageBreak: "before" };
  };

  const convertList = (
    listNode: TipTapNode,
    ordered: boolean
  ): Content => {
    const items = Array.isArray(listNode.content) ? listNode.content : [];
    const convertedItems: Content[] = [];

    for (const item of items) {
      if (item.type !== "listItem") continue;
      const children = Array.isArray(item.content) ? item.content : [];

      if (children.length === 1 && children[0].type === "paragraph") {
        const inlines = convertInlineNodes(
          children[0].content,
          formatting.bodyFontSize,
          formatting.fontFamily
        );
        convertedItems.push({
          text: inlines.length > 0 ? inlines : " ",
          alignment: resolveAlignment(
            children[0].attrs?.textAlign,
            formatting.textAlign
          ),
          lineHeight: formatting.lineHeight,
          margin: [0, 0, 0, Math.max(2, formatting.paragraphSpacingPt * 0.5)],
        });
      } else {
        const stackItems: Content[] = [];
        for (const child of children) {
          if (child.type === "paragraph" || child.type === "heading") {
            const inlines = convertInlineNodes(
              child.content,
              formatting.bodyFontSize,
              formatting.fontFamily
            );
            stackItems.push({
              text: inlines.length > 0 ? inlines : " ",
              bold: child.type === "heading" || undefined,
              alignment: resolveAlignment(
                child.attrs?.textAlign,
                formatting.textAlign
              ),
              lineHeight: formatting.lineHeight,
              margin: [0, 0, 0, Math.max(2, formatting.paragraphSpacingPt * 0.5)],
            });
          } else if (child.type === "bulletList") {
            stackItems.push(convertList(child, false));
          } else if (child.type === "orderedList") {
            stackItems.push(convertList(child, true));
          }
        }
        convertedItems.push({
          stack: stackItems.length > 0 ? stackItems : [{ text: " " }],
        });
      }
    }

    const baseList: Record<string, unknown> = ordered
      ? { ol: convertedItems }
      : { ul: convertedItems };

    if (ordered && typeof listNode.attrs?.start === "number") {
      baseList.start = listNode.attrs.start;
    }

    baseList.margin = [14, 0, 0, formatting.paragraphSpacingPt];
    return baseList as unknown as Content;
  };

  const convertTable = (tableNode: TipTapNode): Content[] => {
    const rows = (tableNode.content ?? []).filter((r) => r.type === "tableRow");
    if (rows.length === 0) return [];

    // Place cells against spans from previous rows before measuring the table.
    const occupied = rows.map(() => new Set<number>());
    let maxCols = 0;
    const placements = rows.map((row, rowIndex) => {
      let column = 0;
      return (row.content ?? []).map((node) => {
        const colSpan = Number(node.attrs?.colspan ?? 1);
        const rowSpan = Math.min(rows.length - rowIndex, Number(node.attrs?.rowspan ?? 1));
        while (Array.from({ length: colSpan }, (_, i) => occupied[rowIndex].has(column + i)).some(Boolean)) column++;
        const start = column;
        for (let y = rowIndex; y < rowIndex + rowSpan; y++) {
          for (let x = start; x < start + colSpan; x++) occupied[y].add(x);
        }
        column += colSpan;
        maxCols = Math.max(maxCols, column);
        return { node, column: start, colSpan, rowSpan };
      });
    });
    if (maxCols === 0) return [];

    // Count consecutive header rows from the top
    let headerRows = 0;
    for (const row of rows) {
      const cells = row.content ?? [];
      if (
        cells.length > 0 &&
        cells.every((cell) => cell.type === "tableHeader")
      ) {
        headerRows++;
      } else {
        break;
      }
    }

    // Build 2D grid with explicit `{}` placeholders for colspan/rowspan coverage
    const grid: (TableCell | null)[][] = Array.from({ length: rows.length }, () =>
      Array<TableCell | null>(maxCols).fill(null)
    );
    const colWidthHints: (number | null)[] = Array<number | null>(maxCols).fill(
      null
    );

    for (const [r, placed] of placements.entries()) {
      for (const { node: cellNode, column: c, colSpan, rowSpan } of placed) {
        if (r < headerRows && r + rowSpan > headerRows) headerRows = 0;
        if (Array.isArray(cellNode.attrs?.colwidth)) {
          for (let i = 0; i < colSpan; i++) {
            const width = cellNode.attrs.colwidth[i];
            if (typeof width === "number" && width > 0) colWidthHints[c + i] = width;
          }
        }

        const isHeader = cellNode.type === "tableHeader";
        const cellBlocks: Content[] = [];
        for (const block of cellNode.content ?? []) {
          if (block.type === "paragraph" || block.type === "heading") {
            const inlines = convertInlineNodes(
              block.content,
              formatting.tableFontSize,
              formatting.fontFamily
            );
            cellBlocks.push({
              text: inlines.length > 0 ? inlines : " ",
              alignment: resolveAlignment(
                block.attrs?.textAlign,
                isHeader ? "center" : "left"
              ),
              bold: isHeader || block.type === "heading" || undefined,
              fontSize: formatting.tableFontSize,
              lineHeight: Math.min(1.35, formatting.lineHeight),
              margin: [0, 1, 0, 1],
            });
          } else if (block.type === "bulletList") {
            cellBlocks.push(convertList(block, false));
          } else if (block.type === "orderedList") {
            cellBlocks.push(convertList(block, true));
          }
        }

        const cellObj: Record<string, unknown> = {
          stack:
            cellBlocks.length > 0
              ? cellBlocks
              : [{ text: " ", fontSize: formatting.tableFontSize }],
        };
        if (colSpan > 1) cellObj.colSpan = colSpan;
        if (rowSpan > 1) cellObj.rowSpan = rowSpan;
        if (isHeader) cellObj.fillColor = "#F1F5F9";

        grid[r][c] = cellObj as TableCell;

        for (let dr = 0; dr < rowSpan; dr++) {
          for (let dc = 0; dc < colSpan; dc++) {
            if (dr === 0 && dc === 0) continue;
            grid[r + dr][c + dc] = {} as TableCell;
          }
        }

      }

      // Fill any trailing empty slots in the row
      for (let k = 0; k < maxCols; k++) {
        if (grid[r][k] === null) {
          grid[r][k] = { text: " ", fontSize: formatting.tableFontSize };
        }
      }
    }

    const body = grid.map((row) => row.map((cell) => cell ?? { text: "" }));

    const columnTotal = Math.max(1, ctx.printableWidthPt);
    const padding = Math.min(4, columnTotal / maxCols / 10);
    const stroke = Math.min(0.6, padding / 2);
    const usableWidth = Math.max(1, columnTotal - maxCols * padding * 2 - (maxCols + 1) * stroke - 1);
    const hintSum = colWidthHints.reduce<number>((sum, width) => sum + (width ?? 0), 0);
    const hintCount = colWidthHints.filter((width) => width !== null).length;
    const weights = colWidthHints.map((width) => width ?? (hintSum / hintCount || 1));
    const totalWeight = weights.reduce((sum, width) => sum + width, 0);
    const minimum = usableWidth / maxCols / 2;
    const widths = weights.map((weight) => minimum + (usableWidth - minimum * maxCols) * weight / totalWeight);

    const out: Content[] = [];
    const rawCaption =
      typeof tableNode.attrs?.caption === "string"
        ? sanitizePlainText(tableNode.attrs.caption).trim()
        : "";

    if (rawCaption) {
      tableSeq++;
      const numberLabel =
        chapterNumber !== undefined
          ? `${chapterNumber}.${tableSeq}`
          : `${tableSeq}`;
      const tblId = `${idPrefix}-tbl-${tableSeq}`;
      tables.push({ id: tblId, numberLabel, caption: rawCaption });

      out.push(
        attachPendingBreak(
          withNodeId(
            {
              headlineLevel: 5,
              text: [
                { text: `Table ${numberLabel}: `, bold: true },
                { text: rawCaption },
              ],
              alignment: "center",
              fontSize: Math.max(9.5, formatting.bodyFontSize - 1),
              margin: [0, 8, 0, 4],
            },
            tblId
          )
        )
      );
    }

    const tableElement: Content = {
      table: {
        headerRows,
        widths,
        body,
      },
      wordBreak: "break-all",
      layout: {
        hLineWidth: () => stroke,
        vLineWidth: () => stroke,
        hLineColor: () => "#334155",
        vLineColor: () => "#334155",
        paddingLeft: () => padding,
        paddingRight: () => padding,
        paddingTop: () => 3,
        paddingBottom: () => 3,
      },
      margin: [0, rawCaption ? 0 : 6, 0, formatting.paragraphSpacingPt + 4],
    };

    out.push(attachPendingBreak(tableElement));
    return out;
  };

  for (const node of doc.content ?? []) {
    switch (node.type) {
      case "pageBreak": {
        pendingPageBreak = true;
        break;
      }

      case "blankPage": {
        blankSeq++;
        const blankId = `${idPrefix}-blank-${blankSeq}`;
        blankPageIds.push(blankId);
        content.push(
          withNodeId(
            {
              text: " ",
              fontSize: 1,
              pageBreak: "before",
            },
            blankId
          )
        );
        pendingPageBreak = true;
        break;
      }

      case "heading": {
        const normalizedLevel = headingLevel(node.attrs?.level);
        const title = sanitizePlainText(getPlainText(node)).trim();
        if (!title) break;
        headingSeq++;
        const { label: numberLabel, title: plainTitle } = labelHeading(normalizedLevel, title);

        const headingId = `${idPrefix}-h-${headingSeq}`;
        if (!node.attrs?.excludeToc) headings.push({
          id: headingId,
          level: normalizedLevel,
          numberLabel,
          title: plainTitle,
        });

        const fontSize =
          normalizedLevel === 2
            ? formatting.sectionHeadingSize
            : normalizedLevel === 3
              ? formatting.subsectionHeadingSize
              : formatting.bodyFontSize;

        const inlines = convertInlineNodes(node.content, fontSize, formatting.fontFamily);
        // A pasted heading can already contain its number. Keep its styled text.
        const headingText = numberLabel && plainTitle === title
          ? [{ text: `${numberLabel}  ` }, ...inlines] : inlines;

        content.push(
          attachPendingBreak(
            withNodeId(
              {
                headlineLevel: normalizedLevel,
                text: headingText,
                bold: true,
                fontSize,
                alignment: resolveAlignment(node.attrs?.textAlign, "left"),
                margin: [
                  0,
                  normalizedLevel === 2 ? 12 : 8,
                  0,
                  Math.max(4, formatting.paragraphSpacingPt * 0.65),
                ],
              },
              headingId
            )
          )
        );
        break;
      }

      case "paragraph": {
        const inlines = convertInlineNodes(
          node.content,
          formatting.bodyFontSize,
          formatting.fontFamily
        );
        const alignment = resolveAlignment(
          node.attrs?.textAlign,
          formatting.textAlign
        );
        const isEmpty = inlines.length === 0;
        const shouldIndent =
          !isEmpty &&
          formatting.firstLineIndentIn > 0 &&
          (alignment === "justify" || alignment === "left");

        content.push(
          attachPendingBreak({
            text: isEmpty ? " " : inlines,
            alignment,
            lineHeight: formatting.lineHeight,
            leadingIndent: shouldIndent
              ? inchesToPt(formatting.firstLineIndentIn)
              : 0,
            margin: [
              0,
              0,
              0,
              isEmpty
                ? Math.max(4, formatting.paragraphSpacingPt * 0.6)
                : formatting.paragraphSpacingPt,
            ],
          })
        );
        break;
      }

      case "bulletList": {
        content.push(attachPendingBreak(convertList(node, false)));
        break;
      }

      case "orderedList": {
        content.push(attachPendingBreak(convertList(node, true)));
        break;
      }

      case "blockquote": {
        const innerText = sanitizePlainText(getPlainText(node)).trim();
        if (!innerText) break;
        content.push(
          attachPendingBreak({
            table: {
              widths: ["*"],
              body: [
                [
                  {
                    text: innerText,
                    italics: true,
                    fontSize: Math.max(9, formatting.bodyFontSize - 0.5),
                    lineHeight: formatting.lineHeight,
                    color: "#334155",
                    margin: [8, 4, 4, 4],
                  },
                ],
              ],
            },
            layout: {
              hLineWidth: () => 0,
              vLineWidth: (i: number) => (i === 0 ? 2.5 : 0),
              vLineColor: () => "#64748B",
              paddingLeft: () => 4,
              paddingRight: () => 4,
              paddingTop: () => 2,
              paddingBottom: () => 2,
            },
            margin: [8, 4, 0, formatting.paragraphSpacingPt + 2],
          })
        );
        break;
      }

      case "codeBlock": {
        const codeText = sanitizePlainText(getPlainText(node));
        const codeContent = buildFallbackTextContent(
          codeText || " ",
          {
            font: "LiberationMono",
            fontSize: Math.max(8, formatting.bodyFontSize - 2),
          },
          "LiberationMono"
        );
        content.push(
          attachPendingBreak({
            table: {
              widths: ["*"],
              dontBreakRows: false,
              body: [
                [
                  {
                    text: codeContent,
                    font: "LiberationMono",
                    fontSize: Math.max(8, formatting.bodyFontSize - 2),
                    lineHeight: 1.3,
                    preserveLeadingSpaces: true,
                    alignment: "left",
                    fillColor: "#F8FAFC",
                    color: "#0F172A",
                  },
                ],
              ],
            },
            layout: {
              hLineWidth: () => 0.5,
              vLineWidth: () => 0.5,
              hLineColor: () => "#CBD5E1",
              vLineColor: () => "#CBD5E1",
              paddingLeft: () => 8,
              paddingRight: () => 8,
              paddingTop: () => 6,
              paddingBottom: () => 6,
            },
            margin: [0, 4, 0, formatting.paragraphSpacingPt + 4],
          })
        );
        break;
      }

      case "horizontalRule": {
        content.push(
          attachPendingBreak({
            canvas: [
              {
                type: "line",
                x1: 0,
                y1: 0,
                x2: ctx.printableWidthPt,
                y2: 0,
                lineWidth: 0.75,
                lineColor: "#94A3B8",
              },
            ],
            margin: [0, 8, 0, 8],
          })
        );
        break;
      }

      case "table": {
        const converted = convertTable(node);
        for (const item of converted) {
          content.push(item);
        }
        break;
      }

      case "reportFigure": {
        const image = node.attrs?.png;
        if (typeof image !== "string") throw new FigureImageError("Regenerate the diagram or chart before creating the PDF.");
        const chapter = ctx.headingChapter ?? chapterNumber;
        figureSeq++;
        const localNumber = figureSeq - (ctx.figureCounterStart ?? 0);
        const numberLabel = chapter ? `${chapter}.${localNumber}` : String(figureSeq);
        const id = `${idPrefix}-fig-${figureSeq}`;
        const caption = String(node.attrs?.caption || "Figure");
        figures.push({id,numberLabel,caption});
        content.push(attachPendingBreak({unbreakable:true, margin:[0,6,0,6],stack:[
          {image,fit:[Math.min(ctx.printableWidthPt,Number(node.attrs?.width)||440),ctx.printableHeightPt * 0.75],alignment:"center"},
          withNodeId({text:`Figure ${numberLabel} – ${caption}`,alignment:"center",margin:[0,4,0,0]},id)
        ]}));
        break;
      }
      case "screenshotPlaceholder": {
        figureSeq++;
        const figNumber =
          chapterNumber !== undefined
            ? `${chapterNumber}.${figureSeq}`
            : `${figureSeq}`;
        const figId = `${idPrefix}-fig-${figureSeq}`;
        const preset = (node.attrs?.sizePreset as ScreenshotSizePreset) ?? "half";
        const customH =
          typeof node.attrs?.customHeightInches === "number"
            ? node.attrs.customHeightInches
            : undefined;
        const boxHeight = computePlaceholderHeightPt(
          preset,
          customH,
          ctx.printableHeightPt
        );
        const caption =
          typeof node.attrs?.caption === "string" &&
          node.attrs.caption.trim() !== ""
            ? sanitizePlainText(node.attrs.caption).trim()
            : `Screenshot ${figNumber}`;
        const description =
          typeof node.attrs?.description === "string"
            ? sanitizePlainText(node.attrs.description).trim()
            : "";

        figures.push({ id: figId, numberLabel: figNumber, caption });

        const boxWidth = ctx.printableWidthPt;
        const sizeLabel =
          preset === "quarter"
            ? "Quarter Page"
            : preset === "half"
              ? "Half Page"
              : preset === "full"
                ? "Full Page"
                : `${customH ?? 3.5} in`;

        const innerMessage = description
          ? `[ Figure ${figNumber} — Screenshot Space (${sizeLabel}) ]\n${description}`
          : `[ Figure ${figNumber} — Reserved Screenshot Space (${sizeLabel}) ]`;

        const block: Content = {
          unbreakable: true,
          margin: [0, 8, 0, formatting.paragraphSpacingPt + 4],
          stack: [
            {
              table: {
                widths: [boxWidth - 2],
                heights: [boxHeight],
                body: [
                  [
                    {
                      text: innerMessage,
                      alignment: "center",
                      color: "#64748B",
                      fontSize: Math.max(9, formatting.bodyFontSize - 2),
                      margin: [12, Math.max(12, boxHeight / 2 - 14), 12, 0],
                    },
                  ],
                ],
              },
              layout: {
                hLineWidth: () => 0.8,
                vLineWidth: () => 0.8,
                hLineColor: () => "#94A3B8",
                vLineColor: () => "#94A3B8",
                hLineStyle: () => ({ dash: { length: 4, space: 3 } }),
                vLineStyle: () => ({ dash: { length: 4, space: 3 } }),
                paddingLeft: () => 0,
                paddingRight: () => 0,
                paddingTop: () => 0,
                paddingBottom: () => 0,
              },
            },
            withNodeId(
              {
                text: [
                  { text: `Figure ${figNumber}: `, bold: true },
                  { text: caption },
                ],
                alignment: "center",
                fontSize: Math.max(9.5, formatting.bodyFontSize - 1),
                margin: [0, 6, 0, 0],
              },
              figId
            ),
          ],
        };

        content.push(attachPendingBreak(block));
        break;
      }

      default:
        break;
    }
  }

  return {
    content,
    headings,
    figures,
    tables,
    blankPageIds,
  };
}
