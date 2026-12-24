import { motion, useReducedMotion, animate } from "motion/react";
import { Heart, Moon, Footprints, ListChecks, PawPrint } from "lucide-react";
import { useId, useEffect, useRef, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
} from "recharts";
import type { HealthChartsResponse } from "@/contracts";
import { count, sleepTime, shortDate } from "@/lib/api-client/models";
import { useCare } from "@/hooks/use-care";
import { IconArt, Modal } from "./companions";

function Reading({
  value,
  unit,
}: {
  value: number | null;
  unit?: "sleep" | "percent";
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduced = useReducedMotion();
  function format(n: number) {
    if (unit === "sleep") return sleepTime(Math.round(n));
    return (
      Math.round(n).toLocaleString("en-US") + (unit === "percent" ? "%" : "")
    );
  }
  useEffect(() => {
    const element = ref.current;
    if (!element || value === null || reduced) return;
    element.textContent = format(0);
    const controls = animate(0, value, {
      duration: 1.05,
      delay: 0.16,
      ease: "easeOut",
      onUpdate: (n) => (element.textContent = format(n)),
    });
    return () => controls.stop();
  }, [value, unit, reduced]);
  return <span ref={ref}>{value === null ? "—" : format(value)}</span>;
}

function Gauge({ done, total }: { done: number; total: number }) {
  const reduced = useReducedMotion();
  const percent = total ? done / total : 0;
  return (
    <div className="daily-content">
      <div>
        <strong>
          <Reading value={percent * 100} unit="percent" />
        </strong>
        <small>
          {done} of {total} tasks
        </small>
      </div>
      <div className="dial">
        <svg viewBox="0 0 86 86" aria-hidden>
          <circle
            cx="43"
            cy="43"
            r="36"
            fill="none"
            stroke="#ffffffb5"
            style={{ strokeWidth: 9 }}
          />
          {!!done && (
            <motion.circle
              cx="43"
              cy="43"
              r="36"
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              style={{ strokeWidth: 9 }}
              initial={{ pathLength: reduced ? percent : 0 }}
              animate={{ pathLength: percent }}
              transition={{
                duration: reduced ? 0 : 1.18,
                delay: reduced ? 0 : 0.15,
                ease: "easeOut",
              }}
            />
          )}
        </svg>
        <PawPrint fill="currentColor" />
      </div>
    </div>
  );
}

export function Bars({
  values,
  labels,
}: {
  values: number[];
  labels?: string[];
}) {
  const reduced = useReducedMotion();
  const max = Math.max(1, ...values);
  return (
    <div className="bars">
      {values.map((v, i) => (
        <div key={i}>
          <motion.i
            initial={{ scaleY: reduced ? 1 : 0 }}
            animate={{ scaleY: 1 }}
            transition={{ duration: 0.65, delay: 0.16 + 0.065 * i }}
            style={{ height: (v / max) * 100 + "%" }}
          />
          {labels && <small>{labels[i]}</small>}
        </div>
      ))}
    </div>
  );
}
function Trend({
  values,
  kind,
}: {
  values: number[];
  kind: "pulse" | "sleep" | "walks";
}) {
  const id = useId();
  const reduced = useReducedMotion();
  if (!values.length) return <small>No readings yet</small>;
  const min = kind === "pulse" ? Math.min(...values) - 2 : 0;
  const data = values.map((value) => ({ value: value - min }));
  const timing = {
    animationBegin: 220,
    animationDuration: 1050,
    isAnimationActive: !reduced,
  };
  return (
    <div className="trend" aria-hidden>
      <ResponsiveContainer width="100%" height="100%" minWidth={1}>
        {kind === "sleep" ? (
          <BarChart
            accessibilityLayer={false}
            data={data}
            margin={{ top: 2, bottom: 0, left: 0, right: 0 }}
            barCategoryGap="22%"
          >
            <Bar
              dataKey="value"
              radius={6}
              maxBarSize={14}
              background={{ fill: "#ffffff90", radius: 6 }}
              {...timing}
            >
              {data.map((_, i) => (
                <Cell
                  key={i}
                  fill={i === data.length - 1 ? "#7144db" : "#aa88f4"}
                />
              ))}
            </Bar>
          </BarChart>
        ) : (
          <AreaChart
            accessibilityLayer={false}
            data={data}
            margin={{ top: 5, bottom: 1, left: 5, right: 6 }}
          >
            <defs>
              <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                <stop stopColor="currentColor" stopOpacity=".35" />
                <stop offset="1" stopColor="currentColor" stopOpacity=".01" />
              </linearGradient>
            </defs>
            <Area
              type={kind === "pulse" ? "natural" : "monotone"}
              stroke="currentColor"
              strokeWidth={2.7}
              dataKey="value"
              fill={"url(#" + id + ")"}
              fillOpacity={1}
              dot={({ index, cx, cy }) =>
                index === data.length - 1 ? (
                  <circle
                    key={index}
                    cx={cx}
                    cy={cy}
                    r={4.5}
                    stroke="white"
                    strokeWidth={2}
                    fill="currentColor"
                  />
                ) : (
                  <g key={index} />
                )
              }
              {...timing}
            />
          </AreaChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}

export function Metrics({ open }: { open: () => void }) {
  const {
    care: { charts: c, tasks },
  } = useCare();
  const [metric, select] = useState<"sleep" | "steps" | "heartRate">();
  const [range, setRange] = useState(7);
  const title =
    metric === "sleep" ? "Sleep" : metric === "steps" ? "Steps" : "Heart rate";
  const color =
    metric === "sleep" ? "#8962db" : metric === "steps" ? "#07977d" : "#e34f67";
  const reduced = useReducedMotion();
  const points = metric
    ? c[metric].points
        .slice(-range)
        .map((p) => ({
          date: shortDate(p.date + "T12:00"),
          value: "minutes" in p ? p.minutes : p.value,
        }))
    : [];
  function format(value: number) {
    return metric === "sleep"
      ? sleepTime(Math.round(value))
      : value.toLocaleString("en-US") + (metric === "heartRate" ? " bpm" : "");
  }
  return (
    <>
      <section aria-label="Health overview" className="tracker">
        <button className="stat daily" onClick={open}>
          <span>
            <ListChecks />
            Daily progress
          </span>
          <Gauge done={count(tasks)} total={tasks.length} />
        </button>
        <button className="stat pulse" onClick={() => select("heartRate")}>
          <span>
            <Heart />
            Heart rate
          </span>
          <strong>
            <Reading value={c.heartRate.latest} /> <small>bpm</small>
          </strong>
          <Trend
            kind="pulse"
            values={c.heartRate.points.slice(-10).map((p) => p.value)}
          />
        </button>
        <button className="stat sleep" onClick={() => select("sleep")}>
          <span>
            <Moon />
            Sleep
          </span>
          <strong>
            <Reading unit="sleep" value={c.sleep.latestMinutes} />
          </strong>
          <Trend
            kind="sleep"
            values={c.sleep.points.slice(-10).map((p) => p.minutes)}
          />
        </button>
        <button className="stat walks" onClick={() => select("steps")}>
          <span>
            <Footprints />
            Steps
          </span>
          <strong>
            <Reading value={c.steps.latest} />
          </strong>
          <Trend
            kind="walks"
            values={c.steps.points.slice(-10).map((p) => p.value)}
          />
        </button>
      </section>
      <Modal
        title={title}
        open={!!metric}
        onOpenChange={(open) => {
          if (!open) select(undefined);
        }}
      >
        <div className="stack">
          <div className="row spread">
            <b>
              {points.length
                ? format(points[points.length - 1].value)
                : "No readings yet"}
            </b>
            <select
              aria-label="History range"
              value={range}
              onChange={(e) => setRange(+e.target.value)}
            >
              {[7, 14, 30].map((n) => (
                <option value={n} key={n}>
                  {n} days
                </option>
              ))}
            </select>
          </div>
          {points.length > 0 && (
            <div style={{ height: 192, fontSize: 12 }}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  key={range}
                  data={points}
                  margin={{ top: 8, right: 15, bottom: 0, left: 0 }}
                >
                  <CartesianGrid vertical={false} strokeDasharray="4 5" />
                  <XAxis
                    dataKey="date"
                    tickLine={false}
                    axisLine={false}
                    minTickGap={12}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    width={42}
                    tickFormatter={(n) =>
                      metric === "sleep" ? Math.round(n / 6) / 10 + "h" : n
                    }
                  />
                  <Tooltip
                    formatter={(value) => [format(Number(value)), title]}
                  />
                  <Area
                    dataKey="value"
                    stroke={color}
                    fill={color}
                    fillOpacity={0.13}
                    dot={{ r: 3 }}
                    type="monotone"
                    animationDuration={1000}
                    isAnimationActive={!reduced}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="reading-list">
            {points
              .slice()
              .reverse()
              .map((p) => (
                <div className="list-item row spread" key={p.date}>
                  {p.date}
                  <b>{format(p.value)}</b>
                </div>
              ))}
          </div>
        </div>
      </Modal>
    </>
  );
}
export function SleepStrip({ charts }: { charts: HealthChartsResponse }) {
  return (
    <div className="surface row sleep strip">
      <IconArt id="moon" size={40} />
      <h3>Sleep</h3>
      <b>{charts.sleep.latestFormatted || "—"}</b>
      <Bars values={charts.sleep.points.slice(-7).map((p) => p.minutes)} />
    </div>
  );
}
