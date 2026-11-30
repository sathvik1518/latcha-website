// Pages move into this app one at a time. Every path without a page here is passed to today's site
// (see next.config.ts), so visitors see no change until a page has been moved and checked.
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
