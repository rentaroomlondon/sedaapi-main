import { useCallback, useEffect, useState } from "react";
import AppShell, { ErrorBox, Spinner } from "@/components/medintel/AppShell";
import { api } from "@/lib/medintel/api";
import { fmtDate, fmtSar } from "@/lib/medintel/i18n";
import { useMedIntel } from "@/lib/medintel/session";

/* Plan purchase: quote (price, VAT, total, renewal date, FR-SUB-002) -> auto-renew consent (FR-SUB-003)
   -> checkout -> test payment button (prototype stand-in for the gateway page). */
function Checkout({ plan, onClose, onPaid }) {
  const { t, lang } = useMedIntel();
  const [quote, setQuote] = useState(null);
  const [agree, setAgree] = useState(false);
  const [payment, setPayment] = useState(null);
  const [done, setDone] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    api(`/v1/plans/${plan.id}/quote`).then(setQuote, setError);
  }, [plan.id]);

  const checkout = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api("/v1/billing/checkout", { method: "POST", body: { plan_id: plan.id, auto_renew_consent: agree } });
      if (r.status === "downgrade_scheduled") {
        setDone({ downgrade: r.effective });
        onPaid();
      } else setPayment(r);
    } catch (e) {
      setError(e);
    }
    setBusy(false);
  };

  const pay = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api(`/v1/billing/test/confirm/${payment.payment_id}?succeed=true`, { method: "POST" });
      setDone(r);
      onPaid(r.credits);
    } catch (e) {
      setError(e);
    }
    setBusy(false);
  };

  const name = lang === "ar" ? plan.name_ar : plan.name_en;
  return (
    <div className="mi-modal" role="dialog" aria-modal="true" aria-labelledby="co-title">
      <div className="formcard mi-checkout">
        <span className="eyebrow">{t("pl.choose")}</span>
        <h2 id="co-title" className="mi-title">
          {name}
        </h2>
        {!quote && !error && <Spinner />}
        {quote && (
          <dl className="mi-quote">
            <div>
              <dt>{t("pl.price")}</dt>
              <dd>{fmtSar(quote.price_sar, lang)}</dd>
            </div>
            <div>
              <dt>
                {t("pl.vat")} ({Math.round(quote.vat_rate * 100)}%)
              </dt>
              <dd>{fmtSar(quote.vat_sar, lang)}</dd>
            </div>
            <div className="total">
              <dt>{t("pl.total")}</dt>
              <dd>{fmtSar(quote.total_sar, lang)}</dd>
            </div>
            <div>
              <dt>{t("pl.credits")}</dt>
              <dd>{quote.credits_per_period}</dd>
            </div>
            <div>
              <dt>{t("pl.renews")}</dt>
              <dd>{fmtDate(quote.renews_on, lang)}</dd>
            </div>
          </dl>
        )}

        {done ? (
          <div className="mi-alert ok">{done.downgrade ? `${t("pl.sub.until", { d: fmtDate(done.downgrade, lang) })}` : t("pl.paid")}</div>
        ) : payment ? (
          <>
            <p className="mi-note">{t("pl.testNote")}</p>
            <button type="button" className="btn primary mi-block" onClick={pay} disabled={busy}>
              {busy ? t("loading") : `${t("pl.testPay")} · ${fmtSar(payment.quote.total_sar, lang)}`}
            </button>
          </>
        ) : (
          quote && (
            <>
              <label className="mi-check">
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                <span>{t("pl.autoRenew")}</span>
              </label>
              <button type="button" className="btn primary mi-block" onClick={checkout} disabled={!agree || busy}>
                {busy ? t("loading") : t("pl.pay")} <span className="ar" aria-hidden="true">→</span>
              </button>
            </>
          )
        )}
        <ErrorBox error={error} />
        <div className="mi-row-end">
          <button type="button" className="btn light" onClick={onClose}>
            {t("pl.close")}
          </button>
        </div>
      </div>
    </div>
  );
}

function Receipt({ paymentId, onClose }) {
  const { t, lang } = useMedIntel();
  const [r, setR] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    api(`/v1/billing/payments/${paymentId}/receipt?lang=${lang}`).then(setR, setError);
  }, [paymentId, lang]);
  return (
    <div className="mi-modal" role="dialog" aria-modal="true" aria-labelledby="rc-title">
      <div className="formcard mi-receipt">
        {!r && !error && <Spinner />}
        <ErrorBox error={error} />
        {r && (
          <>
            <span className="eyebrow">
              {t("pl.invoice")} {r.invoice_number}
            </span>
            <h2 id="rc-title" className="mi-title">
              {r.title}
            </h2>
            <p className="mi-muted">
              {r.seller} · VAT {r.seller_vat_number} · {fmtDate(r.issued_at, lang)}
            </p>
            <dl className="mi-quote">
              {r.lines.map((l, i) => (
                <div key={i}>
                  <dt dir="auto">{l.description}</dt>
                  <dd>{fmtSar(l.amount_sar, lang)}</dd>
                </div>
              ))}
              <div>
                <dt>{t("pl.vat")}</dt>
                <dd>{fmtSar(r.vat_sar, lang)}</dd>
              </div>
              <div className="total">
                <dt>{t("pl.total")}</dt>
                <dd>{fmtSar(r.total_sar, lang)}</dd>
              </div>
            </dl>
            <p className="mi-code mi-qr" title="ZATCA QR (TLV, base64)" dir="ltr">
              QR · {r.qr_base64}
            </p>
          </>
        )}
        <div className="mi-row-end">
          <button type="button" className="btn light" onClick={() => window.print()} disabled={!r}>
            ⎙
          </button>
          <button type="button" className="btn primary" onClick={onClose}>
            {t("pl.close")}
          </button>
        </div>
      </div>
    </div>
  );
}

async function fetchBilling() {
  const [plans, sub, payments, history] = await Promise.all([
    api("/v1/plans", { auth: false }),
    api("/v1/billing/subscription"),
    api("/v1/billing/payments"),
    api("/v1/credits/history"),
  ]);
  return { plans, sub, payments, history };
}

function Plans() {
  const { t, lang, me, setCredits, refresh } = useMedIntel();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [buy, setBuy] = useState(null);
  const [receipt, setReceipt] = useState(null);

  const load = useCallback(
    () =>
      fetchBilling().then(
        (d) => {
          setData(d);
          setError(null);
        },
        (e) => setError(e)
      ),
    []
  );

  useEffect(() => {
    let live = true;
    fetchBilling().then(
      (d) => live && (setData(d), setError(null)),
      (e) => live && setError(e)
    );
    return () => {
      live = false;
    };
  }, []);

  const removeMethod = async () => {
    if (!window.confirm(t("pl.removeMethodQ"))) return;
    try {
      await api("/v1/billing/payment-method", { method: "DELETE" });
      load();
    } catch (e) {
      setError(e);
    }
  };

  const cancel = async () => {
    if (!window.confirm(t("pl.sub.cancelQ"))) return;
    try {
      await api("/v1/billing/subscription/cancel", { method: "POST" });
      load();
    } catch (e) {
      setError(e);
    }
  };

  if (error && !data) return <ErrorBox error={error} onRetry={load} />;
  if (!data) return <Spinner label={t("loading")} />;
  const { plans, sub, payments, history } = data;
  const c = me.credits;
  const active = sub && ["active", "past_due"].includes(sub.status) ? sub : null;

  return (
    <>
      <ErrorBox error={error} />
      <div className="mi-balance">
        <div>
          <span className="eyebrow">{t("pl.balance")}</span>
          <b className={c.balance <= 0 ? "out" : c.low ? "low" : undefined}>{c.balance}</b>
          {c.balance <= 0 ? <p className="mi-warn">{t("credits.out")}</p> : c.low ? <p className="mi-warn">{t("credits.low")}</p> : null}
        </div>
        <div className="mi-costs">
          <span>
            <b>{c.cost_answer}</b> {t("pl.perAnswer")}
          </span>
          <span>
            <b>{c.cost_report}</b> {t("pl.perReport")}
          </span>
        </div>
      </div>

      <div className="mi-plans">
        {plans.map((p, i) => {
          const current = active?.plan === p.code;
          return (
            <article key={p.id} className={`mi-plan${i === 1 ? " featured" : ""}${current ? " current" : ""}`}>
              <span className="num" aria-hidden="true">
                0{i + 1}
              </span>
              <h2 className="mi-plan-name">{lang === "ar" ? p.name_ar : p.name_en}</h2>
              <p className="mi-plan-price">
                <b>{fmtSar(p.price_sar, lang)}</b> <span>{t("pl.month")}</span>
              </p>
              <p className="mi-muted mi-small">
                + {t("pl.vat")} {fmtSar(p.vat_sar, lang)} = {fmtSar(p.total_sar, lang)}
              </p>
              <p className="mi-plan-credits">
                <b>{p.credits_per_period}</b> {t("pl.credits")}
              </p>
              {current ? (
                <span className="mi-status ready">{t("pl.current")}</span>
              ) : (
                <button type="button" className={`btn ${i === 1 ? "primary" : "light"} mi-block`} onClick={() => setBuy(p)}>
                  {t("pl.choose")} <span className="ar" aria-hidden="true">→</span>
                </button>
              )}
            </article>
          );
        })}
      </div>

      <div className="mi-grid">
        <section className="mi-card">
          <h2 className="mi-card-title">{t("pl.sub.title")}</h2>
          {!active ? (
            <p className="mi-muted">{t("pl.sub.none")}</p>
          ) : (
            <div className="mi-sub">
              <p>
                <b>{plans.find((p) => p.code === active.plan)?.[lang === "ar" ? "name_ar" : "name_en"] || active.plan}</b>{" "}
                <span className={`mi-status ${active.cancel_at_period_end ? "needs_confirmation" : "ready"}`}>
                  {active.cancel_at_period_end ? t("pl.sub.cancelled", { d: fmtDate(active.current_period_end, lang) }) : t("pl.sub.until", { d: fmtDate(active.current_period_end, lang) })}
                </span>
              </p>
              {active.payment_method && (
                <p className="mi-muted mi-method">
                  {t("pl.sub.method")}: {active.payment_method}
                  <button type="button" className="mi-link" onClick={removeMethod}>
                    {t("pl.removeMethod")}
                  </button>
                </p>
              )}
              {!active.cancel_at_period_end && (
                <button type="button" className="mi-ghost danger" onClick={cancel}>
                  {t("pl.sub.cancel")}
                </button>
              )}
            </div>
          )}
        </section>

        <section className="mi-card">
          <h2 className="mi-card-title">{t("pl.payments")}</h2>
          {!payments.length ? (
            <p className="mi-muted">{t("pl.noPayments")}</p>
          ) : (
            <ul className="mi-list">
              {payments.map((p) => (
                <li key={p.id} className="mi-pay">
                  <span>
                    <b>{fmtSar(p.total_sar, lang)}</b> <span className="mi-muted mi-small">{fmtDate(p.created_at, lang)}</span>
                  </span>
                  <span className={`mi-status ${p.status === "paid" ? "ready" : p.status === "failed" ? "failed" : "processing"}`}>{t(`st.${p.status}`)}</span>
                  {p.status === "paid" && (
                    <button type="button" className="mi-link" onClick={() => setReceipt(p.id)}>
                      {t("pl.receipt")}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="mi-card wide">
          <h2 className="mi-card-title">{t("pl.history")}</h2>
          {!history.length ? (
            <p className="mi-muted">{t("pl.noHistory")}</p>
          ) : (
            <table className="mi-table">
              <tbody>
                {history.map((h, i) => (
                  <tr key={i}>
                    <td className="mi-muted mi-small">{fmtDate(h.created_at, lang)}</td>
                    <td>{t(`reason.${h.reason}`)}</td>
                    <td className={h.delta > 0 ? "plus" : "minus"} dir="ltr">
                      {h.delta > 0 ? `+${h.delta}` : h.delta}
                    </td>
                    <td className="mi-muted" dir="ltr">
                      {h.balance_after}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>

      {buy && (
        <Checkout
          plan={buy}
          onClose={() => setBuy(null)}
          onPaid={(credits) => {
            if (credits) setCredits(credits);
            else refresh();
            load();
          }}
        />
      )}
      {receipt && <Receipt paymentId={receipt} onClose={() => setReceipt(null)} />}
    </>
  );
}

function PlansPage() {
  const { t } = useMedIntel();
  return (
    <div className="mi-page">
      <div className="mi-page-head">
        <span className="eyebrow">{t("app.name")}</span>
        <h1 className="mi-title lg">{t("pl.title")}</h1>
        <p className="lede">{t("pl.sub")}</p>
      </div>
      <Plans />
    </div>
  );
}

export default function Page() {
  return (
    <AppShell titleKey="nav.plans">
      <PlansPage />
    </AppShell>
  );
}
