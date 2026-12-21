import { useRouter } from "next/router";
import AppShell from "@/components/medintel/AppShell";
import { LabRules, Library, Phrases } from "@/components/medintel/admin/Safety";
import { Accounts, Audit, Credits, Exports, Help, Overview, Plans, Settings } from "@/components/medintel/admin/System";
import { DEV_LOGIN } from "@/lib/medintel/api";
import { useMedIntel } from "@/lib/medintel/session";

/* Staff area. What each role sees follows the backend permissions (SRS 1.4):
   admin = everything except clinical approvals; clinical advisor = safety content only, and approves it.
   Neither role can open patient chats or records. */
const SECTIONS = [
  { id: "overview", icon: "◎", roles: ["admin", "clinical_advisor"], C: Overview },
  { group: "ad.g.safety" },
  { id: "phrases", icon: "⚠", roles: ["admin", "clinical_advisor"], C: Phrases },
  { id: "labs", icon: "⚗", roles: ["admin", "clinical_advisor"], C: LabRules },
  { id: "library", icon: "❖", roles: ["admin", "clinical_advisor"], C: Library },
  { group: "ad.g.content", roles: ["admin"] },
  { id: "help", icon: "?", roles: ["admin"], C: Help },
  { group: "ad.g.business", roles: ["admin"] },
  { id: "plans", icon: "◈", roles: ["admin"], C: Plans },
  { id: "credits", icon: "±", roles: ["admin"], C: Credits },
  /* local logins only: on AWS accounts are made in Cognito */
  ...(DEV_LOGIN ? [{ id: "accounts", icon: "＋", roles: ["admin"], C: Accounts }] : []),
  { group: "ad.g.system", roles: ["admin"] },
  { id: "exports", icon: "⇩", roles: ["admin"], C: Exports },
  { id: "settings", icon: "⚙", roles: ["admin"], C: Settings },
  { id: "audit", icon: "☰", roles: ["admin"], C: Audit },
];

function Admin() {
  const { t, me } = useMedIntel();
  const router = useRouter();
  const allowed = SECTIONS.filter((s) => !s.roles || s.roles.includes(me.role));
  const pages = allowed.filter((s) => s.id);
  const current = pages.find((s) => s.id === router.query.s) || pages[0];
  const go = (id) => router.push({ pathname: "/assistant/admin", query: { s: id } }, undefined, { shallow: true });
  const Section = current.C;

  return (
    <div className="mi-admin">
      <aside className="mi-ad-nav" aria-label={t("ad.title")}>
        <div className="mi-ad-nav-head">
          <span className="eyebrow">{t(`role.${me.role}`)}</span>
          <b>{me.role === "admin" ? t("ad.title") : t("ad.titleAdvisor")}</b>
        </div>
        <nav>
          {allowed.map((s, i) =>
            s.group ? (
              <p key={`g${i}`} className="mi-ad-group">
                {t(s.group)}
              </p>
            ) : (
              <button key={s.id} type="button" className={s.id === current.id ? "act" : undefined} aria-current={s.id === current.id ? "page" : undefined} onClick={() => go(s.id)}>
                <span className="mi-ad-ico" aria-hidden="true">
                  {s.icon}
                </span>
                {t(`ad.s.${s.id}`)}
              </button>
            )
          )}
        </nav>
        <p className="mi-ad-privacy">🔒 {t("ad.privacy")}</p>
      </aside>
      <section className="mi-ad-body" key={current.id}>
        <Section go={go} />
      </section>
    </div>
  );
}

export default function AdminPage() {
  return (
    <AppShell titleKey="ad.title" area="staff">
      <Admin />
    </AppShell>
  );
}
