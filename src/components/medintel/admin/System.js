import { useEffect, useMemo, useState } from "react";
import Markdown from "@/components/medintel/Markdown";
import { ApiError, api, newKey } from "@/lib/medintel/api";
import { fmtDate } from "@/lib/medintel/i18n";
import { useMedIntel } from "@/lib/medintel/session";
import { AddPanel, Empty, Feedback, Field, Head, Loadable, Pill, Segmented, useAction, useApi } from "./ui";

/* ---------------- overview ---------------- */

export function Overview({ go }) {
  const { t, me } = useMedIntel();
  const isAdmin = me.role === "admin";
  const phrases = useApi("/v1/admin/emergency-phrases");
  const labs = useApi("/v1/admin/lab-rules");
  const sources = useApi("/v1/admin/library/sources");
  const stale = useApi("/v1/admin/library/stale");
  const stats = useApi(isAdmin ? "/v1/admin/stats/answers?days=7" : null);

  const pending = [
    { key: "ad.pendingPhrases", n: phrases.data?.filter((p) => p.active && !p.approved).length, to: "phrases" },
    { key: "ad.pendingLabs", n: labs.data?.filter((r) => !r.approved).length, to: "labs" },
    { key: "ad.pendingSources", n: sources.data?.filter((s) => s.status === "active" && !s.approved).length, to: "library" },
    { key: "ad.staleSources", n: stale.data?.length, to: "library" },
  ];
  const rows = stats.data || [];
  const total = rows.reduce((a, r) => a + r.count, 0);
  const cost = rows.reduce((a, r) => a + r.cost_usd, 0);
  const p95 = rows.reduce((a, r) => Math.max(a, r.p95_first_token_ms || 0), 0);
  const removed = rows.reduce((a, r) => a + r.citations_removed, 0);

  return (
    <>
      <Head title={t("ad.s.overview")} sub={t("ad.privacy")} />
      {isAdmin && (
        <div className="mi-kpis">
          {[
            [t("ad.answers7"), total],
            [t("ad.cost7"), `$${cost.toFixed(4)}`],
            [t("ad.p95"), p95 ? `${Math.round(p95)} ms` : "—"],
            [t("ad.removed"), removed],
          ].map(([label, v]) => (
            <div key={label} className="mi-kpi">
              <span>{label}</span>
              <b>{stats.loading ? "…" : v}</b>
            </div>
          ))}
        </div>
      )}

      <section className="mi-card wide">
        <h3 className="mi-card-title">{t("ad.waiting")}</h3>
        <div className="mi-pending">
          {pending.map((p) => (
            <button key={p.key} type="button" className={`mi-pending-item${p.n ? " hot" : ""}`} onClick={() => go(p.to)}>
              <b>{p.n ?? "…"}</b>
              <span>{t(p.key)}</span>
              <em>{t("ad.review")} →</em>
            </button>
          ))}
        </div>
      </section>

      {isAdmin && (
        <section className="mi-card wide">
          <h3 className="mi-card-title">{t("ad.byModel")}</h3>
          <Loadable state={stats}>
            {(data) =>
              !data.length ? (
                <p className="mi-muted">{t("ad.noAnswers")}</p>
              ) : (
                <div className="mi-dtable-wrap">
                  <table className="mi-dtable">
                    <thead>
                      <tr>
                        <th>{t("ad.model")}</th>
                        <th>{t("ad.kind")}</th>
                        <th>{t("ad.status")}</th>
                        <th className="mi-num">{t("ad.count")}</th>
                        <th className="mi-num">{t("ad.cost")}</th>
                        <th className="mi-num">p95</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.map((r, i) => (
                        <tr key={i}>
                          <td>
                            <code className="mi-code">{r.model}</code>
                          </td>
                          <td>{r.kind}</td>
                          <td>
                            <Pill tone={r.status === "completed" ? "ok" : r.status === "withheld" ? "warn" : "muted"}>{r.status}</Pill>
                          </td>
                          <td className="mi-num">{r.count}</td>
                          <td className="mi-num">${r.cost_usd.toFixed(4)}</td>
                          <td className="mi-num">{r.p95_first_token_ms ? `${Math.round(r.p95_first_token_ms)} ms` : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            }
          </Loadable>
        </section>
      )}
    </>
  );
}

/* ---------------- settings (FR-ADM-003, NFR-015) ---------------- */

const GROUPS = ["credits", "ai", "rag", "chat", "ocr", "features", "consent", "billing", "text"];

function kindOf(key, value) {
  if (key === "features") return "features";
  if (value && typeof value === "object" && !Array.isArray(value) && key.startsWith("text.")) return "text";
  if (typeof value === "number") return "number";
  if (value === null || typeof value === "string") return "string";
  return "json";
}

function SettingRow({ k, value, onSaved }) {
  const { t, lang } = useMedIntel();
  const kind = kindOf(k, value);
  const [draft, setDraft] = useState(() => (kind === "json" ? JSON.stringify(value, null, 2) : kind === "number" ? String(value) : kind === "string" ? value ?? "" : value));
  const [note, setNote] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const history = useApi(showHistory ? `/v1/admin/settings/${k}/history` : null);
  const act = useAction();

  const parsed = () => {
    if (kind === "number") return Number(draft);
    if (kind === "string") return draft.trim() === "" ? null : draft;
    if (kind === "json") return JSON.parse(draft);
    return draft;
  };
  let dirty = false;
  let bad = false;
  try {
    dirty = JSON.stringify(parsed()) !== JSON.stringify(value);
  } catch {
    bad = true;
  }

  const save = async () => {
    const r = await act.run("save", () => api(`/v1/admin/settings/${k}`, { method: "PUT", body: { value: parsed(), note: note || null } }), t("ad.saved"));
    if (r) {
      setNote("");
      onSaved(k, r.value);
      if (showHistory) history.reload();
    }
  };

  return (
    <div className={`mi-setting${dirty ? " dirty" : ""}`}>
      <div className="mi-setting-key">
        <code>{k}</code>
        <button type="button" className="mi-link" onClick={() => setShowHistory((s) => !s)}>
          {t("ad.set.history")}
        </button>
      </div>
      <div className="mi-setting-val">
        {kind === "number" && <input type="number" step="any" value={draft} onChange={(e) => setDraft(e.target.value)} dir="ltr" />}
        {kind === "string" && <input value={draft} placeholder={t("ad.set.envDefault")} onChange={(e) => setDraft(e.target.value)} dir="ltr" />}
        {kind === "json" && <textarea rows={Math.min(8, draft.split("\n").length)} value={draft} onChange={(e) => setDraft(e.target.value)} dir="ltr" className="mono" />}
        {kind === "text" && (
          <div className="mi-text-pair">
            {["en", "ar"].map((l) => (
              <textarea key={l} rows={3} value={draft[l] || ""} dir={l === "ar" ? "rtl" : "ltr"} onChange={(e) => setDraft({ ...draft, [l]: e.target.value })} aria-label={`${k} ${l}`} />
            ))}
          </div>
        )}
        {kind === "features" && (
          <div className="mi-feature-list">
            {Object.keys(draft).map((f) => (
              <label key={f} className="mi-switch">
                <input type="checkbox" checked={!!draft[f]} onChange={(e) => setDraft({ ...draft, [f]: e.target.checked })} />
                <span className="mi-switch-ui" aria-hidden="true" />
                <code>{f}</code>
              </label>
            ))}
            <p className="mi-warn">{t("ad.set.featureWarn")}</p>
          </div>
        )}
        {bad && <p className="mi-warn">{t("ad.set.badJson")}</p>}
        {dirty && !bad && (
          <div className="mi-setting-save">
            <input placeholder={t("ad.set.note")} value={note} onChange={(e) => setNote(e.target.value)} />
            <button type="button" className="mi-btn-sm ok" onClick={save} disabled={act.busy === "save"}>
              {t("ad.save")}
            </button>
          </div>
        )}
        <Feedback action={act} />
        {showHistory && (
          <Loadable state={history}>
            {(rows) =>
              !rows.length ? (
                <Empty />
              ) : (
                <ol className="mi-history">
                  {rows.map((h) => (
                    <li key={h.version}>
                      <Pill tone="muted">{t("ad.set.version", { n: h.version })}</Pill>
                      <code className="mi-code">{JSON.stringify(h.value).slice(0, 120)}</code>
                      <span className="mi-muted mi-small">
                        {fmtDate(h.at, lang)}
                        {h.note ? ` · ${h.note}` : ""}
                      </span>
                    </li>
                  ))}
                </ol>
              )
            }
          </Loadable>
        )}
      </div>
    </div>
  );
}

export function Settings() {
  const { t } = useMedIntel();
  const state = useApi("/v1/admin/settings");
  const [group, setGroup] = useState("credits");
  const [values, setValues] = useState(null);
  useEffect(() => {
    if (state.data) queueMicrotask(() => setValues(state.data));
  }, [state.data]);
  const onSaved = (k, v) => setValues((s) => ({ ...s, [k]: v }));

  return (
    <>
      <Head title={t("ad.s.settings")} sub={t("ad.set.sub")} />
      <Segmented value={group} onChange={setGroup} options={GROUPS.map((g) => ({ value: g, label: t(`ad.set.g.${g}`) }))} />
      <Loadable state={state}>
        {() =>
          values && (
            <div className="mi-settings">
              {Object.keys(values)
                .filter((k) => k === group || k.startsWith(`${group}.`))
                .map((k) => (
                  <SettingRow key={k} k={k} value={values[k]} onSaved={onSaved} />
                ))}
            </div>
          )
        }
      </Loadable>
    </>
  );
}

/* ---------------- plans (FR-CRED-008) ---------------- */

function PlanRow({ p, onSaved }) {
  const { t } = useMedIntel();
  const [d, setD] = useState({ ...p, price: (p.price_halalas / 100).toFixed(2) });
  const act = useAction();
  const set = (k) => (e) => setD({ ...d, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const body = {
    code: p.code,
    name_en: d.name_en,
    name_ar: d.name_ar,
    price_halalas: Math.round(Number(d.price) * 100),
    credits_per_period: Number(d.credits_per_period),
    period_months: Number(d.period_months),
    sort: p.sort,
    active: d.active,
  };
  const dirty = ["name_en", "name_ar", "price_halalas", "credits_per_period", "period_months", "active"].some((k) => body[k] !== p[k]);
  const save = async () => {
    const r = await act.run("save", () => api(`/v1/admin/plans/${p.code}`, { method: "PUT", body }), t("ad.saved"));
    if (r) onSaved();
  };
  return (
    <article className={`mi-plan-edit${dirty ? " dirty" : ""}${d.active ? "" : " off"}`}>
      <header>
        <code className="mi-code">{p.code}</code>
        <label className="mi-switch">
          <input type="checkbox" checked={d.active} onChange={set("active")} />
          <span className="mi-switch-ui" aria-hidden="true" />
          <span className="mi-small">{t("ad.pl.active")}</span>
        </label>
      </header>
      <div className="mi-form-grid tight">
        <Field label={t("ad.pl.nameEn")}>
          <input value={d.name_en} onChange={set("name_en")} dir="ltr" />
        </Field>
        <Field label={t("ad.pl.nameAr")}>
          <input value={d.name_ar} onChange={set("name_ar")} dir="rtl" />
        </Field>
        <Field label={t("ad.pl.price")}>
          <input type="number" min="0" step="0.01" value={d.price} onChange={set("price")} dir="ltr" />
        </Field>
        <Field label={t("ad.pl.credits")}>
          <input type="number" min="0" step="1" value={d.credits_per_period} onChange={set("credits_per_period")} dir="ltr" />
        </Field>
        <Field label={t("ad.pl.months")}>
          <input type="number" min="1" max="12" value={d.period_months} onChange={set("period_months")} dir="ltr" />
        </Field>
      </div>
      <Feedback action={act} />
      <button type="button" className="btn primary mi-block" disabled={!dirty || act.busy === "save"} onClick={save}>
        {t("ad.save")}
      </button>
    </article>
  );
}

export function Plans() {
  const { t } = useMedIntel();
  const state = useApi("/v1/admin/plans");
  return (
    <>
      <Head title={t("ad.s.plans")} sub={t("ad.pl.sub")} />
      <Loadable state={state}>
        {(rows) => (
          <div className="mi-plan-edits">
            {rows.map((p) => (
              <PlanRow key={`${p.code}:${p.price_halalas}:${p.credits_per_period}:${p.active}:${p.name_en}:${p.name_ar}:${p.period_months}`} p={p} onSaved={state.reload} />
            ))}
          </div>
        )}
      </Loadable>
    </>
  );
}

/* ---------------- credit corrections (FR-CRED-012) ---------------- */

export function Credits() {
  const { t, lang } = useMedIntel();
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const id = setTimeout(() => setDebounced(q.trim()), 300);
    return () => clearTimeout(id);
  }, [q]);
  const users = useApi(`/v1/admin/users?q=${encodeURIComponent(debounced)}`);
  const [pick, setPick] = useState(null);
  const [delta, setDelta] = useState("");
  const [reason, setReason] = useState("");
  const [reqId, setReqId] = useState(newKey);
  const act = useAction();

  const apply = async (e) => {
    e.preventDefault();
    if (!pick) return act.setError({ status: 422, detail: t("ad.cr.pick") });
    const r = await act.run(
      "apply",
      () => api("/v1/admin/credits/adjust", { method: "POST", body: { user_id: pick.id, delta: Number(delta), reason, request_id: reqId } }),
      (res) => (res.applied ? t("ad.cr.done", { n: res.balance }) : t("ad.cr.dup", { n: res.balance }))
    );
    if (r) {
      setPick({ ...pick, balance: r.balance });
      setDelta("");
      setReason("");
      setReqId(newKey());
      users.reload();
    }
  };

  return (
    <>
      <Head title={t("ad.s.credits")} sub={t("ad.cr.sub")} />
      <div className="mi-credits-admin">
        <section className="mi-card">
          <Field label={t("ad.cr.find")}>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="name@example.com" dir="ltr" />
          </Field>
          <Loadable state={users}>
            {(rows) =>
              !rows.length ? (
                <Empty />
              ) : (
                <ul className="mi-userlist">
                  {rows.map((u) => (
                    <li key={u.id}>
                      <button type="button" className={pick?.id === u.id ? "act" : undefined} onClick={() => setPick(u)}>
                        <span dir="ltr">{u.email || "—"}</span>
                        <small>
                          {t(`role.${u.role}`)} · {fmtDate(u.created_at, lang)}
                        </small>
                        <b>{u.balance}</b>
                      </button>
                    </li>
                  ))}
                </ul>
              )
            }
          </Loadable>
        </section>
        <section className="mi-card">
          {pick ? (
            <form onSubmit={apply} className="mi-adjust">
              <p className="mi-adjust-who" dir="ltr">
                {pick.email}
              </p>
              <p className="mi-adjust-bal">
                <span className="eyebrow">{t("ad.cr.balance")}</span>
                <b>{pick.balance}</b>
              </p>
              <Field label={t("ad.cr.delta")}>
                <input type="number" step="1" required value={delta} onChange={(e) => setDelta(e.target.value)} placeholder="+10 / -5" dir="ltr" />
              </Field>
              <Field label={t("ad.cr.reason")}>
                <input required minLength={5} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
              </Field>
              <button className="btn primary mi-block" type="submit" disabled={act.busy === "apply" || !delta || Number(delta) === 0}>
                {t("ad.cr.apply")}
              </button>
            </form>
          ) : (
            <p className="mi-muted">{t("ad.cr.pick")}</p>
          )}
          <Feedback action={act} />
        </section>
      </div>
    </>
  );
}

/* ---------------- app help articles (FR-CHAT-012) ---------------- */

/* CSV downloads. Numbers only: the backend never exports chat text or health data. */
export function Exports() {
  const { t } = useMedIntel();
  const [days, setDays] = useState(30);
  const act = useAction();

  const download = (what) =>
    act.run(
      what,
      async () => {
        const text = await api(`/v1/admin/export/${what}?days=${days}`);
        /* the first character tells Excel that the file is UTF-8 */
        const url = URL.createObjectURL(new Blob(["\ufeff", text], { type: "text/csv;charset=utf-8" }));
        const a = document.createElement("a");
        a.href = url;
        a.download = `medintel-${what}-${days}-days-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
      t("ad.ex.done")
    );

  return (
    <>
      <Head title={t("ad.s.exports")} sub={t("ad.ex.sub")} />
      <div className="mi-ad-filters">
        <Segmented value={days} onChange={setDays} options={[7, 30, 90, 365].map((n) => ({ value: n, label: t("ad.ex.days", { n }) }))} />
      </div>
      <Feedback action={act} />
      {["performance", "usage"].map((what) => (
        <section key={what} className="mi-card wide">
          <h3 className="mi-card-title">{t(`ad.ex.${what}`)}</h3>
          <p className="mi-muted">{t(`ad.ex.${what}Sub`)}</p>
          <button type="button" className="btn primary" onClick={() => download(what)} disabled={!!act.busy}>
            {t("ad.ex.go")}
          </button>
        </section>
      ))}
    </>
  );
}

export function Accounts() {
  const { t } = useMedIntel();
  const empty = { role: "clinical_advisor", email: "", password: "" };
  const [form, setForm] = useState(empty);
  const act = useAction();
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const create = async (e) => {
    e.preventDefault();
    const r = await act.run(
      "create",
      () =>
        api("/v1/dev/accounts", { method: "POST", body: { ...form, email: form.email.trim() } }).catch((err) => {
          throw err.status === 409 ? new ApiError(409, t("ad.ac.taken")) : err;
        }),
      (res) => t(res.role === "patient" ? "ad.ac.doneCredits" : "ad.ac.done", { email: res.email, n: res.credits })
    );
    if (r) setForm({ ...empty, role: form.role });
  };

  return (
    <>
      <Head title={t("ad.s.accounts")} sub={t("ad.ac.sub")} />
      <section className="mi-card">
        <form className="mi-form-grid" onSubmit={create}>
          <Field label={t("ad.ac.role")}>
            <select value={form.role} onChange={set("role")}>
              <option value="clinical_advisor">{t("role.clinical_advisor")}</option>
              <option value="patient">{t("role.patient")}</option>
            </select>
          </Field>
          <Field label={t("login.email")}>
            <input type="email" required maxLength={200} value={form.email} onChange={set("email")} autoComplete="off" dir="ltr" />
          </Field>
          <Field label={t("login.password")}>
            <input type="password" required minLength={8} maxLength={128} value={form.password} onChange={set("password")} autoComplete="new-password" placeholder={t("login.passwordHint")} dir="ltr" />
          </Field>
          <button className="btn primary" type="submit" disabled={act.busy === "create"}>
            {t("ad.s.accounts")}
          </button>
        </form>
      </section>
      <Feedback action={act} />
    </>
  );
}

export function Help() {
  const { t } = useMedIntel();
  const state = useApi("/v1/admin/help-articles");
  const act = useAction();
  const [open, setOpen] = useState(false);
  const [lang, setLang] = useState("all");
  const [form, setForm] = useState({ language: "en", title: "", keywords: "", body_md: "" });
  const [expanded, setExpanded] = useState(null);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const add = async (e) => {
    e.preventDefault();
    const body = { ...form, keywords: form.keywords.split(",").map((s) => s.trim()).filter(Boolean) };
    const r = await act.run("add", () => api("/v1/admin/help-articles", { method: "POST", body }), t("ad.saved"));
    if (r) {
      setForm({ language: form.language, title: "", keywords: "", body_md: "" });
      setOpen(false);
      state.reload();
    }
  };

  return (
    <>
      <Head title={t("ad.s.help")} sub={t("ad.help.sub")} />
      <AddPanel title={t("ad.help.new")} open={open} setOpen={setOpen}>
        <form className="mi-form-grid" onSubmit={add}>
          <Field label={t("ad.lang")}>
            <select value={form.language} onChange={set("language")}>
              <option value="en">{t("ad.en")}</option>
              <option value="ar">{t("ad.ar")}</option>
            </select>
          </Field>
          <Field label={t("ad.lib.titleF")} wide>
            <input required value={form.title} onChange={set("title")} dir="auto" />
          </Field>
          <Field label={t("ad.help.keywords")} wide>
            <input required value={form.keywords} onChange={set("keywords")} dir="auto" placeholder="upload, report, file" />
          </Field>
          <Field label={t("ad.help.body")} wide>
            <textarea required rows={6} value={form.body_md} onChange={set("body_md")} dir="auto" />
          </Field>
          {form.body_md && (
            <div className="mi-preview wide">
              <span className="eyebrow">{t("ad.help.preview")}</span>
              <Markdown text={form.body_md} />
            </div>
          )}
          <button className="btn primary" type="submit" disabled={act.busy === "add"}>
            {t("ad.add")}
          </button>
        </form>
      </AddPanel>
      <Feedback action={act} />
      <Loadable state={state}>
        {(rows) => {
          const shown = rows.filter((a) => lang === "all" || a.language === lang);
          return (
            <>
              <div className="mi-ad-filters">
                <Segmented
                  value={lang}
                  onChange={setLang}
                  options={[
                    { value: "all", label: t("ad.all"), count: rows.length },
                    { value: "en", label: "EN", count: rows.filter((a) => a.language === "en").length },
                    { value: "ar", label: "AR", count: rows.filter((a) => a.language === "ar").length },
                  ]}
                />
              </div>
              {!shown.length ? (
                <Empty />
              ) : (
                <div className="mi-help-list">
                  {shown.map((a) => (
                    <article key={a.id} className="mi-help-item">
                      <button type="button" onClick={() => setExpanded(expanded === a.id ? null : a.id)} aria-expanded={expanded === a.id}>
                        <Pill tone="muted">{a.language.toUpperCase()}</Pill>
                        <b dir="auto">{a.title}</b>
                        <span className="mi-tags">
                          {a.keywords.map((k) => (
                            <span key={k} dir="auto">
                              {k}
                            </span>
                          ))}
                        </span>
                      </button>
                      {expanded === a.id && (
                        <div className="mi-help-body">
                          <Markdown text={a.body_md} />
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </>
          );
        }}
      </Loadable>
    </>
  );
}

/* ---------------- audit log (NFR-009) ---------------- */

const ACTIONS = ["", "user.created", "record.view", "consent.changed", "document.uploaded", "document.deleted", "conversation.deleted", "account.deleted",
  "setting.changed", "credits.adjusted", "plan.saved", "payment.paid", "subscription.cancel",
  "emergency_phrase.added", "emergency_phrase.approved", "emergency_phrase.deactivated", "lab_rule.added", "lab_rule.approved",
  "library.source_added", "library.source_approved", "library.source_retired", "help_article.added", "admin.user_search"];

export function Audit() {
  const { t, lang } = useMedIntel();
  const [action, setAction] = useState("");
  const [limit, setLimit] = useState(50);
  const state = useApi(`/v1/admin/audit?limit=${limit}${action ? `&action=${encodeURIComponent(action)}` : ""}`);
  const time = useMemo(() => new Intl.DateTimeFormat(lang === "ar" ? "ar-SA-u-nu-latn" : "en-GB", { dateStyle: "short", timeStyle: "medium" }), [lang]);

  return (
    <>
      <Head title={t("ad.s.audit")} sub={t("ad.au.sub")}>
        <select value={action} onChange={(e) => setAction(e.target.value)} aria-label={t("ad.au.filter")}>
          {ACTIONS.map((a) => (
            <option key={a} value={a}>
              {a || t("ad.all")}
            </option>
          ))}
        </select>
      </Head>
      <Loadable state={state}>
        {(rows) =>
          !rows.length ? (
            <Empty />
          ) : (
            <>
              <div className="mi-dtable-wrap">
                <table className="mi-dtable">
                  <thead>
                    <tr>
                      <th>{t("ad.au.when")}</th>
                      <th>{t("ad.au.who")}</th>
                      <th>{t("ad.au.what")}</th>
                      <th>{t("ad.au.target")}</th>
                      <th>{t("ad.au.details")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((a, i) => (
                      <tr key={i}>
                        <td className="nowrap mi-small" dir="ltr">
                          {time.format(new Date(a.at))}
                        </td>
                        <td>
                          {a.actor_email ? (
                            <>
                              <span dir="ltr">{a.actor_email}</span>
                              <small className="mi-muted"> · {t(`role.${a.actor_role}`)}</small>
                            </>
                          ) : (
                            <span className="mi-muted">{t("ad.au.system")}</span>
                          )}
                        </td>
                        <td>
                          <code className="mi-action">{a.action}</code>
                        </td>
                        <td className="mi-small mi-muted" dir="ltr">
                          {a.target_type ? `${a.target_type} · ${String(a.target_id || "").slice(0, 8)}` : "—"}
                        </td>
                        <td className="mi-small" dir="ltr">
                          {a.meta && Object.keys(a.meta).length ? <code className="mi-code">{JSON.stringify(a.meta).slice(0, 80)}</code> : <span className="mi-muted">—</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {rows.length >= limit && limit < 500 && (
                <button type="button" className="btn light mi-more" onClick={() => setLimit((l) => Math.min(500, l + 100))}>
                  {t("ad.more")}
                </button>
              )}
            </>
          )
        }
      </Loadable>
    </>
  );
}

