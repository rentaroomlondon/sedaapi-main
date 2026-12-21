import SectionHead from "./SectionHead";
import { CAPABILITIES } from "./Marquee";
import { IconHospital, IconShieldPlus, IconGov, IconHeartPulse, IconServer, IconChip } from "./Icons";

export const DOMAINS = [
  { icon: IconChip, title: "Artificial Intelligence", text: "Exploring AI-driven innovation to support future-ready healthcare services." },
  { icon: IconShieldPlus, title: "Health Insurance", text: "Facilitating collaboration across the healthcare ecosystem through digital connectivity." },
  { icon: IconGov, title: "Government & Public Sector", text: "Supporting national initiatives focused on digital innovation and smart healthcare." },
  { icon: IconHeartPulse, title: "Digital Health", text: "Developing intelligent technologies that improve healthcare accessibility and efficiency." },
  { icon: IconServer, title: "Enterprise Technology", text: "Delivering scalable software solutions for enterprise organizations." },
  { icon: IconHospital, title: "Healthcare Providers", text: "Supporting hospitals, clinics, and healthcare organizations on their digital transformation journey." },
];

const HIGHLIGHTS = [
  ["Saudi", "Market Focus"],
  ["Vision", "2030 Aligned"],
  ["Enterprise", "Grade"],
  ["Strategic", "Partnerships"],
];

export function Highlights() {
  return (
    <div className="impact rv">
      {HIGHLIGHTS.map(([big, small]) => (
        <div key={big}>
          <b>{big}</b>
          <span>{small}</span>
        </div>
      ))}
    </div>
  );
}

export default function Industry() {
  return (
    <section id="industry">
      <div className="wrap">
        <SectionHead
          eyebrow="Industry Focus"
          title="Where we create measurable impact"
          lede="Six intersecting domains where SEDAAPI concentrates its expertise, partnerships, and technology investment."
        />
        <div className="domains">
          {DOMAINS.map(({ icon: Icon, title, text }) => (
            <div className="dom rv" key={title}>
              <span className="i">
                <Icon />
              </span>
              <div>
                <strong className="ct">{title}</strong>
                <p>{text}</p>
              </div>
            </div>
          ))}
        </div>
        <Highlights />
        <div className="caps rv">
          <p className="eyebrow">Our Capabilities</p>
          <h3>A broad foundation of enterprise expertise</h3>
          <p>Interlocking capabilities that let us deliver end-to-end value across the healthcare technology landscape.</p>
          <div className="tags">
            {CAPABILITIES.map((c) => (
              <span key={c}>{c}</span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
