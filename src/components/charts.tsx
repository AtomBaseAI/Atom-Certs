"use client";

import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

export const CHART_COLORS = ["#7700ff", "#9d5cff", "#c39bff", "#5e00cc", "#3f3350"];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const tooltipStyle: any = {
  background: "var(--surface)",
  border: "1px solid var(--line)",
  borderRadius: "2px",
  boxShadow: "var(--shadow-md)",
  fontSize: 12,
  color: "var(--fg)",
  padding: "8px 10px",
};

const axisProps = {
  stroke: "var(--line-strong)",
  tick: { fill: "var(--muted)", fontSize: 11 },
  tickLine: false,
  axisLine: { stroke: "var(--line)" },
} as const;

export function IssuanceAreaChart({
  data,
  height = 260,
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any[];
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
        <defs>
          <linearGradient id="gradIssued" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#7700ff" stopOpacity={0.32} />
            <stop offset="100%" stopColor="#7700ff" stopOpacity={0.02} />
          </linearGradient>
          <linearGradient id="gradRevoked" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#cf284e" stopOpacity={0.28} />
            <stop offset="100%" stopColor="#cf284e" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="date" {...axisProps} />
        <YAxis allowDecimals={false} {...axisProps} />
        <Tooltip contentStyle={tooltipStyle} cursor={{ stroke: "var(--brand)", strokeOpacity: 0.3 }} />
        <Area type="monotone" dataKey="issued" name="Issued" stroke="#7700ff" strokeWidth={2} fill="url(#gradIssued)" />
        <Area type="monotone" dataKey="revoked" name="Revoked" stroke="#cf284e" strokeWidth={1.6} fill="url(#gradRevoked)" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

const DONUT_COLORS: Record<string, string> = {
  valid: "#0c8a62",
  revoked: "#cf284e",
  expired: "#a86800",
};

export function StatusDonut({
  data,
  height = 220,
  centerLabel,
}: {
   
  data: { name: string; value: number; key: string }[];
  height?: number;
  centerLabel?: string;
}) {
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <div className="relative" style={{ height }}>
      <ResponsiveContainer width="100%" height={height}>
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            innerRadius="62%"
            outerRadius="88%"
            paddingAngle={2}
            strokeWidth={0}
          >
            {data.map((d) => (
              <Cell key={d.key} fill={DONUT_COLORS[d.key] ?? "#7700ff"} />
            ))}
          </Pie>
          <Tooltip contentStyle={tooltipStyle} />
        </PieChart>
      </ResponsiveContainer>
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
        <span className="text-2xl font-bold tabular-nums">{total}</span>
        {centerLabel && <span className="text-[11px] text-muted">{centerLabel}</span>}
      </div>
    </div>
  );
}

export function TemplateBars({
  data,
  height = 240,
}: {
  data: { name: string; count: number }[];
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, bottom: 0, left: 10 }}>
        <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" horizontal={false} />
        <XAxis type="number" allowDecimals={false} {...axisProps} />
        <YAxis type="category" dataKey="name" width={130} {...axisProps} axisLine={false} />
        <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "var(--brand-soft)" }} />
        <Bar dataKey="count" name="Certificates" fill="#7700ff" barSize={18} radius={[2, 2, 2, 2]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function GrowthLineChart({
  data,
  height = 260,
}: {
   
  data: { label: string; total: number }[];
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
        <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="label" {...axisProps} />
        <YAxis allowDecimals={false} {...axisProps} />
        <Tooltip contentStyle={tooltipStyle} />
        <Line
          type="monotone"
          dataKey="total"
          name="Cumulative"
          stroke="#7700ff"
          strokeWidth={2.2}
          dot={false}
          activeDot={{ r: 4, fill: "#7700ff" }}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
