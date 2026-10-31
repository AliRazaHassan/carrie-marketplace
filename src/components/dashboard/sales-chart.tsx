"use client";

import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type Point = { day: string; salesCents: number; orders: number };

function tipStyle() {
  return {
    background: "rgba(15,23,42,0.92)",
    border: "1px solid rgba(255,255,255,0.12)",
    borderRadius: 12,
    fontSize: 12,
  };
}

export function SalesAreaChart({ data, currency = "USD" }: { data: Point[]; currency?: string }) {
  const format = (cents: number) =>
    new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100);
  const rows = data.map((d) => ({
    label: d.day.slice(5),
    sales: Math.round(d.salesCents / 100),
    orders: d.orders,
    raw: d.salesCents,
  }));
  if (rows.length === 0) {
    return <p className="py-10 text-center text-sm text-white/50">No paid orders in this period.</p>;
  }
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#a78bfa" stopOpacity={0.55} />
              <stop offset="100%" stopColor="#a78bfa" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
          <XAxis dataKey="label" tick={{ fill: "rgba(255,255,255,0.45)", fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: "rgba(255,255,255,0.45)", fontSize: 11 }} axisLine={false} tickLine={false} width={40} />
          <Tooltip
            contentStyle={tipStyle()}
            labelStyle={{ color: "rgba(255,255,255,0.7)" }}
            formatter={(value: number, name: string, props: { payload?: { raw?: number; orders?: number } }) => {
              if (name === "sales") return [format((props.payload?.raw ?? value * 100) as number), "Sales"];
              return [value, "Orders"];
            }}
          />
          <Area type="monotone" dataKey="sales" stroke="#c4b5fd" strokeWidth={2.5} fill="url(#salesFill)" name="sales" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function OrdersBarChart({ data }: { data: Point[] }) {
  const rows = data.map((d) => ({ label: d.day.slice(5), orders: d.orders }));
  if (rows.length === 0) {
    return <p className="py-10 text-center text-sm text-white/50">No order volume yet.</p>;
  }
  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
          <XAxis dataKey="label" tick={{ fill: "rgba(255,255,255,0.45)", fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis allowDecimals={false} tick={{ fill: "rgba(255,255,255,0.45)", fontSize: 11 }} axisLine={false} tickLine={false} width={28} />
          <Tooltip contentStyle={tipStyle()} labelStyle={{ color: "rgba(255,255,255,0.7)" }} />
          <Bar dataKey="orders" fill="#34d399" radius={[6, 6, 0, 0]} name="Orders" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
