// The owner desk (plan Step 3). The sign-in and the Dashboard, Reviews, Menu and Outlets tabs are typed React components; the rest is still the old page's
// markup, styles and script, copied in from site/admin.html by scripts/import-legacy.mjs. More parts follow one at a time.
import type { Metadata, Viewport } from "next";
import Script from "next/script";
import parts from "./legacy-markup";
import OwnerSignIn from "./OwnerSignIn";
import ReviewsTab from "./Reviews";
import OutletsTab from "./Outlets";
import DashboardTab from "./Dashboard";
import MenuTab from "./Menu";
import LoyaltyTab from "./Loyalty";
import "./legacy.css";
import "./react-hosts.css";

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

const Legacy = ({ html }: { html: string }) => <div style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: html }} />;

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
      <Legacy html={parts.top} />
      <main>
        <Legacy html={parts.welcome} />
        <OwnerSignIn scene={parts.scene} />
        <Legacy html={parts.app} />
        <ReviewsTab />
        <OutletsTab />
        <DashboardTab />
        <MenuTab />
        <LoyaltyTab />
      </main>
      <Legacy html={parts.tail} />
      {/* a classic script, as before: it finds the desk's elements by id and wires them up */}
      <Script src="/owner-desk.js" strategy="afterInteractive" />
    </>
  );
}
