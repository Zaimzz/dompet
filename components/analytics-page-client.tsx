"use client";

import { useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  Bot,
  ChevronLeft,
  ChevronRight,
  Flame,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { formatFullDateId, formatRupiah } from "@/lib/format";
import { ForecastTab } from "@/components/forecast-tab";
import { AiAdvisorTab } from "@/components/ai-advisor-tab";
import type {
  ForecastGoal,
  ForecastSubscription,
} from "@/lib/forecast-engine";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";

export interface AnalyticsTransaction {
  id: string;
  type: "expense" | "income" | "transfer";
  amount: number;
  note: string;
  transactionDate: string; // YYYY-MM-DD
  walletName: string;
  categoryName: string | null;
  categoryColor: string;
}

interface AnalyticsPageClientProps {
  transactions: AnalyticsTransaction[];
  months: { key: string; label: string; shortLabel: string }[]; // 6 bulan terakhir, urut lama -> baru
  todayIso: string;
  totalBalance: number;
  subscriptions: ForecastSubscription[];
  goals: ForecastGoal[];
}

const WEEKDAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

function getHeatmapLevel(amount: number, maxDayExpense: number): 0 | 1 | 2 | 3 | 4 {
  if (amount <= 0) return 0;
  if (maxDayExpense <= 0) return 1;
  const ratio = amount / maxDayExpense;
  if (ratio <= 0.25) return 1;
  if (ratio <= 0.5) return 2;
  if (ratio <= 0.75) return 3;
  return 4;
}

const HEATMAP_STYLES: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: "bg-emerald-500/12 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300 border-emerald-500/20",
  1: "bg-muted text-foreground border-border/60",
  2: "bg-amber-200/80 text-amber-950 dark:bg-amber-900/60 dark:text-amber-200 border-amber-400/30",
  3: "bg-orange-300/85 text-orange-950 dark:bg-orange-900/70 dark:text-orange-200 border-orange-500/30",
  4: "bg-rose-300/90 text-rose-950 dark:bg-rose-900/75 dark:text-rose-100 border-rose-500/40",
};

export function AnalyticsPageClient({
  transactions,
  months,
  todayIso,
  totalBalance,
  subscriptions,
  goals,
}: AnalyticsPageClientProps) {
  const [activeTab, setActiveTab] = useState<
    "overview" | "forecast" | "advisor"
  >("overview");
  const [monthIdx, setMonthIdx] = useState(months.length - 1);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [hoveredMonthKey, setHoveredMonthKey] = useState<string | null>(null);

  const activeMonth = months[monthIdx];

  // Transaksi pada bulan terpilih
  const monthTxs = useMemo(
    () =>
      transactions.filter((tx) =>
        tx.transactionDate.startsWith(activeMonth.key)
      ),
    [transactions, activeMonth.key]
  );

  // Ringkasan bulan terpilih
  const { monthlyIncome, monthlyExpense, netCashflow, savingRate } =
    useMemo(() => {
      let inc = 0;
      let exp = 0;
      for (const tx of monthTxs) {
        if (tx.type === "income") inc += tx.amount;
        else if (tx.type === "expense") exp += tx.amount;
      }
      const net = inc - exp;
      const rate = inc > 0 ? Math.round((net / inc) * 100) : 0;
      return {
        monthlyIncome: inc,
        monthlyExpense: exp,
        netCashflow: net,
        savingRate: rate,
      };
    }, [monthTxs]);

  // Data Kalender Heatmap untuk bulan terpilih
  const calendarData = useMemo(() => {
    const [year, month] = activeMonth.key.split("-").map(Number);
    const daysInMonth = new Date(year, month, 0).getDate();
    // JS getDay(): 0=Min, 1=Sen ... 6=Sab -> ubah ke 0=Sen ... 6=Min
    const firstDayJs = new Date(year, month - 1, 1).getDay();
    const startOffset = firstDayJs === 0 ? 6 : firstDayJs - 1;

    const expenseByDate = new Map<string, number>();
    const txsByDate = new Map<string, AnalyticsTransaction[]>();

    for (const tx of monthTxs) {
      const list = txsByDate.get(tx.transactionDate) ?? [];
      list.push(tx);
      txsByDate.set(tx.transactionDate, list);

      if (tx.type === "expense") {
        expenseByDate.set(
          tx.transactionDate,
          (expenseByDate.get(tx.transactionDate) ?? 0) + tx.amount
        );
      }
    }

    const maxDayExpense = Math.max(0, ...Array.from(expenseByDate.values()));

    let noSpendDays = 0;
    const days: {
      day: number;
      iso: string;
      expense: number;
      level: 0 | 1 | 2 | 3 | 4;
      isFuture: boolean;
      txCount: number;
    }[] = [];

    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${activeMonth.key}-${String(d).padStart(2, "0")}`;
      const isFuture = iso > todayIso;
      const expense = expenseByDate.get(iso) ?? 0;
      if (!isFuture && expense === 0) {
        noSpendDays++;
      }
      days.push({
        day: d,
        iso,
        expense,
        level: getHeatmapLevel(expense, maxDayExpense),
        isFuture,
        txCount: txsByDate.get(iso)?.length ?? 0,
      });
    }

    return { startOffset, days, noSpendDays, maxDayExpense, txsByDate };
  }, [activeMonth.key, monthTxs, todayIso]);

  // Grafik Tren 6 Bulan Terakhir
  const trendData = useMemo(() => {
    const rows = months.map((m) => {
      let income = 0;
      let expense = 0;
      for (const tx of transactions) {
        if (!tx.transactionDate.startsWith(m.key)) continue;
        if (tx.type === "income") income += tx.amount;
        else if (tx.type === "expense") expense += tx.amount;
      }
      return { ...m, income, expense };
    });

    const maxVal = Math.max(
      1,
      ...rows.flatMap((r) => [r.income, r.expense])
    );

    return { rows, maxVal };
  }, [months, transactions]);

  // Breakdown Top Kategori Pengeluaran (bulan terpilih)
  const categoryBreakdown = useMemo(() => {
    const map = new Map<
      string,
      { name: string; color: string; amount: number; count: number }
    >();

    for (const tx of monthTxs) {
      if (tx.type !== "expense") continue;
      const name = tx.categoryName ?? "Tanpa Kategori";
      const existing = map.get(name);
      if (existing) {
        existing.amount += tx.amount;
        existing.count += 1;
      } else {
        map.set(name, {
          name,
          color: tx.categoryColor,
          amount: tx.amount,
          count: 1,
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => b.amount - a.amount);
  }, [monthTxs]);

  const selectedDayTxs = selectedDay
    ? (calendarData.txsByDate.get(selectedDay) ?? [])
    : [];

  const highlightedTrend =
    trendData.rows.find((r) => r.key === hoveredMonthKey) ??
    trendData.rows[monthIdx];

  return (
    <div className="space-y-6">
      {/* Header + Tab Switch */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Analitik</h1>
          <p className="text-xs text-muted-foreground">
            Pola pengeluaran, proyeksi saldo & rekomendasi target
          </p>
        </div>

        <div className="inline-flex items-center rounded-lg bg-muted p-1 self-start">
          <button
            type="button"
            onClick={() => setActiveTab("overview")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === "overview"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Heatmap & Tren
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("forecast")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === "forecast"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Proyeksi
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("advisor")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === "advisor"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Bot className="h-3.5 w-3.5" />
            AI Advisor
          </button>
        </div>
      </div>

      {activeTab === "advisor" ? (
        <AiAdvisorTab />
      ) : activeTab === "forecast" ? (
        <ForecastTab
          totalBalance={totalBalance}
          transactions={transactions}
          subscriptions={subscriptions}
          goals={goals}
          todayIso={todayIso}
        />
      ) : (
        <>
          {/* Filter Bulan */}
          <div className="flex justify-end">
            <div className="inline-flex items-center gap-1 rounded-lg border border-border/80 bg-card px-1 py-1">
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                disabled={monthIdx <= 0}
                onClick={() => {
                  setMonthIdx((i) => Math.max(0, i - 1));
                  setSelectedDay(null);
                }}
                aria-label="Bulan sebelumnya"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-xs font-medium px-2 min-w-[105px] text-center">
                {activeMonth.label}
              </span>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                disabled={monthIdx >= months.length - 1}
                onClick={() => {
                  setMonthIdx((i) => Math.min(months.length - 1, i + 1));
                  setSelectedDay(null);
                }}
                aria-label="Bulan berikutnya"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>

      {/* 3 Kartu Ringkasan Arus Kas */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        <Card className="border-border/80">
          <CardContent className="p-3.5 space-y-1">
            <p className="text-[11px] text-muted-foreground">Pemasukan</p>
            <p className="text-sm sm:text-base font-bold tabular-nums text-emerald-600 dark:text-emerald-400 truncate">
              {formatRupiah(monthlyIncome)}
            </p>
          </CardContent>
        </Card>

        <Card className="border-border/80">
          <CardContent className="p-3.5 space-y-1">
            <p className="text-[11px] text-muted-foreground">Pengeluaran</p>
            <p className="text-sm sm:text-base font-bold tabular-nums text-rose-600 dark:text-rose-400 truncate">
              {formatRupiah(monthlyExpense)}
            </p>
          </CardContent>
        </Card>

        <Card className="border-border/80 col-span-2 sm:col-span-1">
          <CardContent className="p-3.5 space-y-1">
            <div className="flex items-center justify-between gap-1">
              <p className="text-[11px] text-muted-foreground">Selisih</p>
              {monthlyIncome > 0 && (
                <span className="text-[10px] font-medium text-muted-foreground tabular-nums">
                  {savingRate}%
                </span>
              )}
            </div>
            <p
              className={`text-sm sm:text-base font-bold tabular-nums truncate ${
                netCashflow >= 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-rose-600 dark:text-rose-400"
              }`}
            >
              {formatRupiah(netCashflow, true)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Kartu 1: Kalender Spending Heatmap */}
      <Card className="border-border/80">
        <CardContent className="p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5">
                <Flame className="h-4 w-4 text-primary" />
                <h2 className="text-sm font-semibold">
                  Kalender Spending Heatmap
                </h2>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                <strong className="text-emerald-600 dark:text-emerald-400">
                  {calendarData.noSpendDays} hari
                </strong>{" "}
                tanpa pengeluaran (*No-Spend Day*) bulan ini. Klik tanggal untuk
                detail.
              </p>
            </div>

            {/* Legenda 5 tingkat */}
            <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
              <span>Rp 0</span>
              {([0, 1, 2, 3, 4] as const).map((lvl) => (
                <span
                  key={lvl}
                  className={`h-3.5 w-3.5 rounded-sm border ${HEATMAP_STYLES[lvl]}`}
                />
              ))}
              <span>Boros</span>
            </div>
          </div>

          {/* Grid 7 Kolom (Sen - Min) */}
          <div className="space-y-1.5">
            <div className="grid grid-cols-7 gap-1.5 text-center">
              {WEEKDAYS.map((day) => (
                <span
                  key={day}
                  className="text-[11px] font-medium text-muted-foreground py-1"
                >
                  {day}
                </span>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: calendarData.startOffset }).map((_, i) => (
                <div key={`empty-${i}`} className="aspect-square" />
              ))}

              {calendarData.days.map((d) => {
                const isSelected = selectedDay === d.iso;
                const isToday = d.iso === todayIso;

                return (
                  <button
                    key={d.iso}
                    type="button"
                    disabled={d.isFuture}
                    onClick={() =>
                      setSelectedDay(isSelected ? null : d.iso)
                    }
                    title={
                      d.isFuture
                        ? d.iso
                        : `${d.iso}: ${formatRupiah(d.expense)}`
                    }
                    className={`aspect-square rounded-lg border flex flex-col items-center justify-center transition-all text-xs tabular-nums ${
                      d.isFuture
                        ? "border-transparent bg-muted/25 text-muted-foreground/35 cursor-default"
                        : `${HEATMAP_STYLES[d.level]} hover:scale-[1.03] cursor-pointer`
                    } ${
                      isSelected
                        ? "ring-2 ring-primary ring-offset-2 ring-offset-card"
                        : isToday
                          ? "ring-1 ring-foreground/40"
                          : ""
                    }`}
                  >
                    <span className="font-semibold leading-none">{d.day}</span>
                    {!d.isFuture && d.expense > 0 && (
                      <span className="text-[9px] opacity-80 mt-0.5 hidden sm:inline">
                        {d.expense >= 1_000_000
                          ? `${(d.expense / 1_000_000).toFixed(1)}jt`
                          : `${Math.round(d.expense / 1_000)}rb`}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Detail Transaksi Tanggal yang Diklik */}
          {selectedDay && (
            <div className="pt-3 border-t border-border/60 space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold">
                  Transaksi {formatFullDateId(selectedDay)}
                </p>
                <button
                  type="button"
                  onClick={() => setSelectedDay(null)}
                  className="text-[11px] text-muted-foreground hover:text-foreground"
                >
                  Tutup
                </button>
              </div>

              {selectedDayTxs.length === 0 ? (
                <p className="text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5" />
                  Mantap! Tidak ada transaksi pengeluaran di hari ini.
                </p>
              ) : (
                <div className="divide-y divide-border/60 rounded-lg border border-border/60 bg-background/60">
                  {selectedDayTxs.map((tx) => {
                    const isIncome = tx.type === "income";
                    return (
                      <div
                        key={tx.id}
                        className="flex items-center justify-between px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-medium truncate">
                            {tx.note || tx.categoryName || "Transaksi"}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {tx.walletName}
                            {tx.categoryName ? ` · ${tx.categoryName}` : ""}
                          </p>
                        </div>
                        <span
                          className={`font-semibold tabular-nums shrink-0 ${
                            isIncome
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-rose-600 dark:text-rose-400"
                          }`}
                        >
                          {isIncome
                            ? formatRupiah(tx.amount, true)
                            : formatRupiah(-tx.amount)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Kartu 2: Grafik Tren 6 Bulan Terakhir */}
      <Card className="border-border/80">
        <CardContent className="p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <TrendingUp className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-semibold">
                Tren 6 Bulan Terakhir
              </h2>
            </div>

            {highlightedTrend && (
              <div className="flex items-center gap-3 text-xs tabular-nums">
                <span className="font-medium text-muted-foreground">
                  {highlightedTrend.shortLabel}:
                </span>
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                  <ArrowDownLeft className="h-3 w-3" />
                  {formatRupiah(highlightedTrend.income)}
                </span>
                <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 font-medium">
                  <ArrowUpRight className="h-3 w-3" />
                  {formatRupiah(highlightedTrend.expense)}
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-6 gap-2 sm:gap-4 items-end h-44 pt-4">
            {trendData.rows.map((row, idx) => {
              const incHeight = Math.max(
                row.income > 0 ? 6 : 2,
                Math.round((row.income / trendData.maxVal) * 100)
              );
              const expHeight = Math.max(
                row.expense > 0 ? 6 : 2,
                Math.round((row.expense / trendData.maxVal) * 100)
              );
              const isCurrent = idx === monthIdx;

              return (
                <button
                  key={row.key}
                  type="button"
                  onMouseEnter={() => setHoveredMonthKey(row.key)}
                  onMouseLeave={() => setHoveredMonthKey(null)}
                  onClick={() => {
                    setMonthIdx(idx);
                    setSelectedDay(null);
                  }}
                  className="flex flex-col items-center gap-2 h-full justify-end group focus:outline-none"
                >
                  <div className="w-full flex items-end justify-center gap-1 h-32">
                    <div
                      className="w-3 sm:w-4 rounded-t-md bg-emerald-500/80 group-hover:bg-emerald-500 transition-all duration-300"
                      style={{ height: `${incHeight}%` }}
                      title={`Masuk: ${formatRupiah(row.income)}`}
                    />
                    <div
                      className="w-3 sm:w-4 rounded-t-md bg-rose-500/75 group-hover:bg-rose-500 transition-all duration-300"
                      style={{ height: `${expHeight}%` }}
                      title={`Keluar: ${formatRupiah(row.expense)}`}
                    />
                  </div>
                  <span
                    className={`text-[11px] font-medium transition-colors ${
                      isCurrent
                        ? "text-foreground font-semibold"
                        : "text-muted-foreground group-hover:text-foreground"
                    }`}
                  >
                    {row.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Kartu 3: Top Kategori Pengeluaran */}
      <Card className="border-border/80">
        <CardContent className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">
              Breakdown Kategori Pengeluaran
            </h2>
            <Badge variant="secondary" className="text-[11px] font-normal">
              {activeMonth.label}
            </Badge>
          </div>

          {categoryBreakdown.length === 0 ? (
            <p className="text-xs text-muted-foreground py-4 text-center">
              Belum ada pengeluaran di bulan {activeMonth.label}.
            </p>
          ) : (
            <div className="space-y-3">
              {categoryBreakdown.map((cat) => {
                const percent =
                  monthlyExpense > 0
                    ? Math.round((cat.amount / monthlyExpense) * 100)
                    : 0;

                return (
                  <div key={cat.name} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: cat.color }}
                        />
                        <span className="font-medium truncate">{cat.name}</span>
                        <span className="text-muted-foreground">
                          ({cat.count}x)
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 tabular-nums">
                        <span className="font-semibold">
                          {formatRupiah(cat.amount)}
                        </span>
                        <span className="text-muted-foreground w-8 text-right">
                          {percent}%
                        </span>
                      </div>
                    </div>

                    <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.max(2, percent)}%`,
                          backgroundColor: cat.color,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
        </>
      )}
    </div>
  );
}
