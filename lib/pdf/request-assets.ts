const FORMAT = "reporter-assets-v1";
const imageFields = new Set(["png", "collegeLogo", "image"]);

export function serializeReportAssets(input: unknown): string {
  const assets: string[] = [];
  const names = new Map<string, number>();
  const json = JSON.stringify(input, (key, value) => {
    if (!imageFields.has(key) || typeof value !== "string" || !value.startsWith("data:image/")) return value;
    let index = names.get(value);
    if (index === undefined) {
      index = assets.length;
      assets.push(value);
      names.set(value, index);
    }
    return `reporter-asset:${index}`;
  });
  if (!assets.length) return json;
  return JSON.stringify({ format: FORMAT, assets, input: JSON.parse(json) });
}

export function restoreReportAssets(value: unknown): unknown {
  if (!value || typeof value !== "object" || !("format" in value) || value.format !== FORMAT) return value;
  if (!("assets" in value) || !Array.isArray(value.assets) || value.assets.length > 500 ||
      !value.assets.every(asset => typeof asset === "string" && /^data:image\/(png|jpeg|jpg);base64,/.test(asset)) ||
      !("input" in value)) throw new SyntaxError("Invalid report image data.");
  const assets = value.assets as string[];
  function restore(node: unknown, depth: number) {
    if (depth > 40) throw new SyntaxError("Report data is too deeply nested.");
    if (!node || typeof node !== "object") return;
    for (const [key, child] of Object.entries(node)) {
      if (imageFields.has(key) && typeof child === "string" && child.startsWith("reporter-asset:")) {
        const index = Number(child.slice("reporter-asset:".length));
        if (!Number.isSafeInteger(index) || index < 0 || index >= assets.length) throw new SyntaxError("Invalid report image reference.");
        (node as Record<string, unknown>)[key] = assets[index];
      } else if (child && typeof child === "object") restore(child, depth + 1);
    }
  }
  restore(value.input, 0);
  return value.input;
}
