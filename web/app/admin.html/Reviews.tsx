"use client";
// The owner desk's Reviews tab, as a typed React component. Same cards, texts and buttons as the old page
// (reviewCard in site/admin.html; scripts/import-legacy.mjs stops the build if that changes without this file).
// Approve and Delete then call the old load(), as before, so the tab redraws the old way.
import { useEffect, useState } from "react";
import { api } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { act, auth, handOff, initial, Skeleton, type Desk } from "./desk";

type Review = components["schemas"]["ReviewAdminOut"];

function ReviewCard({ r, desk }: { r: Review; desk: Desk }) {
  const path = { params: { path: { rid: r.id } }, headers: auth() };
  const approve = () => act(desk, api.POST("/api/admin/reviews/{rid}/approve", path), desk.load);
  const remove = () => { if (confirm("Delete this review?")) void act(desk, api.DELETE("/api/admin/reviews/{rid}", path), desk.load); };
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
  useEffect(() => { void act(desk, api.GET("/api/admin/reviews", { headers: auth() }), setReviews, () => setFailed(true)); }, [desk]);

  if (failed) return null;   // the old page cleared the list and showed the error above it
  if (!reviews) return <Skeleton desk={desk} />;
  if (!reviews.length) {
    return <div className="card empty"><div className="em">⭐</div><h3>No reviews yet</h3><p>They will show up here.</p></div>;
  }
  return <>{reviews.map((r) => <ReviewCard key={r.id} r={r} desk={desk} />)}</>;
}

handOff("LATCHA_REVIEWS", (desk) => <Reviews desk={desk} />);

/** Rendered once by the page so this module is part of its bundle; it draws nothing itself. */
export default function ReviewsTab() { return null; }
