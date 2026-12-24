"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";

gsap.registerPlugin(ScrollTrigger);

// Measure the space between the actual rows so the route follows wrapped copy, too.
function connectSteps(root: HTMLElement, reduce: boolean) {
  const trail = root.querySelector<SVGSVGElement>(".kv-trail")!;
  const dots = trail.querySelector<SVGPathElement>(".kv-dots")!;
  const reveal = trail.querySelector<SVGPathElement>("mask path")!;
  const marker = trail.querySelector("circle")!;
  const steps = Array.from(root.querySelectorAll<HTMLElement>(".kv-step"));
  let length = 0;

  function measure() {
    const w = trail.clientWidth;
    const [a, b, c] = steps;
    const mobile = window.matchMedia("(max-width: 740px)").matches;
    const start = a.offsetTop + a.offsetHeight + 12;
    const end = c.offsetTop - 18;
    const top = b.offsetTop - 20;
    const bottom = b.offsetTop + b.offsetHeight + 18;
    const mid1 = (start + top) / 2;
    const mid2 = (end + bottom) / 2;
    const x = w * (mobile ? .36 : .21);
    const edge = mobile ? w + 6 : w + 16;
    const d = [
      `M${x} ${start}`,
      `C${x + w * .04} ${top} ${w * .58} ${start} ${w * .8} ${mid1}`,
      `S${edge} ${top} ${edge} ${top + 60}`,
      `V${bottom - 60}`,
      `C${edge} ${bottom + 60} ${w * .75} ${mid2} ${w * .55} ${mid2}`,
      `S${x} ${mid2} ${x} ${end}`,
    ].join(" ");
    dots.setAttribute("d", d);
    reveal.setAttribute("d", d);
    length = dots.getTotalLength();
    reveal.style.strokeDasharray = String(length);
  }

  function draw(progress: number) {
    reveal.style.strokeDashoffset = String(length * (1 - progress));
    const { x, y } = dots.getPointAtLength(length * progress);
    marker.setAttribute("cx", String(x));
    marker.setAttribute("cy", String(y));
    marker.style.fill = gsap.utils.interpolate(["#ff9917", "#9851ff", "#16cfa3"], progress);
  }

  measure();
  const position = { value: reduce ? 1 : 0 };
  draw(position.value);
  if (!reduce) {
    gsap.to(position, {
      value: 1, ease: "none", onUpdate: () => draw(position.value),
      scrollTrigger: {
        trigger: steps[0], start: "bottom 82%", endTrigger: steps[2], end: "top 60%", scrub: .35,
      },
    });
  }
  const resize = new ResizeObserver(() => {
    measure();
    draw(position.value);
  });
  resize.observe(trail);
  return () => resize.disconnect();
}

function animateDemos(root: HTMLElement) {
  gsap.timeline({
    defaults: { ease: "none" },
    scrollTrigger: { trigger: ".kv-stage", start: "clamp(top 40%)", end: "bottom 8%", scrub: .5 },
  })
    .to(".kv-device", { rotation: 0 }, 0)
    .to(".kv-visit", { xPercent: -32, yPercent: -32 }, 0)
    .to(".kv-audio", { xPercent: 32, yPercent: -15 }, 0)
    .to(".kv-orbit", { rotation: -6, scale: 1.08 }, 0);

  gsap.timeline({ scrollTrigger: { trigger: ".kv-calendar", start: "top 82%", once: true } })
    .from(".kv-date", { y: 14, opacity: 0, stagger: .095, duration: .36 })
    .fromTo(".kv-date path", { strokeDasharray: 1, strokeDashoffset: 1 },
      { strokeDashoffset: 0, duration: .52, ease: "power1.inOut" }, "-=.1")
    .from(".kv-appointment", { opacity: 0, x: -28, duration: .56, ease: "power3.out" }, "-=.18");

  const count = root.querySelector<HTMLElement>(".kv-routine b span")!;
  const ticks = root.querySelectorAll(".kv-routine .kv-tick svg");
  const routine = gsap.timeline({ scrollTrigger: { trigger: ".kv-routine", start: "top 81%", once: true } });
  routine.set(count, { textContent: "0" }, 0);
  ticks.forEach((tick, i) => {
    const at = i * .65;
    routine.fromTo(".kv-routine .kv-progress", { strokeDasharray: `${i} 3` },
      { strokeDasharray: `${i + 1} 3`, duration: .55, immediateRender: i === 0, ease: "power2.inOut" }, at)
      .from(tick, { scale: 0, duration: .4, ease: "back.out(2.8)" }, at + .25)
      .set(count, { textContent: String(i + 1) }, at + .36);
  });

  gsap.timeline({ scrollTrigger: { trigger: ".kv-update", start: "top 78%", once: true } })
    .from(".kv-peek", { yPercent: 47, opacity: 0, duration: .85, ease: "back.out(1.4)" })
    .from(".kv-paws", { scale: .6, opacity: 0, duration: .3, ease: "back.out(1.5)" }, "-=.55")
    .from(".kv-summary p", { y: 12, opacity: 0, duration: .35 }, "-=.1")
    .from(".kv-summary .kv-tick", { scale: 0, ease: "back.out(3)", duration: .36 }, "-=.18")
    .to(".kv-peek", { yPercent: -5, duration: .18, repeat: 1, yoyo: true }, "<");
}

export function LandingMotion({ children }: { children: ReactNode }) {
  const page = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = page.current!;
    const media = gsap.matchMedia(root);
    const nav = root.querySelector(".kv-nav")!;
    const updateNav = () => nav.classList.toggle("kv-glass", window.scrollY > 12);
    updateNav();
    window.addEventListener("scroll", updateNav, { passive: true });

    media.add({ all: "all", reduce: "(prefers-reduced-motion: reduce)" }, context => {
      const reduced = !!context.conditions?.reduce;
      const disconnect = connectSteps(root, reduced);
      if (reduced) return disconnect;

      const lenis = new Lenis({ anchors: true, lerp: .135 });
      const frame = (time: number) => lenis.raf(time * 1000);
      lenis.on("scroll", ScrollTrigger.update);
      gsap.ticker.add(frame);
      animateDemos(root);
      return () => {
        disconnect();
        gsap.ticker.remove(frame);
        lenis.destroy();
      };
    });
    return () => {
      window.removeEventListener("scroll", updateNav);
      media.revert();
    };
  }, []);

  return <div className="kv" ref={page} id="home">{children}</div>;
}
