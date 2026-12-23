import type { ReactNode } from "react";

export const metadata = {
  title: "Kinwell",
  description: "AI healthcare companion backend",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
