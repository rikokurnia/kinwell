"use client";
import { useReducedMotion } from "motion/react";
import {
  Bar,
  BarChart,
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
  const points = bp.points
    .slice(-range)
    .map((p) => ({ ...p, reading: [p.diastolic, p.systolic] }));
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
              <BarChart
                key={range}
                data={points}
                margin={{ left: 0, right: 2, top: 6, bottom: 0 }}
              >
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
                  width={29}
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
                  cursor={{ fill: "#eff6ff", radius: 8 }}
                  content={({ active, payload }) => {
                    const entry = payload?.[0]?.payload;
                    return active && entry ? (
                      <div className="bp-hint">
                        {shortDate(entry.date + "T12:00")}
                        <br />
                        <b>
                          {entry.systolic}/{entry.diastolic} mmHg
                        </b>
                      </div>
                    ) : null;
                  }}
                />
                <Bar
                  dataKey="reading"
                  maxBarSize={11}
                  fill="#d4e5fb"
                  animationBegin={250}
                  animationDuration={1050}
                  isAnimationActive={!reduced}
                  shape={({ x, y, width, height }) => {
                    const center = Number(x) + Number(width) / 2,
                      top = Number(y),
                      bottom = top + Number(height),
                      r = Math.min(5, Number(width) / 2);
                    return (
                      <g>
                        <line
                          x1={center}
                          x2={center}
                          y1={top}
                          y2={bottom}
                          style={{ strokeWidth: r * 1.28 }}
                          stroke="#d4e5fb"
                        />
                        <circle cx={center} cy={top} r={r} fill="#4766ef" />
                        <circle cx={center} cy={bottom} r={r} fill="#1ab79a" />
                      </g>
                    );
                  }}
                />
              </BarChart>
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
