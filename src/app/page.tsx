import "@fontsource-variable/mona-sans";
import "lenis/dist/lenis.css";
import "@/components/landing/landing.css";
import { Hero, Journey, Family } from "@/components/landing/sections";
import { Footer, Navigation } from "@/components/landing/navigation";
import { LandingMotion } from "@/components/landing/motion";

export const metadata = {
  title: "Kinavi — Your AI companion for doctor visits",
  description: "Prepare for appointments, revisit what your doctor said and keep up with daily care. Share a read-only summary with family.",
  icons: { icon: "/assets/avatars/milo.webp" },
};

export default function HomePage() {
  return (
    <LandingMotion>
      <Navigation />
      <main>
        <Hero />
        <Journey />
        <Family />
      </main>
      <Footer />
    </LandingMotion>
  );
}
