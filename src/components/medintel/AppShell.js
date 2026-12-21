import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { useEffect, useState } from "react";
import { NoticeBell } from "@/components/medintel/Notices";
import { api, errorText } from "@/lib/medintel/api";
import { CONSENT_KINDS, MedIntelProvider, missingConsents, useMedIntel } from "@/lib/medintel/session";

export function Spinner({ label }) {
  return (
    <div className="mi-state" role="status">
      <span className="mi-spin" aria-hidden="true" />
      {label && <span>{label}</span>}
    </div>
  );
}

export function ErrorBox({ error, onRetry }) {
  const { t } = useMedIntel();
  if (!error) return null;
  return (
    <div className="mi-alert err" role="alert">
      <span>{errorText(error, t)}</span>
      {onRetry && (
        <button type="button" className="mi-link" onClick={onRetry}>
          {t("retry")}
        </button>
      )}
    </div>
  );
}

export function CreditsPill() {
  const { me, t } = useMedIntel();
  const c = me?.credits;
  if (!c) return null;
  const state = c.balance <= 0 ? "out" : c.low ? "low" : "ok";
  return (
    <Link
      href="/assistant/plans"
      className={`mi-credits ${state}`}
      title={state === "ok" ? undefined : t(state === "out" ? "credits.out" : "credits.low")}
    >
      <span className="mi-dot" aria-hidden="true" />
      <b>{c.balance}</b> {t("credits.left")}
    </Link>
  );
}

function LangToggle() {
  const { lang, setLang, t } = useMedIntel();
  return (
    <button type="button" className="mi-lang" onClick={() => setLang(lang === "ar" ? "en" : "ar")} lang={lang === "ar" ? "en" : "ar"}>
      {t("lang.switch")}
    </button>
  );
}

const TABS = [
  { href: "/assistant", key: "nav.chat" },
  { href: "/assistant/records", key: "nav.records" },
  { href: "/assistant/profile", key: "nav.profile" },
  { href: "/assistant/plans", key: "nav.plans" },
];

function TopBar({ minimal }) {
  const { t, logout, me } = useMedIntel();
  const router = useRouter();
  const staff = me && me.role !== "patient";
  return (
    <header className="mi-top">
      <Link href={me ? (staff ? "/assistant/admin" : "/assistant") : "/"} className="mi-brand" aria-label="MedIntel">
        <img src="/img/logo-ar-header.webp" alt="SEDAAPI" width="337" height="240" />
        <span className="mi-brand-txt">
          <b>{t("app.name")}</b>
          <small>{t("app.tag")}</small>
        </span>
      </Link>
      {!minimal && me?.role === "patient" && (
        <nav className="mi-tabs" aria-label="MedIntel">
          {TABS.map((tab) => (
            <Link key={tab.href} href={tab.href} className={router.pathname === tab.href ? "act" : undefined} aria-current={router.pathname === tab.href ? "page" : undefined}>
              {t(tab.key)}
            </Link>
          ))}
        </nav>
      )}
      {!minimal && staff && (
        <span className="mi-role-chip">
          <span className="mi-dot" aria-hidden="true" />
          {t(`role.${me.role}`)} · <span dir="ltr">{me.email}</span>
        </span>
      )}
      <div className="mi-top-end">
        {!minimal && me?.role === "patient" && <CreditsPill />}
        {!minimal && me?.role === "patient" && <NoticeBell />}
        <LangToggle />
        {!minimal && me?.role === "patient" && (
          <Link href="/assistant/account" className={`mi-ghost${router.pathname === "/assistant/account" ? " act" : ""}`}>
            {t("nav.account")}
          </Link>
        )}
        {me && (
          <button type="button" className="mi-ghost" onClick={logout}>
            {t("nav.logout")}
          </button>
        )}
      </div>
    </header>
  );
}

function Consent() {
  const { me, t, refresh } = useMedIntel();
  const [ticks, setTicks] = useState(() => Object.fromEntries(CONSENT_KINDS.map((k) => [k, !!me.consents[k]?.granted])));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const all = CONSENT_KINDS.every((k) => ticks[k]);

  const submit = async (e) => {
    e.preventDefault();
    if (!all) return setError({ status: 422, detail: t("consent.need") });
    setBusy(true);
    setError(null);
    try {
      for (const kind of missingConsents(me)) {
        await api("/v1/me/consents", { method: "POST", body: { kind, version: me.consents[kind].required_version, granted: true } });
      }
      await refresh();
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  };

  return (
    <div className="mi-center">
      <form className="formcard mi-consent" onSubmit={submit}>
        <h1 className="mi-title">{t("consent.title")}</h1>
        <p className="sub">{t("consent.sub")}</p>
        {CONSENT_KINDS.map((k) => (
          <label key={k} className="mi-check">
            <input type="checkbox" checked={ticks[k]} onChange={(e) => setTicks((s) => ({ ...s, [k]: e.target.checked }))} />
            <span>{t(`consent.${k}`)}</span>
          </label>
        ))}
        <ErrorBox error={error} />
        <button className="btn primary" type="submit" disabled={busy}>
          {busy ? t("loading") : t("consent.go")} <span className="ar" aria-hidden="true">→</span>
        </button>
      </form>
    </div>
  );
}

/* Gate: not signed in -> login page. Patients and staff each have their own area: staff (admin, clinical
   advisor) are sent to /assistant/admin and never see patient screens; patients never see the admin screen.
   Patients must also give consent first. */
function Gate({ children, area, consent }) {
  const { status, me, error, refresh, t } = useMedIntel();
  const router = useRouter();
  const staff = me && me.role !== "patient";
  const wrongArea = status === "ready" && me && (area === "staff" ? !staff : staff);
  useEffect(() => {
    if (status === "anon") router.replace("/assistant/login");
    else if (wrongArea) router.replace(area === "staff" ? "/assistant" : "/assistant/admin");
  }, [status, router, wrongArea, area]);

  if (status === "loading" || status === "anon") return <Spinner label={t("loading")} />;
  if (status === "error")
    return (
      <div className="mi-center">
        <ErrorBox error={error} onRetry={refresh} />
      </div>
    );
  if (wrongArea) return <Spinner label={t("loading")} />;
  if (area !== "staff" && consent && missingConsents(me).length) return <Consent />;
  return children;
}

function Frame({ titleKey, children, gated = true, minimal = false, full = false, area = "patient", consent = true }) {
  const { t } = useMedIntel();
  const title = titleKey ? t(titleKey) : "";
  return (
    <>
      <Head>
        <title>{`${title ? `${title} · ` : ""}${t("app.name")} · SEDAAPI`}</title>
        <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
        <meta name="robots" content="noindex" />
      </Head>
      <div className={`mi-app${full ? " full" : ""}`}>
        <span className="orb a" aria-hidden="true" />
        <span className="orb b" aria-hidden="true" />
        <span className="gridbg" aria-hidden="true" />
        <TopBar minimal={minimal} />
        <main className="mi-main">{gated ? <Gate area={area} consent={consent}>{children}</Gate> : children}</main>
      </div>
    </>
  );
}

/* Every MedIntel page renders inside this: provider + frame. `children` may be a function of the session. */
export default function AppShell(props) {
  return (
    <MedIntelProvider>
      <Frame {...props} />
    </MedIntelProvider>
  );
}
