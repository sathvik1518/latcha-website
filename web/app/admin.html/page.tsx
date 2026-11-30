// The owner desk (plan Step 3), all typed React (OwnerDesk.tsx and its tabs). From the old page (site/admin.html) it still
// takes its styles, the sign-in drawing and the icon set, copied in by scripts/import-legacy.mjs.
import type { Metadata, Viewport } from "next";
import parts from "./legacy-markup";
import OwnerDesk from "./OwnerDesk";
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

export default function OwnerDeskPage() {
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
      <OwnerDesk scene={parts.scene} />
    </>
  );
}
