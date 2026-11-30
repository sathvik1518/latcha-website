"use client";
// The owner desk's Menu tab, as a typed React component. Same cards, switches, price box, edit form and texts as the old page
// (menuCard, priceBox, menuCats and mfilter in site/admin.html; scripts/import-legacy.mjs stops the build if those change).
// The search box (#msearch) and the group chips' row (#mcats) are still the old page's markup above the list:
// we listen to the one and draw into the other.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { act, auth, clearError, handOff, Skeleton, type Desk } from "./desk";

type Item = components["schemas"]["MenuItemOut"];
type Patch = components["schemas"]["MenuItemPatch"];

const CATN: Record<string, string> = { classic: "Classic", cloud: "Cloud", soft: "Soft serve", float: "Float" };
const GROUPS: Record<string, string> = { classic: "Classic", cloud: "Cloud", soft: "Soft serve", float: "Floats" };   // the chips' own names, as before
const num = (v: string) => (v === "" ? null : parseInt(v, 10));

function PriceBox({ start, save }: { start: Item; save: (body: Patch, ok: (x: Item) => void, undo: () => void) => void }) {
  const box = useRef<HTMLInputElement>(null), last = useRef(start.price);
  // the old page saved on the input's own change event (leaving the box or Enter), not on every key
  useEffect(() => {
    const pr = box.current!;
    const onChange = () => {
      const v = pr.value.trim();
      save({ price: v ? parseInt(v, 10) : null },
        (x) => { last.current = x.price; pr.value = String(x.price || ""); clearError(); },
        () => { pr.value = String(last.current || ""); });
    };
    pr.addEventListener("change", onChange);
    return () => pr.removeEventListener("change", onChange);
  }, [save]);
  return (
    <label className="pb">Price ₹<input type="number" min="1" max="20000" step="1" placeholder="No price" defaultValue={start.price || ""} aria-label="Price in rupees" ref={box} /></label>
  );
}

function MenuCard({ start, desk, shown }: { start: Item; desk: Desk; shown: (it: Item) => boolean }) {
  const [it, setIt] = useState(start);
  const [available, setAvailable] = useState(start.available);
  const [best, setBest] = useState(start.best_seller);
  const [ok, setOk] = useState("");
  const name = useRef<HTMLInputElement>(null), desc = useRef<HTMLInputElement>(null), kcal = useRef<HTMLInputElement>(null), sweet = useRef<HTMLInputElement>(null);

  const [save] = useState(() => (body: Patch, done: (x: Item) => void, undo?: () => void) =>
    act(desk, api.PATCH("/api/admin/menu/{item_id}", { params: { path: { item_id: start.id } }, body, headers: auth() }), done, undo));
  const flip = (key: "available" | "best_seller", set: (v: boolean) => void) => (v: boolean) => { set(v); void save({ [key]: v }, () => {}, () => set(!v)); };
  const saveDetails = () => save({
    name: name.current!.value.trim(), description: desc.current!.value.trim(),
    calories: num(kcal.current!.value), sweetness: num(sweet.current!.value),
  }, (x) => { setIt(x); clearError(); setOk("Saved ✓"); setTimeout(() => setOk(""), 2000); });

  return (
    <div className="card mc" data-q={`${it.category} ${it.name}`.toLowerCase()} data-c={it.category} style={shown(it) ? undefined : { display: "none" }}>
      <div className="row"><span className={`cat ${it.category}`}>{CATN[it.category] || it.category}</span><span className="mute">{it.calories != null ? `${it.calories} kcal` : ""}</span></div>
      <b>{it.name}</b>
      <div className="tg">
        <label><input type="checkbox" className="sw" checked={available} onChange={(e) => flip("available", setAvailable)(e.target.checked)} />{" On the menu"}</label>
        <label><input type="checkbox" className="sw" checked={best} onChange={(e) => flip("best_seller", setBest)(e.target.checked)} />{" Best seller"}</label>
        <PriceBox start={start} save={save} />
      </div>
      <details className="edit">
        <summary>Edit details</summary>
        <div className="grid">
          <label>Name<input defaultValue={start.name} maxLength={80} aria-label="Name" ref={name} /></label>
          <label>Description<input defaultValue={start.description || ""} maxLength={200} aria-label="Description" ref={desc} /></label>
          <label>Calories<input type="number" min="0" max="3000" defaultValue={start.calories ?? ""} aria-label="Calories" ref={kcal} /></label>
          <label>Sweetness (0 to 5)<input type="number" min="0" max="5" defaultValue={start.sweetness ?? ""} aria-label="Sweetness 0 to 5" ref={sweet} /></label>
        </div>
        <div className="acts"><button className="o sm" type="button" onClick={saveDetails}>Save details</button><span className="mute">{ok}</span></div>
      </details>
    </div>
  );
}

function Menu({ desk }: { desk: Desk }) {
  const [items, setItems] = useState<Item[] | null>(null);   // null: still loading
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  const search = typeof document !== "undefined" ? document.getElementById("msearch") as HTMLInputElement | null : null;
  const chipsRow = typeof document !== "undefined" ? document.getElementById("mcats") : null;

  useEffect(() => {
    void act(desk, api.GET("/api/admin/menu", { headers: auth() }), (d) => { if (search) search.value = ""; setItems(d); }, () => setFailed(true));
  }, [desk, search]);
  useEffect(() => {   // the old search box above the list
    if (!search) return;
    const onInput = () => setQuery(search.value.trim().toLowerCase());
    search.addEventListener("input", onInput);
    return () => search.removeEventListener("input", onInput);
  }, [search]);

  if (failed) return null;   // the old page cleared the list and showed the error above it
  if (!items) return <Skeleton desk={desk} />;
  const groups = [...new Set(items.map((i) => i.category))];
  const shown = (it: Item) => {
    const q = `${it.category} ${it.name}`.toLowerCase();
    return (!query || q.includes(query)) && (!group || it.category === group);
  };
  const chips = [["", "All"], ...groups.map((c) => [c, GROUPS[c] || c])].map(([c, label]) => (
    <button key={c} type="button" className={c === group ? "on" : ""} onClick={() => setGroup(c)}>{label}</button>
  ));
  return (
    <>
      {chipsRow && createPortal(chips, chipsRow)}
      {!items.length && <div className="card empty"><div className="em">🍵</div><h3>Nothing here yet</h3><p>They will show up here.</p></div>}
      {items.map((i) => <MenuCard key={i.id} start={i} desk={desk} shown={shown} />)}
    </>
  );
}

handOff("LATCHA_MENU", (desk) => <Menu desk={desk} />);

/** Rendered once by the page so this module is part of its bundle; it draws nothing itself. */
export default function MenuTab() { return null; }
