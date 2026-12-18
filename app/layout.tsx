import type { Metadata } from "next";
import { AppShell } from "./components/app-shell";
import "./globals.css";

export const metadata: Metadata = {
  title: "Reporter | Academic report builder",
  description: "Write, format, preview, and download your academic report.",
};

// The saved preference must be applied before the first paint.
const appearanceScript = `try {
  const value = localStorage.getItem("reporter-appearance");
  document.documentElement.dataset.theme = value === "light" || value === "dark"
    ? value : (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
} catch {
  document.documentElement.dataset.theme = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: appearanceScript }} /></head>
      <body><AppShell>{children}</AppShell></body>
    </html>
  );
}
