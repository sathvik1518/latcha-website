"use client";
// The owner desk's Loyalty tab, as a typed React component: Latcha points rules, customers, Latcha Fam.
// Same cards, fields, texts and moments as the old page (loadLoyalty, rulesCard, custCard and famRow in site/admin.html).
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { act, auth, clearError, Empty, failure, handOff, Icon, initial, Skeleton, type Desk } from "./desk";

type Rules = components["schemas"]["PointRules"];
type Customer = components["schemas"]["AdminCustomer"];
type Fam = components["schemas"]["FamMember"];
type Field = "signup_bonus" | "visit_points" | "redeem_points" | "redeem_rupees" | "birthday_points" | "comeback_days" | "comeback_points";

const FIELDS: [Field, string, string, number, number][] = [
  ["signup_bonus", "Welcome points", "Given once when a customer creates an account.", 0, 5000],
  ["visit_points", "Points per visit day", "Given once a day when a signed-in customer opens the site.", 0, 1000],
  ["redeem_points", "Points needed", "How many points make one reward.", 1, 100000],
  ["redeem_rupees", "Rupees off per reward", "Discount for each block of points at checkout.", 1, 5000],
  ["birthday_points", "Birthday points", "Given once a year when a customer opens the site on their birthday. 0 turns it off.", 0, 5000],
  ["comeback_days", "Comeback after (days)", "A customer away this many days or more gets the comeback points.", 2, 365],
  ["comeback_points", "Comeback points", "\"We miss you\" bonus on the first visit back. 0 turns it off.", 0, 5000],
];
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** A short message that clears itself, as the old ok.textContent + setTimeout. */
function useNote(): [string, (text: string, ms: number) => void] {
  const [note, setNote] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return [note, (text, ms) => { setNote(text); clearTimeout(timer.current); timer.current = setTimeout(() => setNote(""), ms); }];
}

function RulesCard({ start, desk }: { start: Rules; desk: Desk }) {
  const [on, setOn] = useState(start.enabled);
  const [vals, setVals] = useState(() => Object.fromEntries(FIELDS.map(([k]) => [k, String(start[k])])) as Record<Field, string>);
  const [ok, say] = useNote();
  const v = (k: Field) => parseInt(vals[k], 10) || 0;
  const patch = (body: components["schemas"]["PointRulesPatch"], done: () => void, undo?: () => void) =>
    act(desk, api.PATCH("/api/admin/loyalty", { body, headers: auth() }), done, undo);
  const toggle = (next: boolean) => {
    setOn(next);
    void patch({ enabled: next }, () => say(next ? "Points are on ✓" : "Points are paused ✓", 2200), () => setOn(!next));
  };
  const save = () => patch({
    signup_bonus: v("signup_bonus"), visit_points: v("visit_points"), redeem_points: Math.max(1, v("redeem_points")),
    redeem_rupees: Math.max(1, v("redeem_rupees")), birthday_points: v("birthday_points"),
    comeback_days: Math.max(2, v("comeback_days")), comeback_points: v("comeback_points"),
  }, () => { clearError(); say("Saved ✓ The website uses these numbers now.", 3000); });

  return (
    <div className="card lyr">
      <div className="row"><div>
        <h3 className="dh"><i className="hic"><Icon name="gift" /></i>Latcha points rules</h3>
        <p className="sub">Every number here is yours to change. The website follows them straight away.</p>
      </div></div>
      <label className="lysw"><input type="checkbox" className="sw" checked={on} onChange={(e) => toggle(e.target.checked)} />{" Points programme is on"}</label>
      <div className="lyg">
        {FIELDS.map(([k, label, hint, min, max]) => (
          <label key={k}>{label}<input type="number" min={String(min)} max={String(max)} step="1" value={vals[k]} aria-label={label} inputMode="numeric"
            onChange={(e) => setVals((s) => ({ ...s, [k]: e.target.value }))} /><small>{hint}</small></label>
        ))}
      </div>
      <div className="lyprev">
        <b>{`${v("redeem_points").toLocaleString("en-IN")} points = ₹${v("redeem_rupees")}`}</b>
        <span>{`A customer visiting every day earns that in about ${v("visit_points") ? `${Math.ceil(v("redeem_points") / v("visit_points"))} days` : "never (visit points are 0)"}.`}</span>
      </div>
      <div className="acts" style={{ marginTop: 14 }}><button type="button" onClick={save}>Save rules</button><span className="mute">{ok}</span></div>
    </div>
  );
}

function CustomerCard({ start, desk }: { start: Customer; desk: Desk }) {
  const [points, setPoints] = useState(start.points);
  const [ok, say] = useNote();
  const delta = useRef<HTMLInputElement>(null), note = useRef<HTMLInputElement>(null);
  const apply = () => {
    const d = delta.current!, n = note.current!, by = parseInt(d.value, 10);
    if (!by) return;
    void act(desk, api.POST("/api/admin/customers/{cid}/adjust", { params: { path: { cid: start.id } }, body: { delta: by, note: n.value.trim() }, headers: auth() }),
      (x) => { setPoints(x.points); d.value = ""; n.value = ""; clearError(); say("Done ✓", 2000); });
  };
  const c = start;
  const meta = `${plural(c.orders, "order")} · ${plural(c.visits, "visit day")}${c.last_visit ? ` · last ${c.last_visit}` : ""}`;
  return (
    <div className="card cu">
      <div className="cr">
        <div className="av">{initial(c.name)}</div>
        <div className="bd"><b>{c.name}</b><small><a href={`tel:${c.phone}`}>{c.phone}</a>{` · ${meta}`}</small></div>
        <div className="pts">{points.toLocaleString("en-IN")}<small>points</small></div>
      </div>
      <details className="edit">
        <summary>Add or remove points</summary>
        <div className="adj">
          <label>Points<input type="number" step="1" min="-100000" max="100000" placeholder="+100 or -50" aria-label="Points to add or remove" inputMode="numeric" ref={delta} /></label>
          <label style={{ flex: 2 }}>Reason<input maxLength={100} placeholder="Reason (optional)" aria-label="Reason" ref={note} /></label>
          <button type="button" className="o sm" onClick={apply}>Apply</button><span className="mute">{ok}</span>
        </div>
      </details>
    </div>
  );
}

function Customers({ start, desk }: { start: Customer[]; desk: Desk }) {
  const [rows, setRows] = useState({ list: start, paint: 0 });   // paint: each search draws fresh cards, as before
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const search = (q: string) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      void act(desk, api.GET("/api/admin/customers", { params: { query: { q: q.trim() } }, headers: auth() }),
        (list) => setRows((r) => ({ list, paint: r.paint + 1 })));
    }, 300);
  };
  return (
    <>
      <div className="lysec"><span>{`Customers · ${start.length}`}</span>
        <input type="search" placeholder="Search name or number" aria-label="Search customers" style={{ maxWidth: 230 }} onChange={(e) => search(e.target.value)} /></div>
      <div>
        {!rows.list.length && <Empty em="✦" h="No customers yet" p="People appear here when they create a Latcha Club account on the website." />}
        {rows.list.map((c) => <CustomerCard key={`${rows.paint}-${c.id}`} start={c} desk={desk} />)}
      </div>
    </>
  );
}

function FamRow({ f }: { f: Fam }) {
  return (
    <div className="card">
      <div className="fm">
        <div className="av"><Icon name="heart" /></div>
        <div className="bd"><a href={`tel:${f.phone}`}>{f.phone}</a><div className="mute">{`${f.sips} sips · ${f.delivered_orders} orders · ${f.rewards_used} free used`}</div></div>
        <span className={f.rewards_available ? "badge ok" : "badge"}>
          {f.rewards_available ? `🎁 ${f.rewards_available} free drink${f.rewards_available > 1 ? "s" : ""} ready` : `${f.to_next} to go`}
        </span>
      </div>
      <div style={{ marginTop: 14 }}>
        <div className="pearls" aria-hidden="true">
          {Array.from({ length: f.per_reward }, (_, i) => <i key={i} className={"pearl" + (i === f.per_reward - 1 ? " gift" : "") + (i < f.into_card ? " on" : "")}></i>)}
        </div>
      </div>
    </div>
  );
}

function Loyalty({ desk }: { desk: Desk }) {
  const [data, setData] = useState<{ rules: Rules; customers: Customer[]; fam: Fam[] } | null>(null);   // null: still loading
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const h = { headers: auth() };
    Promise.all([api.GET("/api/admin/loyalty", h), api.GET("/api/admin/customers", h), api.GET("/api/admin/fam", h)])   // all at once, as before
      .then(([a, b, c]) => {
        if (a.data && b.data && c.data) return setData({ rules: a.data, customers: b.data, fam: c.data });
        const bad = !a.data ? a : !b.data ? b : c;
        setFailed(true); desk.fail(failure(bad.response, bad.error, desk));
      })
      .catch((e) => { setFailed(true); desk.fail(e instanceof Error ? e : new Error("Request failed")); });
  }, [desk]);

  if (failed) return null;   // the old page cleared the list and showed the error above it
  if (!data) return <Skeleton desk={desk} />;
  return (
    <>
      <RulesCard start={data.rules} desk={desk} />
      <Customers start={data.customers} desk={desk} />
      <div className="lysec"><span>Latcha Fam · sips</span></div>
      {!data.fam.length ? <Empty em="💗" h="No Latcha Fam members yet" p="A mobile number joins after its first delivered order." /> : (
        <>
          <div className="card" style={{ display: "flex", gap: 12, alignItems: "center", padding: "14px 18px" }}>
            <span className="hic"><Icon name="gift" /></span>
            <span className="mute">{`Every drink delivered is 1 sip. ${data.fam[0].per_reward} sips = 1 free drink. Counted from orders you mark Delivered.`}</span>
          </div>
          {data.fam.map((f) => <FamRow key={f.phone} f={f} />)}
        </>
      )}
    </>
  );
}

handOff("LATCHA_FAM", (desk) => <Loyalty desk={desk} />);

/** Rendered once by the page so this module is part of its bundle; it draws nothing itself. */
export default function LoyaltyTab() { return null; }
