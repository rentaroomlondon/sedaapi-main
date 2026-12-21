import Link from "next/link";
import { Fragment, useEffect, useState } from "react";
import HeroScope from "./HeroScope";
import { prefersReducedMotion } from "@/lib/motion";

const COPY = {
  home: {
    words: [{ text: "SEDAAPI" }, { text: "AI" }, { text: "|" }, { text: "Company Overview", heat: true }],
    lede: "SEDAAPI AI is a Saudi-based technology startup with its MISA Entrepreneur Investment License already secured, establishing its official foundation for operations and growth within the Kingdom. Positioned at the intersection of artificial intelligence, digital innovation, and next-generation technology, SEDAAPI is focused on accelerating Saudi Arabia’s digital transformation through the development of intelligent, scalable, and impact-driven technology solutions. The company is building a portfolio of innovative AI-powered products, forging strategic partnerships, and advancing technology-driven solutions across key sectors, with a particular focus on healthcare innovation. Its strategic direction is aligned with the ambitions of Saudi Vision 2030, supporting the Kingdom’s transition toward a knowledge-based, innovation-led, and digitally empowered economy while positioning SEDAAPI for regional and global expansion.",
    ticker: true,
  },
  skills: {
    words: [{ text: "Six" }, { text: "skills," }, { text: "one", heat: true }, { text: "engineering" }, { text: "team." }],
    lede: "Hire us for one skill or for the whole product. The people who build your backend also tune your video pipeline, so nothing gets lost between vendors.",
    primary: { label: "Tell us what you're building", href: "/contact" },
    secondary: { label: "See the six skills", href: "/#industry" },
  },
};

const STATS = [
  { to: 6, label: "Industry domains" },
  { to: 10, label: "Core capabilities" },
  { to: 6, label: "Partner types" },
];

export function CountUp({ to }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let iv;
    const t = setTimeout(() => {
      if (prefersReducedMotion()) {
        setN(to);
        return;
      }
      let c = 0;
      iv = setInterval(() => {
        c++;
        setN(c);
        if (c >= to) clearInterval(iv);
      }, 900 / Math.max(to, 1) / 1.5);
    }, 1100);
    return () => {
      clearTimeout(t);
      clearInterval(iv);
    };
  }, [to]);
  return <b>{n}</b>;
}

export default function Hero({ variant = "home" }) {
  const { words, lede, ticker, primary, secondary } = COPY[variant];
  const lines = lede.split(/(?<=\.)\s+/);
  return (
    <div className={`hero bleed${variant === "home" ? " home" : ""}`}>
      <span className="orb a"></span>
      <span className="orb b"></span>
      <span className="orb c"></span>
      <span className="gridbg"></span>
      <div className="wrap hero-grid">
        <div>
          <h1 id="h1">
            {words.map((w, i) => (
              <Fragment key={w.text}>
                {i > 0 && " "}
                <span className={`w${w.heat ? " heat" : ""}`} style={{ animationDelay: 0.08 + i * 0.09 + "s" }}>
                  {w.text}
                </span>
              </Fragment>
            ))}
          </h1>
          {ticker ? (
            /* headline-style vertical scroll; tap/focus or hover pauses it (WCAG 2.2.2) */
            <div className="lede ticker" tabIndex={0} aria-label="Company overview">
              <div className="tk-track">
                {[...lines, ...lines].map((t, i) => (
                  <p key={i} aria-hidden={i >= lines.length || undefined}>
                    {t}
                  </p>
                ))}
              </div>
            </div>
          ) : (
            <p className="lede">{lede}</p>
          )}
          {primary && (
            <div className="cta-row">
              <Link className="btn primary" href={primary.href}>
                {primary.label} <span className="ar">→</span>
              </Link>
              {secondary && (
                <Link className="btn light" href={secondary.href}>
                  {secondary.label}
                </Link>
              )}
            </div>
          )}
          {variant !== "home" && (
            <div className="stats" aria-label="At a glance">
              {STATS.map((s) => (
                <div key={s.label}>
                  <CountUp to={s.to} />
                  <span>{s.label}</span>
                </div>
              ))}
            </div>
          )}
        </div>
        <HeroScope />
      </div>
    </div>
  );
}
