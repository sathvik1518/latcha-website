// What the React tabs of the owner desk share with the old script (site/admin.html), which still owns the tabs.
// When a React tab opens, the old load() calls window.LATCHA_<TAB>.show(list, desk) and we draw into its #list.
import type { ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import icons from "./legacy-icons";

/** The old script's own functions and skeleton, handed over with each show(). */
export type Desk = { skeleton: string; load: () => void; fail: (e: Error) => void; out: () => void };

const legacy = () => window as unknown as Record<string, unknown> & { T?: string };

export const auth = () => ({ Authorization: `Bearer ${legacy().T ?? ""}` });
export const initial = (name: string) => (name || "?").trim().charAt(0).toUpperCase();
/** The old script's $("err").textContent="" after a successful save. */
export const clearError = () => { const e = document.getElementById("err"); if (e) e.textContent = ""; };

/** What the old api() did with a failed call: a 401 logs out, any other error shows its detail. */
export function failure(res: Response | undefined, error: unknown, desk: Desk): Error {
  if (res?.status === 401 && legacy().T) { desk.out(); return new Error("Session ended. Log in again."); }
  const detail = (error as { detail?: unknown } | undefined)?.detail;
  return new Error(typeof detail === "string" ? detail : "Request failed");
}

type Result<T> = { data?: T; error?: unknown; response: Response };
/** Runs one API call: ok() with its data, or undo() and the old error line. */
export async function act<T>(desk: Desk, call: Promise<Result<T>>, ok: (data: T) => void, undo?: () => void) {
  let r: Result<T>;
  try { r = await call; } catch (e) { undo?.(); desk.fail(e instanceof Error ? e : new Error("Request failed")); return; }
  if (r.response.ok) ok(r.data as T); else { undo?.(); desk.fail(failure(r.response, r.error, desk)); }
}

/** The old ic(name): one of the old script's icons, same SVG wrapper. */
export const Icon = ({ name }: { name: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
    dangerouslySetInnerHTML={{ __html: icons[name] ?? "" }} />
);

/** The old empty(em, h, p) card. */
export const Empty = ({ em, h, p }: { em: string; h: string; p: string }) => (
  <div className="card empty"><div className="em">{em}</div><h3>{h}</h3><p>{p}</p></div>
);

/** While loading: the old skeleton cards. */
export const Skeleton = ({ desk }: { desk: Desk }) => <div style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: desk.skeleton }} />;

// One tab shows at a time, so one root: each show() replaces the last (the old script has already moved on from it).
let root: Root | undefined;
/** Registered while the tab's module loads, before the old script runs, so it hands that tab to us. */
export function handOff(name: string, draw: (desk: Desk) => ReactNode) {
  if (typeof window === "undefined") return;
  legacy()[name] = {
    show(list: HTMLElement, desk: Desk) {
      root?.unmount();
      list.textContent = "";
      const host = document.createElement("div");
      host.style.display = "contents";   // the cards stay grid items of #list.cols
      host.dataset.reactHost = "";        // react-hosts.css carries the old #list.cols>… rules through this wrapper
      list.appendChild(host);
      root = createRoot(host);
      // as the old code's tab checks: once the owner has moved to another tab, a late error stays quiet
      root.render(draw({ ...desk, fail: (e) => { if (host.isConnected) desk.fail(e); } }));
    },
  };
}
