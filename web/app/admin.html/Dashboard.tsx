"use client";
// The owner desk's Dashboard tab, as a typed React component. Same tiles, charts, lists, notes and texts as the old page
// (renderDash in site/admin.html; scripts/import-legacy.mjs stops the build if that changes without this file).
import { Fragment, useEffect, useState, type ReactNode } from "react";
import { api } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { act, auth, handOff, Icon, Skeleton, type Desk } from "./desk";

type Dash = components["schemas"]["DashOut"];

// Kept for the whole visit, as the old page's dday and dmet: coming back to the tab shows the same period and chart.
let period = 7;
let metric: "sales" | "orders" = "sales";

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WD = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const inr = (n: number | null | undefined) => "₹" + Number(n || 0).toLocaleString("en-IN");
const dshort = (s: string) => { const p = s.split("-"); return `${+p[2]} ${MON[+p[1] - 1]}`; };
const hlabel = (h: number) => `${h % 12 || 12}${h < 12 ? " AM" : " PM"}`;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const top = (vals: number[]) => vals.reduce((best, v, k) => (v > vals[best] ? k : best), 0);

const Change = ({ v }: { v: number | null | undefined }) =>
  v == null ? null : <span className={v >= 0 ? "dchg up" : "dchg dn"}>{(v >= 0 ? "▲ " : "▼ ") + Math.abs(v)}%</span>;

function Bars({ vals, tips, hi, tall }: { vals: number[]; tips: string[]; hi: number; tall?: boolean }) {
  const mx = Math.max(...vals, 1);
  return (
    <div className={tall ? "dbars tall" : "dbars"} role="img" aria-label="Bar chart">
      {vals.map((v, i) => <i key={i} className={i === hi ? "hi" : undefined} style={{ height: `${Math.max(3, Math.round((v * 100) / mx))}%` }} title={tips[i]}></i>)}
    </div>
  );
}

type Row = { n: string; v: number; t: string; s?: string };
function Rows({ rows, rank }: { rows: Row[]; rank?: boolean }) {
  const mx = Math.max(...rows.map((r) => r.v), 1);
  return rows.map((r, k) => (
    <div className="hb" key={k}>
      <span className={rank && k < 3 ? `rk r${k + 1}` : "rk"}>{rank ? k + 1 : "•"}</span>
      <span className="n" title={r.n}>{r.n}</span>
      <div className="tr"><i style={{ width: `${Math.max(2, Math.round((r.v * 100) / mx))}%` }}></i></div>
      <em>{r.t}{r.s ? <small>{r.s}</small> : null}</em>
    </div>
  ));
}

const Card = ({ icon, title, sub, wide, children }: { icon: string; title: string; sub: ReactNode; wide?: boolean; children: ReactNode }) => (
  <div className="card" style={wide ? { gridColumn: "1/-1" } : undefined}>
    <h3 className="dh"><i className="hic"><Icon name={icon} /></i>{title}</h3><p className="dsub">{sub}</p>{children}
  </div>
);
const KeyValues = ({ rows }: { rows: [string, ReactNode][] }) => rows.map(([k, v]) => <div className="dkv" key={k}><span>{k}</span><b>{v}</b></div>);

function Charts({ d, desk, reload }: { d: Dash; desk: Desk; reload: (days: number) => void }) {
  const [, redraw] = useState(0);
  const h = d.head, c = d.customers, p = d.payments, days = d.daily;
  const exportCsv = async () => {
    const days = period;
    try {
      const r = await fetch(`/api/admin/export.csv?days=${days}`, { headers: auth() });
      if (!r.ok) throw new Error("Could not export. Please try again.");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(await r.blob());
      a.download = `latcha-orders-last-${days}-days.csv`;
      document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    } catch (e) { desk.fail(e instanceof Error ? e : new Error("Request failed")); }
  };

  const tiles: [string, ReactNode, string, string][] = [
    [inr(h.sales), <>Sales<Change v={h.sales_change} /></>, "rupee", "big"],
    [String(h.orders), <>Orders<Change v={h.orders_change} /></>, "bag", "k-made"],
    [inr(h.collected), "Collected (paid)", "check", "k-paid"],
    [inr(h.average_order), "Average order", "trend", "k-pay"],
    [h.avg_delivery_minutes == null ? "–" : `${h.avg_delivery_minutes} min`,
      <>Avg time to deliver{h.delivered_timed ? <> <span className="dchg">(from {h.delivered_timed})</span></> : null}</>, "clock", ""],
    [`${h.repeat_rate}%`, "Repeat customers", "heart", ""],
  ];

  const vals = days.map((x) => (metric === "sales" ? x.sales : x.orders)), big = top(vals);
  const hv = d.hours.map((x) => x.orders), hm = top(hv);
  const wv = d.weekdays.map((x) => x.orders), wm = top(wv);
  const notes = [`Sales is the value of orders placed. Collected is only what is marked Paid. Delivered ${h.delivered}, cancelled ${h.cancelled} (${h.cancel_rate}% of orders placed).`];
  if (h.unpriced_orders) notes.push(`${h.unpriced_orders} order${h.unpriced_orders === 1 ? " has" : "s have"} no price (a dish had no price when it was ordered), so ${h.unpriced_orders === 1 ? "it adds" : "they add"} no rupees above. Set prices in Menu.`);
  if (d.pending_reviews) notes.push(`${d.pending_reviews} review${d.pending_reviews === 1 ? " is" : "s are"} waiting for your approval in Reviews.`);

  return (
    <>
      <div className="row barrow">
        <div className="chips" role="group" aria-label="Period">
          {[7, 30, 90].map((n) => (
            <button key={n} type="button" data-d={n} className={n === period ? "on" : undefined} aria-pressed={n === period}
              onClick={() => { period = n; reload(n); }}>Last {n} days</button>
          ))}
        </div>
        <span className="mute">{dshort(d.from_date)} – {dshort(d.to_date)}</span>
        <button type="button" className="o sm" id="dcsv" onClick={exportCsv}>⬇ Export orders (CSV)</button>
      </div>
      <div className="stats">
        {tiles.map(([value, label, icon, cls]) => (
          <div className={`stat ${cls}`} key={icon}><i className="si"><Icon name={icon} /></i><div><b>{value}</b><span className="l">{label}</span></div></div>
        ))}
      </div>
      {!h.orders && <div className="card empty"><div className="em">📈</div><h3>No orders in this period yet</h3><p>Numbers fill in as orders come.</p></div>}
      <div className="dgrid">
        <div className="card" style={{ gridColumn: "1/-1" }}>
          <div className="row">
            <div><h3 className="dh"><i className="hic"><Icon name="trend" /></i>By day</h3><p className="dsub" style={{ margin: 0 }}>Cancelled orders are left out. Hover or tap a bar for the day.</p></div>
            <div className="chips" role="group" aria-label="Chart shows">
              {(["sales", "orders"] as const).map((m) => (
                <button key={m} type="button" data-m={m} className={metric === m ? "on" : undefined} onClick={() => { metric = m; redraw((x) => x + 1); }}>
                  {m === "sales" ? "₹ Sales" : "Orders"}
                </button>
              ))}
            </div>
          </div>
          <div style={{ marginTop: 14 }}>
            <Bars vals={vals} tips={days.map((x) => `${dshort(x.date)}: ${inr(x.sales)} · ${plural(x.orders, "order")}`)} hi={vals[big] > 0 ? big : -1} />
            <div className="dlab"><span>{dshort(days[0].date)}</span><span>{dshort(days[Math.floor(days.length / 2)].date)}</span><span>{dshort(days[days.length - 1].date)}</span></div>
          </div>
        </div>
        <Card icon="cup" title="Top dishes" sub="By number of cups sold.">
          {d.dishes.length ? <Rows rank rows={d.dishes.map((x) => ({ n: x.name, v: x.quantity, t: `${x.quantity} sold`, s: x.sales ? inr(x.sales) : "" }))} /> : <p className="mute">Nothing sold yet.</p>}
        </Card>
        <Card icon="clock" title="Busy hours" sub={hv[hm] ? `Busiest: ${hlabel(hm)} to ${hlabel((hm + 1) % 24)} (${plural(hv[hm], "order")}). Indian time.` : "No orders yet."}>
          <Bars tall vals={hv} tips={d.hours.map((x) => `${hlabel(x.hour)}: ${plural(x.orders, "order")}`)} hi={hv[hm] ? hm : -1} />
          <div className="dlab"><span>12 AM</span><span>6 AM</span><span>12 PM</span><span>6 PM</span><span>11 PM</span></div>
        </Card>
        <Card icon="trend" title="Best weekday" sub={wv[wm] ? `Strongest: ${WD[wm]} (${plural(wv[wm], "order")}, ${inr(d.weekdays[wm].sales)}).` : "No orders yet."}>
          <Bars tall vals={wv} tips={d.weekdays.map((x, k) => `${WD[k]}: ${plural(x.orders, "order")} · ${inr(x.sales)}`)} hi={wv[wm] ? wm : -1} />
          <div className="dlab">{d.weekdays.map((x) => <span key={x.day}>{x.day}</span>)}</div>
        </Card>
        <Card icon="pin" title="Outlets" sub="Orders and sales by shop.">
          {d.outlets.length ? <Rows rows={d.outlets.map((x) => ({ n: x.name, v: x.orders, t: plural(x.orders, "order"), s: x.sales ? inr(x.sales) : "" }))} /> : <p className="mute">No orders yet.</p>}
        </Card>
        <Card icon="card" title="How people pay" sub="Money you have, and money still to collect.">
          <KeyValues rows={([["UPI, paid", p.upi_paid], ["UPI, waiting for payment", p.upi_waiting], ["Pay at delivery, marked paid", p.cash_paid], ["Pay at delivery, to collect", p.cash_on_delivery]] as const)
            .map(([k, b]) => [k, `${b.orders} · ${inr(b.sales)}`])} />
        </Card>
        <Card icon="heart" title="Customers and Fam" sub="A customer is one mobile number.">
          <KeyValues rows={[["New customers", c.new], ["Came back (ordered before)", c.returning], ["Ordered 2 or more times now", c.ordered_twice_or_more],
            ["Fam free drinks given", h.fam_free_drinks], ["Rupees given away as free drinks", inr(h.fam_discount)]]} />
        </Card>
      </div>
      <p className="dnote">{notes.map((n, k) => <Fragment key={k}>{k > 0 && <br />}{n}</Fragment>)}</p>
    </>
  );
}

function Dashboard({ desk }: { desk: Desk }) {
  const [ask, setAsk] = useState({ days: period });   // a new object each time: even the same period loads again, as before
  const [d, setD] = useState<Dash | null>(null);   // null: loading (the old skeleton)
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    void act(desk, api.GET("/api/admin/dashboard", { params: { query: { days: ask.days } }, headers: auth() }), setD, () => setFailed(true));
  }, [desk, ask]);

  if (failed) return null;   // the old page cleared the list and showed the error above it
  if (!d) return <Skeleton desk={desk} />;
  return <Charts d={d} desk={desk} reload={(days) => { setD(null); setAsk({ days }); }} />;
}

handOff("LATCHA_DASH", (desk) => <Dashboard desk={desk} />);

/** Rendered once by the page so this module is part of its bundle; it draws nothing itself. */
export default function DashboardTab() { return null; }
