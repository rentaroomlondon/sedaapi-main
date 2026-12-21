import { useCallback, useEffect, useState } from "react";
import AppShell, { ErrorBox, Spinner } from "@/components/medintel/AppShell";
import ConfirmValues from "@/components/medintel/ConfirmValues";
import Markdown from "@/components/medintel/Markdown";
import { DEV_LOGIN, api, download } from "@/lib/medintel/api";
import { fmtDate } from "@/lib/medintel/i18n";
import { useMedIntel } from "@/lib/medintel/session";

/* What a patient can add. Rows from a clinic or a report are read-only here. */
const FIELDS = {
  conditions: [{ f: "name", max: 300, required: true }, { f: "diagnosed_on", type: "date" }],
  medications: [
    { f: "name", max: 300, required: true },
    { f: "strength", max: 100 },
    { f: "dose", max: 100 },
    { f: "frequency", max: 100 },
    { f: "purpose", max: 300 },
    { f: "active", type: "checkbox" },
  ],
  allergies: [
    { f: "substance", max: 300, required: true },
    { f: "reaction", max: 300 },
    { f: "severity", type: "select", options: ["mild", "moderate", "severe"] },
  ],
  symptoms: [{ f: "description", max: 1000, required: true, type: "textarea" }],
};
const BUSY_DOC = ["uploaded", "processing"];
const today = () => new Date().toLocaleDateString("en-CA"); /* YYYY-MM-DD, local time */

function EntryForm({ kind, row, onClose, onSaved }) {
  const { t, me } = useMedIntel();
  const [form, setForm] = useState(() => Object.fromEntries(FIELDS[kind].map(({ f, type }) => [f, row?.[f] ?? (type === "checkbox" ? true : "")])));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v === "" ? null : v]));
      const r = await api(`/v1/patients/${me.patient_id}/${kind}${row ? `/${row.id}` : ""}`, { method: row ? "PUT" : "POST", body });
      onSaved(r.urgent_message);
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  };

  return (
    <div className="mi-modal" role="dialog" aria-modal="true" aria-labelledby="ef-title">
      <form className="formcard" onSubmit={save}>
        <h2 id="ef-title" className="mi-title">
          {t(`rec.${row ? "edit" : "add"}.${kind}`)}
        </h2>
        {FIELDS[kind].map(({ f, type, max, required, options }, i) => {
          const props = { value: form[f], required, maxLength: max, autoFocus: i === 0, dir: "auto", onChange: (e) => setForm((s) => ({ ...s, [f]: e.target.value })) };
          if (type === "checkbox")
            return (
              <label key={f} className="mi-check slim">
                <input type="checkbox" checked={form[f]} onChange={(e) => setForm((s) => ({ ...s, [f]: e.target.checked }))} />
                <span>{t(`f.${f}`)}</span>
              </label>
            );
          return (
            <label key={f} className="mi-field">
              <span>{t(`f.${f}`)}</span>
              {type === "textarea" ? (
                <textarea rows={3} {...props} />
              ) : type === "select" ? (
                <select {...props}>
                  <option value="">{t("pf.choose")}</option>
                  {options.map((o) => (
                    <option key={o} value={o}>
                      {t(`sev.${o}`)}
                    </option>
                  ))}
                </select>
              ) : (
                <input type={type || "text"} max={type === "date" ? today() : undefined} {...props} />
              )}
            </label>
          );
        })}
        <ErrorBox error={error} />
        <div className="mi-row-end">
          <button type="button" className="btn light" onClick={onClose}>
            {t("up.cancel")}
          </button>
          <button type="submit" className="btn primary" disabled={busy}>
            {busy ? t("loading") : t("up.save")}
          </button>
        </div>
      </form>
    </div>
  );
}

/* One uploaded report: status, the values read from it, and the original file. */
function Report({ d, onDelete, onConfirm, onError }) {
  const { t, lang } = useMedIntel();
  const [values, setValues] = useState(null);
  const readable = ["ready", "needs_confirmation"].includes(d.status);
  const run = (fn) => fn().catch(onError);
  const toggle = () => (values ? setValues(null) : run(async () => setValues((await api(`/v1/documents/${d.id}`)).values)));
  return (
    <li>
      <b dir="auto">{d.filename}</b>
      <span className={`mi-status ${d.status}`}>{t(`up.${d.status}`)}</span>
      <span className="mi-muted mi-small">{fmtDate(d.created_at, lang)}</span>
      <div className="mi-row-acts mi-doc-acts">
        {d.status === "needs_confirmation" && (
          <button type="button" className="mi-btn-sm ok" onClick={() => run(async () => onConfirm(await api(`/v1/documents/${d.id}`)))}>
            {t("up.confirm")}
          </button>
        )}
        {readable && (
          <>
            <button type="button" className="mi-ghost" aria-expanded={!!values} onClick={toggle}>
              {t(values ? "rec.hide" : "rec.details")}
            </button>
            <button type="button" className="mi-ghost" onClick={() => run(() => download(`/v1/documents/${d.id}/file`, d.filename))}>
              {t("rec.file")}
            </button>
          </>
        )}
        <button type="button" className="mi-ghost danger" onClick={() => onDelete(d)}>
          {t("rec.deleteReport")}
        </button>
      </div>
      {values && (
        <div className="mi-doc-values">
          {values.length ? (
            <ul className="mi-list">
              {values.map((v) => (
                <li key={v.id} className="mi-doc-value">
                  <span dir="auto">{v.test_name}</span>
                  <b dir="ltr">
                    {v.value_text} <small>{v.unit}</small>
                  </b>
                  <small dir="ltr">{v.ref_low != null || v.ref_high != null ? `${t("rec.ref")}: ${v.ref_low ?? "…"}–${v.ref_high ?? "…"}` : ""}</small>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mi-muted">{t("rec.noValues")}</p>
          )}
        </div>
      )}
    </li>
  );
}

function Card({ title, children, wide, onAdd }) {
  const { t } = useMedIntel();
  return (
    <section className={`mi-card${wide ? " wide" : ""}`}>
      <div className="mi-card-head">
        <h2 className="mi-card-title">{title}</h2>
        {onAdd && (
          <button type="button" className="mi-btn-sm" onClick={onAdd} aria-label={`${t("rec.add")}: ${title}`}>
            ＋ {t("rec.add")}
          </button>
        )}
      </div>
      {children}
    </section>
  );
}

function Empty() {
  const { t } = useMedIntel();
  return <p className="mi-muted">{t("rec.none")}</p>;
}

function Records() {
  const { t, me, lang, refresh: refreshMe } = useMedIntel();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(null); /* { kind, row? } */
  const [confirmDoc, setConfirmDoc] = useState(null);
  const [urgent, setUrgent] = useState(null);
  const closeForm = useCallback(() => setEditing(null), []);

  const fetchAll = useCallback(async () => {
    const pid = me.patient_id;
    const [rec, labs, docs] = await Promise.all([
      api(`/v1/patients/${pid}/records`),
      api(`/v1/patients/${pid}/labs?lang=${lang}`),
      api(`/v1/patients/${pid}/documents`),
    ]);
    return { rec, labs, docs };
  }, [me.patient_id, lang]);

  const load = useCallback(
    () =>
      fetchAll().then(
        (d) => {
          setData(d);
          setError(null);
        },
        (e) => setError(e)
      ),
    [fetchAll]
  );

  useEffect(() => {
    let live = true;
    fetchAll().then(
      (d) => live && (setData(d), setError(null)),
      (e) => live && setError(e)
    );
    return () => {
      live = false;
    };
  }, [fetchAll]);

  /* keep checking while a report is still being read, so its results appear here by themselves */
  useEffect(() => {
    if (!data?.docs.some((d) => BUSY_DOC.includes(d.status))) return;
    const id = setTimeout(load, 3000);
    return () => clearTimeout(id);
  }, [data, load]);

  const delEntry = async (kind, row) => {
    if (!window.confirm(t("rec.deleteEntryQ"))) return;
    try {
      await api(`/v1/patients/${me.patient_id}/${kind}/${row.id}`, { method: "DELETE" });
      await load();
    } catch (e) {
      setError(e);
    }
  };

  const loadSample = async () => {
    setBusy(true);
    try {
      await api("/v1/dev/sample-records", { method: "POST" });
      await load();
    } catch (e) {
      setError(e);
    }
    setBusy(false);
  };

  const delDoc = async (d) => {
    if (!window.confirm(t("rec.deleteQ"))) return;
    try {
      await api(`/v1/documents/${d.id}`, { method: "DELETE" });
      await load();
      refreshMe();
    } catch (e) {
      setError(e);
    }
  };

  if (error && !data) return <ErrorBox error={error} onRetry={load} />;
  if (!data) return <Spinner label={t("loading")} />;
  const { rec, labs, docs } = data;
  const reportName = (id) => docs.find((d) => d.id === id)?.filename;
  const add = (kind) => () => setEditing({ kind });
  const own = (kind, row) =>
    row.self_reported && (
      <div className="mi-own">
        <span className="mi-pill">{t("rec.self")}</span>
        <button type="button" className="mi-link" onClick={() => setEditing({ kind, row })}>
          {t("rec.edit")}
        </button>
        <button type="button" className="mi-link" onClick={() => delEntry(kind, row)}>
          {t("rec.delete")}
        </button>
      </div>
    );
  const empty = !labs.length && !rec.conditions.length && !rec.medications.length;

  return (
    <>
      <ErrorBox error={error} />
      {urgent && (
        <div className="mi-alert hot" role="alert">
          <b>⚠ {t("chat.emergency")}</b>
          <Markdown text={urgent[lang] || urgent.en} />
        </div>
      )}
      {empty && DEV_LOGIN && (
        <div className="mi-card wide mi-sample">
          <p>{t("rec.sampleSub")}</p>
          <button type="button" className="btn primary" onClick={loadSample} disabled={busy}>
            {busy ? t("loading") : t("rec.sample")}
          </button>
        </div>
      )}

      <div className="mi-grid">
        <Card title={t("rec.labs")} wide>
          {!labs.length ? (
            <Empty />
          ) : (
            <div className="mi-labs">
              {labs.map((l) => (
                <article key={l.id} className={`mi-lab ${l.critical ? "crit" : l.flag}`}>
                  <header>
                    <b dir="auto">{l.test_name}</b>
                    <span className={`mi-flag ${l.flag}`}>{t(`flag.${l.flag}`)}</span>
                  </header>
                  <p className="mi-lab-val" dir="ltr">
                    {l.value ?? l.value_text ?? "—"} <small>{l.unit}</small>
                  </p>
                  <p className="mi-muted mi-small" dir="ltr">
                    {[l.ref_low != null || l.ref_high != null ? `${t("rec.ref")}: ${l.ref_low ?? "…"}–${l.ref_high ?? "…"}` : null, l.taken_on ? fmtDate(l.taken_on, lang) : null]
                      .filter(Boolean)
                      .join("  ·  ")}
                  </p>
                  {l.urgent_message && (
                    <div className="mi-alert hot" role="alert">
                      {l.urgent_message}
                    </div>
                  )}
                  {reportName(l.document_id) && (
                    <small className="mi-muted" dir="auto">
                      {t("rec.fromReport", { n: reportName(l.document_id) })}
                    </small>
                  )}
                  {l.explanation && <p className="mi-lab-exp" dir="auto">{l.explanation}</p>}
                </article>
              ))}
            </div>
          )}
        </Card>

        <Card title={t("rec.medications")} onAdd={add("medications")}>
          {!rec.medications.length ? (
            <Empty />
          ) : (
            <ul className="mi-list">
              {rec.medications.map((m) => (
                <li key={m.id}>
                  <b dir="auto">
                    {m.name} <small>{m.strength}</small>
                  </b>
                  <span className="mi-muted" dir="auto">
                    {[m.dose, m.frequency].filter(Boolean).join(" · ")}
                  </span>
                  {m.purpose && (
                    <span className="mi-purpose" dir="auto">
                      {t("rec.purpose")}: {m.purpose}
                    </span>
                  )}
                  {!m.active && <span className="mi-pill warn">{t("rec.stopped")}</span>}
                  {own("medications", m)}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title={t("rec.conditions")} onAdd={add("conditions")}>
          {!rec.conditions.length ? (
            <Empty />
          ) : (
            <ul className="mi-list">
              {rec.conditions.map((c) => (
                <li key={c.id}>
                  <b dir="auto">{c.name}</b>
                  {c.icd_code && <span className="mi-code">ICD-11 {c.icd_code}</span>}
                  {c.diagnosed_on && <span className="mi-muted">{fmtDate(c.diagnosed_on, lang)}</span>}
                  {own("conditions", c)}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title={t("rec.allergies")} onAdd={add("allergies")}>
          {!rec.allergies.length ? (
            <Empty />
          ) : (
            <ul className="mi-list">
              {rec.allergies.map((a) => (
                <li key={a.id}>
                  <b dir="auto">{a.substance}</b>
                  <span className="mi-muted" dir="auto">
                    {[a.reaction, a.severity && t(`sev.${a.severity}`)].filter(Boolean).join(" · ")}
                  </span>
                  {own("allergies", a)}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title={t("rec.symptoms")} onAdd={add("symptoms")}>
          {!rec.symptoms.length ? (
            <Empty />
          ) : (
            <ul className="mi-list">
              {rec.symptoms.map((s) => (
                <li key={s.id}>
                  <b dir="auto">{s.description}</b>
                  <span className="mi-muted">{fmtDate(s.recorded_at, lang)}</span>
                  {own("symptoms", s)}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title={t("rec.visits")}>
          {!rec.visits.length ? (
            <Empty />
          ) : (
            <ul className="mi-list">
              {rec.visits.map((v) => (
                <li key={v.id}>
                  <b>{fmtDate(v.date, lang)}</b>
                  <span className="mi-muted" dir="auto">
                    {[v.provider, v.reason].filter(Boolean).join(" · ")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title={t("rec.reports")} wide>
          {!docs.length ? (
            <p className="mi-muted">{t("rec.noReports")}</p>
          ) : (
            <ul className="mi-list mi-doclist">
              {docs.map((d) => (
                <Report key={`${d.id}-${d.status}`} d={d} onDelete={delDoc} onConfirm={setConfirmDoc} onError={setError} />
              ))}
            </ul>
          )}
        </Card>
      </div>

      {editing && (
        <EntryForm
          kind={editing.kind}
          row={editing.row}
          onClose={closeForm}
          onSaved={(u) => {
            closeForm();
            if (u) {
              setUrgent(u); /* stays until the patient leaves the page */
              window.scrollTo({ top: 0 });
            }
            load();
          }}
        />
      )}
      {confirmDoc && (
        <ConfirmValues
          doc={confirmDoc}
          onClose={() => setConfirmDoc(null)}
          onDone={() => {
            setConfirmDoc(null);
            load();
          }}
        />
      )}
    </>
  );
}

function RecordsPage() {
  const { t } = useMedIntel();
  return (
    <div className="mi-page">
      <div className="mi-page-head">
        <span className="eyebrow">{t("app.name")}</span>
        <h1 className="mi-title lg">{t("rec.title")}</h1>
        <p className="lede">{t("rec.sub")}</p>
      </div>
      <Records />
    </div>
  );
}

export default function Page() {
  return (
    <AppShell titleKey="nav.records">
      <RecordsPage />
    </AppShell>
  );
}
