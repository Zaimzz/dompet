import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { LogOut, Wallet } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { ensureUserDefaults } from "@/lib/seed";
import { toLocalIsoDate } from "@/lib/format";
import { signOut } from "@/app/actions/transactions";
import { ThemeToggle } from "@/components/theme-toggle";
import { HeroBalanceCard } from "@/components/hero-balance-card";
import { WalletStrip, type WalletCardItem } from "@/components/wallet-strip";
import { QuickInputBar } from "@/components/quick-input-bar";
import {
  TransactionList,
  type TransactionItem,
} from "@/components/transaction-list";
import { Button } from "@/components/ui/button";

function DashboardSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="space-y-4">
        <div className="h-36 rounded-xl bg-muted/60" />
        <div className="grid grid-cols-3 gap-2.5">
          <div className="h-20 rounded-xl bg-muted/60" />
          <div className="h-20 rounded-xl bg-muted/60" />
          <div className="h-20 rounded-xl bg-muted/60" />
        </div>
      </div>
      <div className="h-28 rounded-xl bg-muted/60" />
      <div className="h-44 rounded-xl bg-muted/60" />
    </div>
  );
}

async function DashboardContent() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  await ensureUserDefaults(supabase, user.id);

  const [
    { data: walletsData },
    { data: categoriesData },
    { data: transactionsData },
  ] = await Promise.all([
    supabase
      .from("wallets")
      .select("id, name, type, initial_balance, color")
      .eq("is_archived", false)
      .order("created_at", { ascending: true }),
    supabase
      .from("categories")
      .select("id, name, type, keywords, color")
      .order("created_at", { ascending: true }),
    supabase
      .from("transactions")
      .select(
        "id, type, amount, wallet_id, to_wallet_id, category_id, note, transaction_date"
      )
      .order("transaction_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(200),
  ]);

  const wallets = walletsData ?? [];
  const categories = categoriesData ?? [];
  const transactions = transactionsData ?? [];

  const walletBalances = new Map<string, number>();
  for (const w of wallets) {
    walletBalances.set(w.id, Number(w.initial_balance) || 0);
  }

  const todayIso = toLocalIsoDate(new Date());
  const currentMonthPrefix = todayIso.slice(0, 7);

  let monthlyIncome = 0;
  let monthlyExpense = 0;

  for (const tx of transactions) {
    const amount = Number(tx.amount) || 0;

    if (tx.type === "income") {
      if (walletBalances.has(tx.wallet_id)) {
        walletBalances.set(
          tx.wallet_id,
          (walletBalances.get(tx.wallet_id) ?? 0) + amount
        );
      }
      if (tx.transaction_date.startsWith(currentMonthPrefix)) {
        monthlyIncome += amount;
      }
    } else if (tx.type === "expense") {
      if (walletBalances.has(tx.wallet_id)) {
        walletBalances.set(
          tx.wallet_id,
          (walletBalances.get(tx.wallet_id) ?? 0) - amount
        );
      }
      if (tx.transaction_date.startsWith(currentMonthPrefix)) {
        monthlyExpense += amount;
      }
    } else if (tx.type === "transfer") {
      if (walletBalances.has(tx.wallet_id)) {
        walletBalances.set(
          tx.wallet_id,
          (walletBalances.get(tx.wallet_id) ?? 0) - amount
        );
      }
      if (tx.to_wallet_id && walletBalances.has(tx.to_wallet_id)) {
        walletBalances.set(
          tx.to_wallet_id,
          (walletBalances.get(tx.to_wallet_id) ?? 0) + amount
        );
      }
    }
  }

  const totalBalance = Array.from(walletBalances.values()).reduce(
    (sum, val) => sum + val,
    0
  );

  const walletMap = new Map(wallets.map((w) => [w.id, w.name]));
  const categoryMap = new Map(categories.map((c) => [c.id, c.name]));

  const walletCards: WalletCardItem[] = wallets.map((w) => ({
    id: w.id,
    name: w.name,
    type: w.type as WalletCardItem["type"],
    initial_balance: Number(w.initial_balance) || 0,
    color: w.color ?? "#71717A",
    balance: walletBalances.get(w.id) ?? 0,
  }));

  const recentTransactions: TransactionItem[] = transactions
    .slice(0, 30)
    .map((tx) => ({
      id: tx.id,
      type: tx.type as TransactionItem["type"],
      amount: Number(tx.amount) || 0,
      note: tx.note,
      transaction_date: tx.transaction_date,
      wallet_name: walletMap.get(tx.wallet_id) ?? "Dompet",
      to_wallet_name: tx.to_wallet_id
        ? (walletMap.get(tx.to_wallet_id) ?? "Dompet")
        : null,
      category_name: tx.category_id
        ? (categoryMap.get(tx.category_id) ?? null)
        : null,
    }));

  const uniqueCategories = Array.from(
    new Map(
      categories.map((c) => [`${c.type}:${c.name.toLowerCase()}`, c])
    ).values()
  );

  return (
    <>
      {/* Hero Saldo Total + Hide/Show */}
      <section className="space-y-4">
        <HeroBalanceCard
          totalBalance={totalBalance}
          monthlyIncome={monthlyIncome}
          monthlyExpense={monthlyExpense}
        />

        {/* Daftar Dompet + Drawer Kelola Dompet */}
        <div className="space-y-2">
          <WalletStrip wallets={walletCards} />
        </div>
      </section>

      {/* Quick Input Bar + Transfer */}
      <section className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground px-1">
          Catat Cepat
        </h2>
        <QuickInputBar
          wallets={wallets.map((w) => ({ id: w.id, name: w.name }))}
          categories={uniqueCategories.map((c) => ({
            id: c.id,
            name: c.name,
            type: c.type as "expense" | "income",
            keywords: c.keywords ?? [],
          }))}
        />
      </section>

      {/* Daftar Transaksi Terbaru */}
      <section className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground px-1">
          Transaksi Terbaru
        </h2>
        <TransactionList items={recentTransactions} todayIso={todayIso} />
      </section>
    </>
  );
}

export default function HomePage() {
  return (
    <div className="min-h-screen bg-background">
      {/* Top Bar */}
      <header className="sticky top-0 z-10 border-b border-border/60 bg-background/80 backdrop-blur-md">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="h-7 w-7 rounded-lg bg-primary text-primary-foreground flex items-center justify-center">
              <Wallet className="h-4 w-4" />
            </div>
            <span className="font-bold tracking-tight text-base">Dompet</span>
          </div>

          <div className="flex items-center gap-1">
            <ThemeToggle />
            <form action={signOut}>
              <Button
                type="submit"
                variant="ghost"
                size="icon"
                aria-label="Keluar"
                title="Keluar"
              >
                <LogOut className="h-4 w-4" />
              </Button>
            </form>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-2xl mx-auto px-4 py-6 space-y-6 pb-16">
        <Suspense fallback={<DashboardSkeleton />}>
          <DashboardContent />
        </Suspense>
      </main>
    </div>
  );
}
