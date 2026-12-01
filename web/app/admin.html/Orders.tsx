"use client";
// The owner desk's Orders tab, the live order screen, as a typed React component. Same tiles, filters, board and list,
// order cards, buttons, beeps and banners as the old page (fetchOrders, renderOrders, renderBoard, orderCard, payRow).
// Its controls (tiles, filters, outlet, view, sound, phone alerts) sit in the bar above the list: the frame (OwnerDesk.tsx)
// passes that element and we draw into it.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { api } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { auth, Empty, failure, Icon, Skeleton, type Desk } from "./desk";

type Order = components["schemas"]["OrderOut"];
type Stats = components["schemas"]["StatsOut"];
type Status = Order["status"];
export type Alerts = { configured: boolean } | null;

const FILTERS: [string, string][] = [["active", "Active"], ["delivered", "Delivered"], ["cancelled", "Cancelled"], ["all", "All"]];
const STEPS: [Status, string][] = [["new", "New"], ["confirmed", "Confirmed"], ["out", "On the way"], ["delivered", "Delivered"]];
const LANES: [Status, string, string, string, string][] = [
  ["new", "New", "bell", "No new orders", "🍵"], ["confirmed", "Making", "cup", "Nothing being made", "🫖"], ["out", "On the way", "pin", "Nothing on the road", "🛵"]];

// Kept for the whole visit, as the old page's globals: the filter, the outlet, the last list (shown in the bar while loading).
let filt = "active";
let outF = "";
let last: { orders: Order[]; stats: Stats | null; drawn: boolean } = { orders: [], stats: null, drawn: false };
const readView = () => { try { return sessionStorage.getItem("ov") || "board"; } catch { return "board"; } };

/** Some databases send times without a zone: they are always UTC. */
const utc = (t: string) => new Date(/(Z|[+-]\d\d:?\d\d)$/.test(t) ? t : t + "Z");
function ago(t: string) {
  const m = Math.floor((Date.now() - +utc(t)) / 60000);
  if (isNaN(m)) return "";
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h} h ago` : `${Math.floor(h / 24)} d ago`;
}
const fmtMin = (m: number) => (m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.floor(m / 1440)} d`);
function waitInfo(o: Order) {
  if (o.status === "delivered" || o.status === "cancelled") return null;
  let m = Math.floor((Date.now() - +utc(o.status_at || o.created_at)) / 60000);
  if (isNaN(m) || m < 0) m = 0;
  return { cls: m >= 20 ? "red" : m >= 10 ? "amber" : "", txt: fmtMin(m) };
}
function waText(o: Order) {
  const f = (o.customer_name || "there").split(" ")[0];
  const s = o.status === "out" ? "is on its way 🛵" : o.status === "confirmed" ? "is confirmed and being made 🍵" : o.status === "delivered" ? "was delivered. Thank you! 💗" : "is received";
  return `Hi ${f}, LATCHA here. Your order #${o.id} ${s}`;
}
function beep() {
  try {
    const a = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    const o = a.createOscillator(), g = a.createGain();
    o.type = "sine"; o.frequency.value = 880; g.gain.value = 0.08; o.connect(g); g.connect(a.destination); o.start();
    setTimeout(() => { o.frequency.value = 1175; }, 150);
    setTimeout(() => { o.stop(); void a.close(); }, 340);
  } catch { /* no sound on this device */ }
}
const inFilter = (o: Order) => (filt === "all" ? true : filt === "active" ? o.status === "new" || o.status === "confirmed" || o.status === "out" : o.status === filt);

function Contact({ o }: { o: Order }) {
  const ph = String(o.phone || "").replace(/\D/g, ""), wa = ph.length === 10 ? "91" + ph : ph;
  const q = encodeURIComponent(`${o.address || ""}, ${o.city || ""}`);
  return (
    <div className="cbtns">
      <a className="cbtn" href={`tel:${o.phone}`}><Icon name="phone" />Call</a>
      {wa && <a className="cbtn wa" href={`https://wa.me/${wa}?text=${encodeURIComponent(waText(o))}`} target="_blank" rel="noopener"><Icon name="chat" />WhatsApp</a>}
      {o.address && <a className="cbtn" href={`https://www.google.com/maps/search/?api=1&query=${q}`} target="_blank" rel="noopener"><Icon name="pin" />Map</a>}
    </div>
  );
}

function PayRow({ o, markPaid }: { o: Order; markPaid: () => void }) {
  const paid = o.payment_status === "paid";
  const lab = paid ? "Paid" : o.payment_status === "demo" ? "DEMO – no money received" : o.payment_status === "pending" ? "Waiting for payment" : o.payment_status === "failed" ? "Payment failed" : "Pay at delivery";
  const cls = paid ? "ok" : o.payment_status === "unpaid" ? "" : o.payment_status === "failed" ? "bad" : "warn";
  const text = (o.fam_discount ? `Fam free drink −₹${o.fam_discount} · ` : "") + (o.amount != null ? `₹${o.amount} · ` : "") + (o.payment_method === "upi" ? "UPI · " : "") + lab;
  return (
    <div className="row payrow" style={{ justifyContent: "flex-start", marginTop: 12 }}>
      <span className={`badge ${cls}`}>{text}</span>
      {!paid && <button className="o sm" onClick={markPaid}>Mark as paid</button>}
    </div>
  );
}

function OrderCard({ o, isNew, compact, setStatus, markPaid }:
  { o: Order; isNew: boolean; compact?: boolean; setStatus: (o: Order, s: Status) => void; markPaid: (o: Order) => void }) {
  const idx = STEPS.map((s) => s[0]).indexOf(o.status), wi = waitInfo(o);
  const acts: ReactNode[] = [];
  if (o.status === "new") acts.push(<button key="c" onClick={() => setStatus(o, "confirmed")}>Confirm order</button>);
  if (o.status === "confirmed") acts.push(<button key="o" onClick={() => setStatus(o, "out")}>Send out for delivery</button>);
  if (o.status === "confirmed" || o.status === "out")
    acts.push(<button key="d" className={o.status === "out" ? undefined : "o sm"} onClick={() => setStatus(o, "delivered")}>Mark delivered</button>);
  if (o.status === "new" || o.status === "confirmed" || o.status === "out")
    acts.push(<button key="x" className="o sm" onClick={() => { if (confirm(`Cancel order #${o.id}?`)) setStatus(o, "cancelled"); }}>Cancel order</button>);
  return (
    <div className={`card oc st-${o.status}${isNew ? " fresh" : ""}${wi && wi.cls ? ` w-${wi.cls}` : ""}`}>
      <div className="oh">
        <div className="onum">#{o.id}</div>
        <div className="who"><b>{o.customer_name}</b>
          <div className="row2"><span className="age"><Icon name="clock" />{ago(o.created_at)}</span>{wi && <span className={`wait ${wi.cls}`} title="Time in this step">{wi.txt}</span>}</div>
        </div>
        {/* keyed by status: when the order moves on, the menu shows its new step */}
        <select key={o.status} aria-label="Status" className="sel" defaultValue={o.status} onChange={(e) => setStatus(o, e.target.value as Status)}>
          {(["new", "confirmed", "out", "delivered", "cancelled"] as const).map((x) => <option key={x} value={x}>{x === "out" ? "on the way" : x}</option>)}
        </select>
      </div>
      {!compact && (
        <div className="steps">
          {o.status === "cancelled" ? <span className="badge bad">Cancelled</span> : STEPS.map(([, label], k) => [
            k ? <div key={`l${k}`} className={k <= idx ? "ln d" : "ln"}></div> : null,
            <div key={`s${k}`} className={"s" + (k <= idx ? " d" : "") + (k === idx ? " cur" : "")}><i><Icon name="check" /></i><span>{label}</span></div>,
          ])}
        </div>
      )}
      <div className="info">
        <div className="ln2"><span className="ic"><Icon name="phone" /></span><div className="t"><a href={`tel:${o.phone}`}>{o.phone}</a></div></div>
        <div className="ln2"><span className="ic"><Icon name="pin" /></span><div className="t">{o.outlet_name || o.city}</div></div>
        <div className="ln2"><span className="ic"><Icon name="home" /></span><div className="t">{o.address}</div></div>
      </div>
      <Contact o={o} />
      <div className="items">{o.lines.map((l, k) => <span key={k}><em>{l.quantity}</em>{l.item_name}</span>)}</div>
      {o.notes && <div className="note">Note: {o.notes}</div>}
      <div className="ots">{utc(o.created_at).toLocaleString()}</div>
      <PayRow o={o} markPaid={() => markPaid(o)} />
      <div className="acts">{acts}</div>
    </div>
  );
}

function Board({ shown, fresh, card }: { shown: Order[]; fresh: Record<number, 1>; card: (o: Order, isNew: boolean, compact: boolean) => ReactNode }) {
  const at = (o: Order) => +utc(o.status_at || o.created_at);
  return (
    <div className="board">
      {LANES.map(([st, title, icon, none, em]) => {
        const rows = shown.filter((o) => o.status === st).sort((a, c) => at(a) - at(c));
        return (
          <section key={st} className={`lane l-${st}`} aria-label={title}>
            <h3><i><Icon name={icon} /></i>{title}<span className="cnt">{rows.length}</span></h3>
            {!rows.length && <div className="none"><big>{em}</big>{none}</div>}
            {rows.map((o) => card(o, !!fresh[o.id], true))}
          </section>
        );
      })}
    </div>
  );
}

type Props = {
  desk: Desk;
  bar: HTMLElement | null;                       // the bar above the list
  sound: boolean; setSound: (on: boolean) => void;
  alerts: Alerts;
  flash: (text: string) => void;                 // the banner above the list
  onLive: (newOrders: number) => void;           // the Orders tab badge and "Live · updated" in the header
};

export default function Orders({ desk, bar, sound, setSound, alerts, flash, onLive }: Props) {
  const [view, setView] = useState({ orders: last.orders, stats: last.stats, fresh: {} as Record<number, 1>, paint: 0 });
  const [loaded, setLoaded] = useState(false);     // this visit's first list has come (until then: the skeleton)
  const [failed, setFailed] = useState(false);
  const [mode, setMode] = useState(readView);      // "board" or "list"
  const [testing, setTesting] = useState(false);
  const seen = useRef(0), first = useRef(true), soundRef = useRef(sound);
  useEffect(() => { soundRef.current = sound; }, [sound]);
  const redraw = () => setView((v) => ({ ...v, fresh: {}, paint: v.paint + 1 }));

  // the old fetchOrders(silent): the list and the counters, a beep and a banner for new orders, the page title
  const fetchOrders = useCallback(async () => {
    const h = { headers: auth() };
    const [a, b] = await Promise.all([api.GET("/api/admin/orders", { params: { query: { limit: 200 } }, ...h }), api.GET("/api/admin/stats", h)]);
    if (!a.data || !b.data) { const bad = !a.data ? a : b; throw failure(bad.response, bad.error, desk); }
    const list = a.data, stats = b.data, ids: Record<number, 1> = {};
    const mx = Math.max(0, ...list.map((o) => o.id));
    const fresh = first.current ? [] : list.filter((o) => o.id > seen.current && o.status !== "cancelled");
    fresh.forEach((o) => { ids[o.id] = 1; });
    if (mx > seen.current) seen.current = mx;
    first.current = false;
    if (fresh.length) {
      if (soundRef.current) beep();
      flash(`New order${fresh.length > 1 ? "s" : ""}: ${fresh.map((o) => "#" + o.id).join(", ")}`);
    }
    document.title = (stats.new_orders ? `(${stats.new_orders}) ` : "") + "LATCHA Owner";
    last = { orders: list, stats, drawn: true };
    const a2 = document.activeElement;   // leave the list alone while a status menu in it is open
    if (a2 && a2.tagName === "SELECT" && a2.closest("#list")) return;
    setLoaded(true);
    setView((v) => ({ orders: list, stats, fresh: ids, paint: v.paint + 1 }));
  }, [desk, flash]);

  useEffect(() => {
    const get = (silent: boolean) => fetchOrders().catch((e: Error) => { if (!silent) { setFailed(true); desk.fail(e); } });
    void get(false);
    const timer = setInterval(() => { if (!document.hidden) void get(true); }, 12000);
    const onVisible = () => { if (!document.hidden) void get(true); };
    const onResize = () => { if (last.orders.length) redraw(); };
    document.addEventListener("visibilitychange", onVisible);
    addEventListener("resize", onResize);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); removeEventListener("resize", onResize); };
  }, [desk, fetchOrders]);

  useEffect(() => { onLive(view.stats?.new_orders || 0); }, [view.paint, view.stats, onLive]);

  const after = (call: Promise<{ response: Response; error?: unknown }>) =>
    call.then((r) => { if (!r.response.ok) throw failure(r.response, r.error, desk); return fetchOrders(); })
      .catch((e: Error) => desk.fail(e));
  const setStatus = (o: Order, status: Status) =>
    void after(api.PATCH("/api/admin/orders/{order_id}", { params: { path: { order_id: o.id } }, body: { status }, headers: auth() }));
  const markPaid = (o: Order) => void after(api.POST("/api/admin/orders/{order_id}/mark-paid", { params: { path: { order_id: o.id } }, headers: auth() }));

  const alertClick = () => {
    if (!alerts?.configured) {
      flash("Phone alerts: make a Telegram bot with @BotFather, message it once, then add TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in Vercel → Settings → Environment Variables and redeploy. New orders will then ping your phone instantly.");
      return;
    }
    setTesting(true);
    api.POST("/api/admin/alerts/test", { headers: auth() })
      .then((r) => { if (!r.response.ok) throw failure(r.response, r.error, desk); flash((r.data as { message: string }).message); })
      .catch((e: Error) => flash(e.message))
      .finally(() => setTesting(false));
  };

  const { orders, stats, fresh } = view, drawn = last.drawn || loaded;
  const n = (s: Status) => orders.filter((o) => o.status === s).length;
  const names = [...new Set(orders.map((o) => o.outlet_name).filter((x): x is string => !!x))];
  const outlet = names.includes(outF) ? outF : "";   // an outlet no longer in the list shows all, as before
  const shown = orders.filter((o) => inFilter(o) && (!outlet || o.outlet_name === outlet));
  const board = mode === "board" && typeof window !== "undefined" && window.innerWidth >= 1000 && filt === "active";
  const card = (o: Order, isNew: boolean, compact = false) =>
    <OrderCard key={o.id} o={o} isNew={isNew} compact={compact} setStatus={setStatus} markPaid={markPaid} />;
  const st = stats;
  const tiles: [string, string | number, boolean, string, string][] = [
    ["New", st?.new_orders || 0, (st?.new_orders || 0) > 0, "bell", ""], ["Being made", st?.being_made || 0, false, "cup", "k-made"],
    ["Waiting for payment", st?.awaiting_payment || 0, false, "hourglass", "k-pay"], ["Today", st?.today_orders || 0, false, "sun", ""],
    ["Paid today", "₹" + (st?.today_paid || 0), false, "rupee", "k-paid"]];

  const controls = (
    <>
      <div className="stats" id="stats">
        {drawn && tiles.map(([label, value, hot, icon, cls]) => (
          <div key={label} className={`stat ${cls}${hot ? " hot" : ""}`}><i className="si"><Icon name={icon} /></i><div><b>{String(value)}</b><span className="l">{label}</span></div></div>
        ))}
      </div>
      <div className="row barrow">
        <div className="chips scroll" id="chips" role="group" aria-label="Show orders">
          {drawn && FILTERS.map(([f, label]) => {
            const c = f === "all" ? orders.length : f === "active" ? n("new") + n("confirmed") + n("out") : n(f as Status);
            return <button key={f} type="button" className={f === filt ? "on" : ""} aria-pressed={f === filt} onClick={() => { filt = f; redraw(); }}>{`${label} · ${c}`}</button>;
          })}
        </div>
        <div className="row" style={{ justifyContent: "flex-start", gap: 8 }}>
          <select id="outf" aria-label="Outlet" hidden={drawn && names.length < 2} value={outlet} onChange={(e) => { outF = e.target.value; redraw(); }}>
            {drawn && <option value="">All outlets</option>}
            {drawn && names.map((x) => <option key={x}>{x}</option>)}
          </select>
          <button className="o sm" id="vw" type="button" aria-pressed={drawn && mode === "board"} hidden={drawn && filt !== "active"}
            onClick={() => { const next = mode === "board" ? "list" : "board"; try { sessionStorage.setItem("ov", next); } catch { /* private mode */ } setMode(next); redraw(); }}>
            {drawn ? (mode === "board" ? "☰ List view" : "▦ Board view") : ""}
          </button>
          <button className="o sm" id="snd" type="button" aria-pressed={sound} onClick={() => { const on = !sound; setSound(on); if (on) beep(); }}>{sound ? "🔔 Sound on" : "🔔 Sound off"}</button>
          <button className="o sm" id="alertbtn" type="button" data-on={alerts?.configured ? "1" : ""} disabled={testing} onClick={alertClick}>
            {alerts === null ? "📲 Phone alerts" : alerts.configured ? "📲 Alerts on · send test" : "📲 Set up phone alerts"}
          </button>
        </div>
      </div>
    </>
  );

  let list: ReactNode;
  if (failed) list = null;   // the old page cleared the list and showed the error above it
  else if (!loaded) list = <Skeleton />;
  else if (board) list = <Board shown={shown} fresh={fresh} card={card} />;
  else if (!shown.length) list = filt === "active"
    ? <Empty em="🍵" h="All caught up" p="No active orders right now. New ones appear here by themselves." />
    : <Empty em="🧾" h="Nothing here yet" p="Orders will be listed here." />;
  else list = shown.map((o) => card(o, !!fresh[o.id]));

  return <>{bar && createPortal(controls, bar)}{list}</>;
}
