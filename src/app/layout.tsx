import type { ReactNode } from "react";

export const metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"),
  openGraph: {
    siteName: "Kinavi",
    title: "Kinavi ? Your care companions",
    description: "Prepare for visits, review appointments and share updates with family.",
    images: [{ url: "/assets/kinavi.webp", alt: "Kinavi" }],
  },
  appleWebApp: { title: "Kinavi" },
  applicationName: "Kinavi",
  title: "Kinavi",
  description: "Plan appointments, review visits and keep up with daily care with Kinavi.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
