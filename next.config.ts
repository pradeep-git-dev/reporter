import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Bundle pdfmake's CommonJS PDFKit and its ESM-only fontkit together.
  outputFileTracingIncludes: {
    "/api/pdf/generate": ["./fonts/**/*.ttf"],
  },
};

export default nextConfig;
