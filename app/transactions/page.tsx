import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ensureUserDefaults } from "@/lib/seed";
import { toLocalIsoDate } from "@/lib/format";
import { AppHeader } from "@/components/app-header";
import {
  TransactionsPageClient,
  type FullTransactionRow,
} from "@/components/transactions-page-client";

function TransactionsSkeleton() {
  return (
    <div className="space-y-5 animate-pulse">
      <div className="h-10 w-56 rounded-lg bg-muted/60" />
      <div className="h-32 rounded-xl bg-muted/60" />
      <div className="h-64 rounded-xl bg-muted/60" />
    </div>
  );
}

async function TransactionsContent() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  await ensureUserDefaults(supabase, user.id);

  const todayIso = toLocalIsoDate(new Date());

  const [
    { data: walletsData },
    { data: categoriesData },
    { data: transactionsData },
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
      .select(
        "id, type, amount, note, transaction_date, wallet_id, to_wallet_id, category_id"
      )
      .order("transaction_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(500),
  ]);

  const wallets = walletsData ?? [];
  const uniqueCategories = Array.from(
    new Map(
      (categoriesData ?? []).map((c) => [`${c.type}:${c.name.toLowerCase()}`, c])
    ).values()
  );

  const walletMap = new Map(wallets.map((w) => [w.id, w.name]));
  const categoryMap = new Map((categoriesData ?? []).map((c) => [c.id, c.name]));

  const rows: FullTransactionRow[] = (transactionsData ?? []).map((tx) => ({
    id: tx.id,
    type: tx.type as FullTransactionRow["type"],
    amount: Number(tx.amount) || 0,
    note: tx.note,
    transactionDate: tx.transaction_date,
    walletId: tx.wallet_id,
    walletName: walletMap.get(tx.wallet_id) ?? "Dompet",
    toWalletName: tx.to_wallet_id
      ? (walletMap.get(tx.to_wallet_id) ?? "Dompet")
      : null,
    categoryId: tx.category_id,
    categoryName: tx.category_id
      ? (categoryMap.get(tx.category_id) ?? null)
      : null,
  }));

  return (
    <TransactionsPageClient
      transactions={rows}
      wallets={wallets}
      categories={uniqueCategories.map((c) => ({
        id: c.id,
        name: c.name,
        type: c.type as "expense" | "income",
      }))}
      todayIso={todayIso}
    />
  );
}

export default function TransactionsPage() {
  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="max-w-2xl mx-auto px-4 py-5 pb-24 md:pb-16">
        <Suspense fallback={<TransactionsSkeleton />}>
          <TransactionsContent />
        </Suspense>
      </main>
    </div>
  );
}
