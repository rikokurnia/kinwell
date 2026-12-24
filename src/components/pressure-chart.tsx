"use client";
import { useReducedMotion } from "motion/react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { HealthChartsResponse } from "@/contracts";
import { shortDate } from "@/lib/api-client/models";

export default function Pressure({
  bp,
  range,
  setRange,
}: {
  bp: HealthChartsResponse["bloodPressure"];
  range: number;
  setRange: (r: number) => void;
}) {
  const reduced = useReducedMotion();
  const points = bp.points.slice(-range);
  const dotRadius = range === 7 ? 3.5 : range === 14 ? 2.5 : 2;
  return (
    <div className="surface pressure">
      <div className="row spread">
        <h3>Blood pressure</h3>
        <select
          aria-label="Blood pressure range"
          value={range}
          onChange={(e) => setRange(+e.target.value)}
        >
          {[7, 14, 30].map((n) => (
            <option key={n} value={n}>
              {n} days
            </option>
          ))}
        </select>
      </div>
      <div className="bp-reading">
        <strong>
          {bp.latest ? bp.latest.systolic + "/" + bp.latest.diastolic : "—"}
        </strong>{" "}
        mmHg
      </div>
      {points.length ? (
        <>
          <div className="bpchart">
            <ResponsiveContainer width="100%" height="100%" minWidth={1}>
              <AreaChart
                key={range}
                data={points}
                margin={{ left: 0, right: 6, top: 8, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="bpSystolicFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4766ef" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#4766ef" stopOpacity={0.03} />
                  </linearGradient>
                  <linearGradient id="bpDiastolicFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1ab79a" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#1ab79a" stopOpacity={0.03} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  vertical={false}
                  stroke="#e6ebef"
                  strokeDasharray="3 4"
                />
                <XAxis
                  dataKey="date"
                  tickFormatter={(x) =>
                    range === 7
                      ? new Date(x + "T12:00").toLocaleDateString("en-US", {
                          weekday: "narrow",
                        })
                      : String(Number(x.slice(-2)))
                  }
                  axisLine={false}
                  tickLine={false}
                  minTickGap={12}
                  height={22}
                />
                <YAxis
                  width={31}
                  domain={[
                    (n: number) => Math.floor((n - 5) / 10) * 10,
                    (n: number) => Math.ceil((n + 5) / 10) * 10,
                  ]}
                  tickCount={4}
                  interval={0}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ stroke: "#c7d7f5", strokeWidth: 1, strokeDasharray: "3 3" }}
                  content={({ active, payload }) => {
                    const entry = payload?.[0]?.payload;
                    return active && entry ? (
                      <div className="bp-hint">
                        {shortDate(entry.date + "T12:00")}
                        <br />
                        <span style={{ color: "#4766ef", fontWeight: 700 }}>●</span>{" "}
                        <b>{entry.systolic}</b> /{" "}
                        <span style={{ color: "#1ab79a", fontWeight: 700 }}>●</span>{" "}
                        <b>{entry.diastolic}</b> mmHg
                      </div>
                    ) : null;
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="systolic"
                  name="Systolic"
                  stroke="#4766ef"
                  strokeWidth={2.5}
                  fill="url(#bpSystolicFill)"
                  dot={{ r: dotRadius, fill: "#4766ef", stroke: "#ffffff", strokeWidth: 1.5 }}
                  activeDot={{ r: 5.5, fill: "#4766ef", stroke: "#ffffff", strokeWidth: 2 }}
                  animationBegin={180}
                  animationDuration={950}
                  isAnimationActive={!reduced}
                />
                <Area
                  type="monotone"
                  dataKey="diastolic"
                  name="Diastolic"
                  stroke="#1ab79a"
                  strokeWidth={2.5}
                  fill="url(#bpDiastolicFill)"
                  dot={{ r: dotRadius, fill: "#1ab79a", stroke: "#ffffff", strokeWidth: 1.5 }}
                  activeDot={{ r: 5.5, fill: "#1ab79a", stroke: "#ffffff", strokeWidth: 2 }}
                  animationBegin={280}
                  animationDuration={950}
                  isAnimationActive={!reduced}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="legend row">
            <i />
            Systolic
            <i />
            Diastolic
          </div>
        </>
      ) : (
        <p>No readings yet. Add one at check-in.</p>
      )}
    </div>
  );
}
