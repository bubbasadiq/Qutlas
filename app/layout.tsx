import type { Metadata } from "next";
import type { Viewport } from "next";
import SiteFooter from "./SiteFooter";
import SiteHeader from "./SiteHeader";
import "./storefront.css";

export const metadata: Metadata = {
  title: "Qutlas | Materials, parts and making",
  description: "Request steel, wood and granite, cut to size or customised for your project.",
  openGraph: {
    title: "Qutlas | From raw material to real things.",
    description: "Source steel, wood and granite. Start with a material, drawing or idea.",
    type: "website",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <SiteHeader />
        {children}
        <SiteFooter />
      </body>
    </html>
  );
}
