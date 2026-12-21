import { useCallback, useEffect, useState } from "react";
import { ErrorBox, Spinner } from "@/components/medintel/AppShell";
import { api } from "@/lib/medintel/api";
import { useMedIntel } from "@/lib/medintel/session";

/* GET `path` (null = skip); `reload()` fetches again. */
export function useApi(path) {
  const [state, setState] = useState({ data: null, error: null, loading: !!path });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!path) return;
    let live = true;
    api(path).then(
      (data) => live && setState({ data, error: null, loading: false }),
      (error) => live && setState((s) => ({ ...s, error, loading: false }))
    );
    return () => {
      live = false;
    };
  }, [path, tick]);
  const reload = useCallback(() => setTick((n) => n + 1), []);
  return { ...state, reload };
}

/* Runs a write; shows its error, and a short "Saved" message on success. */
export function useAction() {
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const [ok, setOk] = useState(null);
  const run = useCallback(async (id, fn, okText) => {
    setBusy(id);
    setError(null);
    setOk(null);
    try {
      const r = await fn();
      if (okText) setOk(typeof okText === "function" ? okText(r) : okText);
      return r;
    } catch (e) {
      setError(e);
      return undefined;
    } finally {
      setBusy(null);
    }
  }, []);
  useEffect(() => {
    if (!ok) return;
    const id = setTimeout(() => setOk(null), 3500);
    return () => clearTimeout(id);
  }, [ok]);
  return { busy, error, ok, run, setError };
}

export function Feedback({ action }) {
  return (
    <>
      <ErrorBox error={action.error} />
      {action.ok && (
        <div className="mi-alert ok" role="status">
          ✓ {action.ok}
        </div>
      )}
    </>
  );
}

export function Loadable({ state, children }) {
  if (state.loading && !state.data) return <Spinner />;
  if (state.error && !state.data) return <ErrorBox error={state.error} onRetry={state.reload} />;
  return children(state.data);
}

export function Head({ title, sub, children }) {
  return (
    <div className="mi-ad-head">
      <div>
        <h2 className="mi-title">{title}</h2>
        {sub && <p className="mi-muted">{sub}</p>}
      </div>
      {children && <div className="mi-ad-head-acts">{children}</div>}
    </div>
  );
}

export function Pill({ tone = "muted", children }) {
  return <span className={`mi-pill ${tone}`}>{children}</span>;
}

export function Empty() {
  const { t } = useMedIntel();
  return <p className="mi-muted mi-ad-empty">{t("ad.none")}</p>;
}

/* Collapsible "add" form with a thermal top bar, like the site's form cards. */
export function AddPanel({ title, open, setOpen, children }) {
  return (
    <div className={`mi-addpanel${open ? " open" : ""}`}>
      <button type="button" className="mi-addpanel-toggle" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span aria-hidden="true">{open ? "−" : "＋"}</span> {title}
      </button>
      {open && <div className="mi-addpanel-body">{children}</div>}
    </div>
  );
}

export function Field({ label, hint, children, wide }) {
  return (
    <label className={`mi-field${wide ? " wide" : ""}`}>
      <span>{label}</span>
      {children}
      {hint && <small className="mi-muted">{hint}</small>}
    </label>
  );
}

export function Segmented({ value, onChange, options }) {
  return (
    <div className="mi-seg" role="tablist">
      {options.map((o) => (
        <button key={o.value} type="button" role="tab" aria-selected={value === o.value} className={value === o.value ? "act" : undefined} onClick={() => onChange(o.value)}>
          {o.label}
          {o.count != null && <b>{o.count}</b>}
        </button>
      ))}
    </div>
  );
}
