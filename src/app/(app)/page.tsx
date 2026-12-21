"use client";

import Link from "next/link";
import { SalesTrendChart } from "@/components/app/charts";
import { PeriodFilter } from "@/components/app/period-filter";
import { GradeBadge, StatusBadge } from "@/components/app/status-badge";
import { SvgIcon, type SpriteIconName } from "@/components/app/svg-sprites";
import { useAuth } from "@/lib/auth";
import { dateId, qty, rupiah } from "@/lib/format";
import { CAN, can } from "@/lib/menu";
import { useApi } from "@/lib/use-api";
import type {
  BalanceSheet,
  Delivery,
  Paginated,
  SalesInvoice,
  SalesTrendsReport,
  StockEstimationRow,
} from "@/types/api";

interface Metric {
  label: string;
  value: string;
  scope: string;
  icon: SpriteIconName;
  href: string;
}

interface AlertRow {
  icon: SpriteIconName;
  label: string;
  value: string;
  caption: string;
  href: string;
}

const TODAY_LONG = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "long",
  year: "numeric",
}).format(new Date());

export default function DashboardPage() {
  const { session } = useAuth();
  const role = session?.role;
  const showFinancial = can(CAN.viewFinancialValues, role);

  const balance = useApi<BalanceSheet>(showFinancial ? "/finance/reports/balance-sheet/" : null);
  const trends = useApi<SalesTrendsReport>(
    can(CAN.viewSalesReports, role) ? "/finance/reports/sales-trends/" : null,
  );
  const stock = useApi<StockEstimationRow[]>(
    role === null ? null : "/inventory/products/stock-estimation/",
  );
  const recentInvoices = useApi<Paginated<SalesInvoice>>(
    role === "gudang" ? null : "/finance/sales-invoices/?page=1",
  );
  const recentDeliveries = useApi<Paginated<Delivery>>(
    role ? "/inventory/deliveries/?page=1" : null,
  );

  const stockRows = stock.data ?? [];
  const isRowRisk = (row: StockEstimationRow) =>
    row.is_stock_below_lead_time ??
    row.is_stock_below_28_days ??
    row.estimated_stock_days < (row.lead_time_days ?? 28);
  const lowStock = stockRows.filter(isRowRisk);

  const priorities = [...stockRows]
    .sort((a, b) => {
      const aRisk = isRowRisk(a) ? 0 : 1;
      const bRisk = isRowRisk(b) ? 0 : 1;
      if (aRisk !== bRisk) return aRisk - bRisk;
      return a.abc_class.localeCompare(b.abc_class);
    })
    .slice(0, 5);

  const bs = balance.data;
  const totalSales = (trends.data?.trends ?? []).reduce(
    (sum, point) => sum + point.total_sales,
    0,
  );
  const totalGross = (trends.data?.trends ?? []).reduce(
    (sum, point) => sum + point.gross_profit,
    0,
  );

  const draftDeliveries = (recentDeliveries.data?.results ?? []).filter(
    (d) => d.status === "draft",
  ).length;
  const unpaidInvoices = (recentInvoices.data?.results ?? []).filter(
    (inv) => inv.status === "unpaid" || inv.status === "partially_paid",
  ).length;

  const metrics: Metric[] = showFinancial
    ? [
        {
          label: "Penjualan bersih",
          value: trends.data ? rupiah(totalSales) : "Memuat…",
          scope: "Periode pilihan",
          icon: "sales",
          href: "/reports/sales-trends",
        },
        {
          label: "Laba kotor",
          value: trends.data ? rupiah(totalGross) : "Memuat…",
          scope: "Periode pilihan",
          icon: "layers",
          href: "/reports/sales-trends",
        },
        {
          label: "Laba bersih",
          value: bs ? rupiah(bs.equity.laba_periode_berjalan) : "Memuat…",
          scope: "Periode pilihan",
          icon: "trend",
          href: "/reports/balance-sheet",
        },
        {
          label: "Kas & bank",
          value: bs ? rupiah(bs.assets.kas_dan_bank.subtotal) : "Memuat…",
          scope: "Posisi akhir",
          icon: "wallet",
          href: "/payments",
        },
      ]
    : [
        {
          label: "Dokumen tercatat",
          value: recentDeliveries.data
            ? qty(recentDeliveries.data.count)
            : qty(stockRows.length),
          scope: "Periode pilihan",
          icon: "doc",
          href: role === "gudang" ? "/deliveries" : "/sales-invoices",
        },
        {
          label: "Menunggu proses",
          value: qty(draftDeliveries),
          scope: "Draf periode",
          icon: "clock",
          href: "/deliveries",
        },
        {
          label: "Risiko stok",
          value: stock.data ? qty(lowStock.length) : "Memuat…",
          scope: "Produk dipantau",
          icon: "box",
          href: "/products/abc-analysis",
        },
      ];

  const alerts: AlertRow[] = [];
  if (role !== "gudang") {
    alerts.push({
      icon: "receipt",
      label: "Piutang lewat tempo",
      value: bs ? rupiah(bs.assets.piutang_usaha) : `${unpaidInvoices} faktur`,
      caption: "Tagihan belum lunas",
      href: "/reports/balance-sheet",
    });
  }
  alerts.push({
    icon: "box",
    label: "Risiko kehabisan stok",
    value: `${lowStock.length} produk`,
    caption: "Stok di bawah estimasi aman",
    href: "/products/abc-analysis",
  });
  alerts.push({
    icon: "truck",
    label: "Menunggu pengiriman",
    value: `${draftDeliveries} dokumen`,
    caption: "Pesanan siap diserahkan",
    href: "/deliveries",
  });

  const prompt =
    role === "gudang"
      ? { label: "Periksa penerimaan", href: "/goods-receipts" }
      : can(CAN.createInvoice, role)
        ? { label: "Buat faktur", href: "/sales-invoices/new" }
        : null;

  const recentDocs =
    role === "gudang"
      ? (recentDeliveries.data?.results ?? []).slice(0, 6).map((d) => ({
          id: `del-${d.id}`,
          number: d.delivery_number,
          href: `/deliveries/${d.id}`,
          date: d.delivery_date,
          kind: "Pengiriman",
          party: d.customer_name || "Internal",
          status: d.status,
        }))
      : (recentInvoices.data?.results ?? []).slice(0, 6).map((inv) => ({
          id: `inv-${inv.id}`,
          number: inv.invoice_number,
          href: `/sales-invoices/${inv.id}`,
          date: inv.invoice_date,
          kind: "Penjualan",
          party: inv.customer_name || "Internal",
          status: inv.status,
        }));

  const showChart = showFinancial && trends.data !== null && trends.data.trends.length > 0;
  const [heroMetric, ...restMetrics] = metrics;

  const alertPanel = (
    <section className="insight" aria-labelledby="perlu-tindak">
      <span className="insight-chip">
        <SvgIcon name="alert" />
        <span id="perlu-tindak">Perlu ditindaklanjuti</span>
      </span>
      <p>Posisi per {TODAY_LONG}</p>
      {alerts.map((alert) => (
        <Link key={alert.label} className="actionrow" href={alert.href}>
          <span className="actionicon">
            <SvgIcon name={alert.icon} />
          </span>
          <span>
            <b>{alert.label}</b>
            <small>{alert.caption}</small>
          </span>
          <strong>{alert.value}</strong>
          <span className="chev">›</span>
        </Link>
      ))}
    </section>
  );

  const recentPanel = (
    <section className="panel recent">
      <div className="panelhead">
        <div>
          <h2>Transaksi terbaru</h2>
          <p>Dokumen pada periode pilihan</p>
        </div>
        <Link className="outline" href={role === "gudang" ? "/deliveries" : "/sales-invoices"}>
          Semua dokumen <span>→</span>
        </Link>
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Nomor dokumen</th>
              <th>Tanggal</th>
              <th>Jenis transaksi</th>
              <th>Mitra</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {recentDocs.length === 0 ? (
              <tr>
                <td colSpan={5}>
                  Belum ada dokumen pada periode ini. Pilih periode lain untuk melihat transaksi.
                </td>
              </tr>
            ) : (
              recentDocs.map((doc) => (
                <tr key={doc.id}>
                  <td>
                    <Link className="doc-number" href={doc.href}>
                      {doc.number}
                    </Link>
                  </td>
                  <td>{dateId(doc.date)}</td>
                  <td>{doc.kind}</td>
                  <td>{doc.party}</td>
                  <td>
                    <StatusBadge status={doc.status} />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );

  return (
    <>
      <header className="pagehead overview-head">
        <div>
          <h1>Ringkasan operasional</h1>
          <p>CV Dhana Putra Mandiri</p>
        </div>
        <div className="inline-actions">
          <PeriodFilter />
          {prompt ? (
            <Link className="button" href={prompt.href}>
              + {prompt.label}
            </Link>
          ) : null}
        </div>
      </header>

      {showFinancial ? (
        <div className="workgrid">
          {showChart ? <SalesTrendChart trends={trends.data!.trends} /> : null}

          <section className="panel kpi-hero" aria-label="Ringkasan angka">
            {heroMetric ? (
              <Link href={heroMetric.href}>
                <span>
                  {heroMetric.label}
                  <span className="metric-open" aria-hidden="true">↗</span>
                </span>
                <small>{heroMetric.scope}</small>
                <strong>{heroMetric.value}</strong>
              </Link>
            ) : null}
            {restMetrics.map((metric) => (
              <Link key={metric.label} className="kpi-row" href={metric.href}>
                <span>{metric.label}</span>
                <strong>{metric.value}</strong>
                <small>{metric.scope}</small>
              </Link>
            ))}
          </section>
        </div>
      ) : (
        <div className="metric-grid">
          {metrics.map((metric, idx) => (
            <Link key={metric.label} className={`metric metric-${idx + 1}`} href={metric.href}>
              <div>
                <span className="metric-icon">
                  <SvgIcon name={metric.icon} />
                </span>
                <span>{metric.label}</span>
                <span className="metric-open">↗</span>
              </div>
              <strong>{metric.value}</strong>
              <small>{metric.scope}</small>
            </Link>
          ))}
        </div>
      )}

      <div className="workgrid">
        {recentPanel}
        {alertPanel}
      </div>

      {priorities.length > 0 ? (
        <section className="panel">
          <div className="panelhead">
            <div>
              <h2>Prioritas pemeriksaan stok</h2>
              <p>Kelas ABC dan estimasi cakupan per produk · batas aman 28 hari</p>
            </div>
            <Link className="outline" href="/products/abc-analysis">
              Lihat analisis →
            </Link>
          </div>
          <div className="stock-cards">
            {priorities.map((r) => {
              const risk = isRowRisk(r);
              const days = r.estimated_stock_days != null ? Number(r.estimated_stock_days) : null;
              const limit = r.lead_time_days ?? 28;
              const fill = days != null ? Math.max(4, Math.min(100, (days / limit) * 100)) : 0;
              return (
                <Link key={r.id} className="stock-card" href={`/stock-movements?product=${r.id}`}>
                  <header>
                    <span>
                      {r.brand} {r.package_size}
                    </span>
                    <GradeBadge grade={r.abc_class} />
                  </header>
                  <strong>
                    {days != null
                      ? `${days.toLocaleString("id-ID", {
                          minimumFractionDigits: 1,
                          maximumFractionDigits: 1,
                        })} hari`
                      : "—"}
                  </strong>
                  <small>
                    Cakupan · stok {qty(r.current_stock)} {r.uom}
                  </small>
                  <span className="coverage" data-safe={!risk} aria-hidden="true">
                    <i style={{ width: `${fill}%` }} />
                  </span>
                  <span className="risk" data-safe={!risk}>
                    {risk ? "Berisiko" : "Aman"}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      ) : null}
    </>
  );
}
