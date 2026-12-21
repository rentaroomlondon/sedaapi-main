import { useEffect, useState } from "react";
import { api } from "@/lib/medintel/api";
import { fmtDate } from "@/lib/medintel/i18n";
import { useMedIntel } from "@/lib/medintel/session";

/* Payment, renewal-reminder and failed-renewal notices from the backend (FR-SUB-003, FR-SUB-004). */
export function useNotifications(enabled = true) {
  const [items, setItems] = useState(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    api("/v1/me/notifications").then(
      (r) => live && setItems(r),
      () => live && setItems([])
    );
    return () => {
      live = false;
    };
  }, [enabled, tick]);
  const markRead = async (id) => {
    await api(`/v1/me/notifications/${id}/read`, { method: "POST" }).catch(() => {});
    setTick((n) => n + 1);
  };
  return { items, markRead, reload: () => setTick((n) => n + 1) };
}

export function NoticeList({ items, markRead }) {
  const { t, lang } = useMedIntel();
  if (!items) return <p className="mi-muted">{t("loading")}</p>;
  if (!items.length) return <p className="mi-muted">{t("acc.noNotices")}</p>;
  return (
    <ul className="mi-notices">
      {items.map((n) => (
        <li key={n.id} className={`${n.kind}${n.read ? " read" : ""}`}>
          <span className="mi-notice-dot" aria-hidden="true" />
          <div>
            <b>{t(`notif.${n.kind}`) === `notif.${n.kind}` ? n.title : t(`notif.${n.kind}`)}</b>
            <p dir="auto">{n.body}</p>
            <small className="mi-muted">{fmtDate(n.created_at, lang)}</small>
          </div>
          {!n.read && (
            <button type="button" className="mi-link" onClick={() => markRead(n.id)}>
              {t("acc.markRead")}
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}


/* Bell in the top bar: unread count, and the latest notices in a small panel. */
export function NoticeBell() {
  const { t } = useMedIntel();
  const { items, markRead } = useNotifications();
  const [open, setOpen] = useState(false);
  const unread = (items || []).filter((n) => !n.read).length;
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);
  return (
    <div className="mi-bell-wrap">
      <button type="button" className="mi-bell" aria-label={`${t("notif.title")}${unread ? ` (${unread})` : ""}`} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 01-3.46 0" />
        </svg>
        {unread > 0 && <b>{unread}</b>}
      </button>
      {open && (
        <>
          <button type="button" className="mi-bell-scrim" aria-label="Close" onClick={() => setOpen(false)} />
          <div className="mi-bell-panel" role="dialog" aria-label={t("notif.title")}>
            <p className="mi-card-title">{t("notif.title")}</p>
            <NoticeList items={items && items.slice(0, 5)} markRead={markRead} />
          </div>
        </>
      )}
    </div>
  );
}
