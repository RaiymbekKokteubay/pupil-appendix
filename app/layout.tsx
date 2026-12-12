import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Pupil Benchmark Appendix",
  description:
    "Descriptive appendix to a STAT GU4243 team report: who the StudyForrest pupil benchmark represents after quality control, and what its four PPCA coordinates describe.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  colorScheme: "light dark",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
