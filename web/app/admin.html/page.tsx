// The owner desk, moved as it is (plan Step 3): same markup, styles and script as site/admin.html,
// copied in by scripts/import-legacy.mjs. Sections become typed React components one at a time later.
import type { Metadata, Viewport } from "next";
import Script from "next/script";
import markup from "./legacy-markup";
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

export default function OwnerDesk() {
  return (
    <>
      {/* React puts these in <head>, as in the old page */}
      <link rel="manifest" href="/admin.webmanifest" crossOrigin="use-credentials" />
      <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
      <meta name="apple-mobile-web-app-capable" content="yes" />
      <meta name="mobile-web-app-capable" content="yes" />
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      {/* eslint-disable-next-line @next/next/no-page-custom-font -- same Google fonts the old page loads; self-hosting comes later */}
      <link
        rel="stylesheet"
        precedence="default"
        href="https://fonts.googleapis.com/css2?family=Gloock&family=Nunito+Sans:opsz,wght@6..12,400;6..12,600;6..12,700;6..12,800&display=swap"
      />
      <div style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: markup }} />
      {/* a classic script, as before: it finds the desk's elements by id and wires them up */}
      <Script src="/owner-desk.js" strategy="afterInteractive" />
    </>
  );
}
