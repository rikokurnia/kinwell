import type { ReactNode } from "react";

export const metadata = {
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
