"use client";
// The owner desk's Outlets tab, as a typed React component. Same cards, switches, fields and texts as the old page
// (outletCard in site/admin.html; scripts/import-legacy.mjs stops the build if that changes without this file).
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { act, auth, clearError, failure, handOff, Skeleton, type Desk } from "./desk";

type Outlet = components["schemas"]["OutletAdminOut"];
type Item = components["schemas"]["MenuItemOut"];
type Patch = components["schemas"]["OutletPatch"];

const CATN: Record<string, string> = { classic: "Classic", cloud: "Cloud", soft: "Soft serve", float: "Float" };
const dot = (s: string) => "dot" + (/open/i.test(s) && !/soon/i.test(s) ? " ok" : /soon/i.test(s) ? " warn" : "");

function OutletCard({ start, items, desk }: { start: Outlet; items: Item[]; desk: Desk }) {
  const [o, setO] = useState(start);                            // what the server last said (badge)
  const [taking, setTaking] = useState(start.accepting_orders);
  const [soon, setSoon] = useState(start.coming_soon);
  const [ticked, setTicked] = useState(() => new Set(start.sold_out));
  const [soldCount, setSoldCount] = useState(start.sold_out.length);   // as before: counted from the server's answer
  const opens = useRef<HTMLInputElement>(null), closes = useRef<HTMLInputElement>(null), phone = useRef<HTMLInputElement>(null);

  const patch = (body: Patch, ok: (x: Outlet) => void, undo?: () => void) =>
    act(desk, api.PATCH("/api/admin/outlets/{outlet_id}", { params: { path: { outlet_id: o.id } }, body, headers: auth() }), ok, undo);
  const flip = (key: "accepting_orders" | "coming_soon", set: (v: boolean) => void) => (v: boolean) => {
    set(v); void patch({ [key]: v }, setO, () => set(!v));
  };
  const saveTimes = () => patch(
    { opens: opens.current?.value, closes: closes.current?.value, phone: phone.current?.value },
    (x) => { setO(x); clearError(); });
  const soldOut = (id: number, v: boolean) => {
    const tick = (on: boolean) => setTicked((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n; });
    tick(v);
    void act(desk, api.PUT("/api/admin/outlets/{outlet_id}/sold-out/{item_id}",
      { params: { path: { outlet_id: o.id, item_id: id } }, body: { sold_out: v }, headers: auth() }),
      (x) => { setSoldCount(x.sold_out.length); clearError(); }, () => tick(!v));
  };

  return (
    <div className="card">
      <div className="oi">
        <div className="pin"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 21s7-6.200 7-12a7 7 0 00-14 0c0 5.800 7 12 7 12z" /><circle cx="12" cy="9" r="2.500" /></svg></div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="row"><b>{o.name}</b><span className="badge"><i className={dot(o.status)}></i>{" " + o.status}</span></div>
          <div className="mute">{o.address}</div>
        </div>
      </div>
      <div className="tg">
        <label><input type="checkbox" className="sw" checked={taking} onChange={(e) => flip("accepting_orders", setTaking)(e.target.checked)} />{" Taking orders"}</label>
        <label><input type="checkbox" className="sw" checked={soon} onChange={(e) => flip("coming_soon", setSoon)(e.target.checked)} />{" Opening soon"}</label>
      </div>
      <div className="times">
        <label>Opens<input type="time" defaultValue={start.opens} aria-label="Opens" ref={opens} /></label>
        <label>Closes<input type="time" defaultValue={start.closes} aria-label="Closes" ref={closes} /></label>
        <label>Phone<input placeholder="Phone (10 digits)" defaultValue={start.phone || ""} aria-label="Outlet phone" inputMode="tel" ref={phone} /></label>
      </div>
      <div className="acts"><button className="o" onClick={saveTimes}>Save hours and phone</button></div>
      <details className="edit">
        <summary>{`Sold out at this outlet (${soldCount})`}</summary>
        {items.map((i) => (
          <div key={i.id} style={{ marginTop: 8 }}>
            <label><input type="checkbox" checked={ticked.has(i.id)} onChange={(e) => soldOut(i.id, e.target.checked)} />{` ${CATN[i.category] || i.category} · ${i.name}`}</label>
          </div>
        ))}
      </details>
    </div>
  );
}

function Outlets({ desk }: { desk: Desk }) {
  const [data, setData] = useState<{ outlets: Outlet[]; items: Item[] } | null>(null);   // null: still loading
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const h = { headers: auth() };
    Promise.all([api.GET("/api/admin/outlets", h), api.GET("/api/admin/menu", h)])   // both at once, as before
      .then(([a, b]) => {
        if (a.data && b.data) return setData({ outlets: a.data, items: b.data });
        const bad = a.data ? b : a;
        setFailed(true); desk.fail(failure(bad.response, bad.error, desk));
      })
      .catch((e) => { setFailed(true); desk.fail(e instanceof Error ? e : new Error("Request failed")); });
  }, [desk]);

  if (failed) return null;   // the old page cleared the list and showed the error above it
  if (!data) return <Skeleton desk={desk} />;
  return <>{data.outlets.map((o) => <OutletCard key={o.id} start={o} items={data.items} desk={desk} />)}</>;
}

handOff("LATCHA_OUTLETS", (desk) => <Outlets desk={desk} />);

/** Rendered once by the page so this module is part of its bundle; it draws nothing itself. */
export default function OutletsTab() { return null; }
