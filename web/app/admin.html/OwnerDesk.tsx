"use client";
// The whole owner desk, as typed React: the frame the old script's show(), load() and tab bar drew (soft background, top bar,
// welcome line, sign-in gate, tab bar, the bar above the list, search, error line, banner) and the tab that is open.
// Same markup, ids, classes and moments as site/admin.html (scripts/import-legacy.mjs stops the build if that page changes).
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api } from "@/lib/api/client";
import { session, type Desk } from "./desk";
import OwnerSignIn from "./OwnerSignIn";
import Orders, { type Alerts } from "./Orders";
import Dashboard from "./Dashboard";
import Reviews from "./Reviews";
import Menu from "./Menu";
import Outlets from "./Outlets";
import Loyalty from "./Loyalty";

type Tab = "orders" | "dash" | "reviews" | "menu" | "outlets" | "fam";
const COLS: Tab[] = ["orders", "reviews", "menu", "outlets"];   // tabs whose cards sit in columns (#list.cols)

const svg = (paths: ReactNode) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths}</svg>
);
const TABS: [Tab, string, ReactNode][] = [
  ["orders", "Orders", svg(<><path d="M6 2h12l2 4v14a2 2 0 01-2 2H6a2 2 0 01-2-2V6z" /><path d="M4 6h16" /><path d="M9 10a3 3 0 006 0" /></>)],
  ["dash", "Dashboard", svg(<><path d="M4 20V10" /><path d="M10 20V4" /><path d="M16 20v-7" /><path d="M22 20H2" /></>)],
  ["reviews", "Reviews", svg(<path d="M12 3l2.600 5.600 6.100.700-4.500 4.200 1.200 6L12 16.600 6.600 19.500l1.200-6L3.300 9.300l6.100-.700z" />)],
  ["menu", "Menu", svg(<><path d="M5 8h14l-1.600 12H6.600z" /><path d="M4 8h16" /><path d="M13 8l2-5" /></>)],
  ["outlets", "Outlets", svg(<><path d="M12 21s7-6.200 7-12a7 7 0 00-14 0c0 5.800 7 12 7 12z" /><circle cx="12" cy="9" r="2.500" /></>)],
  ["fam", "Loyalty", svg(<path d="M12 20s-7-4.400-7-10a4 4 0 017-2.600A4 4 0 0119 10c0 5.600-7 10-7 10z" />)],
];

export default function OwnerDesk({ scene }: { scene: string }) {
  const [on, setOn] = useState(false);                    // signed in
  const [tab, setTab] = useState<Tab>("orders");
  const [loadKey, setLoadKey] = useState(0);              // each load() draws the tab afresh
  const [err, setErr] = useState("");
  const [banner, setBanner] = useState<string | null>(null);
  const [query, setQuery] = useState("");                 // the menu search box
  const [liveShown, setLiveShown] = useState(false);
  const [live, setLive] = useState({ n: 0, text: "Live" });
  const [sound, setSound] = useState(false);
  const [alerts, setAlerts] = useState<Alerts>(null);
  const [welcome, setWelcome] = useState({ key: 0, in: false, gone: false });
  const [bar, setBar] = useState<HTMLElement | null>(null);
  const [chipsRow, setChipsRow] = useState<HTMLElement | null>(null);
  const loadRef = useRef(0), welT = useRef<ReturnType<typeof setTimeout>>(undefined), flashT = useRef<ReturnType<typeof setTimeout>>(undefined);

  const flash = useCallback((text: string) => {
    setBanner(text); clearTimeout(flashT.current); flashT.current = setTimeout(() => setBanner(null), 8000);
  }, []);

  // the old load(): the tab drawn afresh, error line and banner cleared, the right controls above the list
  const load = useCallback((t: Tab) => {
    setErr(""); setBanner(null);
    if (t === "menu") setQuery("");
    setLiveShown(t === "orders" && window.innerWidth >= 721);
    loadRef.current += 1; setLoadKey(loadRef.current);
  }, []);

  // the old show(): signed in, the welcome line comes and goes and the desk opens; signed out, the gate
  const show = useCallback((signedIn: boolean, t: Tab) => {
    setOn(signedIn); clearTimeout(welT.current);
    if (signedIn) {
      setWelcome((w) => ({ key: w.key + 1, in: true, gone: false }));
      welT.current = setTimeout(() => setWelcome((w) => ({ ...w, gone: true })), 3200);
      api.GET("/api/admin/alerts", { headers: { Authorization: `Bearer ${session.get()}` } })
        .then((r) => { if (r.data) setAlerts(r.data as Alerts); }).catch(() => {});
      load(t);
    } else {
      setWelcome((w) => ({ ...w, in: false, gone: false })); setLiveShown(false);
    }
  }, [load]);

  const tabRef = useRef(tab);
  useEffect(() => { tabRef.current = tab; }, [tab]);
  const out = useCallback(() => { session.set(""); show(false, tabRef.current); }, [show]);

  useEffect(() => {   // first visit of this browser tab: still signed in from before?
    const start = () => { if (session.read()) show(true, "orders"); };
    start();
    return () => { clearTimeout(welT.current); clearTimeout(flashT.current); };
  }, [show]);
  useEffect(() => { document.body.classList.toggle("locked", !on); }, [on]);
  // page.tsx hid the gate before the first paint for a reload while signed in; once signed out the gate shows again
  useEffect(() => { if (on || !session.get()) document.getElementById("gate-hide")?.remove(); }, [on]);

  // what each tab is given; a late answer from a tab already left stays quiet, as the old tab checks did
  const desk = useMemo<Desk>(() => {
    const mine = loadKey, current = () => loadRef.current === mine;
    return {
      load: () => load(tabRef.current),
      fail: (e) => { if (current()) setErr(e.message); },
      clear: () => { if (current()) setErr(""); },
      out,
    };
  }, [loadKey, load, out]);

  const onLive = useCallback((n: number) => {
    setLive({ n, text: "Live · updated " + new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) });
  }, []);

  const open = (t: Tab) => { setTab(t); window.scrollTo({ top: 0, behavior: "smooth" }); load(t); };

  let content: ReactNode = null;
  if (on) {
    const k = `${tab}-${loadKey}`;
    content = tab === "orders" ? <Orders key={k} desk={desk} bar={bar} sound={sound} setSound={setSound} alerts={alerts} flash={flash} onLive={onLive} />
      : tab === "dash" ? <Dashboard key={k} desk={desk} />
      : tab === "reviews" ? <Reviews key={k} desk={desk} />
      : tab === "menu" ? <Menu key={k} desk={desk} query={query.trim().toLowerCase()} chipsRow={chipsRow} />
      : tab === "outlets" ? <Outlets key={k} desk={desk} />
      : <Loyalty key={k} desk={desk} />;
  }

  return (
    <>
      <div className="deco" aria-hidden="true"><i></i><i></i><i></i><i></i><b></b><b></b><b></b><b></b></div>
      <header className="top">
        {/* eslint-disable-next-line @next/next/no-img-element -- the old page's logo, same file and size */}
        <img src="assets/logo.png" alt="LATCHA" />
        <div className="nm"><b>LATCHA</b><small>Owner desk</small></div><div className="sp"></div>
        <span className="live" id="live" hidden={!liveShown}><i></i><span id="livet">{live.text}</span></span>
        <button className="hbtn" id="out" type="button" hidden={!on} aria-label="Log out" onClick={out}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4" /><path d="M16 17l5-5-5-5" /><path d="M21 12H9" /></svg>
          <span>Log out</span>
        </button>
      </header>
      <main>
        <div key={welcome.key} className={"welcome" + (welcome.in ? " in" : "") + (welcome.gone ? " gone" : "")} id="welcome" hidden={!on}>
          <div className="eyebrow">Behind the counter</div>
          <h1>Welcome <em>back</em></h1>
        </div>
        <OwnerSignIn scene={scene} shown={!on} onSignedIn={(t) => { session.set(t); show(true, tabRef.current); }} />
        <section id="app" hidden={!on}>
          <div className="nav"><div className="tabs" id="tabs">
            {TABS.map(([t, label, icon]) => (
              <button key={t} data-t={t} className={t === tab ? "on" : "o"} onClick={() => open(t)}>
                {icon}{label}{t === "orders" && <span className="nb" id="nbo" data-n={live.n}>{live.n || ""}</span>}
              </button>
            ))}
          </div></div>
          <div id="bar" hidden={tab !== "orders"} ref={setBar}></div>
          <input id="msearch" type="search" placeholder="Search the menu…" aria-label="Search the menu" hidden={tab !== "menu"}
            value={query} onChange={(e) => setQuery(e.target.value)} />
          <div className="chips scroll" id="mcats" role="group" aria-label="Menu group" hidden={tab !== "menu"} style={{ marginTop: 8 }} ref={setChipsRow}></div>
          <div className="err" id="err" role="alert">{err}</div>
          <div id="flash" role="status" aria-live="polite" hidden={banner === null} onClick={() => setBanner(null)}>{banner}</div>
          <div id="list" className={COLS.includes(tab) ? "cols" : ""}>{content}</div>
        </section>
      </main>
    </>
  );
}
