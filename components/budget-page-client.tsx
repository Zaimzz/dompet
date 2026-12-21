"use client";

import { useState, useTransition } from "react";
import {
  CalendarClock,
  Check,
  Pencil,
  PiggyBank,
  Plus,
  Target,
  Trash2,
} from "lucide-react";
import { formatDigitsInput, formatRupiah, NOMINAL_PRESETS } from "@/lib/format";
import { deleteBudget, upsertBudget } from "@/app/actions/budgets";
import {
  createSubscription,
  deleteSubscription,
  markSubscriptionPaid,
} from "@/app/actions/subscriptions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { GoalsTab, type SavingsGoalRow } from "@/components/goals-tab";

import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";

export interface BudgetCategoryRow {
  categoryId: string;
  categoryName: string;
  budgetId: string | null;
  limit: number | null;
  spent: number;
}

export interface SubscriptionRow {
  id: string;
  name: string;
  amount: number;
  billingCycle: "monthly" | "yearly";
  dueDay: number;
  walletId: string;
  walletName: string;
  categoryId: string | null;
  categoryName: string | null;
  isPaidThisMonth: boolean;
  daysUntilDue: number;
}

interface BudgetPageClientProps {
  currentMonth: string;
  monthLabel: string;
  remainingDays: number;
  budgetRows: BudgetCategoryRow[];
  subscriptions: SubscriptionRow[];
  goals: SavingsGoalRow[];
  wallets: { id: string; name: string }[];
  expenseCategories: { id: string; name: string }[];
  tablesMissing: boolean;
  goalsTableMissing: boolean;
}

export function BudgetPageClient({
  currentMonth,
  monthLabel,
  remainingDays,
  budgetRows,
  subscriptions,
  goals,
  wallets,
  expenseCategories,
  tablesMissing,
  goalsTableMissing,
}: BudgetPageClientProps) {
  const [tab, setTab] = useState<"budget" | "subscriptions" | "goals">("budget");

  // State Drawer Budget
  const [budgetDrawerOpen, setBudgetDrawerOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<BudgetCategoryRow | null>(
    null
  );
  const [budgetPreset, setBudgetPreset] = useState<string>("");
  const [budgetAmountText, setBudgetAmountText] = useState("");
  const [budgetError, setBudgetError] = useState<string | null>(null);

  // State Drawer Langganan
  const [subDrawerOpen, setSubDrawerOpen] = useState(false);
  const [subName, setSubName] = useState("");
  const [subAmountText, setSubAmountText] = useState("");
  const [subCycle, setSubCycle] = useState<"monthly" | "yearly">("monthly");
  const [subDueDay, setSubDueDay] = useState("1");
  const [subWalletId, setSubWalletId] = useState(wallets[0]?.id ?? "");
  const defaultBillsCat =
    expenseCategories.find((c) => c.name.toLowerCase() === "tagihan & rutin") ??
    expenseCategories[0];
  const [subCategoryId, setSubCategoryId] = useState(defaultBillsCat?.id ?? "");
  const [subError, setSubError] = useState<string | null>(null);

  const [isPending, startTransition] = useTransition();

  if (tablesMissing) {
    return (
      <Card className="border-amber-500/40 bg-amber-500/5">
        <CardContent className="p-5 space-y-2">
          <p className="text-sm font-semibold text-amber-600 dark:text-amber-400">
            Tabel `budgets` & `subscriptions` belum dibuat di Supabase
          </p>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Jalankan SQL Milestone 2 di <strong>Supabase SQL Editor</strong>{" "}
            terlebih dahulu, lalu refresh halaman ini.
          </p>
        </CardContent>
      </Card>
    );
  }

  // Ringkasan Budget
  const activeBudgets = budgetRows.filter((b) => b.limit !== null);
  const totalBudgetLimit = activeBudgets.reduce(
    (sum, b) => sum + (b.limit ?? 0),
    0
  );
  const totalBudgetSpent = activeBudgets.reduce((sum, b) => sum + b.spent, 0);
  const totalRemaining = totalBudgetLimit - totalBudgetSpent;
  const safeDailySpend =
    totalBudgetLimit > 0 && remainingDays > 0
      ? Math.max(0, Math.floor(totalRemaining / remainingDays))
      : 0;
  const overallPercent =
    totalBudgetLimit > 0
      ? Math.min(100, Math.round((totalBudgetSpent / totalBudgetLimit) * 100))
      : 0;

  // Ringkasan Langganan
  const monthlyCommitment = subscriptions.reduce((sum, sub) => {
    const monthly =
      sub.billingCycle === "yearly" ? Math.round(sub.amount / 12) : sub.amount;
    return sum + monthly;
  }, 0);
  const paidCount = subscriptions.filter((s) => s.isPaidThisMonth).length;

  function openBudgetDrawer(row: BudgetCategoryRow) {
    setEditingBudget(row);
    if (row.limit && NOMINAL_PRESETS.includes(row.limit)) {
      setBudgetPreset(String(row.limit));
      setBudgetAmountText("");
    } else if (row.limit) {
      setBudgetPreset("manual");
      setBudgetAmountText(formatDigitsInput(String(row.limit)));
    } else {
      setBudgetPreset("");
      setBudgetAmountText("");
    }
    setBudgetError(null);
    setBudgetDrawerOpen(true);
  }

  function handleSaveBudget(e: React.FormEvent) {
    e.preventDefault();
    if (!editingBudget) return;
    const amount =
      budgetPreset === "manual"
        ? parseInt(budgetAmountText.replace(/\D/g, "") || "0", 10)
        : parseInt(budgetPreset || "0", 10);

    if (!amount || amount <= 0) {
      setBudgetError("Pilih nominal budget atau isi manual terlebih dahulu.");
      return;
    }

    setBudgetError(null);
    startTransition(async () => {
      const res = await upsertBudget({
        categoryId: editingBudget.categoryId,
        month: currentMonth,
        amountLimit: amount,
      });
      if (res?.error) {
        setBudgetError(res.error);
        return;
      }
      setBudgetDrawerOpen(false);
    });
  }

  function handleDeleteBudget() {
    if (!editingBudget?.budgetId) return;
    setBudgetError(null);
    startTransition(async () => {
      const res = await deleteBudget(editingBudget.budgetId!);
      if (res?.error) {
        setBudgetError(res.error);
        return;
      }
      setBudgetDrawerOpen(false);
    });
  }

  function handleCreateSubscription(e: React.FormEvent) {
    e.preventDefault();
    const amount = parseInt(subAmountText.replace(/\D/g, "") || "0", 10);
    const dueDay = parseInt(subDueDay, 10);

    if (!subName.trim()) {
      setSubError("Nama langganan wajib diisi.");
      return;
    }
    if (!amount || amount <= 0) {
      setSubError("Masukkan nominal tagihan lebih dari 0.");
      return;
    }
    if (!dueDay || dueDay < 1 || dueDay > 31) {
      setSubError("Tanggal jatuh tempo harus antara 1 sampai 31.");
      return;
    }
    if (!subWalletId || !subCategoryId) {
      setSubError("Pilih dompet dan kategori default.");
      return;
    }

    setSubError(null);
    startTransition(async () => {
      const res = await createSubscription({
        name: subName.trim(),
        amount,
        billingCycle: subCycle,
        dueDay,
        walletId: subWalletId,
        categoryId: subCategoryId,
      });

      if (res?.error) {
        setSubError(res.error);
        return;
      }

      setSubName("");
      setSubAmountText("");
      setSubDueDay("1");
      setSubDrawerOpen(false);
    });
  }

  function handlePaySubscription(id: string) {
    startTransition(async () => {
      await markSubscriptionPaid(id);
    });
  }

  function handleDeleteSubscription(id: string) {
    startTransition(async () => {
      await deleteSubscription(id);
    });
  }

  return (
    <div className="space-y-6">
      {/* Header & Segmented Control */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">
            Rencana Keuangan
          </h1>
          <p className="text-xs text-muted-foreground">{monthLabel}</p>
        </div>

        <div className="inline-flex items-center rounded-lg bg-muted p-1 self-start">
          <button
            type="button"
            onClick={() => setTab("budget")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === "budget"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <PiggyBank className="h-3.5 w-3.5" />
            Budget
          </button>
          <button
            type="button"
            onClick={() => setTab("subscriptions")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === "subscriptions"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <CalendarClock className="h-3.5 w-3.5" />
            Langganan ({subscriptions.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("goals")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === "goals"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Target className="h-3.5 w-3.5" />
            Target ({goals.length})
          </button>
        </div>
      </div>

      {tab === "goals" ? (
        <GoalsTab goals={goals} tableMissing={goalsTableMissing} />
      ) : tab === "budget" ? (
        <div className="space-y-5">
          {/* Ringkasan Budget Bulan Ini */}
          <Card className="border-border/80">
            <CardContent className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs text-muted-foreground">
                    Total Terpakai ({monthLabel})
                  </p>
                  <p className="text-2xl font-bold tracking-tight tabular-nums mt-0.5">
                    {formatRupiah(totalBudgetSpent)}
                    <span className="text-sm font-normal text-muted-foreground">
                      {" "}
                      / {formatRupiah(totalBudgetLimit)}
                    </span>
                  </p>
                </div>

                {totalBudgetLimit > 0 && (
                  <Badge
                    variant="secondary"
                    className={`tabular-nums ${
                      totalBudgetSpent >= totalBudgetLimit
                        ? "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                        : overallPercent >= 75
                          ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                          : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                    }`}
                  >
                    {overallPercent}%
                  </Badge>
                )}
              </div>

              {totalBudgetLimit > 0 ? (
                <>
                  <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        totalBudgetSpent >= totalBudgetLimit
                          ? "bg-rose-500"
                          : overallPercent >= 75
                            ? "bg-amber-500"
                            : "bg-emerald-500"
                      }`}
                      style={{ width: `${overallPercent}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>
                      Aman dibelanjakan hari ini:{" "}
                      <strong className="text-foreground tabular-nums">
                        {formatRupiah(safeDailySpend)}
                      </strong>
                    </span>
                    <span className="tabular-nums">
                      Sisa {remainingDays} hari
                    </span>
                  </div>
                </>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Belum ada batas budget bulan ini. Klik kategori di bawah untuk
                  mengatur budget bulananmu.
                </p>
              )}
            </CardContent>
          </Card>

          {/* Daftar Kategori */}
          <div className="space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground px-1">
              Budget per Kategori
            </h2>
            <div className="space-y-2.5">
              {budgetRows.map((row) => {
                const hasLimit = row.limit !== null && row.limit > 0;
                const percent = hasLimit
                  ? Math.round((row.spent / row.limit!) * 100)
                  : 0;
                const barWidth = Math.min(100, percent);
                const remaining = hasLimit ? row.limit! - row.spent : 0;

                const statusColor =
                  percent >= 100
                    ? "bg-rose-500"
                    : percent >= 75
                      ? "bg-amber-500"
                      : "bg-emerald-500";

                const textStatusColor =
                  percent >= 100
                    ? "text-rose-600 dark:text-rose-400"
                    : percent >= 75
                      ? "text-amber-600 dark:text-amber-400"
                      : "text-emerald-600 dark:text-emerald-400";

                return (
                  <Card key={row.categoryId} className="border-border/80">
                    <CardContent className="p-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">
                            {row.categoryName}
                          </p>
                          <p className="text-xs text-muted-foreground tabular-nums">
                            Terpakai {formatRupiah(row.spent)}
                            {hasLimit && ` dari ${formatRupiah(row.limit!)}`}
                          </p>
                        </div>

                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openBudgetDrawer(row)}
                          className="h-8 text-xs shrink-0"
                        >
                          <Pencil className="h-3.5 w-3.5 mr-1" />
                          {hasLimit ? "Edit" : "Atur Budget"}
                        </Button>
                      </div>

                      {hasLimit && (
                        <>
                          <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${statusColor}`}
                              style={{ width: `${barWidth}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between text-xs tabular-nums">
                            <span className={textStatusColor}>
                              {remaining >= 0
                                ? `Sisa ${formatRupiah(remaining)}`
                                : `Melebihi ${formatRupiah(Math.abs(remaining))}`}
                            </span>
                            <span className="text-muted-foreground">
                              {percent}%
                            </span>
                          </div>
                        </>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Ringkasan Langganan */}
          <Card className="border-border/80">
            <CardContent className="p-5 flex items-center justify-between gap-4">
              <div>
                <p className="text-xs text-muted-foreground">
                  Total Komitmen Rutin / Bulan
                </p>
                <p className="text-2xl font-bold tracking-tight tabular-nums mt-0.5">
                  {formatRupiah(monthlyCommitment)}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {paidCount} dari {subscriptions.length} tagihan sudah lunas
                  bulan ini
                </p>
              </div>

              <Button
                size="sm"
                onClick={() => {
                  setSubError(null);
                  setSubDrawerOpen(true);
                }}
                className="shrink-0"
              >
                <Plus className="h-4 w-4 mr-1" />
                Tambah
              </Button>
            </CardContent>
          </Card>

          {/* Daftar Langganan */}
          {subscriptions.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="py-10 text-center space-y-2">
                <p className="text-sm font-medium">
                  Belum ada langganan tercatat
                </p>
                <p className="text-xs text-muted-foreground max-w-xs mx-auto">
                  Catat tagihan rutin seperti ChatGPT, Spotify, Internet, Kos,
                  atau Listrik agar tidak lupa jatuh temponya.
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setSubDrawerOpen(true)}
                  className="mt-2"
                >
                  <Plus className="h-3.5 w-3.5 mr-1" />
                  Tambah Langganan Pertama
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-2.5">
              {subscriptions.map((sub) => {
                let statusBadge: { text: string; className: string };
                if (sub.isPaidThisMonth) {
                  statusBadge = {
                    text: "Lunas bulan ini",
                    className:
                      "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
                  };
                } else if (sub.daysUntilDue < 0) {
                  statusBadge = {
                    text: `Terlewat ${Math.abs(sub.daysUntilDue)} hari`,
                    className:
                      "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20",
                  };
                } else if (sub.daysUntilDue <= 3) {
                  statusBadge = {
                    text:
                      sub.daysUntilDue === 0
                        ? "Jatuh tempo hari ini"
                        : `H-${sub.daysUntilDue}`,
                    className:
                      "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20",
                  };
                } else {
                  statusBadge = {
                    text: `Tgl ${sub.dueDay}`,
                    className: "bg-muted text-muted-foreground",
                  };
                }

                return (
                  <Card key={sub.id} className="border-border/80">
                    <CardContent className="p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-semibold truncate">
                            {sub.name}
                          </p>
                          <Badge
                            variant="secondary"
                            className={`text-[10px] px-1.5 py-0 font-medium ${statusBadge.className}`}
                          >
                            {statusBadge.text}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          <span className="font-medium text-foreground">
                            {formatRupiah(sub.amount)}
                          </span>{" "}
                          / {sub.billingCycle === "yearly" ? "tahun" : "bulan"}{" "}
                          · {sub.walletName}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {!sub.isPaidThisMonth && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isPending}
                            onClick={() => handlePaySubscription(sub.id)}
                            className="h-8 text-xs"
                          >
                            <Check className="h-3.5 w-3.5 mr-1" />
                            Bayar
                          </Button>
                        )}
                        <Button
                          size="icon"
                          variant="ghost"
                          disabled={isPending}
                          onClick={() => handleDeleteSubscription(sub.id)}
                          aria-label="Hapus langganan"
                          className="h-8 w-8 text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Drawer Atur / Edit Budget */}
      <Drawer open={budgetDrawerOpen} onOpenChange={setBudgetDrawerOpen}>
        <DrawerContent>
          <div className="mx-auto w-full max-w-md pb-6">
            <DrawerHeader>
              <DrawerTitle>
                Budget {editingBudget?.categoryName ?? ""}
              </DrawerTitle>
              <DrawerDescription>
                Tetapkan batas pengeluaran bulanan untuk {monthLabel}.
              </DrawerDescription>
            </DrawerHeader>

            <form onSubmit={handleSaveBudget} className="px-4 space-y-4">
              <div className="space-y-2">
                <label className="text-xs font-medium" htmlFor="budget-preset">
                  Batas Budget (Rp)
                </label>
                <select
                  id="budget-preset"
                  value={budgetPreset}
                  onChange={(e) => {
                    setBudgetPreset(e.target.value);
                    if (e.target.value !== "manual") {
                      setBudgetAmountText("");
                    }
                    if (budgetError) setBudgetError(null);
                  }}
                  disabled={isPending}
                  className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-ring/50"
                >
                  <option value="">Pilih nominal budget...</option>
                  {NOMINAL_PRESETS.map((val) => (
                    <option key={val} value={String(val)}>
                      {formatRupiah(val)}
                    </option>
                  ))}
                  <option value="manual">✎ Isi manual...</option>
                </select>

                {budgetPreset === "manual" && (
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-medium text-muted-foreground">
                      Rp
                    </span>
                    <Input
                      id="budget-limit"
                      inputMode="numeric"
                      placeholder="1.500.000"
                      value={budgetAmountText}
                      onChange={(e) => {
                        setBudgetAmountText(formatDigitsInput(e.target.value));
                        if (budgetError) setBudgetError(null);
                      }}
                      className="pl-9 tabular-nums"
                      autoFocus
                    />
                  </div>
                )}
              </div>

              {budgetError && (
                <p className="text-xs text-destructive">{budgetError}</p>
              )}

              <div className="flex items-center gap-2 pt-1">
                {editingBudget?.budgetId && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isPending}
                    onClick={handleDeleteBudget}
                    className="text-destructive hover:text-destructive"
                  >
                    <Trash2 className="h-4 w-4 mr-1.5" />
                    Hapus
                  </Button>
                )}
                <Button type="submit" disabled={isPending} className="flex-1">
                  {isPending ? "Menyimpan..." : "Simpan Budget"}
                </Button>
              </div>
            </form>
          </div>
        </DrawerContent>
      </Drawer>

      {/* Drawer Tambah Langganan */}
      <Drawer open={subDrawerOpen} onOpenChange={setSubDrawerOpen}>
        <DrawerContent>
          <div className="mx-auto w-full max-w-md pb-6">
            <DrawerHeader>
              <DrawerTitle>Tambah Langganan / Tagihan Rutin</DrawerTitle>
              <DrawerDescription>
                Pengingat otomatis muncul di Beranda mulai H-3 sebelum jatuh
                tempo.
              </DrawerDescription>
            </DrawerHeader>

            <form onSubmit={handleCreateSubscription} className="px-4 space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium" htmlFor="sub-name">
                  Nama Tagihan / Langganan
                </label>
                <Input
                  id="sub-name"
                  placeholder="Misal: ChatGPT Plus, Spotify, Internet, Kos"
                  value={subName}
                  onChange={(e) => setSubName(e.target.value)}
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium" htmlFor="sub-amount">
                    Nominal (Rp)
                  </label>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-medium text-muted-foreground">
                      Rp
                    </span>
                    <Input
                      id="sub-amount"
                      inputMode="numeric"
                      placeholder="320.000"
                      value={subAmountText}
                      onChange={(e) =>
                        setSubAmountText(formatDigitsInput(e.target.value))
                      }
                      className="pl-9 tabular-nums"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium" htmlFor="sub-due">
                    Tanggal Jatuh Tempo
                  </label>
                  <Input
                    id="sub-due"
                    type="number"
                    min={1}
                    max={31}
                    value={subDueDay}
                    onChange={(e) => setSubDueDay(e.target.value)}
                    className="tabular-nums"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <span className="text-xs font-medium block">Siklus</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSubCycle("monthly")}
                      className={`text-xs py-2 rounded-lg border transition-colors ${
                        subCycle === "monthly"
                          ? "bg-primary text-primary-foreground border-primary font-medium"
                          : "bg-transparent text-muted-foreground border-border"
                      }`}
                    >
                      Bulanan
                    </button>
                    <button
                      type="button"
                      onClick={() => setSubCycle("yearly")}
                      className={`text-xs py-2 rounded-lg border transition-colors ${
                        subCycle === "yearly"
                          ? "bg-primary text-primary-foreground border-primary font-medium"
                          : "bg-transparent text-muted-foreground border-border"
                      }`}
                    >
                      Tahunan
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium" htmlFor="sub-wallet">
                    Dompet Default
                  </label>
                  <select
                    id="sub-wallet"
                    value={subWalletId}
                    onChange={(e) => setSubWalletId(e.target.value)}
                    className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                  >
                    {wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium" htmlFor="sub-category">
                  Kategori Default
                </label>
                <select
                  id="sub-category"
                  value={subCategoryId}
                  onChange={(e) => setSubCategoryId(e.target.value)}
                  className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                >
                  {expenseCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              {subError && <p className="text-xs text-destructive">{subError}</p>}

              <Button type="submit" disabled={isPending} className="w-full">
                {isPending ? "Menyimpan..." : "Simpan Langganan"}
              </Button>
            </form>
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
