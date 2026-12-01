// The owner desk (plan Step 3), all typed React (OwnerDesk.tsx and its tabs). From the old page (site/admin.html) it still
// takes its styles, the sign-in drawing and the icon set, and from the shop (site/index.html) its self-hosted fonts,
// all copied in by scripts/import-legacy.mjs.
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

export default function OwnerDeskPage() {
  return (
    <>
      {/* React puts these in <head>, as in the old page */}
      <link rel="manifest" href="/admin.webmanifest" crossOrigin="use-credentials" />
      <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
      <meta name="apple-mobile-web-app-capable" content="yes" />
      <meta name="mobile-web-app-capable" content="yes" />
      <OwnerDesk scene={parts.scene} />
    </>
  );
}
