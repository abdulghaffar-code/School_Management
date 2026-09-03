"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Area, AreaChart } from "recharts";

const gridColor = "#e3e7f0";
const mutedColor = "#94a3b8";
const brand = "#2a78d6";

function CurrencyTooltip({ active, payload, label }: { active?: boolean; payload?: { value: number }[]; label?: string }) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-lg border border-border bg-white px-3 py-2 text-xs shadow-md">
      <p className="font-semibold text-navy-900">{label}</p>
      <p className="text-muted">PKR {payload[0].value.toLocaleString()}</p>
    </div>
  );
}

export function RevenueBarChart({ data }: { data: { month: string; revenue: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={gridColor} />
        <XAxis dataKey="month" tick={{ fill: mutedColor, fontSize: 12 }} axisLine={{ stroke: gridColor }} tickLine={false} />
        <YAxis
          tick={{ fill: mutedColor, fontSize: 12 }}
          axisLine={false}
          tickLine={false}
          tickFormatter={(value: number) => `${Math.round(value / 1000)}k`}
        />
        <Tooltip cursor={{ fill: "#f4f6fb" }} content={<CurrencyTooltip />} />
        <Bar dataKey="revenue" fill={brand} radius={[4, 4, 0, 0]} maxBarSize={40} />
      </BarChart>
    </ResponsiveContainer>
  );
}

function PercentTooltip({ active, payload, label }: { active?: boolean; payload?: { value: number }[]; label?: string }) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-lg border border-border bg-white px-3 py-2 text-xs shadow-md">
      <p className="font-semibold text-navy-900">{label}</p>
      <p className="text-muted">{payload[0].value}% collected</p>
    </div>
  );
}

export function CollectionTrendArea({ data }: { data: { month: string; percent: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        <defs>
          <linearGradient id="fee-trend-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={brand} stopOpacity={0.25} />
            <stop offset="100%" stopColor={brand} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke={gridColor} />
        <XAxis dataKey="month" tick={{ fill: mutedColor, fontSize: 12 }} axisLine={{ stroke: gridColor }} tickLine={false} />
        <YAxis tick={{ fill: mutedColor, fontSize: 12 }} axisLine={false} tickLine={false} tickFormatter={(v: number) => `${v}%`} />
        <Tooltip content={<PercentTooltip />} />
        <Area type="monotone" dataKey="percent" stroke={brand} strokeWidth={2} fill="url(#fee-trend-fill)" dot={{ r: 3, fill: brand }} />
      </AreaChart>
    </ResponsiveContainer>
  );
}
