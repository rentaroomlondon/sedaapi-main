import { Fragment } from "react";

/* Small Markdown renderer for assistant answers (FR-CHAT-012: formatting shown, no raw symbols).
   Builds React elements, never HTML strings, so answer text can't inject markup.
   Supports headings, paragraphs, bullet and numbered lists, **bold**, *italic*, `code`, https links,
   and citation tags like [R2] [P1] [L3], which become clickable chips. */

const INLINE = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|`[^`]+`|\[[PLR]\d+\]|\[[^\]]+\]\(https?:\/\/[^)\s]+\))/g;

function inline(text, onCite, keyBase) {
  const parts = text.split(INLINE).filter((p) => p !== "");
  return parts.map((p, i) => {
    const k = `${keyBase}-${i}`;
    if (p.startsWith("**") && p.endsWith("**")) return <strong key={k}>{p.slice(2, -2)}</strong>;
    if (/^\[[PLR]\d+\]$/.test(p)) {
      const id = p.slice(1, -1);
      return (
        <button key={k} type="button" className="mi-cite" onClick={() => onCite?.(id)} title={id}>
          {id}
        </button>
      );
    }
    const link = p.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
    if (link)
      return (
        <a key={k} href={link[2]} target="_blank" rel="noopener noreferrer">
          {link[1]}
        </a>
      );
    if (p.startsWith("`") && p.endsWith("`")) return <code key={k}>{p.slice(1, -1)}</code>;
    if (p.length > 2 && p.startsWith("*") && p.endsWith("*")) return <em key={k}>{p.slice(1, -1)}</em>;
    return <Fragment key={k}>{p}</Fragment>;
  });
}

export default function Markdown({ text, onCite }) {
  const lines = (text || "").replace(/\r/g, "").split("\n");
  const blocks = [];
  let para = [];
  let list = null;

  const flushPara = () => {
    if (para.length) blocks.push({ type: "p", lines: para });
    para = [];
  };
  const flushList = () => {
    if (list) blocks.push(list);
    list = null;
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    const ul = line.match(/^\s*[-*•]\s+(.*)$/);
    const ol = line.match(/^\s*\d+[.)]\s+(.*)$/);
    if (!line.trim()) {
      flushPara();
      flushList();
    } else if (h) {
      flushPara();
      flushList();
      blocks.push({ type: "h", level: h[1].length, text: h[2] });
    } else if (ul || ol) {
      flushPara();
      const type = ul ? "ul" : "ol";
      if (!list || list.type !== type) {
        flushList();
        list = { type, items: [] };
      }
      list.items.push((ul || ol)[1]);
    } else {
      flushList();
      para.push(line.trim());
    }
  }
  flushPara();
  flushList();

  return (
    <div className="mi-md">
      {blocks.map((b, i) => {
        if (b.type === "h") return <p key={i} dir="auto" className={`mi-h mi-h${b.level}`}>{inline(b.text, onCite, i)}</p>;
        if (b.type === "p")
          /* keep the answer's own line breaks: each lab value stays on its own line */
          return (
            <p key={i} dir="auto">
              {b.lines.map((ln, j) => (
                <Fragment key={j}>
                  {j > 0 && <br />}
                  {inline(ln, onCite, `${i}-${j}`)}
                </Fragment>
              ))}
            </p>
          );
        const L = b.type;
        return (
          <L key={i}>
            {b.items.map((it, j) => (
              <li key={j} dir="auto">{inline(it, onCite, `${i}-${j}`)}</li>
            ))}
          </L>
        );
      })}
    </div>
  );
}
