import Link from "next/link";
import { useRouter } from "next/router";
import { useEffect, useState } from "react";
import AppShell, { ErrorBox } from "@/components/medintel/AppShell";
import { ApiError, DEV_LOGIN, api } from "@/lib/medintel/api";
import { useMedIntel } from "@/lib/medintel/session";

/* Default local test user, created by the backend seed (app/seed.py, ENV=local only). Other logins are in roles.txt, never prefilled. */
const DEFAULT_LOGIN = { email: "tester1@example.com", password: "12345678" };

function LoginBody({ signup, admin }) {
  const prefill = process.env.NODE_ENV === "development" && !signup && !admin; /* never on the live site */
  const { t, login, status, me } = useMedIntel();
  const router = useRouter();
  const [email, setEmail] = useState(prefill ? DEFAULT_LOGIN.email : "");
  const [password, setPassword] = useState(prefill ? DEFAULT_LOGIN.password : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (status === "ready" && me) router.replace(me.role === "patient" ? "/assistant" : "/assistant/admin");
  }, [status, me, router]);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      /* the account decides the role; the effect above then opens the right area */
      const r = await api(signup ? "/v1/dev/signup" : "/v1/dev/login", { method: "POST", body: { email: email.trim(), password }, auth: false });
      if (admin && r.role !== "admin") throw new ApiError(403, t("adminLogin.notAdmin"));
      await login(r.token);
    } catch (err) {
      const key = { 401: "login.wrong", 409: "signup.taken" }[err.status];
      setError(key ? new ApiError(err.status, t(key)) : err);
      setBusy(false);
    }
  };

  return (
    <div className="mi-login">
      <div className="mi-login-copy">
        <span className="pill-live">{t("login.pill")}</span>
        <h1 className="mi-hero-title">
          {t("login.title")} <span className="heat">{t("login.heat")}</span>
        </h1>
        <p className="lede">{t("login.lede")}</p>
        <ul className="mi-feats">
          <li>{t("login.f1")}</li>
          <li>{t("login.f2")}</li>
          <li>{t("login.f3")}</li>
        </ul>
        <div className="stats">
          <div>
            <b>20</b>
            <span>{t("login.free")}</span>
          </div>
        </div>
      </div>

      <div className="formcard mi-login-card">
        <h2 className="mi-title">{t(cardTitle(signup, admin))}</h2>
        {DEV_LOGIN ? (
          <form onSubmit={submit}>
            <p className="sub">{t(signup ? "signup.sub" : admin ? "adminLogin.sub" : "login.sub")}</p>
            <label className="mi-field">
              <span>{t("login.email")}</span>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" dir="ltr" />
            </label>
            <label className="mi-field">
              <span>{t("login.password")}</span>
              <input
                type="password"
                required
                minLength={8}
                maxLength={128}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={signup ? "new-password" : "current-password"}
                placeholder={signup ? t("login.passwordHint") : undefined}
                dir="ltr"
              />
            </label>
            <ErrorBox error={error} />
            <button className="btn primary" type="submit" disabled={busy}>
              {busy ? t("loading") : t(signup ? "signup.go" : "login.go")} <span className="ar" aria-hidden="true">→</span>
            </button>
            {admin ? (
              <p className="sub">
                <Link href="/assistant/login">{t("adminLogin.toLogin")}</Link>
              </p>
            ) : (
              <p className="sub">
                {t(signup ? "signup.haveAccount" : "login.noAccount")}{" "}
                <Link href={signup ? "/assistant/login" : "/assistant/signup"}>{t(signup ? "login.card" : "login.toSignup")}</Link>
                {" · "}
                <Link href="/assistant/admin-login">{t("adminLogin.card")}</Link>
              </p>
            )}
          </form>
        ) : (
          <p className="sub">{t("login.cognito")}</p>
        )}
      </div>
    </div>
  );
}

const cardTitle = (signup, admin) => (signup ? "signup.card" : admin ? "adminLogin.card" : "login.card");

export default function Login({ signup = false, admin = false }) {
  return (
    <AppShell titleKey={cardTitle(signup, admin)} gated={false} minimal>
      <LoginBody signup={signup} admin={admin} />
    </AppShell>
  );
}
