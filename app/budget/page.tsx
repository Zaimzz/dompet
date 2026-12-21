import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ensureUserDefaults } from "@/lib/seed";
import { toLocalIsoDate } from "@/lib/format";
import { AppHeader } from "@/components/app-header";
import {
  BudgetPageClient,
  type BudgetCategoryRow,
  type SubscriptionRow,
} from "@/components/budget-page-client";
import type { SavingsGoalRow } from "@/components/goals-tab";

function BudgetSkeleton() {
  return (
    <div className="space-y-5 animate-pulse">
      <div className="h-10 w-60 rounded-lg bg-muted/60" />
      <div className="h-32 rounded-xl bg-muted/60" />
      <div className="space-y-2.5">
        <div className="h-20 rounded-xl bg-muted/60" />
        <div className="h-20 rounded-xl bg-muted/60" />
        <div className="h-20 rounded-xl bg-muted/60" />
      </div>
    </div>
  );
}

async function BudgetContent() {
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
  const currentMonth = todayIso.slice(0, 7);
  const currentDay = now.getDate();
  const daysInMonth = new Date(
    now.getFullYear(),
    now.getMonth() + 1,
    0
  ).getDate();
  const remainingDays = Math.max(1, daysInMonth - currentDay + 1);

  const monthLabel = new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
  }).format(now);

  const [
    { data: walletsData },
    { data: categoriesData },
    { data: transactionsData },
    { data: budgetsData, error: budgetsError },
    { data: subsData, error: subsError },
    { data: goalsData, error: goalsError },
  ] = await Promise.all([
    supabase
      .from("wallets")
      .select("id, name")
      .eq("is_archived", false)
      .order("created_at", { ascending: true }),
    supabase
      .from("categories")
      .select("id, name, type")
      .order("created_at", { ascending: true }),
    supabase
      .from("transactions")
      .select("amount, category_id, transaction_date")
      .eq("type", "expense")
      .gte("transaction_date", `${currentMonth}-01`)
      .lte("transaction_date", `${currentMonth}-31`),
    supabase.from("budgets").select("id, category_id, amount_limit").eq("month", currentMonth),
    supabase
      .from("subscriptions")
      .select(
        "id, name, amount, billing_cycle, due_day, wallet_id, category_id, last_paid_month"
      )
      .eq("is_active", true)
      .order("due_day", { ascending: true }),
    supabase
      .from("savings_goals")
      .select("id, name, target_amount, current_amount, deadline, color")
      .order("created_at", { ascending: true }),
  ]);

  const tablesMissing = Boolean(
    budgetsError?.code === "42P01" ||
      budgetsError?.code === "PGRST205" ||
      subsError?.code === "42P01" ||
      subsError?.code === "PGRST205"
  );

  const goalsTableMissing = Boolean(
    goalsError?.code === "42P01" || goalsError?.code === "PGRST205"
  );

  const wallets = walletsData ?? [];
  const allCategories = categoriesData ?? [];
  const expenseCategories = Array.from(
    new Map(
      allCategories
        .filter((c) => c.type === "expense")
        .map((c) => [c.name.toLowerCase(), c])
    ).values()
  );

  // Hitung pengeluaran bulan ini per kategori
  const spentByCategory = new Map<string, number>();
  for (const tx of transactionsData ?? []) {
    if (!tx.category_id) continue;
    spentByCategory.set(
      tx.category_id,
      (spentByCategory.get(tx.category_id) ?? 0) + (Number(tx.amount) || 0)
    );
  }

  const budgetByCategory = new Map(
    (budgetsData ?? []).map((b) => [
      b.category_id,
      { id: b.id, limit: Number(b.amount_limit) || 0 },
    ])
  );

  const budgetRows: BudgetCategoryRow[] = expenseCategories.map((c) => {
    const b = budgetByCategory.get(c.id);
    return {
      categoryId: c.id,
      categoryName: c.name,
      budgetId: b?.id ?? null,
      limit: b?.limit ?? null,
      spent: spentByCategory.get(c.id) ?? 0,
    };
  });

  const walletMap = new Map(wallets.map((w) => [w.id, w.name]));
  const categoryMap = new Map(allCategories.map((c) => [c.id, c.name]));

  const subscriptions: SubscriptionRow[] = (subsData ?? []).map((s) => ({
    id: s.id,
    name: s.name,
    amount: Number(s.amount) || 0,
    billingCycle: s.billing_cycle as "monthly" | "yearly",
    dueDay: s.due_day,
    walletId: s.wallet_id,
    walletName: walletMap.get(s.wallet_id) ?? "Dompet",
    categoryId: s.category_id,
    categoryName: s.category_id ? (categoryMap.get(s.category_id) ?? null) : null,
    isPaidThisMonth: s.last_paid_month === currentMonth,
    daysUntilDue: s.due_day - currentDay,
  }));

  const goals: SavingsGoalRow[] = (goalsData ?? []).map((g) => ({
    id: g.id,
    name: g.name,
    targetAmount: Number(g.target_amount) || 0,
    currentAmount: Number(g.current_amount) || 0,
    deadline: g.deadline,
    color: g.color ?? "#059669",
  }));

  return (
    <BudgetPageClient
      currentMonth={currentMonth}
      monthLabel={monthLabel}
      remainingDays={remainingDays}
      budgetRows={budgetRows}
      subscriptions={subscriptions}
      goals={goals}
      wallets={wallets}
      expenseCategories={expenseCategories.map((c) => ({
        id: c.id,
        name: c.name,
      }))}
      tablesMissing={tablesMissing}
      goalsTableMissing={goalsTableMissing}
    />
  );
}

export default function BudgetPage() {
  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="max-w-2xl mx-auto px-4 py-5 pb-24 md:pb-16">
        <Suspense fallback={<BudgetSkeleton />}>
          <BudgetContent />
        </Suspense>
      </main>
    </div>
  );
}
