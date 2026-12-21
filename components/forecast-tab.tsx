"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  GraduationCap,
  ShieldAlert,
  Sparkles,
  Target,
  TrendingDown,
} from "lucide-react";
import {
  computeCashflowForecast,
  computeGoalRecommendations,
  type ForecastGoal,
  type ForecastSubscription,
  type ForecastTransaction,
  type IncomeMode,
} from "@/lib/forecast-engine";
import {
  formatDigitsInput,
  formatFullDateId,
  formatRupiah,
} from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";

interface ForecastTabProps {
  totalBalance: number;
  transactions: ForecastTransaction[];
  subscriptions: ForecastSubscription[];
  goals: ForecastGoal[];
  todayIso: string;
}

export function ForecastTab({
  totalBalance,
  transactions,
  subscriptions,
  goals,
  todayIso,
}: ForecastTabProps) {
  // Default ke mode Beasiswa (Belum Berpenghasilan Tetap)
  const [incomeMode, setIncomeMode] = useState<IncomeMode>("scholarship");
  const [horizonDays, setHorizonDays] = useState<30 | 60 | 90>(60);
  const [monthsUntilScholarship, setMonthsUntilScholarship] = useState<number>(4);
  const [nextScholarshipAmountText, setNextScholarshipAmountText] =
    useState<string>("");

  // State Simulator What-If ("Aman Beli Gak?")
  const [whatIfName, setWhatIfName] = useState("");
  const [whatIfAmountText, setWhatIfAmountText] = useState("");
  const [whatIfDays, setWhatIfDays] = useState<string>("auto");
  const [whatIfInstallments, setWhatIfInstallments] = useState<1 | 3 | 6>(1);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const whatIfAmount = parseInt(
    whatIfAmountText.replace(/\D/g, "") || "0",
    10
  );
  const nextScholarshipAmount = parseInt(
    nextScholarshipAmountText.replace(/\D/g, "") || "0",
    10
  );

  const forecast = useMemo(
    () =>
      computeCashflowForecast({
        totalBalance,
        transactions,
        subscriptions,
        todayIso,
        incomeMode,
        horizonDays,
        monthsUntilNextScholarship: monthsUntilScholarship,
        nextScholarship:
          incomeMode === "scholarship" && nextScholarshipAmount > 0
            ? {
                amount: nextScholarshipAmount,
                daysFromNow: Math.min(
                  horizonDays,
                  monthsUntilScholarship * 30
                ),
              }
            : null,
        whatIf:
          whatIfAmount > 0
            ? {
                name: whatIfName.trim() || "Rencana Belanja",
                amount: whatIfAmount,
                daysFromNow: whatIfDays === "auto" ? null : Number(whatIfDays),
                installments: whatIfInstallments,
              }
            : null,
      }),
    [
      totalBalance,
      transactions,
      subscriptions,
      todayIso,
      incomeMode,
      horizonDays,
      monthsUntilScholarship,
      nextScholarshipAmount,
      whatIfName,
      whatIfAmount,
      whatIfDays,
      whatIfInstallments,
    ]
  );

  const goalRecommendations = useMemo(
    () =>
      computeGoalRecommendations({
        goals,
        totalBalance,
        transactions,
        subscriptions,
        todayIso,
        incomeMode,
        forecast,
        monthsUntilNextScholarship: monthsUntilScholarship,
      }),
    [
      goals,
      totalBalance,
      transactions,
      subscriptions,
      todayIso,
      incomeMode,
      forecast,
      monthsUntilScholarship,
    ]
  );

  // Hitung koordinat SVG Line Chart interaktif dengan sumbu Y & titik kritis
  const chartSvg = useMemo(() => {
    const width = 620;
    const height = 210;
    const padLeft = 68;
    const padRight = 16;
    const padTop = 20;
    const padBottom = 26;
    const innerW = width - padLeft - padRight;
    const innerH = height - padTop - padBottom;

    const allVals = forecast.points.flatMap((p) =>
      forecast.whatIfSummary.active
        ? [p.baselineBalance, p.whatIfBalance, 0]
        : [p.baselineBalance, 0]
    );
    const minVal = Math.min(...allVals);
    const maxVal = Math.max(...allVals, 100_000);
    const range = Math.max(1, maxVal - minVal);

    const toX = (idx: number) =>
      padLeft + (idx / Math.max(1, forecast.points.length - 1)) * innerW;
    const toY = (val: number) =>
      padTop + ((maxVal - val) / range) * innerH;

    const baselineCoords = forecast.points.map((p, i) => ({
      x: toX(i),
      y: toY(p.baselineBalance),
      point: p,
    }));

    const whatIfCoords = forecast.points.map((p, i) => ({
      x: toX(i),
      y: toY(p.whatIfBalance),
      point: p,
    }));

    const baselinePath = baselineCoords
      .map((c, i) => `${i === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(" ");

    const whatIfPath = whatIfCoords
      .map((c, i) => `${i === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(" ");

    const zeroY = toY(0);
    const firstDangerIdx = forecast.points.findIndex(
      (p) => p.baselineBalance <= 0
    );

    const formatCompactRp = (v: number) => {
      const sign = v < 0 ? "-" : "";
      const abs = Math.abs(v);
      if (abs >= 1_000_000) return `${sign}Rp ${(abs / 1_000_000).toFixed(1)}jt`;
      if (abs >= 1_000) return `${sign}Rp ${Math.round(abs / 1_000)}rb`;
      return `${sign}Rp ${Math.round(abs)}`;
    };

    const yTicks = [
      { val: maxVal, y: toY(maxVal), label: formatCompactRp(maxVal) },
      { val: 0, y: zeroY, label: "Rp 0" },
    ];
    if (minVal < -10_000) {
      yTicks.push({ val: minVal, y: toY(minVal), label: formatCompactRp(minVal) });
    }

    return {
      width,
      height,
      padLeft,
      padRight,
      padTop,
      padBottom,
      baselinePath,
      whatIfPath,
      baselineCoords,
      whatIfCoords,
      zeroY,
      firstDangerIdx,
      yTicks,
    };
  }, [forecast]);

  const activePoint =
    hoveredIdx !== null ? forecast.points[hoveredIdx] ?? null : null;
  const lineColor = forecast.alertLevel === "danger" ? "#E11D48" : "#059669";

  const alertStyles = {
    safe: {
      card: "border-emerald-500/30 bg-emerald-500/5",
      title: "text-emerald-700 dark:text-emerald-400",
      Icon: CheckCircle2,
    },
    warning: {
      card: "border-amber-500/40 bg-amber-500/5",
      title: "text-amber-700 dark:text-amber-400",
      Icon: AlertTriangle,
    },
    danger: {
      card: "border-rose-500/40 bg-rose-500/8",
      title: "text-rose-700 dark:text-rose-400",
      Icon: ShieldAlert,
    },
  }[forecast.alertLevel];

  const AlertIcon = alertStyles.Icon;

  return (
    <div className="space-y-6">
      {/* 1. Pengaturan Mode Pendapatan (Beasiswa vs Berpenghasilan Tetap) */}
      <Card className="border-border/80">
        <CardContent className="p-4 space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold">Status Pendapatanmu</p>
              <p className="text-[11px] text-muted-foreground">
                Menyesuaikan perhitungan proyeksi & rekomendasi target secara
                otomatis.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:inline-flex items-center rounded-lg bg-muted p-1 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setIncomeMode("scholarship")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  incomeMode === "scholarship"
                    ? "bg-background text-primary shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <GraduationCap className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Beasiswa</span>
              </button>
              <button
                type="button"
                onClick={() => setIncomeMode("regular")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  incomeMode === "regular"
                    ? "bg-background text-primary shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Briefcase className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Berpenghasilan</span>
              </button>
            </div>
          </div>

          {/* Opsi tambahan khusus Mode Beasiswa */}
          {incomeMode === "scholarship" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2.5 border-t border-border/50">
              <div className="space-y-1">
                <label
                  className="text-[11px] font-medium text-muted-foreground"
                  htmlFor="scholarship-months"
                >
                  Sisa waktu ke pencairan beasiswa berikutnya
                </label>
                <select
                  id="scholarship-months"
                  value={monthsUntilScholarship}
                  onChange={(e) =>
                    setMonthsUntilScholarship(Number(e.target.value))
                  }
                  className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                >
                  {[1, 2, 3, 4, 5, 6].map((m) => (
                    <option key={m} value={m}>
                      {m} bulan lagi ({m * 30} hari)
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  className="text-[11px] font-medium text-muted-foreground"
                  htmlFor="scholarship-amount"
                >
                  Estimasi pencairan berikutnya (opsional)
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                    Rp
                  </span>
                  <Input
                    id="scholarship-amount"
                    inputMode="numeric"
                    placeholder="Misal: 4.500.000"
                    value={nextScholarshipAmountText}
                    onChange={(e) =>
                      setNextScholarshipAmountText(
                        formatDigitsInput(e.target.value)
                      )
                    }
                    className="pl-9 h-9 text-xs tabular-nums"
                  />
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 2. Peringatan Arus Kas Responsif (Bahaya Boros / Waspada / Aman) */}
      <Card className={alertStyles.card}>
        <CardContent className="p-4 flex items-start gap-3">
          <AlertIcon
            className={`h-5 w-5 shrink-0 mt-0.5 ${alertStyles.title}`}
          />
          <div className="space-y-1 min-w-0">
            <p className={`text-sm font-semibold ${alertStyles.title}`}>
              {forecast.alertTitle}
            </p>
            <p className="text-xs text-muted-foreground leading-relaxed">
              {forecast.alertMessage}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* 3. Metrik Utama Proyeksi */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        <Card className="border-border/80">
          <CardContent className="p-3.5 space-y-1">
            <p className="text-[11px] text-muted-foreground">
              Rata-rata Keluar/Hari
            </p>
            <p className="text-sm sm:text-base font-bold tabular-nums truncate">
              {formatRupiah(forecast.dailyBurnRate)}
            </p>
          </CardContent>
        </Card>

        <Card className="border-border/80">
          <CardContent className="p-3.5 space-y-1">
            <p className="text-[11px] text-muted-foreground">
              Batas Aman/Hari
            </p>
            <p className="text-sm sm:text-base font-bold tabular-nums text-emerald-600 dark:text-emerald-400 truncate">
              {formatRupiah(forecast.safeDailyAllowance)}
            </p>
          </CardContent>
        </Card>

        <Card className="border-border/80 col-span-2 sm:col-span-1">
          <CardContent className="p-3.5 space-y-1">
            <p className="text-[11px] text-muted-foreground">
              Ketahanan Saldo
            </p>
            <p
              className={`text-sm sm:text-base font-bold tabular-nums truncate ${
                forecast.runwayDays !== null && forecast.runwayDays <= 30
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-foreground"
              }`}
            >
              {forecast.runwayDays === null
                ? "> 1 tahun"
                : `${forecast.runwayDays} hari`}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* 4. Grafik Proyeksi Saldo */}
      <Card className="border-border/80">
        <CardContent className="p-5 space-y-4">
          <div className="flex items-start justify-between gap-2 flex-wrap">
            <div>
              <div className="flex items-center gap-1.5">
                <TrendingDown className="h-4 w-4 text-primary" />
                <h2 className="text-sm font-semibold">
                  Proyeksi Saldo {horizonDays} Hari ke Depan
                </h2>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Arahkan kursor / ketuk grafik untuk melihat perkiraan saldo di
                tiap tanggal.
              </p>
            </div>

            <div className="inline-flex items-center rounded-lg border border-border/80 p-0.5 text-[11px]">
              {([30, 60, 90] as const).map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => {
                    setHorizonDays(days);
                    setHoveredIdx(null);
                  }}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                    horizonDays === days
                      ? "bg-muted text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {days}H
                </button>
              ))}
            </div>
          </div>

          {/* Info Tooltip Interaktif (muncul saat hover/klik grafik) */}
          <div className="rounded-lg bg-muted/40 border border-border/60 px-3 py-2 flex items-center justify-between gap-2 flex-wrap text-xs">
            {activePoint ? (
              <>
                <span className="font-medium text-foreground">
                  {formatFullDateId(activePoint.dateIso)}{" "}
                  <span className="text-muted-foreground font-normal">
                    (Hari ke-{activePoint.dayOffset})
                  </span>
                </span>
                <div className="flex items-center gap-3 tabular-nums">
                  <span>
                    Saldo:{" "}
                    <strong
                      className={
                        activePoint.baselineBalance <= 0
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-emerald-600 dark:text-emerald-400"
                      }
                    >
                      {formatRupiah(activePoint.baselineBalance)}
                    </strong>
                  </span>
                  {forecast.whatIfSummary.active && (
                    <span>
                      Simulasi:{" "}
                      <strong
                        className={
                          activePoint.whatIfBalance <= 0
                            ? "text-rose-600 dark:text-rose-400"
                            : "text-blue-600 dark:text-blue-400"
                        }
                      >
                        {formatRupiah(activePoint.whatIfBalance)}
                      </strong>
                    </span>
                  )}
                </div>
              </>
            ) : (
              <>
                <span className="text-muted-foreground">
                  Saldo hari ini:{" "}
                  <strong className="text-foreground tabular-nums">
                    {formatRupiah(totalBalance)}
                  </strong>
                </span>
                <span className="text-muted-foreground">
                  Estimasi +{horizonDays} hari:{" "}
                  <strong
                    className={`tabular-nums ${
                      forecast.endBalance <= 0
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-emerald-600 dark:text-emerald-400"
                    }`}
                  >
                    {formatRupiah(forecast.endBalance)}
                  </strong>
                </span>
              </>
            )}
          </div>

          {/* SVG Line Chart dengan Sumbu Y, Label Batas Rp 0, dan Titik Kritis */}
          <div className="w-full overflow-hidden">
            <svg
              viewBox={`0 0 ${chartSvg.width} ${chartSvg.height}`}
              className="w-full h-52 select-none"
              onMouseLeave={() => setHoveredIdx(null)}
            >
              {/* Grid horizontal & label sumbu Y */}
              {chartSvg.yTicks.map((tick, idx) => (
                <g key={idx}>
                  <line
                    x1={chartSvg.padLeft}
                    x2={chartSvg.width - chartSvg.padRight}
                    y1={tick.y}
                    y2={tick.y}
                    stroke="currentColor"
                    strokeOpacity={tick.val === 0 ? 0.35 : 0.1}
                    strokeDasharray={tick.val === 0 ? "5 4" : "2 3"}
                  />
                  <text
                    x={chartSvg.padLeft - 8}
                    y={tick.y + 3.5}
                    textAnchor="end"
                    fontSize="10"
                    fill="currentColor"
                    fillOpacity={tick.val === 0 ? 0.85 : 0.55}
                    fontWeight={tick.val === 0 ? 600 : 400}
                  >
                    {tick.label}
                  </text>
                </g>
              ))}

              {/* Label teks "Batas Rp 0 (Saldo Habis)" di sisi kanan garis 0 */}
              <text
                x={chartSvg.width - chartSvg.padRight}
                y={chartSvg.zeroY - 5}
                textAnchor="end"
                fontSize="9.5"
                fill="currentColor"
                fillOpacity={0.55}
              >
                Batas Saldo Habis (Rp 0)
              </text>

              {/* Garis Baseline */}
              <path
                d={chartSvg.baselinePath}
                fill="none"
                stroke={lineColor}
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Garis What-If (jika aktif) */}
              {forecast.whatIfSummary.active && (
                <path
                  d={chartSvg.whatIfPath}
                  fill="none"
                  stroke={
                    forecast.whatIfSummary.verdict === "danger"
                      ? "#F43F5E"
                      : "#3B82F6"
                  }
                  strokeWidth={2.25}
                  strokeDasharray="6 4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* Titik Kritis saat saldo pertama kali habis */}
              {chartSvg.firstDangerIdx > 0 && (
                <g>
                  <circle
                    cx={chartSvg.baselineCoords[chartSvg.firstDangerIdx].x}
                    cy={chartSvg.baselineCoords[chartSvg.firstDangerIdx].y}
                    r={5}
                    fill="#E11D48"
                    stroke="var(--card)"
                    strokeWidth={2}
                  />
                </g>
              )}

              {/* Garis vertikal & titik saat hover/tap */}
              {hoveredIdx !== null && chartSvg.baselineCoords[hoveredIdx] && (
                <g>
                  <line
                    x1={chartSvg.baselineCoords[hoveredIdx].x}
                    x2={chartSvg.baselineCoords[hoveredIdx].x}
                    y1={chartSvg.padTop}
                    y2={chartSvg.height - chartSvg.padBottom}
                    stroke="currentColor"
                    strokeOpacity={0.25}
                    strokeDasharray="3 3"
                  />
                  <circle
                    cx={chartSvg.baselineCoords[hoveredIdx].x}
                    cy={chartSvg.baselineCoords[hoveredIdx].y}
                    r={4.5}
                    fill={lineColor}
                    stroke="var(--card)"
                    strokeWidth={2}
                  />
                  {forecast.whatIfSummary.active &&
                    chartSvg.whatIfCoords[hoveredIdx] && (
                      <circle
                        cx={chartSvg.whatIfCoords[hoveredIdx].x}
                        cy={chartSvg.whatIfCoords[hoveredIdx].y}
                        r={4.5}
                        fill="#3B82F6"
                        stroke="var(--card)"
                        strokeWidth={2}
                      />
                    )}
                </g>
              )}

              {/* Area tak terlihat per hari agar hover & tap responsif */}
              {chartSvg.baselineCoords.map((c, idx) => {
                const sliceW =
                  (chartSvg.width - chartSvg.padLeft - chartSvg.padRight) /
                  Math.max(1, chartSvg.baselineCoords.length);
                return (
                  <rect
                    key={idx}
                    x={c.x - sliceW / 2}
                    y={chartSvg.padTop}
                    width={Math.max(sliceW, 6)}
                    height={chartSvg.height - chartSvg.padTop - chartSvg.padBottom}
                    fill="transparent"
                    className="cursor-crosshair"
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onClick={() => setHoveredIdx(idx)}
                  />
                );
              })}

              {/* Label tanggal sumbu X */}
              <text
                x={chartSvg.padLeft}
                y={chartSvg.height - 6}
                textAnchor="start"
                fontSize="10"
                fill="currentColor"
                fillOpacity={0.55}
              >
                {formatFullDateId(todayIso)}
              </text>
              <text
                x={chartSvg.width - chartSvg.padRight}
                y={chartSvg.height - 6}
                textAnchor="end"
                fontSize="10"
                fill="currentColor"
                fillOpacity={0.55}
              >
                {formatFullDateId(
                  forecast.points[forecast.points.length - 1]?.dateIso ?? todayIso
                )}
              </text>
            </svg>
          </div>

          {/* Legenda & Penjelasan Singkat */}
          <div className="flex items-center justify-between gap-2 flex-wrap text-[11px] text-muted-foreground pt-1 border-t border-border/50">
            <div className="flex items-center gap-3 flex-wrap">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: lineColor }}
                />
                {forecast.alertLevel === "danger"
                  ? "Proyeksi Saldo (Menurun/Defisit)"
                  : "Proyeksi Saldo Normal"}
              </span>
              {forecast.whatIfSummary.active && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-blue-500" />
                  Jika Jadi Beli
                </span>
              )}
              {forecast.dangerDate && (
                <span className="inline-flex items-center gap-1.5 text-rose-600 dark:text-rose-400 font-medium">
                  <span className="h-2 w-2 rounded-full bg-rose-600" />
                  Habis: {formatFullDateId(forecast.dangerDate)}
                </span>
              )}
            </div>
            <span>Garis putus-putus = Rp 0</span>
          </div>
        </CardContent>
      </Card>

      {/* 5. Simulator "Aman Beli Gak?" (What-If) */}
      <Card className="border-border/80">
        <CardContent className="p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-primary" />
                <h2 className="text-sm font-semibold">
                  Simulator &ldquo;Aman Beli Gak?&rdquo;
                </h2>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Coba masukkan rencana belanja besar untuk melihat dampaknya ke
                saldomu.
              </p>
            </div>
            {forecast.whatIfSummary.active && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setWhatIfName("");
                  setWhatIfAmountText("");
                }}
                className="h-7 text-xs"
              >
                Reset
              </Button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <Input
              value={whatIfName}
              onChange={(e) => setWhatIfName(e.target.value)}
              placeholder="Nama barang (misal: Monitor, Sepatu)"
              className="h-9 text-xs"
            />
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                Rp
              </span>
              <Input
                value={whatIfAmountText}
                onChange={(e) =>
                  setWhatIfAmountText(formatDigitsInput(e.target.value))
                }
                inputMode="numeric"
                placeholder="Harga barang (misal: 1.500.000)"
                className="pl-9 h-9 text-xs tabular-nums"
              />
            </div>

            <select
              value={whatIfDays}
              onChange={(e) => setWhatIfDays(e.target.value)}
              className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
            >
              <option value="auto">Belum ditentukan (prediksi otomatis)</option>
              <option value="0">Beli hari ini</option>
              <option value="7">Beli 7 hari lagi</option>
              <option value="15">Beli 15 hari lagi</option>
              <option value="30">Beli 30 hari lagi</option>
            </select>

            <select
              value={whatIfInstallments}
              onChange={(e) =>
                setWhatIfInstallments(Number(e.target.value) as 1 | 3 | 6)
              }
              className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
            >
              <option value={1}>Bayar Tunai (1x)</option>
              <option value={3}>Cicilan 3 bulan</option>
              <option value={6}>Cicilan 6 bulan</option>
            </select>
          </div>

          {forecast.whatIfSummary.active && (
            <div
              className={`rounded-lg border p-3.5 space-y-1 ${
                forecast.whatIfSummary.verdict === "danger"
                  ? "border-rose-500/40 bg-rose-500/8"
                  : forecast.whatIfSummary.verdict === "warning"
                    ? "border-amber-500/40 bg-amber-500/5"
                    : "border-emerald-500/30 bg-emerald-500/5"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <p
                  className={`text-xs font-semibold ${
                    forecast.whatIfSummary.verdict === "danger"
                      ? "text-rose-600 dark:text-rose-400"
                      : forecast.whatIfSummary.verdict === "warning"
                        ? "text-amber-600 dark:text-amber-400"
                        : "text-emerald-600 dark:text-emerald-400"
                  }`}
                >
                  {forecast.whatIfSummary.verdictLabel}
                </p>
                <span className="text-[11px] tabular-nums text-muted-foreground">
                  Saldo terendah:{" "}
                  <strong className="text-foreground">
                    {formatRupiah(forecast.whatIfSummary.minBalance)}
                  </strong>
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                {forecast.whatIfSummary.verdictMessage}
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 6. Rekomendasi Cerdas Mencapai Target Tabungan */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-1.5">
            <Target className="h-4 w-4 text-primary" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Rekomendasi Mencapai Target Tabungan
            </h2>
          </div>
          <Link
            href="/budget"
            className="text-xs text-primary hover:underline underline-offset-4"
          >
            Kelola Target →
          </Link>
        </div>

        {goalRecommendations.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="py-8 text-center space-y-1.5">
              <p className="text-sm font-medium">
                Belum ada target tabungan aktif
              </p>
              <p className="text-xs text-muted-foreground max-w-xs mx-auto">
                Tambahkan target tabungan di menu{" "}
                <strong>Rencana → Target</strong> agar sistem bisa menyusun
                rencana otomatis untuk mencapainya.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {goalRecommendations.map((rec) => {
              const badgeStyle =
                rec.feasibility === "on_track"
                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                  : rec.feasibility === "tight"
                    ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20"
                    : "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20";

              const badgeText =
                rec.feasibility === "on_track"
                  ? "On Track"
                  : rec.feasibility === "tight"
                    ? "Ketat"
                    : "Butuh Penyesuaian";

              return (
                <Card key={rec.goalId} className="border-border/80">
                  <CardContent className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: rec.color }}
                          />
                          <h3 className="text-sm font-semibold truncate">
                            {rec.goalName}
                          </h3>
                          <Badge
                            variant="secondary"
                            className={`text-[10px] px-1.5 py-0 ${badgeStyle}`}
                          >
                            {badgeText}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1 tabular-nums">
                          Kurang{" "}
                          <strong className="text-foreground">
                            {formatRupiah(rec.remainingAmount)}
                          </strong>{" "}
                          · butuh ~{formatRupiah(rec.requiredDaily)}/hari
                          {rec.predictedReachMonth && (
                            <>
                              {" "}
                              ·{" "}
                              <span className="text-primary font-medium">
                                Prediksi: {rec.predictedReachMonth}
                              </span>
                            </>
                          )}
                        </p>
                      </div>
                      <span className="text-xs font-semibold tabular-nums">
                        {rec.percent}%
                      </span>
                    </div>

                    <p className="text-xs text-foreground/90 bg-muted/50 rounded-lg p-3 leading-relaxed">
                      {rec.headline}
                    </p>

                    <div className="space-y-2">
                      {rec.actions.map((act, idx) => (
                        <div
                          key={idx}
                          className="flex items-start gap-2.5 text-xs"
                        >
                          <span className="h-5 w-5 rounded-full bg-primary/10 text-primary font-semibold flex items-center justify-center shrink-0 text-[10px] mt-0.5">
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="font-medium text-foreground">
                              {act.title}
                            </p>
                            <p className="text-muted-foreground leading-relaxed">
                              {act.detail}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
