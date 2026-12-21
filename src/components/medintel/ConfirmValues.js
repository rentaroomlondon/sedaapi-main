import { useState } from "react";
import { ErrorBox } from "@/components/medintel/AppShell";
import { api } from "@/lib/medintel/api";
import { useMedIntel } from "@/lib/medintel/session";

/* The patient checks report values we were not sure we read correctly (FR-DOC-008). Used in chat and My records. */
export default function ConfirmValues({ doc, onClose, onDone }) {
  const { t } = useMedIntel();
  const [items, setItems] = useState(() => doc.values_to_confirm.map((v) => ({ ...v, reject: false })));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await api(`/v1/documents/${doc.id}/confirm`, {
        method: "POST",
        body: { items: items.map((v) => (v.reject ? { id: v.id, reject: true } : { id: v.id, value_text: v.value_text })) },
      });
      onDone();
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  };
  return (
    <div className="mi-modal" role="dialog" aria-modal="true" aria-labelledby="cv-title">
      <div className="formcard">
        <h2 id="cv-title" className="mi-title">
          {t("up.confirmTitle")}
        </h2>
        <p className="sub">{t("up.confirmSub")}</p>
        <div className="mi-cv">
          {items.map((v, i) => (
            <div key={v.id} className={`mi-cv-row${v.reject ? " off" : ""}`}>
              <span className="mi-cv-name">
                {v.test_name || "—"}
                <small>
                  {t("src.page", { n: v.page })} · {Math.round(v.confidence * 100)}%
                </small>
              </span>
              <input
                value={v.value_text ?? ""}
                disabled={v.reject}
                dir="ltr"
                onChange={(e) => setItems((s) => s.map((x, j) => (j === i ? { ...x, value_text: e.target.value } : x)))}
              />
              <span className="mi-muted">{v.unit}</span>
              <button type="button" className="mi-ghost" onClick={() => setItems((s) => s.map((x, j) => (j === i ? { ...x, reject: !x.reject } : x)))}>
                {v.reject ? t("up.keep") : t("up.remove")}
              </button>
            </div>
          ))}
        </div>
        <ErrorBox error={error} />
        <div className="mi-row-end">
          <button type="button" className="btn light" onClick={onClose}>
            {t("up.cancel")}
          </button>
          <button type="button" className="btn primary" onClick={save} disabled={busy}>
            {busy ? t("loading") : t("up.save")}
          </button>
        </div>
      </div>
    </div>
  );
}
