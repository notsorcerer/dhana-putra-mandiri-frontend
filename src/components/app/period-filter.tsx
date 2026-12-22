"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { SvgIcon } from "@/components/app/svg-sprites";

function formatShortDate(iso: string, withYear: boolean): string {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
  }).format(d);
}

/** Tanggal lokal browser dalam format YYYY-MM-DD. */
function isoLocal(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Rentang tanggal terpilih (YYYY-MM-DD). null = semua tanggal. */
export interface PeriodRange {
  start: string;
  end: string;
}

interface PeriodFilterProps {
  /** Rentang yang sedang diterapkan. null/undefined = belum ada filter. */
  value?: PeriodRange | null;
  /** Dipanggil saat "Terapkan periode" (rentang) atau "Semua tanggal" (null). */
  onApply?: (range: PeriodRange | null) => void;
}

/**
 * Dropdown pemilih rentang tanggal (<details class="filter">).
 * Halaman tabel meneruskan rentang ini ke API sebagai start_date & end_date
 * lewat usePeriodParams(). Tanpa filter, label menampilkan "Semua tanggal".
 */
export function PeriodFilter({ value, onApply }: PeriodFilterProps) {
  const [draftStart, setDraftStart] = useState(value?.start ?? "");
  const [draftEnd, setDraftEnd] = useState(value?.end ?? "");
  const detailsRef = useRef<HTMLDetailsElement>(null);

  const close = () => {
    if (detailsRef.current) detailsRef.current.open = false;
  };

  // Isi awal input saat dropdown dibuka (bukan saat render) supaya tanggal
  // dihitung dari jam browser dan tidak memicu hydration mismatch.
  const handleToggle = () => {
    if (!detailsRef.current?.open) return;
    if (value) {
      setDraftStart(value.start);
      setDraftEnd(value.end);
    } else if (!draftStart || !draftEnd) {
      const now = new Date();
      setDraftStart(isoLocal(new Date(now.getFullYear(), now.getMonth(), 1)));
      setDraftEnd(isoLocal(now));
    }
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const [start, end] = draftStart <= draftEnd ? [draftStart, draftEnd] : [draftEnd, draftStart];
    onApply?.({ start, end });
    close();
  };

  const handleReset = () => {
    onApply?.(null);
    close();
  };

  const label = value
    ? `${formatShortDate(value.start, value.start.slice(0, 4) !== value.end.slice(0, 4))} – ${formatShortDate(value.end, true)}`
    : "Semua tanggal";

  return (
    <details ref={detailsRef} className="filter" onToggle={handleToggle}>
      <summary>
        <SvgIcon name="calendar" />
        {label} <span>⌄</span>
      </summary>
      <form onSubmit={handleSubmit}>
        <label>
          Mulai
          <input
            name="awal"
            type="date"
            value={draftStart}
            onChange={(e) => setDraftStart(e.target.value)}
            required
          />
        </label>
        <label>
          Sampai
          <input
            name="akhir"
            type="date"
            value={draftEnd}
            onChange={(e) => setDraftEnd(e.target.value)}
            required
          />
        </label>
        <button type="submit">Terapkan periode</button>
        {value ? (
          <button type="button" className="filter-reset" onClick={handleReset}>
            Semua tanggal
          </button>
        ) : null}
      </form>
    </details>
  );
}

/**
 * State periode untuk halaman tabel. `periodParams` langsung dipakai sebagai
 * extraParams usePaginated, sehingga API menerima ?start_date=…&end_date=….
 */
export function usePeriodParams() {
  const [period, setPeriodState] = useState<PeriodRange | null>(null);
  const setPeriod = useCallback((range: PeriodRange | null) => setPeriodState(range), []);
  const periodParams = useMemo(
    () => ({ start_date: period?.start, end_date: period?.end }),
    [period],
  );
  return { period, setPeriod, periodParams };
}
