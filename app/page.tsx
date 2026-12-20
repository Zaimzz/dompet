import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { LogOut, Wallet, ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { ensureUserDefaults } from "@/lib/seed";
import { formatRupiah, toLocalIsoDate } from "@/lib/format";
import { signOut } from "@/app/actions/transactions";
import { ThemeToggle } from "@/components/theme-toggle";
import { QuickInputBar } from "@/components/quick-input-bar";
import {
  TransactionList,
  type TransactionItem,
} from "@/components/transaction-list";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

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

  // Otomatis buat dompet & kategori default saat pertama kali login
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
      .limit(100),
  ]);

  const wallets = walletsData ?? [];
  const categories = categoriesData ?? [];
  const transactions = transactionsData ?? [];

  // Hitung saldo berjalan per dompet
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
      walletBalances.set(
        tx.wallet_id,
        (walletBalances.get(tx.wallet_id) ?? 0) + amount
      );
      if (tx.transaction_date.startsWith(currentMonthPrefix)) {
        monthlyIncome += amount;
      }
    } else if (tx.type === "expense") {
      walletBalances.set(
        tx.wallet_id,
        (walletBalances.get(tx.wallet_id) ?? 0) - amount
      );
      if (tx.transaction_date.startsWith(currentMonthPrefix)) {
        monthlyExpense += amount;
      }
    } else if (tx.type === "transfer") {
      walletBalances.set(
        tx.wallet_id,
        (walletBalances.get(tx.wallet_id) ?? 0) - amount
      );
      if (tx.to_wallet_id) {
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

  const recentTransactions: TransactionItem[] = transactions
    .slice(0, 30)
    .map((tx) => ({
      id: tx.id,
      type: tx.type as TransactionItem["type"],
      amount: Number(tx.amount) || 0,
      note: tx.note,
      transaction_date: tx.transaction_date,
      wallet_name: walletMap.get(tx.wallet_id) ?? "Dompet",
      category_name: tx.category_id
        ? (categoryMap.get(tx.category_id) ?? null)
        : null,
    }));

  return (
    <>
      {/* Hero Saldo Total */}
      <section className="space-y-4">
        <Card className="border-border/80">
          <CardContent className="p-5 space-y-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Total Saldo Bersih
              </p>
              <p className="text-3xl font-bold tracking-tight tabular-nums mt-1">
                {formatRupiah(totalBalance)}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-3 border-t border-border/60">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <ArrowDownLeft className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] text-muted-foreground">
                    Masuk bulan ini
                  </p>
                  <p className="text-sm font-semibold tabular-nums text-emerald-600 dark:text-emerald-400 truncate">
                    {formatRupiah(monthlyIncome)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <ArrowUpRight className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] text-muted-foreground">
                    Keluar bulan ini
                  </p>
                  <p className="text-sm font-semibold tabular-nums text-rose-600 dark:text-rose-400 truncate">
                    {formatRupiah(monthlyExpense)}
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Kartu Dompet */}
        <div className="grid grid-cols-3 gap-2.5">
          {wallets.map((w) => {
            const balance = walletBalances.get(w.id) ?? 0;
            return (
              <Card key={w.id} className="border-border/80">
                <CardContent className="p-3.5 space-y-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: w.color ?? "#71717A" }}
                    />
                    <span className="text-xs text-muted-foreground truncate">
                      {w.name}
                    </span>
                  </div>
                  <p className="text-sm font-semibold tabular-nums truncate">
                    {formatRupiah(balance)}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Quick Input Bar */}
      <section className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground px-1">
          Catat Cepat
        </h2>
        <QuickInputBar
          wallets={wallets.map((w) => ({ id: w.id, name: w.name }))}
          categories={categories.map((c) => ({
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
            <div className="h-7 w-7 rounded-lg bg-foreground text-background flex items-center justify-center">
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
