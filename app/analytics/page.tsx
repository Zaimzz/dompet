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
  ] = await Promise.all([
    supabase.from("wallets").select("id, name"),
    supabase.from("categories").select("id, name, color"),
    supabase
      .from("transactions")
      .select("id, type, amount, note, transaction_date, wallet_id, category_id")
      .gte("transaction_date", startDate)
      .order("transaction_date", { ascending: false })
      .order("created_at", { ascending: false }),
  ]);

  const walletMap = new Map((walletsData ?? []).map((w) => [w.id, w.name]));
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

  return (
    <AnalyticsPageClient
      transactions={transactions}
      months={months}
      todayIso={todayIso}
    />
  );
}

export default function AnalyticsPage() {
  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="max-w-2xl mx-auto px-4 py-6 pb-16">
        <Suspense fallback={<AnalyticsSkeleton />}>
          <AnalyticsContent />
        </Suspense>
      </main>
    </div>
  );
}
