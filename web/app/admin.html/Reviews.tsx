"use client";
// The owner desk's Reviews tab, as a typed React component. Same cards, texts and buttons as the old page
// (reviewCard in site/admin.html; scripts/import-legacy.mjs stops the build if that changes without this file).
// The old script still owns the tabs; when Reviews opens it calls
//   window.LATCHA_REVIEWS.show(list, { skeleton, load, fail, out })
// and we draw into its #list. Approve and Delete then call its load(), as before, so the tab redraws the old way.
import { useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { api } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";

type Review = components["schemas"]["ReviewAdminOut"];
type Desk = { skeleton: string; load: () => void; fail: (e: Error) => void; out: () => void };
type LegacyDesk = Window & { T?: string; LATCHA_REVIEWS?: { show: (list: HTMLElement, desk: Desk) => void } };
const win = () => window as LegacyDesk;

/** What the old api() did with a failed call: a 401 logs out, any other error shows its detail. */
function failure(res: Response | undefined, error: unknown, desk: Desk): Error {
  if (res?.status === 401 && win().T) { desk.out(); return new Error("Session ended. Log in again."); }
  const detail = (error as { detail?: unknown } | undefined)?.detail;
  return new Error(typeof detail === "string" ? detail : "Request failed");
}
const auth = () => ({ Authorization: `Bearer ${win().T ?? ""}` });
const initial = (name: string) => (name || "?").trim().charAt(0).toUpperCase();

function ReviewCard({ r, desk }: { r: Review; desk: Desk }) {
  const approve = async () => {
    const { response, error } = await api.POST("/api/admin/reviews/{rid}/approve", { params: { path: { rid: r.id } }, headers: auth() });
    if (response.ok) desk.load(); else desk.fail(failure(response, error, desk));
  };
  const remove = async () => {
    if (!confirm("Delete this review?")) return;
    const { response, error } = await api.DELETE("/api/admin/reviews/{rid}", { params: { path: { rid: r.id } }, headers: auth() });
    if (response.ok) desk.load(); else desk.fail(failure(response, error, desk));
  };
  return (
    <div className="card">
      <div className="rv">
        <div className="av">{initial(r.author)}</div>
        <div className="bd">
          <div className="row"><b>{r.author}</b><span className={r.approved ? "badge ok" : "badge warn"}>{r.approved ? "Approved" : "Waiting"}</span></div>
          <div className="stars" aria-label={`${r.rating} out of 5`}>{"★".repeat(r.rating)}<s>{"★".repeat(5 - r.rating)}</s></div>
          <p>{r.text}</p>
        </div>
      </div>
      <div className="acts">
        {!r.approved && <button onClick={approve}>Approve</button>}
        <button className="d sm" onClick={remove}>Delete</button>
      </div>
    </div>
  );
}

function Reviews({ desk }: { desk: Desk }) {
  const [reviews, setReviews] = useState<Review[] | null>(null);   // null: still loading
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    api.GET("/api/admin/reviews", { headers: auth() })
      .then(({ data, response, error }) => {
        if (data) setReviews(data); else { setFailed(true); desk.fail(failure(response, error, desk)); }
      })
      .catch(() => { setFailed(true); desk.fail(new Error("Request failed")); });
  }, [desk]);

  if (failed) return null;   // the old page cleared the list and showed the error above it
  if (!reviews) return <div style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: desk.skeleton }} />;
  if (!reviews.length) {
    return <div className="card empty"><div className="em">⭐</div><h3>No reviews yet</h3><p>They will show up here.</p></div>;
  }
  return <>{reviews.map((r) => <ReviewCard key={r.id} r={r} desk={desk} />)}</>;
}

// Registered while this module loads, before the old script runs, so it hands the tab to us.
let root: Root | undefined;
if (typeof window !== "undefined") {
  win().LATCHA_REVIEWS = {
    show(list, desk) {
      root?.unmount();   // the old script has already moved on from the last one
      list.textContent = "";
      const host = document.createElement("div");
      host.style.display = "contents";   // the cards stay grid items of #list.cols
      host.dataset.reactHost = "";        // react-hosts.css carries the old #list.cols>… rules through this wrapper
      list.appendChild(host);
      root = createRoot(host);
      root.render(<Reviews desk={desk} />);
    },
  };
}

/** Rendered once by the page so this module is part of its bundle; it draws nothing itself. */
export default function ReviewsTab() { return null; }
