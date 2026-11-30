// What the owner desk's tabs share: the sign-in token, the error line and log-out (the Desk the frame hands each tab),
// the old api() error handling, icons, the empty card and the loading skeleton.
import icons from "./legacy-icons";

/** What the frame (OwnerDesk.tsx) gives each tab. */
export type Desk = {
  load: () => void;         // draw this tab again (the old load())
  fail: (e: Error) => void;  // show the error line above the list
  clear: () => void;         // empty the error line
  out: () => void;           // log out
};

// The token, kept for the browser tab as before (sessionStorage "tk").
let token = "";
export const session = {
  get: () => token,
  read() { try { token = sessionStorage.getItem("tk") || ""; } catch { token = ""; } return token; },
  set(t: string) { token = t; try { if (t) sessionStorage.setItem("tk", t); else sessionStorage.removeItem("tk"); } catch { /* private mode */ } },
};

export const auth = () => ({ Authorization: `Bearer ${token}` });
export const initial = (name: string) => (name || "?").trim().charAt(0).toUpperCase();

/** What the old api() did with a failed call: a 401 logs out, any other error shows its detail. */
export function failure(res: Response | undefined, error: unknown, desk: Desk): Error {
  if (res?.status === 401 && token) { desk.out(); return new Error("Session ended. Log in again."); }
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

/** While loading: the old skeleton cards (SK), straight in the list so its "#list.cols>.sk" rule applies. */
export const Skeleton = () => <><div className="sk"></div><div className="sk"></div><div className="sk"></div></>;
