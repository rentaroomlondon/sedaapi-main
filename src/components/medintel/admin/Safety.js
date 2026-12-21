import { useMemo, useState } from "react";
import { api } from "@/lib/medintel/api";
import { fmtDate } from "@/lib/medintel/i18n";
import { useMedIntel } from "@/lib/medintel/session";
import { AddPanel, Empty, Feedback, Field, Head, Loadable, Pill, Segmented, useAction, useApi } from "./ui";

/* Approve / turn-off buttons: approving is the clinical advisor's job only (SRS 1.4); admins see why. */
function ApproveButton({ canApprove, busy, onClick }) {
  const { t } = useMedIntel();
  if (!canApprove) return <span className="mi-muted mi-small" title={t("ad.advisorOnly")}>{t("ad.waiting")}</span>;
  return (
    <button type="button" className="mi-btn-sm ok" onClick={onClick} disabled={busy}>
      ✓ {t("ad.approve")}
    </button>
  );
}

/* ---------------- emergency phrases (FR-CHAT-006) ---------------- */

export function Phrases() {
  const { t, me } = useMedIntel();
  const isAdvisor = me.role === "clinical_advisor";
  const state = useApi("/v1/admin/emergency-phrases");
  const act = useAction();
  const [lang, setLang] = useState("all");
  const [status, setStatus] = useState("draft");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ language: "ar", phrase: "", is_regex: false });

  const statusOf = (p) => (!p.active ? "inactive" : p.approved ? "approved" : "draft");

  const add = async (e) => {
    e.preventDefault();
    const r = await act.run("add", () => api("/v1/admin/emergency-phrases", { method: "POST", body: form }), t("ad.saved"));
    if (r) {
      setForm((f) => ({ ...f, phrase: "" }));
      state.reload();
    }
  };
  const approve = (p) => act.run(p.id, () => api(`/v1/admin/emergency-phrases/${p.id}/approve`, { method: "POST" }), t("ad.saved")).then(state.reload);
  const deactivate = (p) => {
    if (window.confirm(t("ad.ph.deactQ"))) act.run(p.id, () => api(`/v1/admin/emergency-phrases/${p.id}/deactivate`, { method: "POST" }), t("ad.saved")).then(state.reload);
  };

  return (
    <>
      <Head title={t("ad.s.phrases")} sub={t("ad.ph.sub")} />
      <AddPanel title={t("ad.ph.new")} open={open} setOpen={setOpen}>
        <form className="mi-form-grid" onSubmit={add}>
          <Field label={t("ad.lang")}>
            <select value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}>
              <option value="ar">{t("ad.ar")}</option>
              <option value="en">{t("ad.en")}</option>
            </select>
          </Field>
          <Field label={t("ad.ph.phrase")} wide>
            <input required minLength={2} maxLength={300} value={form.phrase} dir="auto" onChange={(e) => setForm({ ...form, phrase: e.target.value })} />
          </Field>
          <label className="mi-check slim">
            <input type="checkbox" checked={form.is_regex} onChange={(e) => setForm({ ...form, is_regex: e.target.checked })} />
            <span>{t("ad.ph.regex")}</span>
          </label>
          <button className="btn primary" type="submit" disabled={act.busy === "add"}>
            {t("ad.add")}
          </button>
        </form>
      </AddPanel>
      <Feedback action={act} />
      <Loadable state={state}>
        {(rows) => {
          const inLang = rows.filter((p) => lang === "all" || p.language === lang);
          const count = (s) => inLang.filter((p) => statusOf(p) === s).length;
          const shown = inLang.filter((p) => status === "all" || statusOf(p) === status);
          return (
            <>
              <div className="mi-ad-filters">
                <Segmented
                  value={status}
                  onChange={setStatus}
                  options={[
                    { value: "draft", label: t("ad.draft"), count: count("draft") },
                    { value: "approved", label: t("ad.approved"), count: count("approved") },
                    { value: "inactive", label: t("ad.inactive"), count: count("inactive") },
                    { value: "all", label: t("ad.all"), count: inLang.length },
                  ]}
                />
                <Segmented
                  value={lang}
                  onChange={setLang}
                  options={[
                    { value: "all", label: t("ad.all") },
                    { value: "ar", label: "AR" },
                    { value: "en", label: "EN" },
                  ]}
                />
              </div>
              {!shown.length ? (
                <Empty />
              ) : (
                <ul className="mi-phrases">
                  {shown.map((p) => (
                    <li key={p.id} className={statusOf(p)}>
                      <Pill tone="muted">{p.language.toUpperCase()}</Pill>
                      <span className="mi-phrase" dir="auto">
                        {p.is_regex ? <code>{p.phrase}</code> : p.phrase}
                      </span>
                      <Pill tone={statusOf(p) === "approved" ? "ok" : statusOf(p) === "draft" ? "warn" : "muted"}>{t(`ad.${statusOf(p)}`)}</Pill>
                      <span className="mi-row-acts">
                        {p.active && !p.approved && <ApproveButton canApprove={isAdvisor} busy={act.busy === p.id} onClick={() => approve(p)} />}
                        {p.active && isAdvisor && (
                          <button type="button" className="mi-btn-sm danger" onClick={() => deactivate(p)} disabled={act.busy === p.id}>
                            {t("ad.deactivate")}
                          </button>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          );
        }}
      </Loadable>
    </>
  );
}

/* ---------------- lab critical rules (FR-LAB-006) ---------------- */

const EMPTY_RULE = { test_name: "", unit: "", critical_low: "", critical_high: "", message_en: "", message_ar: "" };

export function LabRules() {
  const { t, me } = useMedIntel();
  const isAdvisor = me.role === "clinical_advisor";
  const state = useApi("/v1/admin/lab-rules");
  const act = useAction();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_RULE);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const add = async (e) => {
    e.preventDefault();
    const num = (v) => (v === "" ? null : Number(v));
    const body = { ...form, critical_low: num(form.critical_low), critical_high: num(form.critical_high) };
    const r = await act.run("add", () => api("/v1/admin/lab-rules", { method: "POST", body }), t("ad.saved"));
    if (r) {
      setForm(EMPTY_RULE);
      setOpen(false);
      state.reload();
    }
  };
  const approve = (r) => act.run(r.id, () => api(`/v1/admin/lab-rules/${r.id}/approve`, { method: "POST" }), t("ad.saved")).then(state.reload);

  return (
    <>
      <Head title={t("ad.s.labs")} sub={t("ad.lr.sub")} />
      <AddPanel title={t("ad.lr.new")} open={open} setOpen={setOpen}>
        <form className="mi-form-grid" onSubmit={add}>
          <Field label={t("ad.lr.test")}>
            <input required value={form.test_name} onChange={set("test_name")} />
          </Field>
          <Field label={t("ad.lr.unit")}>
            <input required value={form.unit} onChange={set("unit")} dir="ltr" />
          </Field>
          <Field label={t("ad.lr.low")}>
            <input type="number" step="any" value={form.critical_low} onChange={set("critical_low")} dir="ltr" />
          </Field>
          <Field label={t("ad.lr.high")}>
            <input type="number" step="any" value={form.critical_high} onChange={set("critical_high")} dir="ltr" />
          </Field>
          <Field label={t("ad.lr.msgEn")} wide>
            <textarea required rows={2} value={form.message_en} onChange={set("message_en")} dir="ltr" />
          </Field>
          <Field label={t("ad.lr.msgAr")} wide>
            <textarea required rows={2} value={form.message_ar} onChange={set("message_ar")} dir="rtl" />
          </Field>
          <button className="btn primary" type="submit" disabled={act.busy === "add"}>
            {t("ad.add")}
          </button>
        </form>
      </AddPanel>
      <Feedback action={act} />
      <Loadable state={state}>
        {(rows) =>
          !rows.length ? (
            <Empty />
          ) : (
            <div className="mi-dtable-wrap">
              <table className="mi-dtable">
                <thead>
                  <tr>
                    <th>{t("ad.lr.test")}</th>
                    <th>{t("ad.lr.unit")}</th>
                    <th>{t("ad.lr.low")}</th>
                    <th>{t("ad.lr.high")}</th>
                    <th>{t("ad.status")}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <b>{r.test_name}</b>
                      </td>
                      <td dir="ltr">{r.unit}</td>
                      <td className="mi-num">{r.critical_low ?? "—"}</td>
                      <td className="mi-num">{r.critical_high ?? "—"}</td>
                      <td>
                        <Pill tone={r.approved ? "ok" : "warn"}>{r.approved ? t("ad.approved") : t("ad.draft")}</Pill>
                      </td>
                      <td className="acts">{!r.approved && <ApproveButton canApprove={isAdvisor} busy={act.busy === r.id} onClick={() => approve(r)} />}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        }
      </Loadable>
    </>
  );
}

/* ---------------- knowledge library (FR-KB, FR-EXT-001/008) ---------------- */

const today = () => new Date().toISOString().slice(0, 10);
const EMPTY_SRC = () => ({
  source_key: "",
  publisher: "",
  title: "",
  version: "1",
  retrieved_on: today(),
  population: "",
  licence: "",
  licence_allows_storage: false,
  licence_allows_embedding: false,
  licence_allows_ai: false,
  licence_allows_display: false,
  url: "",
  language: "en",
  authority_rank: 1,
  review_due_on: "",
  text: "",
});

export function Library() {
  const { t, me, lang } = useMedIntel();
  const isAdvisor = me.role === "clinical_advisor";
  const isAdmin = me.role === "admin";
  const state = useApi("/v1/admin/library/sources");
  const stale = useApi("/v1/admin/library/stale");
  const act = useAction();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_SRC);
  const [filter, setFilter] = useState("active");
  const staleIds = useMemo(() => new Set((stale.data || []).map((s) => s.id)), [stale.data]);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });

  const add = async (e) => {
    e.preventDefault();
    const body = { ...form, authority_rank: Number(form.authority_rank), url: form.url || null, population: form.population || null, review_due_on: form.review_due_on || null };
    const r = await act.run("add", () => api("/v1/admin/library/sources", { method: "POST", body }), t("ad.saved"));
    if (r) {
      setForm(EMPTY_SRC());
      setOpen(false);
      state.reload();
      stale.reload();
    }
  };
  const approve = (s) => act.run(s.id, () => api(`/v1/admin/library/sources/${s.id}/approve`, { method: "POST" }), t("ad.saved")).then(state.reload);
  const retire = (s) => {
    if (window.confirm(t("ad.lib.retireQ"))) act.run(s.id, () => api(`/v1/admin/library/sources/${s.id}/retire`, { method: "POST" }), t("ad.saved")).then(state.reload);
  };

  return (
    <>
      <Head title={t("ad.s.library")} sub={t("ad.lib.sub")} />
      {isAdmin && (
        <AddPanel title={t("ad.lib.new")} open={open} setOpen={setOpen}>
          <form className="mi-form-grid" onSubmit={add}>
            <Field label={t("ad.lib.key")} hint={t("ad.lib.keyHint")}>
              <input required minLength={2} value={form.source_key} onChange={set("source_key")} dir="ltr" />
            </Field>
            <Field label={t("ad.lib.titleF")} wide>
              <input required value={form.title} onChange={set("title")} dir="auto" />
            </Field>
            <Field label={t("ad.lib.publisher")}>
              <input required value={form.publisher} onChange={set("publisher")} dir="auto" />
            </Field>
            <Field label={t("ad.lib.version")}>
              <input required value={form.version} onChange={set("version")} dir="ltr" />
            </Field>
            <Field label={t("ad.lang")}>
              <select value={form.language} onChange={set("language")}>
                <option value="en">{t("ad.en")}</option>
                <option value="ar">{t("ad.ar")}</option>
              </select>
            </Field>
            <Field label={t("ad.lib.rank")}>
              <select value={form.authority_rank} onChange={set("authority_rank")}>
                {[1, 2, 3].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("ad.lib.retrieved")}>
              <input type="date" required value={form.retrieved_on} onChange={set("retrieved_on")} />
            </Field>
            <Field label={t("ad.lib.reviewDue")}>
              <input type="date" value={form.review_due_on} onChange={set("review_due_on")} />
            </Field>
            <Field label={t("ad.lib.population")}>
              <input value={form.population} onChange={set("population")} dir="auto" />
            </Field>
            <Field label={t("ad.lib.url")}>
              <input type="url" value={form.url} onChange={set("url")} dir="ltr" />
            </Field>
            <Field label={t("ad.lib.licence")} wide>
              <input required value={form.licence} onChange={set("licence")} dir="auto" />
            </Field>
            <fieldset className="mi-allows wide">
              <legend>{t("ad.lib.allows")}</legend>
              {["storage", "embedding", "ai", "display"].map((k) => (
                <label key={k} className="mi-check slim">
                  <input type="checkbox" checked={form[`licence_allows_${k}`]} onChange={set(`licence_allows_${k}`)} />
                  <span>{t(`ad.lib.${k}`)}</span>
                </label>
              ))}
            </fieldset>
            <Field label={t("ad.lib.text")} wide>
              <textarea required minLength={20} rows={6} value={form.text} onChange={set("text")} dir="auto" />
            </Field>
            <button className="btn primary" type="submit" disabled={act.busy === "add"}>
              {act.busy === "add" ? t("loading") : t("ad.add")}
            </button>
          </form>
        </AddPanel>
      )}
      <Feedback action={act} />
      <Loadable state={state}>
        {(rows) => {
          const count = (f) => rows.filter((s) => (f === "pending" ? s.status === "active" && !s.approved : f === "active" ? s.status === "active" : true)).length;
          const shown = rows.filter((s) => (filter === "pending" ? s.status === "active" && !s.approved : filter === "active" ? s.status === "active" : true));
          return (
            <>
              <div className="mi-ad-filters">
                <Segmented
                  value={filter}
                  onChange={setFilter}
                  options={[
                    { value: "active", label: t("ad.active"), count: count("active") },
                    { value: "pending", label: t("ad.waiting"), count: count("pending") },
                    { value: "all", label: t("ad.all"), count: rows.length },
                  ]}
                />
              </div>
              {!shown.length ? (
                <Empty />
              ) : (
                <div className="mi-sources-grid">
                  {shown.map((s) => (
                    <article key={s.id} className={`mi-src-card ${s.status}`}>
                      <header>
                        <Pill tone="muted">{s.language.toUpperCase()}</Pill>
                        <Pill tone={s.status !== "active" ? "muted" : s.approved ? "ok" : "warn"}>
                          {s.status === "retired" ? t("ad.retired") : s.status === "superseded" ? t("ad.superseded") : s.approved ? t("ad.approved") : t("ad.draft")}
                        </Pill>
                        {staleIds.has(s.id) && <Pill tone="hot">{t("ad.lib.stale")}</Pill>}
                        <span className="mi-rank" title={t("ad.lib.rank")}>
                          {"★".repeat(4 - s.authority_rank)}
                        </span>
                      </header>
                      <h3 dir="auto">{s.title}</h3>
                      <p className="mi-muted mi-small" dir="auto">
                        {s.publisher} · v{s.version} · {fmtDate(s.retrieved_on, lang)}
                      </p>
                      <p className="mi-small" dir="auto">
                        {t("ad.lib.licence")}: {s.licence}
                      </p>
                      {s.review_due_on && (
                        <p className="mi-muted mi-small">
                          {t("ad.lib.reviewDue")}: {fmtDate(s.review_due_on, lang)}
                        </p>
                      )}
                      <code className="mi-code">{s.source_key}</code>
                      {s.status === "active" && (
                        <div className="mi-row-acts">
                          {!s.approved && <ApproveButton canApprove={isAdvisor} busy={act.busy === s.id} onClick={() => approve(s)} />}
                          {isAdmin && (
                            <button type="button" className="mi-btn-sm danger" onClick={() => retire(s)} disabled={act.busy === s.id}>
                              {t("ad.retire")}
                            </button>
                          )}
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
