import Link from "next/link";

export default function Home() {
  return (
    <main className="landing">
      <section className="hero">
        <div>
          <h1>Write your report.<br /><em>We’ll handle the layout.</em></h1>
          <p>Build an academic report with cover pages, chapters, tables, and automatic page numbering. Preview the finished PDF and download it for free.</p>
          <Link href="/builder" className="button">Start building <span aria-hidden="true">→</span></Link>
        </div>
        <div className="paper-stage">
          <article className="sample-paper" aria-label="Example report cover">
            <small>DEPARTMENT OF COMPUTER SCIENCE</small>
            <div className="paper-rule" />
            <h2>Urban Mobility<br />Analysis</h2>
            <p>Academic project report</p>
            <div className="paper-rule" />
            <small>BACHELOR OF TECHNOLOGY</small>
          </article>
        </div>
      </section>
      <section className="feature-grid" aria-label="Features">
        <article><h2>Start with a template</h2><p>Choose a report preset and include the academic pages your institution requires.</p></article>
        <article><h2>Write in chapters</h2><p>Add headings, lists, tables, and page breaks. Your latest draft saves in this browser.</p></article>
        <article><h2>Check the finished PDF</h2><p>Review the actual output page by page and download it when you’re ready.</p></article>
      </section>
    </main>
  );
}
