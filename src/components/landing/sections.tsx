import { ArrowRight, BatteryFull, CalendarDays, Check, LayoutGrid, MessageCircle, Play, Signal, Users, Wifi } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Recap } from "./recap";

function Start({ children }: { children: string }) {
  return <Link href="/onboarding" className="kv-button">{children} <ArrowRight aria-hidden /></Link>;
}

function Sparkle({ position }: { position: string }) {
  return (
    <svg className={`kv-star ${position}`} viewBox="0 0 50 50">
      <defs>
        <radialGradient id={position}>
          <stop offset=".25" stopColor="#fffef0" />
          <stop offset=".68" stopColor="#fff4c2" />
          <stop offset="1" stopColor="#ffca67" />
        </radialGradient>
      </defs>
      <path fill={`url(#${position})`} d="M25 0 C29 18 32 21 50 25 C32 29 29 32 25 50 C21 32 18 29 0 25 C18 21 21 18 25 0Z" />
    </svg>
  );
}

function Gauge({ phone = false }: { phone?: boolean }) {
  const name = phone ? "phone" : "tasks";
  const path = phone ? "M10 100a90 90 0 1 1 180 0" : "M36.36 163.64a90 90 0 1 1 127.28 0";
  return (
    <div className="kv-gauge">
      <svg viewBox={phone ? "0 0 200 110" : "0 0 200 175"} preserveAspectRatio="none" fill="none" strokeWidth={phone ? 15 : 20} strokeLinecap="round">
        <defs>
          <linearGradient id={name} x1="0" y1="1" x2=".75" y2="0">
            <stop stopColor="#409eff" /><stop offset=".5" stopColor="#22d5ef" /><stop offset="1" stopColor="#3ee7a2" />
          </linearGradient>
        </defs>
        <path stroke="#0a10451c" d={path} />
        <path className="kv-progress" stroke={`url(#${name})`} d={path} pathLength="3" strokeDasharray="2 3" />
      </svg>
      <div><b><span>2</span> of 3</b>{phone && <small>tasks done</small>}</div>
    </div>
  );
}

function Phone() {
  return (
    <div className="kv-device">
      <Image src="/landing/hand.webp" alt="" width={900} height={1599} unoptimized preload />
      <div className="kv-screen">
        <div className="kv-status flex items-center">
          9:41 <Signal className="ml-auto" /><Wifi /><BatteryFull />
        </div>
        <div className="kv-account flex items-center justify-between">
          Kinavi <Image src="/assets/alice.webp" width={50} height={50} alt="" unoptimized />
        </div>
        <picture className="kv-trio">
          <source media="(prefers-reduced-motion: reduce)" srcSet="/assets/avatars/trio.webp" />
          <source media="(min-resolution: 1.5dppx)" srcSet="/landing/trio.webp" />
          <img src="/assets/trio.webp" width="320" height="320" alt="" />
        </picture>
        <strong>Good morning,<br />Alice!</strong>
        <Gauge phone />
        <div className="kv-tabs flex justify-evenly">
          <div><MessageCircle />Messages</div>
          <div><LayoutGrid fill="currentColor" />Overview</div>
        </div>
      </div>
    </div>
  );
}

const bars = [13,22,36,54,76,45,27,15,17,29,54,85,61,37,20,31,16,11,18,10,7];
function Waveform() {
  return <div className="kv-waveform">{bars.map((height, index) =>
    <i key={index} style={{ height: height + "%", animationDelay: -index * .18 + "s" }} />
  )}</div>;
}

function HeroDemo() {
  return (
    <div className="kv-stage" aria-hidden="true">
      <div className="kv-orbit">
        <Sparkle position="kv-east" /><Sparkle position="kv-west" />
      </div>
      <Phone />
      <div className="kv-note kv-visit">
        <CalendarDays /><span>Next visit<span> · </span><br />Fri, 10 AM</span>
      </div>
      <div className="kv-note kv-audio">
        <span className="kv-play"><Play fill="currentColor" /></span>
        <div>
          <div className="flex justify-between items-center">Visit recap <small>1:12</small></div>
          <Waveform />
        </div>
      </div>
    </div>
  );
}

export function Hero() {
  return (
    <section className="kv-hero text-center" aria-labelledby="intro">
      <svg width="0" height="0" className="absolute" aria-hidden="true">
        <defs>
          <clipPath id="hero-curve" clipPathUnits="objectBoundingBox">
            <path d="M0 0H1V.876 C.78 .942 .57 1.078 0 .94Z" />
          </clipPath>
          <clipPath id="family-curve" clipPathUnits="objectBoundingBox">
            <path d="M0 .12 C.32 -.13 .47 .29 1 0 V1 H0Z" />
          </clipPath>
        </defs>
      </svg>
      <h1 id="intro">
        <span>Left the doctor’s office.</span>
        <span className="kv-blue">What was the plan?</span>
      </h1>
      <p>Kinavi helps you remember what your doctor said, what to do next, and when to go back.</p>
      <div className="kv-actions flex items-center justify-center">
        <Start>Try Kinavi</Start>
        <a href="#how-it-works" className="kv-watch inline-flex items-center">
          <span><Play fill="currentColor" aria-hidden /></span>See how it works
        </a>
      </div>
      <HeroDemo />
    </section>
  );
}

function Calendar() {
  return (
    <div className="kv-calendar" aria-label="Appointment with Dr. Chen on Friday the 18th at 10 AM">
      <div className="grid grid-cols-5">
        {["Mon", "Tue", "Wed", "Thu", "Fri"].map((day, i) =>
          <div className="kv-date" key={day}>
            {day}<b>{14+i}</b>
            {i === 4 && <svg viewBox="0 0 100 80" fill="none">
              <path pathLength="1" stroke="currentColor" strokeWidth="4" strokeLinecap="round"
                d="M68 10 C39 5 4 34 9 57 S67 76 85 46 C101 17 75 1 48 13" />
            </svg>}
          </div>
        )}
      </div>
      <div className="kv-appointment flex items-center"><b>10:00 AM</b>Dr. Chen</div>
    </div>
  );
}

function DailyTasks() {
  return (
    <div className="kv-routine flex items-center">
      <Gauge />
      <ul>
        {["Morning check-in", "Log blood pressure", "Evening walk"].map((label, i) =>
          <li className="flex items-center" key={label}>
            <span className="kv-tick">{i < 2 && <Check aria-hidden />}</span>
            <span className="sr-only">{i < 2 ? "Done" : "To do"}</span>{label}
          </li>
        )}
      </ul>
    </div>
  );
}

function Trail() {
  return (
    <svg className="kv-trail" aria-hidden="true">
      <defs>
        <linearGradient id="journey-color" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#ff9917" /><stop offset=".06" stopColor="#ff9917" />
          <stop offset=".105" stopColor="#b278fa" /><stop offset=".17" stopColor="#4977ff" />
          <stop offset=".45" stopColor="#995aff" /><stop offset=".65" stopColor="#995aff" />
          <stop offset=".85" stopColor="#428dff" /><stop offset="1" stopColor="#23d7a3" />
        </linearGradient>
        <mask id="journey-reveal">
          <path fill="none" stroke="white" strokeWidth="12" strokeLinecap="round" />
        </mask>
      </defs>
      <path className="kv-dots" stroke="url(#journey-color)" mask="url(#journey-reveal)" fill="none" strokeWidth="4" strokeDasharray=".1 12" strokeLinecap="round" />
      <circle r="9" fill="#ff9917" stroke="white" strokeWidth="2.5" />
    </svg>
  );
}

export function Journey() {
  return (
    <section className="kv-journey" id="how-it-works" aria-labelledby="journey-title">
      <h2 id="journey-title" className="text-center">From your first question<br /> to your <span className="kv-blue">follow-up</span></h2>
      <div className="kv-steps">
        <Trail />
        <article className="kv-step kv-milo">
          <div className="kv-copy">
            <p>Milo · Before your visit</p>
            <h3>Go in prepared.</h3>
            <p>Save your questions and get a reminder before you go.</p>
          </div>
          <Calendar />
        </article>
        <article className="kv-step kv-luna">
          <div className="kv-copy">
            <p>Luna · During your visit</p>
            <h3>Listen now.<br />Replay later.</h3>
            <p>Record your visit and turn it into clear notes you can revisit anytime.</p>
          </div>
          <Recap><Waveform /></Recap>
        </article>
        <article className="kv-step kv-nori">
          <div className="kv-copy">
            <p>Nori · After your visit</p>
            <h3>Stay on track.</h3>
            <p>Check in each day and see what’s left to do.</p>
          </div>
          <DailyTasks />
        </article>
      </div>
    </section>
  );
}

export function Family() {
  return (
    <section id="families" className="kv-family" aria-labelledby="family-title">
      <div className="kv-family-inner">
        <div className="kv-update">
          <div className="kv-peek">
            <svg viewBox="0 0 70 60" stroke="#ffb31b" strokeWidth="9" strokeLinecap="round">
              <path d="M6 44l20 7 M23 21l15 16 M50 6l6 19" />
            </svg>
            <picture>
              <source media="(prefers-reduced-motion: reduce)" srcSet="/landing/milo-still.webp" />
              <img alt="Milo" width="400" height="400" loading="lazy" src="/landing/milo.webp" />
            </picture>
          </div>
          <div className="kv-summary">
            <div className="kv-paws" aria-hidden="true"><i /><i /></div>
            <h3 className="flex items-center"><Users aria-hidden /> Alice’s update</h3>
            <p className="flex items-center"><span className="kv-tick"><Check aria-hidden /></span>Morning check-in complete</p>
          </div>
        </div>
        <div className="kv-family-copy">
          <h2 id="family-title">Keep family<br /><span className="kv-blue">in the loop.</span></h2>
          <p>Share a live summary with one link. No sign-in needed.</p>
          <span className="sr-only">Family members have read-only access.</span>
          <Start>Get started</Start>
        </div>
      </div>
    </section>
  );
}
