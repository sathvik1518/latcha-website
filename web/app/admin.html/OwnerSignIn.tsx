"use client";
// The owner sign-in, as a typed React component. Same markup, texts and moments as the old page
// (site/admin.html; scripts/import-legacy.mjs stops the build if that form changes without this file).
// The rest of the desk is still the old script; this file and it talk through two small hand-offs:
//   window.LATCHA_SIGNIN.reset()  the old script calls it when the gate shows again (first load, log out)
//   window.T + window.show()      we set the token and ask the old script to open the desk
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { api } from "@/lib/api/client";

type LegacyDesk = Window & { T?: string; show?: () => void; LATCHA_SIGNIN?: { reset: () => void } };
const desk = () => window as LegacyDesk;

// Registered while this module loads, before the old script runs, so it knows to leave the sign-in to us.
const resetListeners = new Set<() => void>();
if (typeof window !== "undefined") desk().LATCHA_SIGNIN = { reset: () => resetListeners.forEach((f) => f()) };

const TIPS: ReactNode[] = [
  <>Press <b>🔔 Sound</b> once on the Orders tab, and every new order beeps.</>,
  <>Tap <b>📲 Phone alerts</b> to get each order on Telegram.</>,
  <>Mark a dish <b>sold out</b> in Menu and customers cannot order it.</>,
  <><b>Dashboard → Export</b> gives you every order as a spreadsheet.</>,
  <>Add this desk to your home screen to open it like an app.</>,
];

/** Greeting by the time in India, whatever the phone's own time zone. */
export function greeting(now = new Date()): string {
  const h = new Date(now.getTime() + (330 + now.getTimezoneOffset()) * 60000).getHours();
  return h < 5 ? "Still up" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : h < 21 ? "Good evening" : "Good night";
}

const errorText = (error: unknown): string => {
  const detail = (error as { detail?: unknown } | undefined)?.detail;
  return typeof detail === "string" ? detail : "Request failed";
};

export default function OwnerSignIn({ scene }: { scene: string }) {
  const [hello, setHello] = useState("Good morning");   // the old page's text until the browser knows the time
  const [opening, setOpening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [label, setLabel] = useState("Open the shop");
  const [error, setError] = useState("");
  const [tip, setTip] = useState<ReactNode>(null);
  const [showPw, setShowPw] = useState(false);
  const [caps, setCaps] = useState(false);
  const [password, setPassword] = useState("");
  const form = useRef<HTMLFormElement>(null);

  // first load and every log out: fresh greeting and tip, button ready (what the old gateReset did)
  useEffect(() => {
    const reset = () => {
      document.body.classList.remove("opening");
      setOpening(false); setHello(greeting()); setLabel("Open the shop"); setBusy(false);
      setTip(TIPS[Math.floor(Math.random() * TIPS.length)]);
    };
    reset();
    resetListeners.add(reset);
    return () => { resetListeners.delete(reset); };
  }, []);

  const capsHint = (e: KeyboardEvent<HTMLInputElement>) => setCaps(e.getModifierState("CapsLock"));
  const toggleEye = () => setShowPw((s) => !s);

  async function signIn(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setError(""); setShowPw(false); setBusy(true); setLabel("Checking…");
    const { data, error: err } = await api.POST("/api/admin/login", {
      body: { username: String(fd.get("u") ?? ""), password },
    }).catch(() => ({ data: undefined, error: { detail: "Request failed" } }));
    if (!data) {
      setError(errorText(err)); setBusy(false); setLabel("Open the shop");
      const f = form.current;   // replay the shake, as before
      if (f) { f.classList.remove("shake"); void f.offsetWidth; f.classList.add("shake"); }
      return;
    }
    try { sessionStorage.setItem("tk", data.access_token); } catch { /* private mode: the desk still opens */ }
    setPassword("");
    document.body.classList.add("opening");
    setOpening(true); setLabel("Welcome 💗");
    const wait = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 950;
    setTimeout(() => { window.scrollTo(0, 0); desk().T = data.access_token; desk().show?.(); }, wait);
  }

  return (
    <section id="gate" aria-label="Owner sign in">
      <div className="gscene" aria-hidden="true" dangerouslySetInnerHTML={{ __html: scene }} />
      <div className="gside">
        <div className="eyebrow">Behind the counter</div>
        <h1 id="gh">{opening ? <>We are <em>open!</em></> : <>{hello}, <em>owner</em></>}</h1>
        <p className="gsub" id="gsub">{opening ? "Setting up your counter…" : "Sign in to open the shop for today."}</p>
        <form id="login" className="card glass" ref={form} onSubmit={signIn}>
          <div className="gtag"><span>Staff only</span><i></i></div>
          <div className="fld">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 21c1-4.500 4.200-7 8-7s7 2.500 8 7" /></svg>
            <input id="u" name="u" placeholder="Username" aria-label="Username" autoComplete="username" autoCapitalize="none" required />
          </div>
          <div className="fld pw">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="3" /><path d="M8 11V8a4 4 0 018 0v3" /></svg>
            <input id="p" type={showPw ? "text" : "password"} placeholder="Password" aria-label="Password" autoComplete="current-password" required
              value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={capsHint} onKeyUp={capsHint} onBlur={() => setCaps(false)} />
            <span className={showPw ? "eye on" : "eye"} id="eye" role="button" tabIndex={0} aria-label={showPw ? "Hide password" : "Show password"} aria-pressed={showPw}
              onClick={toggleEye} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleEye(); } }}>
              <svg className="on" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M1.5 12S5.5 5 12 5s10.500 7 10.500 7-4 7-10.500 7S1.500 12 1.500 12z" /><circle cx="12" cy="12" r="3" /></svg>
              <svg className="off" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M17.900 17.900A10.500 10.500 0 0112 19C5.500 19 1.500 12 1.500 12a19 19 0 014.600-5.400M9.900 5.200A9.500 9.500 0 0112 5c6.500 0 10.500 7 10.500 7a19 19 0 01-2.200 3.200" /><path d="M1 1l22 22" /><path d="M9.900 9.900a3 3 0 004.200 4.200" /></svg>
            </span>
          </div>
          <div className="caps" id="caps" hidden={!caps}>⇪ Caps Lock is on</div>
          <button disabled={busy}><span id="lbt">{label}</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg></button>
          <div className="err" id="lerr" role="alert">{error}</div>
        </form>
        <p className="gtip" id="gtip">{tip && <>💡 {tip}</>}</p>
        <a className="gback" href="/">← Back to the shop</a>
      </div>
    </section>
  );
}
