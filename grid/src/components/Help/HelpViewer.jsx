import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { TOPBAR_HEIGHT, IS_ELECTRON } from "../../constants";

// ═══════════════════════════════════════════════════════════════════════════════
// HELP VIEWER — full-window help, one page per Markdown file in src/help/
//
// Editing help needs no code changes:
//   • Each page is a .md file in src/help/. Its "# " heading is the page
//     title in the contents list; its "## " headings are listed under it.
//   • Page order is HELP_PAGE_ORDER below. A new .md file that isn't listed
//     there still shows up, at the end.
//   • Standard Markdown works: headings, **bold**, *italic*, lists, tables,
//     > tip boxes, links and images.
//   • `Ctrl` (inline code) is drawn as a keyboard key.
//   • Images: put them in src/help/images/ and write ![alt](images/name.png).
//   • Link to another page with [View](view.md) or [Knitting](view.md#knitting-mode).
// ═══════════════════════════════════════════════════════════════════════════════

const HELP_PAGE_ORDER = ["file", "edit", "insert", "view", "help", "top-bar-modes", "sidebar"];

const rawPages = import.meta.glob("../../help/*.md", { query: "?raw", import: "default", eager: true });
const imageUrls = import.meta.glob("../../help/images/*", { query: "?url", import: "default", eager: true });

const IMAGE_BY_NAME = Object.fromEntries(
  Object.entries(imageUrls).map(([path, url]) => [path.split("/").pop(), url]),
);

// "Knitting Mode" → "knitting-mode" (used for heading ids and #links)
function slugify(text) {
  return String(text).toLowerCase().trim()
    .replace(/[^\w\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-");
}

// Plain text of a heading's children, for its id.
function textOf(children) {
  if (children == null) return "";
  if (typeof children === "string" || typeof children === "number") return String(children);
  if (Array.isArray(children)) return children.map(textOf).join("");
  if (children.props) return textOf(children.props.children);
  return "";
}

// Strip Markdown emphasis/code markers from a heading line for the contents list.
function plainHeading(line) {
  return line.replace(/[*_`]/g, "").trim();
}

const PAGES = (() => {
  const pages = Object.entries(rawPages).map(([path, md]) => {
    const id = path.split("/").pop().replace(/\.md$/, "");
    const lines = md.split(/\r?\n/);
    const titleLine = lines.find((l) => /^#\s/.test(l));
    const title = titleLine ? plainHeading(titleLine.slice(2)) : id;
    const headings = lines
      .filter((l) => /^##\s/.test(l))
      .map((l) => { const t = plainHeading(l.slice(3)); return { text: t, id: slugify(t) }; });
    return { id, title, md, headings };
  });
  const rank = (id) => { const i = HELP_PAGE_ORDER.indexOf(id); return i === -1 ? Infinity : i; };
  return pages.sort((a, b) => rank(a.id) - rank(b.id) || a.title.localeCompare(b.title));
})();

// ── Styles ──────────────────────────────────────────────────────────────────────

const TEXT = "#4B4B4B";
const MUTED = "#6B6B6B";
const BLUE = "#007ACC";
const LINE = "#E0E0E6";

const kbdStyle = {
  display: "inline-block", minWidth: 18, padding: "1px 6px", margin: "0 1px",
  background: "#FFFFFF", border: "1px solid #C8C8D0", borderBottomWidth: 2, borderRadius: 4,
  fontFamily: "Arial, sans-serif", fontSize: "0.85em", lineHeight: 1.4, color: TEXT,
  textAlign: "center", whiteSpace: "nowrap",
};

function HeadingWithId({ level, children }) {
  const Tag = `h${level}`;
  const size = { 1: 36, 2: 20, 3: 16 }[level] || 15;
  return (
    <Tag
      id={slugify(textOf(children))}
      style={{
        fontSize: size, fontWeight: level === 1 ? 400 : 700, color: level === 1 ? TEXT : "#1E1E1E",
        margin: level === 1 ? "0 0 16px" : "32px 0 10px", lineHeight: 1.3, scrollMarginTop: 16,
        paddingBottom: level === 2 ? 6 : 0, borderBottom: level === 2 ? `1px solid ${LINE}` : "none",
      }}
    >
      {children}
    </Tag>
  );
}

// ── Component ───────────────────────────────────────────────────────────────────

/**
 * Full-window help. `initialPage` is a page id (file name without .md),
 * `initialAnchor` an optional heading id to scroll to on open.
 */
export default function HelpViewer({ initialPage = PAGES[0]?.id, initialAnchor = null, onClose }) {
  const [pageId, setPageId] = useState(
    PAGES.some((p) => p.id === initialPage) ? initialPage : PAGES[0]?.id,
  );
  // { id, n } — n changes on every request so clicking the same heading
  // twice still scrolls to it.
  const [anchor, setAnchor] = useState({ id: initialAnchor, n: 0 });
  const contentRef = useRef(null);
  const page = PAGES.find((p) => p.id === pageId) || PAGES[0];

  // Escape closes. Captured on window and stopped, so grid shortcuts behind
  // the help don't fire while it is open (browser defaults like scrolling
  // and Ctrl+F still work).
  useEffect(() => {
    const onKey = (e) => {
      e.stopPropagation();
      if (e.key === "Escape") { e.preventDefault(); onClose(); }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  // After a page change, scroll to the requested heading (or the top).
  useEffect(() => {
    const box = contentRef.current;
    if (!box) return;
    const target = anchor.id ? box.querySelector(`#${CSS.escape(anchor.id)}`) : null;
    if (target) target.scrollIntoView({ block: "start" });
    else box.scrollTop = 0;
  }, [pageId, anchor]);

  const goTo = useCallback((id, hash = null) => {
    setPageId(id);
    setAnchor((prev) => ({ id: hash, n: prev.n + 1 }));
  }, []);

  const markdownComponents = useMemo(() => ({
    h1: ({ children }) => <HeadingWithId level={1}>{children}</HeadingWithId>,
    h2: ({ children }) => <HeadingWithId level={2}>{children}</HeadingWithId>,
    h3: ({ children }) => <HeadingWithId level={3}>{children}</HeadingWithId>,
    h4: ({ children }) => <HeadingWithId level={4}>{children}</HeadingWithId>,
    p: ({ children }) => <p style={{ margin: "0 0 12px" }}>{children}</p>,
    // No bullet points; nested lists are indented instead.
    ul: ({ node, children }) => {
      const nested = node?.position && node.position.start.column > 1;
      return <ul style={{ listStyle: "none", margin: nested ? "4px 0 0" : "0 0 12px", paddingLeft: nested ? 20 : 0 }}>{children}</ul>;
    },
    ol: ({ children }) => <ol style={{ margin: "0 0 12px", paddingLeft: 22 }}>{children}</ol>,
    li: ({ children }) => <li style={{ margin: "4px 0" }}>{children}</li>,
    strong: ({ children }) => <strong style={{ color: "#1E1E1E", fontWeight: 700 }}>{children}</strong>,
    hr: () => <hr style={{ border: "none", borderTop: `1px solid ${LINE}`, margin: "24px 0" }} />,
    blockquote: ({ children }) => (
      <div style={{ background: "#E8F1FB", borderLeft: `3px solid ${BLUE}`, borderRadius: 6, padding: "10px 14px 0", margin: "0 0 16px" }}>
        {children}
      </div>
    ),
    // Inline code = a keyboard key; fenced code blocks stay plain monospace.
    code: ({ className, children }) => (className
      ? <code style={{ fontFamily: "Consolas, monospace", fontSize: 13 }}>{children}</code>
      : <kbd style={kbdStyle}>{children}</kbd>),
    pre: ({ children }) => (
      <pre style={{ background: "#FFFFFF", border: `1px solid ${LINE}`, borderRadius: 6, padding: 12, overflowX: "auto", margin: "0 0 12px" }}>{children}</pre>
    ),
    table: ({ children }) => (
      <div style={{ overflowX: "auto", margin: "0 0 16px" }}>
        <table style={{ borderCollapse: "collapse", background: "#FFFFFF", border: `1px solid ${LINE}`, borderRadius: 6, minWidth: 360 }}>{children}</table>
      </div>
    ),
    th: ({ children }) => (
      <th style={{ textAlign: "left", padding: "8px 14px", background: "#F3F3F3", borderBottom: `1px solid ${LINE}`, fontWeight: 700, color: "#1E1E1E" }}>{children}</th>
    ),
    td: ({ children }) => (
      <td style={{ padding: "7px 14px", borderBottom: `1px solid ${LINE}`, verticalAlign: "top" }}>{children}</td>
    ),
    img: ({ src = "", alt }) => {
      const url = IMAGE_BY_NAME[src.split("/").pop()] || src;
      return <img src={url} alt={alt || ""} style={{ maxWidth: "100%", borderRadius: 6, border: `1px solid ${LINE}`, margin: "4px 0" }} />;
    },
    a: ({ href = "", children }) => {
      // Links to other help pages: "view.md", "view.md#knitting-mode", "#anchor"
      const m = href.match(/^(?:\.\/)?([\w-]+)\.md(?:#([\w-]+))?$/);
      if (m || href.startsWith("#")) {
        const targetPage = m ? m[1] : pageId;
        const hash = m ? (m[2] || null) : href.slice(1);
        return (
          <a href={href} onClick={(e) => { e.preventDefault(); goTo(targetPage, hash); }} style={{ color: BLUE }}>
            {children}
          </a>
        );
      }
      return <a href={href} target="_blank" rel="noreferrer" style={{ color: BLUE }}>{children}</a>;
    },
  }), [pageId, goTo]);

  const navItem = (active) => ({
    display: "block", width: "100%", textAlign: "left", border: "none", cursor: "pointer",
    fontFamily: "inherit", lineHeight: 1.4, borderRadius: 6,
    background: active ? "#C9DEF5" : "transparent", color: active ? "#1E1E1E" : TEXT,
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="StitchGrid help"
      style={{
        position: "fixed", inset: 0, zIndex: 300, display: "flex", flexDirection: "column",
        background: "#FFFFFF", fontFamily: "Arial, sans-serif", lineHeight: 1.6, color: TEXT,
        // index.css centres text on #root; help is always left-aligned.
        textAlign: "left",
      }}
    >
      {/* Header — same height/colour as the top bar. In the desktop app it is
          a window drag region, and its right end stays clear because Windows
          draws the window buttons there. */}
      <div
        style={{
          height: TOPBAR_HEIGHT, flexShrink: 0, background: "#DDDDDD",
          display: "flex", alignItems: "center", gap: 12, padding: "0 12px",
          WebkitAppRegion: IS_ELECTRON ? "drag" : undefined,
        }}
      >
        <button
          onClick={onClose}
          title="Close help (Esc)"
          style={{
            display: "flex", alignItems: "center", gap: 6, padding: "6px 12px",
            border: "none", borderRadius: 6, background: "transparent", color: TEXT,
            fontSize: 14, fontFamily: "inherit", cursor: "pointer",
            WebkitAppRegion: "no-drag",
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = "#C8C8C8"; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M10 3 5 8l5 5" fill="none" stroke={TEXT} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Back to chart
        </button>
        <div style={{ width: 1, height: 20, background: "#C8C8C8" }} />
        <div style={{ fontSize: 15, color: "#1E1E1E" }}>StitchGrid Help</div>
      </div>

      <div style={{ flex: 1, display: "flex", minHeight: 0 }}>
        {/* Contents */}
        <nav
          aria-label="Help topics"
          style={{
            width: 240, flexShrink: 0, overflowY: "auto", background: "#F3F3F3",
            borderRight: "1px solid #EEEEF2", padding: "16px 10px",
          }}
        >
          <div style={{ fontSize: 11, color: MUTED, textTransform: "uppercase", letterSpacing: 0.5, padding: "0 10px 8px" }}>
            Topics
          </div>
          {PAGES.map((p) => (
            <div key={p.id}>
              <button
                onClick={() => goTo(p.id)}
                style={{ ...navItem(p.id === pageId), padding: "7px 10px", fontSize: 14, fontWeight: p.id === pageId ? 700 : 400 }}
              >
                {p.title}
              </button>
              {p.id === pageId && p.headings.length > 0 && (
                <div style={{ margin: "2px 0 6px 10px", borderLeft: `1px solid ${LINE}` }}>
                  {p.headings.map((h) => (
                    <button
                      key={h.id}
                      onClick={() => goTo(p.id, h.id)}
                      style={{ ...navItem(false), padding: "4px 10px", fontSize: 13, color: MUTED }}
                      onMouseEnter={(e) => { e.currentTarget.style.color = BLUE; }}
                      onMouseLeave={(e) => { e.currentTarget.style.color = MUTED; }}
                    >
                      {h.text}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </nav>

        {/* Page */}
        <main ref={contentRef} style={{ flex: 1, overflowY: "auto", padding: "32px 48px 64px" }}>
          <article style={{ maxWidth: 760, fontSize: 15 }}>
            {page && (
              <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
                {page.md}
              </ReactMarkdown>
            )}
          </article>
        </main>
      </div>
    </div>
  );
}
