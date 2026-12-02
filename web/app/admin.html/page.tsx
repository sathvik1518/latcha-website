// The owner desk (plan Step 3), all typed React (OwnerDesk.tsx and its tabs). Its styles, sign-in drawing and icon set
// (legacy.css, legacy-markup.ts, legacy-icons.ts) came from the old page, site/admin.html, removed 2026-12-01; its
// self-hosted fonts are copied from the shop (public/index.html) by scripts/import-legacy.mjs.
import type { Metadata, Viewport } from "next";
import parts from "./legacy-markup";
import OwnerDesk from "./OwnerDesk";
import "./fonts.css";   // the shop's own font files, from our domain (no Google Fonts call)
import "./legacy.css";

export const metadata: Metadata = {
  title: "LATCHA Owner",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f6bfd0",
};

const GATE_HIDE = `try{if(sessionStorage.getItem("tk")){var s=document.createElement("style");s.id="gate-hide";s.textContent="#gate{display:none!important}";document.head.appendChild(s)}}catch(e){}`;

export default function OwnerDeskPage() {
  return (
    <>
      {/* React puts these in <head>, as in the old page */}
      <link rel="manifest" href="/admin.webmanifest" crossOrigin="use-credentials" />
      <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
      <meta name="apple-mobile-web-app-capable" content="yes" />
      <meta name="mobile-web-app-capable" content="yes" />
      {/* still signed in from before (a reload)? hide the sign-in gate before the first paint, as the old page's script did;
          OwnerDesk removes this style once it has decided (desk shown, or signed out) */}
      <script dangerouslySetInnerHTML={{ __html: GATE_HIDE }} />
      <OwnerDesk scene={parts.scene} />
    </>
  );
}
