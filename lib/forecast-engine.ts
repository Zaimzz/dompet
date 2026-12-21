export type IncomeMode = "scholarship" | "regular";

export interface ForecastTransaction {
  type: "expense" | "income" | "transfer";
  amount: number;
  transactionDate: string; // YYYY-MM-DD
  categoryName: string | null;
}

export interface ForecastSubscription {
  id: string;
  name: string;
  amount: number;
  billingCycle: "monthly" | "yearly";
  dueDay: number;
}

export interface ForecastGoal {
  id: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  deadline: string | null;
  color: string;
}

export interface WhatIfPurchase {
  name: string;
  amount: number;
  daysFromNow: number | null; // null = belum ditentukan (prediksi otomatis)
  installments: 1 | 3 | 6;
}

export interface NextScholarshipInput {
  amount: number;
  daysFromNow: number;
}

export interface ForecastPoint {
  dayOffset: number;
  dateIso: string;
  baselineBalance: number;
  whatIfBalance: number;
}

export type AlertLevel = "safe" | "warning" | "danger";

export interface ForecastResult {
  dailyBurnRate: number;
  recentDailyBurnRate: number;
  spendingSpikePercent: number;
  monthlyExpenseAvg: number;
  monthlyIncomeAvg: number;
  monthlySubscriptionTotal: number;
  runwayDays: number | null; // null = tidak habis dalam horizon 365 hari
  safeDailyAllowance: number;
  points: ForecastPoint[];
  endBalance: number;
  minBaselineBalance: number;
  dangerDate: string | null;
  alertLevel: AlertLevel;
  alertTitle: string;
  alertMessage: string;
  whatIfSummary: {
    active: boolean;
    minBalance: number;
    endBalance: number;
    verdict: AlertLevel;
    verdictLabel: string;
    verdictMessage: string;
    predictedBuyMonth: string | null;
    predictedBuyNote: string | null;
  };
}

export interface GoalActionStep {
  title: string;
  detail: string;
  impactMonthly: number;
}

export interface GoalRecommendation {
  goalId: string;
  goalName: string;
  color: string;
  remainingAmount: number;
  percent: number;
  hasDeadline: boolean;
  monthsLeft: number;
  requiredMonthly: number;
  requiredDaily: number;
  feasibility: "on_track" | "tight" | "needs_action";
  headline: string;
  predictedReachMonth: string | null;
  actions: GoalActionStep[];
  estimatedMonthsAtCurrentPace: number | null;
}

const MONTH_NAMES_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

function formatFullDateId(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const monthName = MONTH_NAMES_ID[(m ?? 1) - 1];
  if (!monthName || !y || !d) return iso;
  return `${d} ${monthName} ${y}`;
}

function formatFutureMonthId(baseIso: string, monthsAhead: number): string {
  const [y, m] = baseIso.split("-").map(Number);
  const dt = new Date(y, m - 1 + Math.max(0, monthsAhead), 1);
  return `${MONTH_NAMES_ID[dt.getMonth()]} ${dt.getFullYear()}`;
}

function addDaysIso(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split("-").map(Number);
  const dt = new Date(y, m - 1, d + days);
  const year = dt.getFullYear();
  const month = String(dt.getMonth() + 1).padStart(2, "0");
  const day = String(dt.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function diffDaysIso(fromIso: string, toIso: string): number {
  const [y1, m1, d1] = fromIso.split("-").map(Number);
  const [y2, m2, d2] = toIso.split("-").map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / 86_400_000);
}

export function computeCashflowForecast(params: {
  totalBalance: number;
  transactions: ForecastTransaction[];
  subscriptions: ForecastSubscription[];
  todayIso: string;
  incomeMode: IncomeMode;
  horizonDays: 30 | 60 | 90;
  monthsUntilNextScholarship?: number;
  nextScholarship?: NextScholarshipInput | null;
  whatIf?: WhatIfPurchase | null;
}): ForecastResult {
  const {
    totalBalance,
    transactions,
    subscriptions,
    todayIso,
    incomeMode,
    horizonDays,
    monthsUntilNextScholarship = 3,
    nextScholarship = null,
    whatIf = null,
  } = params;

  const cutoff30 = addDaysIso(todayIso, -29);
  const cutoff7 = addDaysIso(todayIso, -6);

  let expense30 = 0;
  let expense7 = 0;
  let income30 = 0;
  let earliestExpenseDate: string | null = null;

  for (const tx of transactions) {
    if (tx.transactionDate > todayIso) continue;
    if (tx.transactionDate >= cutoff30) {
      if (tx.type === "expense") {
        expense30 += tx.amount;
        if (!earliestExpenseDate || tx.transactionDate < earliestExpenseDate) {
          earliestExpenseDate = tx.transactionDate;
        }
      } else if (tx.type === "income") {
        income30 += tx.amount;
      }
    }
    if (tx.transactionDate >= cutoff7 && tx.type === "expense") {
      expense7 += tx.amount;
    }
  }

  // Hitung hari aktif pencatatan (minimal 7 hari agar tidak ekstrem saat user baru mulai)
  const observedDays = earliestExpenseDate
    ? Math.max(7, Math.min(30, diffDaysIso(earliestExpenseDate, todayIso) + 1))
    : 30;

  const dailyBurnRate = Math.round(expense30 / observedDays);
  const recentDailyBurnRate = Math.round(expense7 / 7);
  const spendingSpikePercent =
    dailyBurnRate > 0
      ? Math.round(((recentDailyBurnRate - dailyBurnRate) / dailyBurnRate) * 100)
      : 0;

  const monthlySubscriptionTotal = subscriptions.reduce((sum, s) => {
    return sum + (s.billingCycle === "yearly" ? Math.round(s.amount / 12) : s.amount);
  }, 0);

  const monthlyExpenseAvg = dailyBurnRate * 30;
  const monthlyIncomeAvg = income30;

  // Bangun peta jadwal tagihan rutin per hari-dalam-bulan
  const subsByDay = new Map<number, number>();
  for (const s of subscriptions) {
    const monthlyEquivalent =
      s.billingCycle === "yearly" ? Math.round(s.amount / 12) : s.amount;
    subsByDay.set(s.dueDay, (subsByDay.get(s.dueDay) ?? 0) + monthlyEquivalent);
  }

  // Hitung kurva proyeksi hari ke-0 s/d horizonDays
  const points: ForecastPoint[] = [];
  let baseline = totalBalance;
  let whatIfBal = totalBalance;
  let minBaselineBalance = totalBalance;
  let minWhatIfBalance = totalBalance;
  let dangerDate: string | null = null;

  const hasWhatIf = Boolean(whatIf && whatIf.amount > 0);
  const effectiveWhatIfDays = whatIf?.daysFromNow ?? 0;
  const installmentAmount = hasWhatIf
    ? Math.round(whatIf!.amount / whatIf!.installments)
    : 0;

  // Di mode penghasilan tetap, pemasukan rutin diproyeksikan tiap 30 hari sekali (hari ke-30, 60, 90)
  const expectedMonthlyIncome =
    incomeMode === "regular" ? monthlyIncomeAvg : 0;

  for (let d = 0; d <= horizonDays; d++) {
    const dateIso = addDaysIso(todayIso, d);

    if (d > 0) {
      const dayOfMonth = Number(dateIso.slice(8, 10));
      const subDue = subsByDay.get(dayOfMonth) ?? 0;

      // Kurangi burn rate harian + tagihan rutin jatuh tempo
      baseline -= dailyBurnRate + subDue;
      whatIfBal -= dailyBurnRate + subDue;

      // Tambah pemasukan rutin (mode regular) tiap kelipatan 30 hari
      if (expectedMonthlyIncome > 0 && d % 30 === 0) {
        baseline += expectedMonthlyIncome;
        whatIfBal += expectedMonthlyIncome;
      }

      // Tambah pencairan beasiswa terjadwal (mode scholarship) jika diisi user
      if (
        incomeMode === "scholarship" &&
        nextScholarship &&
        nextScholarship.amount > 0 &&
        d === nextScholarship.daysFromNow
      ) {
        baseline += nextScholarship.amount;
        whatIfBal += nextScholarship.amount;
      }

      // Terapkan simulasi belanja What-If
      if (hasWhatIf && whatIf) {
        for (let k = 0; k < whatIf.installments; k++) {
          if (d === effectiveWhatIfDays + k * 30) {
            whatIfBal -= installmentAmount;
          }
        }
      }
    } else if (hasWhatIf && whatIf && effectiveWhatIfDays === 0) {
      whatIfBal -= installmentAmount;
    }

    if (baseline < minBaselineBalance) minBaselineBalance = baseline;
    if (whatIfBal < minWhatIfBalance) minWhatIfBalance = whatIfBal;
    if (baseline <= 0 && !dangerDate) {
      dangerDate = dateIso;
    }

    points.push({
      dayOffset: d,
      dateIso,
      baselineBalance: Math.round(baseline),
      whatIfBalance: Math.round(whatIfBal),
    });
  }

  // Hitung Runway (berapa hari saldo bertahan jika terus belanja dengan burn rate sekarang)
  const effectiveDailyOut =
    dailyBurnRate + Math.round(monthlySubscriptionTotal / 30);
  let runwayDays: number | null = null;
  if (effectiveDailyOut > 0) {
    if (totalBalance <= 0) {
      runwayDays = 0;
    } else if (incomeMode === "scholarship" || expectedMonthlyIncome < effectiveDailyOut * 30) {
      const netDailyDrain =
        incomeMode === "scholarship"
          ? effectiveDailyOut
          : effectiveDailyOut - Math.round(expectedMonthlyIncome / 30);
      if (netDailyDrain > 0) {
        const calc = Math.floor(totalBalance / netDailyDrain);
        runwayDays = calc <= 365 ? calc : null;
      }
    }
  }

  // Hitung batas belanja harian aman
  const targetSurvivalDays =
    incomeMode === "scholarship"
      ? Math.max(30, monthsUntilNextScholarship * 30)
      : 30;
  const reservedSubs =
    Math.round((monthlySubscriptionTotal / 30) * targetSurvivalDays);
  const safeDailyAllowance = Math.max(
    0,
    Math.floor((totalBalance - reservedSubs) / targetSurvivalDays)
  );

  // Tentukan Level Peringatan Responsif (Safe / Warning / Danger)
  let alertLevel: AlertLevel = "safe";
  let alertTitle = "Arus kasmu terpantau aman";
  let alertMessage =
    incomeMode === "scholarship"
      ? `Dengan pola belanja sekarang, saldomu masih aman untuk ${horizonDays} hari ke depan. Batas belanja harian aman: Rp ${safeDailyAllowance.toLocaleString("id-ID")}/hari.`
      : `Arus kasmu sehat untuk ${horizonDays} hari ke depan. Pertahankan ritme pengeluaranmu saat ini.`;

  const isLowBuffer = totalBalance > 0 && minBaselineBalance < totalBalance * 0.2;

  if (dangerDate || totalBalance <= 0) {
    alertLevel = "danger";
    alertTitle = "Bahaya! Saldomu berisiko habis";
    const needCutDaily = Math.max(0, dailyBurnRate - safeDailyAllowance);
    alertMessage = dangerDate
      ? `Jika pengeluaran tetap di rata-rata Rp ${dailyBurnRate.toLocaleString("id-ID")}/hari, saldomu diproyeksikan habis pada ${formatFullDateId(dangerDate)}. Kurangi belanja sekitar Rp ${needCutDaily.toLocaleString("id-ID")}/hari agar tetap aman.`
      : "Total saldomu saat ini Rp 0 atau minus. Tahan pengeluaran non-esensial sampai ada pemasukan baru.";
  } else if (spendingSpikePercent >= 25) {
    alertLevel = "warning";
    alertTitle = `Waspada boros! Pengeluaran 7 hari terakhir naik ${spendingSpikePercent}%`;
    alertMessage = `Belanja 7 hari terakhir rata-rata Rp ${recentDailyBurnRate.toLocaleString("id-ID")}/hari (normalnya Rp ${dailyBurnRate.toLocaleString("id-ID")}/hari). Jika dibiarkan, saldomu bisa cepat menipis—usahakan kembali di bawah Rp ${safeDailyAllowance.toLocaleString("id-ID")}/hari.`;
  } else if (isLowBuffer || (runwayDays !== null && runwayDays < targetSurvivalDays)) {
    alertLevel = "warning";
    alertTitle =
      incomeMode === "scholarship"
        ? "Saldo menipis sebelum pencairan beasiswa berikutnya"
        : "Saldo diproyeksikan menipis dalam waktu dekat";
    alertMessage = `Estimasi ketahanan saldo saat ini sekitar ${runwayDays ?? horizonDays} hari. Batasi pengeluaran maksimal Rp ${safeDailyAllowance.toLocaleString("id-ID")}/hari agar bertahan hingga ${targetSurvivalDays} hari ke depan.`;
  }

  // Ringkasan What-If + Prediksi Bulan Aman Terbeli (responsif terhadap pemasukan & pengeluaran)
  let whatIfVerdict: AlertLevel = "safe";
  let whatIfVerdictLabel = "Aman untuk dibeli";
  let whatIfVerdictMessage =
    "Saldomu tetap aman dan positif sepanjang periode proyeksi.";
  let predictedBuyMonth: string | null = null;
  let predictedBuyNote: string | null = null;

  if (hasWhatIf && whatIf) {
    const safetyBuffer = Math.max(
      dailyBurnRate * 14,
      Math.round(totalBalance * 0.2)
    );
    const livingNeed =
      incomeMode === "scholarship"
        ? (monthlyExpenseAvg + monthlySubscriptionTotal) *
          Math.max(1, monthsUntilNextScholarship)
        : safetyBuffer;
    const spendableNow = Math.max(0, totalBalance - livingNeed);

    if (spendableNow >= whatIf.amount && minWhatIfBalance > safetyBuffer) {
      predictedBuyMonth = `${formatFutureMonthId(todayIso, 0)} (bulan ini)`;
      predictedBuyNote =
        "Saldo bersihmu di atas dana aman sudah mencukupi untuk membeli bulan ini.";
    } else if (incomeMode === "regular") {
      const monthlySurplus =
        monthlyIncomeAvg - (monthlyExpenseAvg + monthlySubscriptionTotal);
      const needed = Math.max(0, whatIf.amount - spendableNow);

      if (monthlySurplus > 0) {
        const monthsNeeded = Math.max(1, Math.ceil(needed / monthlySurplus));
        predictedBuyMonth = formatFutureMonthId(todayIso, monthsNeeded);
        predictedBuyNote = `Dengan surplus saat ini (~Rp ${monthlySurplus.toLocaleString("id-ID")}/bln), barang ini diprediksi aman terbeli pada ${predictedBuyMonth} (~${monthsNeeded} bulan lagi).`;
      } else {
        // Hitung skenario jika hemat 20% pengeluaran
        const potentialSave = Math.max(
          50_000,
          Math.round(monthlyExpenseAvg * 0.2)
        );
        const monthsIfSave = Math.max(1, Math.ceil(needed / potentialSave));
        predictedBuyMonth = formatFutureMonthId(todayIso, monthsIfSave);
        predictedBuyNote = `Pengeluaranmu saat ini ≥ pemasukan. Jika hemat ~Rp ${potentialSave.toLocaleString("id-ID")}/bln (20% pengeluaran), aman terbeli sekitar ${predictedBuyMonth}.`;
      }
    } else {
      // Mode Beasiswa (Belum Berpenghasilan Tetap)
      const needed = Math.max(0, whatIf.amount - spendableNow);
      const nextSchAmt = nextScholarship?.amount ?? 0;

      if (nextSchAmt > 0 && spendableNow + nextSchAmt * 0.25 >= whatIf.amount) {
        predictedBuyMonth = formatFutureMonthId(
          todayIso,
          monthsUntilNextScholarship
        );
        predictedBuyNote = `Saat beasiswa berikutnya cair (${predictedBuyMonth}), menyisihkan maksimal 25% sudah cukup untuk membeli tanpa mengganggu biaya hidup.`;
      } else {
        // Hitung kombinasi penghematan 20% dari burn rate bulanan + siklus beasiswa 6 bulanan
        const monthlyCutSave = Math.max(
          50_000,
          Math.round(monthlyExpenseAvg * 0.2)
        );
        const schContribPerSemester =
          nextSchAmt > 0 ? Math.round(nextSchAmt * 0.2) : 0;
        const avgMonthlyCapacity =
          monthlyCutSave + Math.round(schContribPerSemester / 6);
        const monthsNeeded = Math.max(
          1,
          Math.ceil(needed / Math.max(1, avgMonthlyCapacity))
        );
        predictedBuyMonth = formatFutureMonthId(todayIso, monthsNeeded);
        predictedBuyNote =
          nextSchAmt > 0
            ? `Dengan hemat 20% belanja (~Rp ${monthlyCutSave.toLocaleString("id-ID")}/bln) + sisihkan 20% tiap cair beasiswa, diprediksi terbeli pada ${predictedBuyMonth} (~${monthsNeeded} bulan lagi).`
            : `Belum ada gaji tetap: dengan hemat 20% pengeluaran (~Rp ${monthlyCutSave.toLocaleString("id-ID")}/bln), diprediksi terbeli sekitar ${predictedBuyMonth} (~${monthsNeeded} bulan lagi).`;
      }
    }

    if (whatIf.daysFromNow === null) {
      // Mode "Belum ditentukan (prediksi otomatis)"
      if (spendableNow >= whatIf.amount && minWhatIfBalance > safetyBuffer) {
        whatIfVerdict = "safe";
        whatIfVerdictLabel = `Sudah aman dibeli di ${predictedBuyMonth}`;
        whatIfVerdictMessage = predictedBuyNote ?? whatIfVerdictMessage;
      } else if (minWhatIfBalance > 0) {
        whatIfVerdict = "warning";
        whatIfVerdictLabel = `Prediksi aman terbeli: ${predictedBuyMonth}`;
        whatIfVerdictMessage = predictedBuyNote ?? whatIfVerdictMessage;
      } else {
        whatIfVerdict = "danger";
        whatIfVerdictLabel = `Belum aman sekarang · Prediksi: ${predictedBuyMonth}`;
        whatIfVerdictMessage = predictedBuyNote ?? whatIfVerdictMessage;
      }
    } else if (minWhatIfBalance <= 0) {
      whatIfVerdict = "danger";
      whatIfVerdictLabel = "Berisiko defisit!";
      whatIfVerdictMessage = `Membeli "${whatIf.name || "barang ini"}" akan membuat saldomu turun hingga Rp ${minWhatIfBalance.toLocaleString("id-ID")}. Sebaiknya tunggu hingga ${predictedBuyMonth}.`;
    } else if (totalBalance > 0 && minWhatIfBalance < safetyBuffer) {
      whatIfVerdict = "warning";
      whatIfVerdictLabel = "Ketat — perlu hati-hati";
      whatIfVerdictMessage = `Saldo masih positif, tapi titik terendahmu tinggal Rp ${minWhatIfBalance.toLocaleString("id-ID")} (kurang dari dana cadangan 2 minggu). Lebih aman di ${predictedBuyMonth}.`;
    } else {
      whatIfVerdict = "safe";
      whatIfVerdictLabel = "Aman untuk dibeli";
      whatIfVerdictMessage = `Setelah transaksi ini, titik saldo terendahmu masih terjaga di Rp ${minWhatIfBalance.toLocaleString("id-ID")}.`;
    }
  }

  return {
    dailyBurnRate,
    recentDailyBurnRate,
    spendingSpikePercent,
    monthlyExpenseAvg,
    monthlyIncomeAvg,
    monthlySubscriptionTotal,
    runwayDays,
    safeDailyAllowance,
    points,
    endBalance: points[points.length - 1]?.baselineBalance ?? totalBalance,
    minBaselineBalance: Math.round(minBaselineBalance),
    dangerDate,
    alertLevel,
    alertTitle,
    alertMessage,
    whatIfSummary: {
      active: hasWhatIf,
      minBalance: Math.round(minWhatIfBalance),
      endBalance: points[points.length - 1]?.whatIfBalance ?? totalBalance,
      verdict: whatIfVerdict,
      verdictLabel: whatIfVerdictLabel,
      verdictMessage: whatIfVerdictMessage,
      predictedBuyMonth,
      predictedBuyNote,
    },
  };
}

export function computeGoalRecommendations(params: {
  goals: ForecastGoal[];
  totalBalance: number;
  transactions: ForecastTransaction[];
  subscriptions: ForecastSubscription[];
  todayIso: string;
  incomeMode: IncomeMode;
  forecast: ForecastResult;
  monthsUntilNextScholarship?: number;
}): GoalRecommendation[] {
  const {
    goals,
    totalBalance,
    transactions,
    subscriptions,
    todayIso,
    incomeMode,
    forecast,
    monthsUntilNextScholarship = 3,
  } = params;

  const cutoff30 = addDaysIso(todayIso, -29);
  const categorySpend30 = new Map<string, number>();

  for (const tx of transactions) {
    if (
      tx.type === "expense" &&
      tx.transactionDate >= cutoff30 &&
      tx.transactionDate <= todayIso
    ) {
      const cat = tx.categoryName ?? "Lainnya";
      categorySpend30.set(cat, (categorySpend30.get(cat) ?? 0) + tx.amount);
    }
  }

  const topCategories = Array.from(categorySpend30.entries())
    .map(([name, amount]) => ({ name, amount }))
    .sort((a, b) => b.amount - a.amount);

  const nonEssentialCats = topCategories.filter(
    (c) => !c.name.toLowerCase().includes("tagihan")
  );

  // Surplus bulanan berdasarkan mode pendapatan
  const monthlySurplus =
    incomeMode === "regular"
      ? Math.max(
          0,
          forecast.monthlyIncomeAvg -
            (forecast.monthlyExpenseAvg + forecast.monthlySubscriptionTotal)
        )
      : 0;

  // Untuk mode beasiswa: hitung kelebihan saldo di atas kebutuhan hidup sampai semester berikutnya
  const livingNeedUntilNext =
    (forecast.monthlyExpenseAvg + forecast.monthlySubscriptionTotal) *
    Math.max(1, monthsUntilNextScholarship);
  const scholarshipSurplus =
    incomeMode === "scholarship"
      ? Math.max(0, totalBalance - livingNeedUntilNext)
      : 0;

  const mostExpensiveSub = [...subscriptions].sort((a, b) => b.amount - a.amount)[0];

  return goals
    .filter((g) => g.currentAmount < g.targetAmount)
    .map((goal) => {
      const remainingAmount = goal.targetAmount - goal.currentAmount;
      const percent = Math.min(
        100,
        Math.round((goal.currentAmount / goal.targetAmount) * 100)
      );

      const hasDeadline = Boolean(goal.deadline);
      let monthsLeft = 6;
      if (goal.deadline) {
        const diffDays = diffDaysIso(todayIso, goal.deadline);
        monthsLeft = Math.max(1, Math.ceil(diffDays / 30));
      } else {
        // Prediksi otomatis bulan tercapai jika user tidak mengisi deadline
        if (incomeMode === "regular" && monthlySurplus > 0) {
          monthsLeft = Math.max(1, Math.ceil(remainingAmount / monthlySurplus));
        } else if (incomeMode === "scholarship" && scholarshipSurplus >= remainingAmount) {
          monthsLeft = 1;
        } else {
          const realisticMonthlySave = Math.max(
            100_000,
            Math.round(forecast.monthlyExpenseAvg * 0.2)
          );
          monthsLeft = Math.max(
            1,
            Math.ceil(
              Math.max(0, remainingAmount - scholarshipSurplus) /
                realisticMonthlySave
            )
          );
        }
      }

      const requiredMonthly = Math.ceil(remainingAmount / monthsLeft);
      const requiredDaily = Math.ceil(requiredMonthly / 30);

      const actions: GoalActionStep[] = [];
      let feasibility: GoalRecommendation["feasibility"] = "needs_action";
      let headline = "";
      let estimatedMonthsAtCurrentPace: number | null = null;
      let predictedReachMonth: string | null = formatFutureMonthId(
        todayIso,
        monthsLeft
      );

      if (incomeMode === "scholarship") {
        if (scholarshipSurplus >= remainingAmount) {
          feasibility = "on_track";
          predictedReachMonth = `${formatFutureMonthId(todayIso, 0)} (bulan ini)`;
          estimatedMonthsAtCurrentPace = 0;
          headline = `Saldo beasiswamu saat ini punya dana lebih Rp ${scholarshipSurplus.toLocaleString("id-ID")} di atas kebutuhan ${monthsUntilNextScholarship} bulan ke depan — target ini sudah bisa langsung tercapai di ${predictedReachMonth}!`;
          actions.push({
            title: "Sisihkan langsung dari surplus saldo",
            detail: `Alokasikan Rp ${remainingAmount.toLocaleString("id-ID")} ke target "${goal.name}" tanpa mengganggu dana hidup hingga pencairan berikutnya.`,
            impactMonthly: remainingAmount,
          });
        } else {
          const gap = remainingAmount - scholarshipSurplus;
          const cutPerMonth = Math.ceil(gap / monthsLeft);
          const cutPerDay = Math.ceil(cutPerMonth / 30);

          feasibility =
            forecast.alertLevel === "danger"
              ? "needs_action"
              : scholarshipSurplus > 0
                ? "tight"
                : "needs_action";

          headline =
            forecast.alertLevel === "danger"
              ? `Prioritaskan amankan saldo harian dulu sebelum setor ke "${goal.name}". Dengan efisiensi 20% belanja, diprediksi tercapai sekitar ${predictedReachMonth}.`
              : hasDeadline
                ? `Mode Beasiswa: untuk mencapai target dalam ${monthsLeft} bulan tanpa gaji tetap, perlu sisihkan ~Rp ${cutPerDay.toLocaleString("id-ID")}/hari (Rp ${cutPerMonth.toLocaleString("id-ID")}/bln).`
                : `Tanpa target tanggal: dengan pola belanja saat ini + efisiensi 20%, target ini diprediksi tercapai pada ${predictedReachMonth} (~${monthsLeft} bulan lagi).`;

          if (scholarshipSurplus > 0) {
            actions.push({
              title: "Amankan dana lebih sekarang",
              detail: `Kamu punya surplus aman sekitar Rp ${scholarshipSurplus.toLocaleString("id-ID")} — setor dulu ke target ini agar tidak terpakai jajan.`,
              impactMonthly: scholarshipSurplus,
            });
          }

          if (nonEssentialCats.length > 0) {
            const top = nonEssentialCats[0];
            const save20 = Math.round(top.amount * 0.2);
            if (save20 > 0) {
              actions.push({
                title: `Efisiensi kategori "${top.name}" sebesar 20%`,
                detail: `30 hari terakhir kamu menghabiskan Rp ${top.amount.toLocaleString("id-ID")} di sini. Hemat 20% = tambah tabungan Rp ${save20.toLocaleString("id-ID")}/bulan.`,
                impactMonthly: save20,
              });
            }
          }

          actions.push({
            title: "Sisihkan di awal saat beasiswa cair",
            detail: `Begitu beasiswa semester berikutnya cair, langsung pisahkan minimal 15–20% (atau Rp ${Math.min(remainingAmount, requiredMonthly * 3).toLocaleString("id-ID")}) ke target "${goal.name}" sebelum dipakai belanja.`,
            impactMonthly: requiredMonthly,
          });
        }
      } else {
        // Mode Sudah Berpenghasilan Tetap
        if (monthlySurplus >= requiredMonthly) {
          feasibility = "on_track";
          estimatedMonthsAtCurrentPace = Math.max(
            1,
            Math.ceil(remainingAmount / monthlySurplus)
          );
          predictedReachMonth = formatFutureMonthId(
            todayIso,
            estimatedMonthsAtCurrentPace
          );
          headline = `Sesuai jalur! Surplus bulananmu (~Rp ${monthlySurplus.toLocaleString("id-ID")}/bln) cukup untuk mencapai target pada ${predictedReachMonth} (~${estimatedMonthsAtCurrentPace} bulan lagi).`;
          actions.push({
            title: "Otomatiskan setoran bulanan",
            detail: `Sisihkan Rp ${requiredMonthly.toLocaleString("id-ID")}/bulan setiap awal gajian agar target "${goal.name}" tercapai tepat waktu.`,
            impactMonthly: requiredMonthly,
          });
        } else {
          const monthlyGap = requiredMonthly - monthlySurplus;
          feasibility = monthlySurplus > 0 ? "tight" : "needs_action";
          estimatedMonthsAtCurrentPace =
            monthlySurplus > 0
              ? Math.ceil(remainingAmount / monthlySurplus)
              : null;
          if (estimatedMonthsAtCurrentPace) {
            predictedReachMonth = formatFutureMonthId(
              todayIso,
              estimatedMonthsAtCurrentPace
            );
          }

          headline =
            monthlySurplus > 0
              ? `Surplusmu saat ini ~Rp ${monthlySurplus.toLocaleString("id-ID")}/bln, masih kurang Rp ${monthlyGap.toLocaleString("id-ID")}/bln untuk capai target dalam ${monthsLeft} bulan.`
              : `Pengeluaranmu 30 hari terakhir masih lebih besar dari pemasukan. Perlu efisiensi sekitar Rp ${requiredMonthly.toLocaleString("id-ID")}/bln.`;

          // Saran potong 2 kategori terboros
          for (const cat of nonEssentialCats.slice(0, 2)) {
            const cutPct = cat.amount * 0.2 >= monthlyGap ? 20 : 25;
            const saveAmt = Math.round((cat.amount * cutPct) / 100);
            if (saveAmt > 0) {
              actions.push({
                title: `Kurangi "${cat.name}" sebesar ${cutPct}%`,
                detail: `Dari Rp ${cat.amount.toLocaleString("id-ID")}/bln → hemat ~Rp ${saveAmt.toLocaleString("id-ID")}/bln langsung ke target ini.`,
                impactMonthly: saveAmt,
              });
            }
          }

          if (mostExpensiveSub) {
            const subMonthly =
              mostExpensiveSub.billingCycle === "yearly"
                ? Math.round(mostExpensiveSub.amount / 12)
                : mostExpensiveSub.amount;
            actions.push({
              title: `Evaluasi langganan "${mostExpensiveSub.name}"`,
              detail: `Menjeda langganan ini menghemat Rp ${subMonthly.toLocaleString("id-ID")}/bulan tambahan untuk mempercepat target.`,
              impactMonthly: subMonthly,
            });
          }

          if (estimatedMonthsAtCurrentPace) {
            actions.push({
              title: "Alternatif tanpa potong gaya hidup",
              detail: `Dengan surplus sekarang, target tetap tercapai jika deadline digeser menjadi ~${estimatedMonthsAtCurrentPace} bulan lagi.`,
              impactMonthly: monthlySurplus,
            });
          }
        }
      }

      return {
        goalId: goal.id,
        goalName: goal.name,
        color: goal.color,
        remainingAmount,
        percent,
        hasDeadline,
        monthsLeft,
        requiredMonthly,
        requiredDaily,
        feasibility,
        headline,
        predictedReachMonth,
        actions,
        estimatedMonthsAtCurrentPace,
      };
    });
}
