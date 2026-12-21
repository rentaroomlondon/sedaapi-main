import Link from "next/link";
import { useRouter } from "next/router";
import { useCallback, useEffect, useRef, useState } from "react";
import AppShell, { ErrorBox, Spinner } from "@/components/medintel/AppShell";
import ConfirmValues from "@/components/medintel/ConfirmValues";
import Markdown from "@/components/medintel/Markdown";
import { api, errorText, newKey, streamMessage } from "@/lib/medintel/api";
import { fmtDate, fmtSar } from "@/lib/medintel/i18n";
import { useMedIntel } from "@/lib/medintel/session";

const ACCEPT = ".pdf,.docx,.jpg,.jpeg,.png,.txt,application/pdf,image/jpeg,image/png,text/plain";
const BUSY_DOC = ["uploading", "uploaded", "processing"];

/* ---------------- sidebar: past chats (FR-CHAT-007) ---------------- */

function Sidebar({ convs, loading, error, q, setQ, activeId, onOpen, onNew, onDelete, onRename, onRetry, open, onClose }) {
  const { t, lang } = useMedIntel();
  return (
    <aside className={`mi-side${open ? " open" : ""}`} aria-label={t("chat.menu")}>
      <div className="mi-side-head">
        <button type="button" className="btn primary mi-newchat" onClick={onNew}>
          <span aria-hidden="true">＋</span> {t("chat.new")}
        </button>
        <button type="button" className="mi-ghost mi-side-x" onClick={onClose} aria-label="Close">
          ✕
        </button>
      </div>
      <input className="mi-search" type="search" placeholder={t("chat.search")} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t("chat.search")} />
      <div className="mi-convs">
        {loading && <Spinner />}
        {error && <ErrorBox error={error} onRetry={onRetry} />}
        {!loading && !error && !convs.length && <p className="mi-muted mi-pad">{q ? t("chat.noMatch") : t("chat.empty")}</p>}
        {convs.map((c) => (
          <div key={c.id} className={`mi-conv${c.id === activeId ? " act" : ""}`}>
            <button type="button" className="mi-conv-open" onClick={() => onOpen(c.id)}>
              <span className="mi-conv-title">{c.title || t("chat.new")}</span>
              <small>{fmtDate(c.updated_at, lang)}</small>
            </button>
            <div className="mi-conv-acts">
              <button type="button" className="mi-icon" title={t("chat.rename")} aria-label={t("chat.rename")} onClick={() => onRename(c)}>
                ✎
              </button>
              <button type="button" className="mi-icon danger" title={t("chat.delete")} aria-label={t("chat.delete")} onClick={() => onDelete(c)}>
                🗑
              </button>
            </div>
          </div>
        ))}
      </div>
    </aside>
  );
}

/* ---------------- one message ---------------- */

function Sources({ citations, focus }) {
  const { t } = useMedIntel();
  if (!citations?.length) return null;
  return (
    <div className="mi-sources">
      <span className="mi-src-label">{t("chat.sources")}</span>
      <ul>
        {citations.map((c) => (
          <li key={c.id} id={`src-${c.id}`} className={focus === c.id ? "focus" : undefined}>
            <b className={`mi-src-tag ${c.type}`}>{c.id}</b>
            <span>
              {c.label || t(`src.${c.type}`)}
              {c.page ? ` · ${t("src.page", { n: c.page })}` : ""}
            </span>
            {c.url && (
              <a href={c.url} target="_blank" rel="noopener noreferrer">
                ↗
              </a>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function PlansInline({ plans }) {
  const { t, lang } = useMedIntel();
  return (
    <div className="mi-plans-mini">
      {plans?.map((p) => (
        <div key={p.id}>
          <b>{lang === "ar" ? p.name_ar : p.name_en}</b>
          <span>
            {fmtSar(p.price_sar, lang)} {t("pl.month")}
          </span>
          <small>
            {p.credits_per_period} {t("credits.left")}
          </small>
        </div>
      ))}
      <Link className="btn primary" href="/assistant/plans">
        {t("chat.plans")} <span className="ar" aria-hidden="true">→</span>
      </Link>
    </div>
  );
}

function Message({ m }) {
  const { t } = useMedIntel();
  const [focus, setFocus] = useState(null);
  const onCite = (id) => {
    setFocus(id);
    document.getElementById(`src-${id}`)?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
  };

  if (m.role === "user")
    return (
      <div className="mi-msg user">
        <div className="mi-bubble" dir="auto">
          {m.content}
        </div>
      </div>
    );

  const kind = m.kind;
  const special = { emergency: "emergency", withheld: "withheld", error: "error", plan_required: "plan" }[kind];
  return (
    <div className={`mi-msg bot${special ? ` ${special}` : ""}`}>
      <span className="mi-avatar" aria-hidden="true">
        <img src="/sedaapi-mark.png" alt="" />
      </span>
      <div className="mi-bubble">
        {kind === "emergency" && <p className="mi-badge hot">⚠ {t("chat.emergency")}</p>}
        {kind === "withheld" && <p className="mi-badge warn">{t("chat.withheld")}</p>}
        {["clarification", "app_help", "unavailable"].includes(kind) && <p className="mi-badge">{t(`kind.${kind}`)}</p>}
        {m.urgent?.map((u, i) => (
          <div key={i} className="mi-alert hot" role="alert">
            <b>{t("chat.urgent")}:</b> {u}
          </div>
        ))}
        {m.pending && !m.content ? (
          <p className="mi-typing">
            <span />
            <span />
            <span />
            <em>{t("chat.thinking")}</em>
          </p>
        ) : (
          <Markdown text={m.content} onCite={onCite} />
        )}
        {m.notice === "no_sources" && !m.pending && kind === "medical" && !m.citations?.length && <p className="mi-note">{t("chat.noSources")}</p>}
        {m.flags?.includes("citations_removed") && <p className="mi-note">{t("chat.citationsRemoved")}</p>}
        {m.flags?.includes("interpretation_removed") && <p className="mi-note">{t("chat.interpretationRemoved")}</p>}
        {kind === "plan_required" && <PlansInline plans={m.plans} />}
        <Sources citations={m.citations} focus={focus} />
      </div>
    </div>
  );
}

/* ---------------- report upload in chat (FR-CHAT-008) ---------------- */

function DocChip({ d, onConfirm }) {
  const { t } = useMedIntel();
  const st = d.status;
  return (
    <div className={`mi-doc ${st}`}>
      <span className="mi-doc-ico" aria-hidden="true">
        {BUSY_DOC.includes(st) ? <span className="mi-spin sm" /> : st === "ready" ? "✓" : st === "needs_confirmation" ? "!" : "✕"}
      </span>
      <span className="mi-doc-txt">
        <b dir="auto">{d.filename}</b>
        <small>{d.localError ? d.localError : t(`up.${st}`)}</small>
      </span>
      {st === "needs_confirmation" && (
        <button type="button" className="mi-link" onClick={() => onConfirm(d)}>
          {t("up.confirm")}
        </button>
      )}
    </div>
  );
}

/* ---------------- page ---------------- */

function Chat() {
  const { t, me, setCredits, refresh } = useMedIntel();
  const router = useRouter();
  const activeId = typeof router.query.c === "string" ? router.query.c : null;

  const [convs, setConvs] = useState([]);
  const [convState, setConvState] = useState({ loading: true, error: null });
  const [q, setQ] = useState("");
  const [sideOpen, setSideOpen] = useState(false);

  const [messages, setMessages] = useState([]);
  const [msgState, setMsgState] = useState({ loading: false, error: null });
  const [docs, setDocs] = useState([]);
  const [confirmDoc, setConfirmDoc] = useState(null);

  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState(null);
  const abortRef = useRef(null);
  const scrollRef = useRef(null);
  const fileRef = useRef(null);
  const taRef = useRef(null);
  const skipLoadRef = useRef(null);

  /* chat list, with search */
  const loadConvs = useCallback(async () => {
    setConvState((s) => ({ ...s, loading: true, error: null }));
    try {
      const r = await api(`/v1/conversations${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`);
      setConvs(r.items || []);
      setConvState({ loading: false, error: null });
    } catch (e) {
      setConvState({ loading: false, error: e });
    }
  }, [q]);

  useEffect(() => {
    const id = setTimeout(loadConvs, q ? 300 : 0);
    return () => clearTimeout(id);
  }, [loadConvs, q]);

  /* open a chat */
  useEffect(() => {
    if (!activeId) {
      setMessages([]);
      setDocs([]);
      return;
    }
    if (skipLoadRef.current === activeId) return; // just created while sending: messages are already on screen
    let live = true;
    setMsgState({ loading: true, error: null });
    Promise.all([api(`/v1/conversations/${activeId}`), api(`/v1/patients/${me.patient_id}/documents`)])
      .then(([c, ds]) => {
        if (!live) return;
        setMessages(c.messages.map((m) => ({ ...m })));
        setDocs((ds || []).filter((d) => d.conversation_id === activeId));
        setMsgState({ loading: false, error: null });
      })
      .catch((e) => live && setMsgState({ loading: false, error: e }));
    return () => {
      live = false;
    };
  }, [activeId, me.patient_id]);

  /* keep the newest message in view (scroll only the message list, never the page) */
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  /* poll reports that are still being read */
  useEffect(() => {
    const busy = docs.filter((d) => BUSY_DOC.includes(d.status) && d.status !== "uploading");
    if (!busy.length) return;
    const id = setTimeout(async () => {
      const fresh = await Promise.all(busy.map((d) => api(`/v1/documents/${d.id}`).catch(() => d)));
      setDocs((all) => all.map((d) => fresh.find((f) => f.id === d.id) || d));
      if (fresh.some((f) => f.status === "failed")) refresh(); // refund shows in the balance
    }, 2000);
    return () => clearTimeout(id);
  }, [docs, refresh]);

  const openConv = (id) => {
    setSideOpen(false);
    setSendError(null);
    router.push({ pathname: "/assistant", query: id ? { c: id } : {} }, undefined, { shallow: true });
  };

  const ensureConv = async () => {
    if (activeId) return activeId;
    const c = await api("/v1/conversations", { method: "POST", body: {} });
    skipLoadRef.current = c.id;
    await router.replace({ pathname: "/assistant", query: { c: c.id } }, undefined, { shallow: true });
    return c.id;
  };

  const patchLast = (fn) =>
    setMessages((ms) => {
      const copy = ms.slice();
      copy[copy.length - 1] = fn({ ...copy[copy.length - 1] });
      return copy;
    });

  const send = async (content) => {
    const body = (content ?? text).trim();
    if (!body || sending) return;
    setSending(true);
    setSendError(null);
    setText("");
    const key = newKey();
    setMessages((ms) => [...ms, { id: `u-${key}`, role: "user", content: body }, { id: `a-${key}`, role: "assistant", kind: "medical", content: "", pending: true }]);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const convId = await ensureConv();
      await streamMessage(
        convId,
        body,
        key,
        (name, data) => {
          switch (name) {
            case "emergency":
              return patchLast((m) => ({ ...m, kind: "emergency", content: data.content }));
            case "urgent":
              return patchLast((m) => ({ ...m, urgent: [...(m.urgent || []), data.content] }));
            case "notice":
              return patchLast((m) => ({ ...m, notice: data.code }));
            case "delta":
              return patchLast((m) => ({ ...m, content: m.content + data.text }));
            case "replace":
            case "withheld":
              return patchLast((m) => ({ ...m, kind: "withheld", content: data.content, citations: [] }));
            case "plan_required":
              return patchLast((m) => ({ ...m, kind: "plan_required", content: data.content, plans: data.plans }));
            case "citations":
              return patchLast((m) => ({ ...m, citations: data.citations, flags: data.flags }));
            case "error":
              return patchLast((m) => ({ ...m, kind: "error", content: data.content || t("chat.error") }));
            case "done":
              setCredits(data.credits);
              return patchLast((m) => ({ ...m, id: data.message_id || m.id, kind: data.kind || m.kind, pending: false }));
            default:
              return undefined;
          }
        },
        ctrl.signal
      );
      patchLast((m) => ({ ...m, pending: false }));
      loadConvs();
    } catch (e) {
      setSendError(e);
      setMessages((ms) => ms.slice(0, -1)); // drop the empty answer, keep the question
      if (e.status === 0 || e.status === 429) setText(body);
    } finally {
      setSending(false);
      abortRef.current = null;
    }
  };

  const stop = () => {
    abortRef.current?.abort();
    patchLast((m) => ({ ...m, pending: false }));
  };

  const upload = async (file) => {
    if (!file) return;
    setSendError(null);
    if (file.size > 20 * 1024 * 1024) {
      setDocs((d) => [...d, { id: `tmp-${newKey()}`, filename: file.name, status: "rejected", localError: t("up.tooBig") }]);
      return;
    }
    const tmp = { id: `tmp-${newKey()}`, filename: file.name, status: "uploading" };
    setDocs((d) => [...d, tmp]);
    try {
      const convId = await ensureConv();
      const form = new FormData();
      form.append("file", file);
      form.append("conversation_id", convId);
      const d = await api(`/v1/patients/${me.patient_id}/documents`, { method: "POST", form });
      setDocs((all) => all.map((x) => (x.id === tmp.id ? d : x)));
      refresh();
      loadConvs();
    } catch (e) {
      setDocs((all) => all.map((x) => (x.id === tmp.id ? { ...x, status: "rejected", localError: errorText(e, t) } : x)));
    }
  };

  const delConv = async (c) => {
    if (!window.confirm(t("chat.deleteQ"))) return;
    try {
      await api(`/v1/conversations/${c.id}`, { method: "DELETE" });
      setConvs((cs) => cs.filter((x) => x.id !== c.id));
      if (c.id === activeId) openConv(null);
    } catch (e) {
      setConvState((s) => ({ ...s, error: e }));
    }
  };

  const renameConv = async (c) => {
    const title = window.prompt(t("chat.rename"), c.title || "");
    if (!title?.trim()) return;
    try {
      await api(`/v1/conversations/${c.id}`, { method: "PATCH", body: { title: title.trim() } });
      setConvs((cs) => cs.map((x) => (x.id === c.id ? { ...x, title: title.trim() } : x)));
    } catch (e) {
      setConvState((s) => ({ ...s, error: e }));
    }
  };

  const onKey = (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  };

  useEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 180) + "px";
  }, [text]);

  const c = me.credits;
  const title = convs.find((x) => x.id === activeId)?.title;

  return (
    <div className="mi-chat">
      <Sidebar
        convs={convs}
        loading={convState.loading && !convs.length}
        error={convState.error}
        q={q}
        setQ={setQ}
        activeId={activeId}
        onOpen={openConv}
        onNew={() => openConv(null)}
        onDelete={delConv}
        onRename={renameConv}
        onRetry={loadConvs}
        open={sideOpen}
        onClose={() => setSideOpen(false)}
      />
      {sideOpen && <button type="button" className="mi-scrim" aria-label="Close" onClick={() => setSideOpen(false)} />}

      <section className="mi-thread" aria-label={t("nav.chat")}>
        <div className="mi-thread-head">
          <button type="button" className="mi-ghost mi-menu" onClick={() => setSideOpen(true)}>
            ☰ {t("chat.menu")}
          </button>
          <h1 dir="auto">{title || t("chat.new")}</h1>
        </div>

        {c.balance <= 0 ? (
          <div className="mi-alert warn">
            {t("credits.out")} <Link href="/assistant/plans">{t("chat.plans")} →</Link>
          </div>
        ) : c.low ? (
          <div className="mi-alert warn">
            {t("credits.low")} · {c.balance} {t("credits.left")} <Link href="/assistant/plans">{t("chat.plans")} →</Link>
          </div>
        ) : null}

        <div className="mi-scroll" ref={scrollRef}>
          {msgState.loading && <Spinner label={t("chat.loading")} />}
          {msgState.error && <ErrorBox error={msgState.error} onRetry={() => router.replace(router.asPath)} />}
          {!msgState.loading && !messages.length && !msgState.error && (
            <div className="mi-hello">
              <img src="/sedaapi-mark.png" alt="" width="64" height="64" />
              <h2>{t("chat.hello")}</h2>
              <p className="mi-muted">{t("chat.helloSub")}</p>
              <div className="mi-suggest">
                {["chat.s1", "chat.s2", "chat.s3", "chat.s4"].map((k) => (
                  <button key={k} type="button" onClick={() => send(t(k))} dir="auto">
                    {t(k)}
                  </button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m) => (
            <Message key={m.id} m={m} />
          ))}
        </div>

        <div className="mi-composer-wrap">
          {!!docs.length && (
            <div className="mi-docs">
              {docs.map((d) => (
                <DocChip key={d.id} d={d} onConfirm={async (x) => setConfirmDoc(await api(`/v1/documents/${x.id}`))} />
              ))}
            </div>
          )}
          <ErrorBox error={sendError} />
          <form
            className="mi-composer"
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <button type="button" className="mi-attach" title={t("chat.attach")} aria-label={t("chat.attach")} onClick={() => fileRef.current?.click()}>
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21.44 11.05l-9.19 9.19a6 6 0 01-8.49-8.49l9.19-9.19a4 4 0 015.66 5.66l-9.2 9.19a2 2 0 01-2.83-2.83l8.49-8.48" />
              </svg>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept={ACCEPT}
              hidden
              onChange={(e) => {
                upload(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <textarea ref={taRef} rows={1} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKey} placeholder={t("chat.placeholder")} dir="auto" maxLength={4000} aria-label={t("chat.placeholder")} />
            {sending ? (
              <button type="button" className="mi-send stop" onClick={stop} aria-label={t("chat.stop")}>
                ■
              </button>
            ) : (
              <button type="submit" className="mi-send" disabled={!text.trim()} aria-label={t("chat.send")}>
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 12h14M13 6l6 6-6 6" />
                </svg>
              </button>
            )}
          </form>
          <p className="mi-foot">
            {t("chat.cost", { n: c.cost_answer })} · {t("up.rules", { n: c.cost_report })}
            <br />
            {t("chat.disclaimer")}
          </p>
        </div>
      </section>

      {confirmDoc && (
        <ConfirmValues
          doc={confirmDoc}
          onClose={() => setConfirmDoc(null)}
          onDone={async () => {
            const fresh = await api(`/v1/documents/${confirmDoc.id}`);
            setDocs((all) => all.map((d) => (d.id === fresh.id ? fresh : d)));
            setConfirmDoc(null);
          }}
        />
      )}
    </div>
  );
}

export default function AssistantPage() {
  return (
    <AppShell titleKey="nav.chat" full>
      <Chat />
    </AppShell>
  );
}
