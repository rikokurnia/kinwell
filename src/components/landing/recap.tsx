"use client";

import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

export function Recap({ children }: { children: ReactNode }) {
  const demo = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [run, setRun] = useState(0);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: no-preference)");
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      if (motion.matches) {
        setRun(1);
        setPlaying(true);
      }
      observer.disconnect();
    }, { threshold: .65 });
    observer.observe(demo.current!);
    const stop = () => {
      setRun(0);
      setPlaying(false);
    };
    motion.addEventListener("change", stop);
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", stop);
    };
  }, []);

  return (
    <div className="kv-recording" ref={demo} data-playing={playing} data-active={run > 0}>
      <div className="flex items-center">
        <button type="button" className="kv-play" aria-label={playing ? "Pause transcript demo" : "Play transcript demo"}
          onClick={() => {
            if (!run) setRun(1);
            setPlaying(!playing);
          }}>
          {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
        </button>
        {children}
      </div>
      <div key={run} className="kv-transcript">
        <p><span>00:24</span><mark>Blood pressure</mark></p>
        <p><span>01:12</span><mark onAnimationEnd={() => { setRun(0); setPlaying(false); }}>Medication review</mark></p>
      </div>
    </div>
  );
}
