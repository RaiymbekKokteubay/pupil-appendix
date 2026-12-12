import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import "./globals.css";

// One variable family; its width axis carries the hierarchy (wide for headings, narrow for dense labels).
const archivo = Archivo({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-archivo",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Pupil Benchmark Appendix",
  description:
    "Descriptive appendix to a STAT GU4243 team report: who the StudyForrest pupil benchmark represents after quality control, and what its four PPCA coordinates describe.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  colorScheme: "light",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={archivo.variable}>
      <body>
        {/* Without JavaScript the rail cannot switch views, so show every section in one column. */}
        <noscript>
          <style>{`.view[hidden]{display:block !important}`}</style>
        </noscript>
        {children}
      </body>
    </html>
  );
}
