"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { pct, rupiah } from "@/lib/format";
import type { PieSlice, SalesTrendPoint, SalesTrendsReport } from "@/types/api";

/** Palet grafik gaya baru (Figma: New_00, aksen biru, navy, emas). */
const PIE_COLORS = [
  "#1d4bc8",
  "#6696d2",
  "#bf9d65",
  "#1d293c",
  "#1f9d4c",
  "#bd5539",
  "#8a8a93",
  "#d6d6db",
];

const compactFmt = new Intl.NumberFormat("id-ID", {
  notation: "compact",
  maximumFractionDigits: 1,
});

type SalesSlice = { label: string; value: number };

function groupSales(rows: SalesTrendsReport["sales_mix"], field: "brand" | "package_size"): SalesSlice[] {
  const totals = new Map<string, number>();
  for (const row of rows) {
    const label = row[field]?.trim() || "Belum tercatat";
    totals.set(label, (totals.get(label) ?? 0) + Number(row.revenue));
  }
  return Array.from(totals, ([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, "id"));
}

function SalesPie({ title, rows, children }: {
  title: string; rows: SalesSlice[]; children?: React.ReactNode;
}) {
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  return (
    <section className="panel min-w-0">
      <div className="panelhead"><h2>{title}</h2>{children}</div>
      <div className="grid items-center gap-3 px-4 pb-4 sm:grid-cols-[150px_minmax(0,1fr)]">
        <div className="h-40 min-w-0" aria-hidden="true">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={rows} dataKey="value" nameKey="label" outerRadius="90%" isAnimationActive={false}>
                {rows.map((row, i) => <Cell key={row.label} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
              </Pie>
              <Tooltip formatter={(value) => rupiah(value)} />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <ul className="min-w-0 space-y-2">
          {rows.map((row, i) => (
            <li key={row.label} className="grid grid-cols-[10px_minmax(0,1fr)_auto] items-baseline gap-x-2 border-b py-2">
              <span className="size-2 rounded-full" style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} />
              <strong className="break-words">{row.label}</strong>
              <span className="tabular-nums">{pct(100 * row.value / total)}</span>
              <span className="col-start-2 col-span-2 text-sm tabular-nums">{rupiah(row.value)}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function SalesMixCharts({ rows, year }: { rows: SalesTrendsReport["sales_mix"]; year: number }) {
  const [brand, setBrand] = useState("");
  const brands = groupSales(rows, "brand");
  const selected = brand ? rows.filter((row) => (row.brand?.trim() || "Belum tercatat") === brand) : rows;
  if (!brands.length) return <p className="panel pad">Belum ada nilai penjualan per produk untuk tahun {year}.</p>;
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <SalesPie title="Penjualan per merek" rows={brands} />
      <SalesPie title="Penjualan per ukuran kemasan" rows={groupSales(selected, "package_size")}>
        <select aria-label="Merek untuk rincian ukuran" value={brand} onChange={(e) => setBrand(e.target.value)}>
          <option value="">Semua merek</option>
          {brands.map((row) => <option key={row.label}>{row.label}</option>)}
        </select>
      </SalesPie>
    </div>
  );
}

interface ChartPoint {
  label: string;
  sales: number;
  cost: number;
}

/**
 * Panel tren penjualan gaya baru (Figma: Ringkasan): batang bergaris untuk penjualan
 * bersih, batang aktif/terakhir solid, dan penanda HPP di tiap batang. Pemilih mode
 * #chart-mode, navigasi panah kiri/kanan, dan output.chart-tip tetap seperti sebelumnya.
 */
export function SalesTrendChart({ trends }: { trends: SalesTrendPoint[] }) {
  const [mode, setMode] = useState<"month" | "quarter">("month");
  const [width, setWidth] = useState(560);
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const chartRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = chartRef.current;
    if (!el) return;
    const update = () => {
      setWidth(Math.max(240, el.clientWidth - 26));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const data = useMemo<ChartPoint[]>(() => {
    const raw: ChartPoint[] = trends.map((t) => ({
      label: t.month_name ? t.month_name.slice(0, 3) : t.period || String(t.month).padStart(2, "0"),
      sales: t.total_sales,
      cost: t.total_cogs,
    }));
    if (mode === "month" || raw.length <= 3) return raw;
    // Agregasi per kuartal/kelompok saat mode kedua dipilih
    const grouped: ChartPoint[] = [];
    for (let i = 0; i < raw.length; i += 3) {
      const slice = raw.slice(i, i + 3);
      grouped.push({
        label:
          slice.length > 1
            ? `${slice[0].label}–${slice[slice.length - 1].label}`
            : slice[0].label,
        sales: slice.reduce((acc, item) => acc + item.sales, 0),
        cost: slice.reduce((acc, item) => acc + item.cost, 0),
      });
    }
    return grouped;
  }, [trends, mode]);

  const H = 250;
  const left = 46;
  const right = width - 12;
  const top = 16;
  const base = 214;

  const max = Math.max(1, ...data.flatMap((d) => [d.sales, d.cost]));
  const y = (v: number) => base - ((base - top) * Math.max(0, v)) / max;
  const slot = (right - left) / Math.max(1, data.length);
  const barW = Math.max(6, Math.min(64, slot * 0.68));
  const cx = (i: number) => left + slot * (i + 0.5);
  const highlight = activeIdx ?? data.length - 1;
  const tickEvery = Math.max(1, Math.ceil(data.length / Math.max(2, Math.floor((right - left) / 44))));
  const activeDatum = activeIdx !== null ? data[activeIdx] : null;

  return (
    <section className="panel chartpanel">
      <div className="panelhead">
        <div>
          <h2>Tren penjualan</h2>
          <p>Penjualan bersih dan harga pokok</p>
        </div>
        <label className="chart-mode">
          <span className="sr-only">Agregasi grafik</span>
          <select
            id="chart-mode"
            value={mode}
            onChange={(e) => {
              setMode(e.target.value as "month" | "quarter");
              setActiveIdx(null);
            }}
          >
            <option value="month">Bulanan</option>
            <option value="quarter">Kuartalan</option>
          </select>
        </label>
      </div>
      <div className="chartkey">
        <span>
          <i />
          Penjualan bersih
        </span>
        <span>
          <i />
          HPP
        </span>
      </div>
      <div
        id="chart"
        ref={chartRef}
        tabIndex={0}
        role="img"
        aria-label="Tren penjualan bersih dan HPP pada periode pilihan"
        onFocus={() => {
          if (data.length > 0 && activeIdx === null) setActiveIdx(0);
        }}
        onBlur={() => setActiveIdx(null)}
        onKeyDown={(e) => {
          if (data.length === 0) return;
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            e.preventDefault();
            const current = activeIdx ?? 0;
            const next = Math.min(
              data.length - 1,
              Math.max(0, current + (e.key === "ArrowRight" ? 1 : -1)),
            );
            setActiveIdx(next);
          }
        }}
      >
        {data.length > 0 ? (
          <svg
            viewBox={`0 0 ${width} ${H}`}
            preserveAspectRatio="none"
            onPointerLeave={() => setActiveIdx(null)}
          >
            <defs>
              <pattern id="sales-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="7" height="7" fill="var(--chart-sales-soft)" />
                <line x1="0" y1="0" x2="0" y2="7" stroke="white" strokeOpacity={0.45} strokeWidth={2.2} />
              </pattern>
            </defs>

            {[0, 1, 2, 3].map((i) => {
              const value = (max * i) / 3;
              const yPos = y(value);
              return (
                <g key={i}>
                  <line x1={left} x2={right} y1={yPos} y2={yPos} stroke="var(--line)" />
                  <text x={left - 8} y={yPos + 3} textAnchor="end" fontSize={10} fill="var(--quiet)">
                    {compactFmt.format(value)}
                  </text>
                </g>
              );
            })}

            {data.map((d, i) => {
              const h = base - y(d.sales);
              const solid = i === highlight;
              return (
                <g key={`b-${i}`}>
                  <rect
                    x={cx(i) - barW / 2}
                    y={y(d.sales)}
                    width={barW}
                    height={Math.max(0, h)}
                    rx={4}
                    fill={solid ? "var(--chart-sales)" : "url(#sales-hatch)"}
                  />
                  <rect
                    x={cx(i) - barW / 2 + 5}
                    y={y(d.cost) - 2}
                    width={Math.max(2, barW - 10)}
                    height={4}
                    rx={2}
                    fill="var(--chart-cost)"
                  />
                </g>
              );
            })}

            {data.map((d, i) =>
              i % tickEvery === 0 || i === data.length - 1 ? (
                <text key={`t-${i}`} x={cx(i)} y={H - 14} fontSize={11} fill="var(--quiet)" textAnchor="middle">
                  {d.label}
                </text>
              ) : null,
            )}

            {data.map((_, i) => (
              <rect
                key={`hit-${i}`}
                x={left + slot * i}
                y={top}
                width={Math.max(8, slot)}
                height={base - top}
                fill="transparent"
                onPointerEnter={() => setActiveIdx(i)}
              />
            ))}
          </svg>
        ) : null}

        <output className="chart-tip" hidden={!activeDatum}>
          {activeDatum
            ? `${activeDatum.label} · Penjualan ${rupiah(activeDatum.sales)} · HPP ${rupiah(activeDatum.cost)}`
            : ""}
        </output>
      </div>
      <Link className="panel-link" href="/reports/sales-trends">
        Buka laporan keuangan <span aria-hidden="true">→</span>
      </Link>
    </section>
  );
}

interface PieChartCardProps {
  title: string;
  description: string;
  data: PieSlice[];
}

/** Panel distribusi nilai persediaan (merek / ukuran kemasan). */
export function DistributionPieChart({ title, description, data }: PieChartCardProps) {
  return (
    <section className="panel">
      <div className="panelhead">
        <div>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
      </div>
      <div className="h-64 w-full px-4 pb-2">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="percentage"
              nameKey="label"
              innerRadius={55}
              outerRadius={85}
              paddingAngle={2}
              isAnimationActive={false}
            >
              {data.map((entry, index) => (
                <Cell key={entry.label} fill={PIE_COLORS[index % PIE_COLORS.length]} />
              ))}
            </Pie>
            <Tooltip
              formatter={(value, name) => {
                const label = String(name ?? "");
                return [
                  `${Number(value ?? 0).toLocaleString("id-ID", { maximumFractionDigits: 2 })}% · ${data.find((d) => d.label === label)?.stock_qty ?? 0} unit`,
                  label,
                ];
              }}
              contentStyle={{ borderRadius: 12, fontSize: 12, borderColor: "#e7e7ea" }}
            />
            <Legend wrapperStyle={{ fontSize: 12 }} />
          </PieChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
