import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ensureUserDefaults } from "@/lib/seed";
import { toLocalIsoDate } from "@/lib/format";
import { AppHeader } from "@/components/app-header";
import {
  AnalyticsPageClient,
  type AnalyticsTransaction,
} from "@/components/analytics-page-client";
import type {
  ForecastGoal,
  ForecastSubscription,
} from "@/lib/forecast-engine";

function AnalyticsSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-10 w-56 rounded-lg bg-muted/60" />
      <div className="grid grid-cols-3 gap-2.5">
        <div className="h-20 rounded-xl bg-muted/60" />
        <div className="h-20 rounded-xl bg-muted/60" />
        <div className="h-20 rounded-xl bg-muted/60" />
      </div>
      <div className="h-72 rounded-xl bg-muted/60" />
      <div className="h-56 rounded-xl bg-muted/60" />
    </div>
  );
}

async function AnalyticsContent() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  await ensureUserDefaults(supabase, user.id);

  const now = new Date();
  const todayIso = toLocalIsoDate(now);

  // Siapkan 6 bulan terakhir (urut lama -> baru)
  const months: { key: string; label: string; shortLabel: string }[] = [];
  for (let offset = 5; offset >= 0; offset--) {
    const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = new Intl.DateTimeFormat("id-ID", {
      month: "long",
      year: "numeric",
    }).format(d);
    const shortLabel = new Intl.DateTimeFormat("id-ID", {
      month: "short",
    }).format(d);
    months.push({ key, label, shortLabel });
  }

  const startDate = `${months[0].key}-01`;

  const [
    { data: walletsData },
    { data: categoriesData },
    { data: transactionsData },
    { data: allTxForBalance },
    { data: subsData },
    { data: goalsData },
  ] = await Promise.all([
    supabase
      .from("wallets")
      .select("id, name, initial_balance, is_archived")
      .eq("is_archived", false),
    supabase.from("categories").select("id, name, color"),
    supabase
      .from("transactions")
      .select("id, type, amount, note, transaction_date, wallet_id, category_id")
      .gte("transaction_date", startDate)
      .order("transaction_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("transactions")
      .select("type, amount, wallet_id, to_wallet_id"),
    supabase
      .from("subscriptions")
      .select("id, name, amount, billing_cycle, due_day")
      .eq("is_active", true),
    supabase
      .from("savings_goals")
      .select("id, name, target_amount, current_amount, deadline, color")
      .order("created_at", { ascending: true }),
  ]);

  const activeWallets = walletsData ?? [];
  const walletBalances = new Map<string, number>();
  for (const w of activeWallets) {
    walletBalances.set(w.id, Number(w.initial_balance) || 0);
  }
  for (const tx of allTxForBalance ?? []) {
    const amt = Number(tx.amount) || 0;
    if (tx.type === "income" && walletBalances.has(tx.wallet_id)) {
      walletBalances.set(tx.wallet_id, (walletBalances.get(tx.wallet_id) ?? 0) + amt);
    } else if (tx.type === "expense" && walletBalances.has(tx.wallet_id)) {
      walletBalances.set(tx.wallet_id, (walletBalances.get(tx.wallet_id) ?? 0) - amt);
    } else if (tx.type === "transfer") {
      if (walletBalances.has(tx.wallet_id)) {
        walletBalances.set(tx.wallet_id, (walletBalances.get(tx.wallet_id) ?? 0) - amt);
      }
      if (tx.to_wallet_id && walletBalances.has(tx.to_wallet_id)) {
        walletBalances.set(tx.to_wallet_id, (walletBalances.get(tx.to_wallet_id) ?? 0) + amt);
      }
    }
  }
  const totalBalance = Array.from(walletBalances.values()).reduce(
    (sum, v) => sum + v,
    0
  );

  const walletMap = new Map(activeWallets.map((w) => [w.id, w.name]));
  const categoryMap = new Map(
    (categoriesData ?? []).map((c) => [
      c.id,
      { name: c.name, color: c.color ?? "#71717A" },
    ])
  );

  const transactions: AnalyticsTransaction[] = (transactionsData ?? [])
    .filter((tx) => tx.type !== "transfer")
    .map((tx) => {
      const cat = tx.category_id ? categoryMap.get(tx.category_id) : null;
      return {
        id: tx.id,
        type: tx.type as AnalyticsTransaction["type"],
        amount: Number(tx.amount) || 0,
        note: tx.note,
        transactionDate: tx.transaction_date,
        walletName: walletMap.get(tx.wallet_id) ?? "Dompet",
        categoryName: cat?.name ?? null,
        categoryColor: cat?.color ?? "#71717A",
      };
    });

  const subscriptions: ForecastSubscription[] = (subsData ?? []).map((s) => ({
    id: s.id,
    name: s.name,
    amount: Number(s.amount) || 0,
    billingCycle: s.billing_cycle as "monthly" | "yearly",
    dueDay: s.due_day,
  }));

  const goals: ForecastGoal[] = (goalsData ?? []).map((g) => ({
    id: g.id,
    name: g.name,
    targetAmount: Number(g.target_amount) || 0,
    currentAmount: Number(g.current_amount) || 0,
    deadline: g.deadline,
    color: g.color ?? "#059669",
  }));

  return (
    <AnalyticsPageClient
      transactions={transactions}
      months={months}
      todayIso={todayIso}
      totalBalance={totalBalance}
      subscriptions={subscriptions}
      goals={goals}
    />
  );
}

export default function AnalyticsPage() {
  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="max-w-2xl mx-auto px-4 py-5 pb-24 md:pb-16">
        <Suspense fallback={<AnalyticsSkeleton />}>
          <AnalyticsContent />
        </Suspense>
      </main>
    </div>
  );
}
