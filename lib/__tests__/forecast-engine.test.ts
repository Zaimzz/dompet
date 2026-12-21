import { describe, it, expect } from "vitest";
import {
  computeCashflowForecast,
  computeGoalRecommendations,
  type ForecastTransaction,
  type ForecastGoal,
} from "../forecast-engine";

const TODAY = "2026-12-22";

describe("computeCashflowForecast", () => {
  it("1. mendeteksi peringatan bahaya saat pengeluaran tinggi menggerus saldo beasiswa", () => {
    const txs: ForecastTransaction[] = [
      {
        type: "expense",
        amount: 300_000,
        transactionDate: "2026-12-20",
        categoryName: "Makan & Minum",
      },
      {
        type: "expense",
        amount: 400_000,
        transactionDate: "2026-12-21",
        categoryName: "Hiburan",
      },
    ];

    const res = computeCashflowForecast({
      totalBalance: 1_000_000,
      transactions: txs,
      subscriptions: [],
      todayIso: TODAY,
      incomeMode: "scholarship",
      horizonDays: 30,
      monthsUntilNextScholarship: 3,
    });

    expect(res.dailyBurnRate).toBe(100_000);
    expect(res.alertLevel).toBe("danger");
    expect(res.dangerDate).not.toBeNull();
    expect(res.runwayDays).toBe(10);
  });

  it("2. responsif membaik saat ada pemasukan baru (beasiswa cair) atau saldo besar", () => {
    const txs: ForecastTransaction[] = [
      {
        type: "expense",
        amount: 350_000,
        transactionDate: "2026-12-15",
        categoryName: "Makan & Minum",
      },
    ];

    const res = computeCashflowForecast({
      totalBalance: 6_000_000,
      transactions: txs,
      subscriptions: [],
      todayIso: TODAY,
      incomeMode: "scholarship",
      horizonDays: 30,
      monthsUntilNextScholarship: 3,
    });

    expect(res.alertLevel).toBe("safe");
    expect(res.dangerDate).toBeNull();
    expect(res.safeDailyAllowance).toBeGreaterThan(50_000);
  });

  it("3. simulator What-If mendeteksi defisit saat rencana belanja melebihi kapasitas saldo", () => {
    const txs: ForecastTransaction[] = [
      {
        type: "expense",
        amount: 210_000,
        transactionDate: "2026-12-16",
        categoryName: "Makan & Minum",
      },
    ];

    const res = computeCashflowForecast({
      totalBalance: 2_000_000,
      transactions: txs,
      subscriptions: [],
      todayIso: TODAY,
      incomeMode: "scholarship",
      horizonDays: 30,
      whatIf: {
        name: "Beli HP Baru",
        amount: 3_000_000,
        daysFromNow: 5,
        installments: 1,
      },
    });

    expect(res.whatIfSummary.active).toBe(true);
    expect(res.whatIfSummary.verdict).toBe("danger");
    expect(res.whatIfSummary.minBalance).toBeLessThan(0);
  });
});

describe("computeGoalRecommendations", () => {
  it("4. memberikan rekomendasi spesifik mode Beasiswa vs Penghasilan Tetap", () => {
    const txs: ForecastTransaction[] = [
      {
        type: "income",
        amount: 5_000_000,
        transactionDate: "2026-12-01",
        categoryName: "Gaji",
      },
      {
        type: "expense",
        amount: 1_500_000,
        transactionDate: "2026-12-10",
        categoryName: "Makan & Minum",
      },
    ];

    const goals: ForecastGoal[] = [
      {
        id: "g-1",
        name: "Beli Laptop",
        targetAmount: 6_000_000,
        currentAmount: 1_000_000,
        deadline: "2027-05-22",
        color: "#059669",
      },
    ];

    const forecastRegular = computeCashflowForecast({
      totalBalance: 3_500_000,
      transactions: txs,
      subscriptions: [],
      todayIso: TODAY,
      incomeMode: "regular",
      horizonDays: 30,
    });

    const recsRegular = computeGoalRecommendations({
      goals,
      totalBalance: 3_500_000,
      transactions: txs,
      subscriptions: [],
      todayIso: TODAY,
      incomeMode: "regular",
      forecast: forecastRegular,
    });

    expect(recsRegular).toHaveLength(1);
    expect(recsRegular[0].feasibility).toBe("on_track");
    expect(recsRegular[0].actions.length).toBeGreaterThan(0);

    const forecastScholarship = computeCashflowForecast({
      totalBalance: 2_000_000,
      transactions: txs.filter((t) => t.type === "expense"),
      subscriptions: [],
      todayIso: TODAY,
      incomeMode: "scholarship",
      horizonDays: 30,
      monthsUntilNextScholarship: 4,
    });

    const recsScholarship = computeGoalRecommendations({
      goals,
      totalBalance: 2_000_000,
      transactions: txs.filter((t) => t.type === "expense"),
      subscriptions: [],
      todayIso: TODAY,
      incomeMode: "scholarship",
      forecast: forecastScholarship,
      monthsUntilNextScholarship: 4,
    });

    expect(recsScholarship).toHaveLength(1);
    expect(recsScholarship[0].actions.length).toBeGreaterThanOrEqual(2);
  });

  it("5. memprediksi bulan terbeli otomatis saat waktu pembelian & deadline tidak diisi", () => {
    const txs: ForecastTransaction[] = [
      {
        type: "expense",
        amount: 900_000,
        transactionDate: "2026-12-01",
        categoryName: "Makan & Minum",
      },
    ];

    const forecast = computeCashflowForecast({
      totalBalance: 2_000_000,
      transactions: txs,
      subscriptions: [],
      todayIso: TODAY,
      incomeMode: "scholarship",
      horizonDays: 60,
      monthsUntilNextScholarship: 4,
      whatIf: {
        name: "Monitor",
        amount: 2_500_000,
        daysFromNow: null,
        installments: 1,
      },
    });

    expect(forecast.whatIfSummary.predictedBuyMonth).toBeTruthy();

    const goals: ForecastGoal[] = [
      {
        id: "g-no-deadline",
        name: "Beli Keyboard",
        targetAmount: 1_200_000,
        currentAmount: 200_000,
        deadline: null,
        color: "#059669",
      },
    ];

    const recs = computeGoalRecommendations({
      goals,
      totalBalance: 2_000_000,
      transactions: txs,
      subscriptions: [],
      todayIso: TODAY,
      incomeMode: "scholarship",
      forecast,
      monthsUntilNextScholarship: 4,
    });

    expect(recs[0].hasDeadline).toBe(false);
    expect(recs[0].predictedReachMonth).toBeTruthy();
  });
});
