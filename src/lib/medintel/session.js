import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/router";
import { api, getToken, setAuthProblemHandler, setToken } from "./api";
import { translator } from "./i18n";

const LANG_KEY = "medintel.lang";
const Ctx = createContext(null);

function storedLang() {
  try {
    return localStorage.getItem(LANG_KEY);
  } catch {
    return null;
  }
}

/* Holds the signed-in user (GET /v1/me), the UI language and the credit balance for all MedIntel pages. */
export function MedIntelProvider({ children }) {
  const router = useRouter();
  const [me, setMe] = useState(null);
  const [status, setStatus] = useState("loading"); // loading | anon | ready | error
  const [error, setError] = useState(null);
  const [lang, setLangState] = useState("en");

  const refresh = useCallback(async () => {
    if (!getToken()) {
      setMe(null);
      setStatus("anon");
      return null;
    }
    try {
      const m = await api("/v1/me");
      setMe(m);
      setStatus("ready");
      setError(null);
      if (!storedLang() && m.locale) setLangState(m.locale);
      return m;
    } catch (e) {
      if (e.status === 401) {
        setToken(null);
        setMe(null);
        setStatus("anon");
      } else {
        setError(e);
        setStatus("error");
      }
      return null;
    }
  }, []);

  useEffect(() => {
    /* read after hydration (server render is always English) */
    queueMicrotask(() => {
      const l = storedLang();
      if (l === "ar" || l === "en") setLangState(l);
      refresh();
    });
  }, [refresh]);

  /* A 401 anywhere logs out; a 428 (consent needed) reloads /v1/me so the consent screen shows. */
  useEffect(() => {
    setAuthProblemHandler((err) => {
      if (err.status === 401) {
        setToken(null);
        setMe(null);
        setStatus("anon");
        if (!/(login|signup)$/.test(router.pathname)) router.replace("/assistant/login");
      } else refresh();
    });
  }, [router, refresh]);

  /* Arabic reads right to left (SRS 3.8) */
  useEffect(() => {
    const html = document.documentElement;
    const prev = { lang: html.lang, dir: html.dir };
    html.lang = lang;
    html.dir = lang === "ar" ? "rtl" : "ltr";
    return () => {
      html.lang = prev.lang || "en";
      html.dir = prev.dir || "ltr";
    };
  }, [lang]);

  const setLang = useCallback(
    (l) => {
      setLangState(l);
      try {
        localStorage.setItem(LANG_KEY, l);
      } catch {}
      if (getToken()) api("/v1/me", { method: "PATCH", body: { locale: l } }).catch(() => {});
    },
    []
  );

  /* Keeps the language the sign-in page was shown in, so the screen doesn't switch language after login. */
  const login = useCallback(
    async (token) => {
      setToken(token);
      setStatus("loading");
      try {
        localStorage.setItem(LANG_KEY, lang);
      } catch {}
      const m = await refresh();
      if (m && m.locale !== lang) api("/v1/me", { method: "PATCH", body: { locale: lang } }).catch(() => {});
      return m;
    },
    [refresh, lang]
  );

  const logout = useCallback(() => {
    setToken(null);
    setMe(null);
    setStatus("anon");
    router.replace("/assistant/login");
  }, [router]);

  const setCredits = useCallback((credits) => {
    if (credits) setMe((m) => (m ? { ...m, credits: { ...m.credits, ...credits } } : m));
  }, []);

  const value = useMemo(
    () => ({ me, status, error, lang, t: translator(lang), setLang, refresh, login, logout, setCredits }),
    [me, status, error, lang, setLang, refresh, login, logout, setCredits]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useMedIntel() {
  return useContext(Ctx);
}

export const CONSENT_KINDS = ["privacy_notice", "data_processing", "ai_features"];

export function missingConsents(me) {
  if (!me?.consents) return [];
  return CONSENT_KINDS.filter((k) => !me.consents[k]?.granted);
}
