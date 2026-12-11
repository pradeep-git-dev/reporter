import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Reporter | Academic report builder",
  description: "Write, format, preview, and download your academic report.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>
        <header className="site-header">
          <nav className="site-nav" aria-label="Main navigation">
            <Link href="/" className="brand"><span aria-hidden="true">R</span> Reporter</Link>
            <Link href="/builder" className="button secondary">Open builder</Link>
          </nav>
        </header>
        {children}
      </body>
    </html>
  );
}
