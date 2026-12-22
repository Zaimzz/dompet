"use client";

import { useMemo, useState, useTransition } from "react";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Download,
  Pencil,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  formatDigitsInput,
  formatRupiah,
  formatTransactionDate,
} from "@/lib/format";
import {
  deleteTransaction,
  updateTransaction,
} from "@/app/actions/transactions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";

export interface FullTransactionRow {
  id: string;
  type: "expense" | "income" | "transfer";
  amount: number;
  note: string;
  transactionDate: string;
  walletId: string;
  walletName: string;
  toWalletName: string | null;
  categoryId: string | null;
  categoryName: string | null;
}

interface TransactionsPageClientProps {
  transactions: FullTransactionRow[];
  wallets: { id: string; name: string }[];
  categories: { id: string; name: string; type: "expense" | "income" }[];
  todayIso: string;
}

export function TransactionsPageClient({
  transactions,
  wallets,
  categories,
  todayIso,
}: TransactionsPageClientProps) {
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState<string>("all");
  const [filterWallet, setFilterWallet] = useState<string>("all");
  const [filterCategory, setFilterCategory] = useState<string>("all");
  const [filterMonth, setFilterMonth] = useState<string>("all");
  const [visibleCount, setVisibleCount] = useState<number>(15);

  // State Edit Drawer
  const [editing, setEditing] = useState<FullTransactionRow | null>(null);
  const [editType, setEditType] = useState<"expense" | "income">("expense");
  const [editAmountText, setEditAmountText] = useState("");
  const [editWalletId, setEditWalletId] = useState("");
  const [editCategoryId, setEditCategoryId] = useState("");
  const [editNote, setEditNote] = useState("");
  const [editDate, setEditDate] = useState(todayIso);
  const [editError, setEditError] = useState<string | null>(null);

  const [isPending, startTransition] = useTransition();

  // Daftar bulan unik dari data transaksi
  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const tx of transactions) {
      set.add(tx.transactionDate.slice(0, 7));
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [transactions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (filterType !== "all" && tx.type !== filterType) return false;
      if (filterWallet !== "all" && tx.walletId !== filterWallet) return false;
      if (filterCategory !== "all" && tx.categoryId !== filterCategory)
        return false;
      if (filterMonth !== "all" && !tx.transactionDate.startsWith(filterMonth))
        return false;

      if (q) {
        const haystack =
          `${tx.note} ${tx.walletName} ${tx.toWalletName ?? ""} ${tx.categoryName ?? ""}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    transactions,
    search,
    filterType,
    filterWallet,
    filterCategory,
    filterMonth,
  ]);

  const summary = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of filtered) {
      if (tx.type === "income") income += tx.amount;
      else if (tx.type === "expense") expense += tx.amount;
    }
    return { income, expense };
  }, [filtered]);

  const hasActiveFilter =
    Boolean(search.trim()) ||
    filterType !== "all" ||
    filterWallet !== "all" ||
    filterCategory !== "all" ||
    filterMonth !== "all";

  function resetFilters() {
    setSearch("");
    setFilterType("all");
    setFilterWallet("all");
    setFilterCategory("all");
    setFilterMonth("all");
  }

  function openEditDrawer(tx: FullTransactionRow) {
    if (tx.type === "transfer") return;
    setEditing(tx);
    setEditType(tx.type);
    setEditAmountText(formatDigitsInput(String(tx.amount)));
    setEditWalletId(tx.walletId);
    setEditCategoryId(tx.categoryId ?? "");
    setEditNote(tx.note);
    setEditDate(tx.transactionDate);
    setEditError(null);
  }

  function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const amount = parseInt(editAmountText.replace(/\D/g, "") || "0", 10);
    if (!amount || amount <= 0) {
      setEditError("Nominal harus lebih dari 0.");
      return;
    }
    if (!editWalletId || !editCategoryId) {
      setEditError("Pilih dompet dan kategori terlebih dahulu.");
      return;
    }

    setEditError(null);
    startTransition(async () => {
      const res = await updateTransaction(editing.id, {
        type: editType,
        amount,
        walletId: editWalletId,
        categoryId: editCategoryId,
        note: editNote,
        transactionDate: editDate,
      });

      if (res?.error) {
        setEditError(res.error);
        return;
      }

      setEditing(null);
    });
  }

  function handleDelete(id: string) {
    startTransition(async () => {
      await deleteTransaction(id);
    });
  }

  function handleExportCsv() {
    const header = [
      "Tanggal",
      "Tipe",
      "Nominal",
      "Dompet",
      "Dompet Tujuan",
      "Kategori",
      "Catatan",
    ];
    const escape = (val: string) => `"${val.replace(/"/g, '""')}"`;

    const rows = filtered.map((tx) => [
      tx.transactionDate,
      tx.type === "income"
        ? "Pemasukan"
        : tx.type === "transfer"
          ? "Transfer"
          : "Pengeluaran",
      String(tx.amount),
      tx.walletName,
      tx.toWalletName ?? "",
      tx.categoryName ?? "",
      tx.note,
    ]);

    const csvContent =
      "\uFEFF" +
      [header, ...rows].map((r) => r.map(escape).join(",")).join("\r\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `dompet-transaksi-${todayIso}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const visibleTransactions = useMemo(
    () => filtered.slice(0, visibleCount),
    [filtered, visibleCount]
  );
  const remainingCount = Math.max(0, filtered.length - visibleTransactions.length);

  // Kelompokkan berdasarkan tanggal
  const groups = useMemo(() => {
    return visibleTransactions.reduce<Record<string, FullTransactionRow[]>>(
      (acc, tx) => {
        if (!acc[tx.transactionDate]) acc[tx.transactionDate] = [];
        acc[tx.transactionDate].push(tx);
        return acc;
      },
      {}
    );
  }, [visibleTransactions]);

  const editCategories = categories.filter((c) => c.type === editType);

  return (
    <div className="space-y-5">
      {/* Header + Export CSV */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">
            Riwayat Transaksi
          </h1>
          <p className="text-xs text-muted-foreground">
            {filtered.length} transaksi ditampilkan
          </p>
        </div>

        <Button
          size="sm"
          variant="outline"
          disabled={filtered.length === 0}
          onClick={handleExportCsv}
          className="h-9 text-xs shrink-0"
        >
          <Download className="h-3.5 w-3.5 mr-1.5" />
          Export CSV
        </Button>
      </div>

      {/* Kotak Cari & Filter */}
      <Card className="border-border/80">
        <CardContent className="p-4 space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari catatan, dompet, atau kategori..."
              className="pl-9 h-10 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              aria-label="Filter tipe"
              className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
            >
              <option value="all">Semua Tipe</option>
              <option value="expense">Pengeluaran</option>
              <option value="income">Pemasukan</option>
              <option value="transfer">Transfer</option>
            </select>

            <select
              value={filterWallet}
              onChange={(e) => setFilterWallet(e.target.value)}
              aria-label="Filter dompet"
              className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
            >
              <option value="all">Semua Dompet</option>
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>

            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              aria-label="Filter kategori"
              className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
            >
              <option value="all">Semua Kategori</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={filterMonth}
              onChange={(e) => setFilterMonth(e.target.value)}
              aria-label="Filter bulan"
              className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
            >
              <option value="all">Semua Bulan</option>
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          {/* Ringkasan Hasil Filter */}
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/50 text-xs flex-wrap">
            <div className="flex items-center gap-3 tabular-nums">
              <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                Masuk: {formatRupiah(summary.income)}
              </span>
              <span className="text-rose-600 dark:text-rose-400 font-medium">
                Keluar: {formatRupiah(summary.expense)}
              </span>
            </div>

            {hasActiveFilter && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
              >
                <X className="h-3 w-3" />
                Reset filter
              </button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Daftar Transaksi */}
      {filtered.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-10 text-center space-y-1">
            <p className="text-sm font-medium">Tidak ada transaksi cocok</p>
            <p className="text-xs text-muted-foreground">
              Coba ubah kata kunci pencarian atau reset filter di atas.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {Object.entries(groups).map(([date, txs]) => (
            <div key={date} className="space-y-2">
              <h3 className="text-xs font-medium text-muted-foreground px-1">
                {formatTransactionDate(date, todayIso)}
              </h3>
              <Card>
                <CardContent className="p-0 divide-y divide-border">
                  {txs.map((tx) => {
                    const isIncome = tx.type === "income";
                    const isTransfer = tx.type === "transfer";
                    return (
                      <div
                        key={tx.id}
                        className="flex items-center justify-between gap-3 px-4 py-3 group"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`h-9 w-9 rounded-full flex items-center justify-center shrink-0 ${
                              isIncome
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                : isTransfer
                                  ? "bg-blue-500/10 text-blue-600 dark:text-blue-400"
                                  : "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                            }`}
                          >
                            {isIncome ? (
                              <ArrowDownLeft className="h-4 w-4" />
                            ) : isTransfer ? (
                              <ArrowLeftRight className="h-4 w-4" />
                            ) : (
                              <ArrowUpRight className="h-4 w-4" />
                            )}
                          </div>

                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate">
                              {tx.note || tx.categoryName || "Transaksi"}
                            </p>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className="text-xs text-muted-foreground">
                                {isTransfer && tx.toWalletName
                                  ? `${tx.walletName} → ${tx.toWalletName}`
                                  : tx.walletName}
                              </span>
                              {!isTransfer && tx.categoryName && (
                                <>
                                  <span className="text-muted-foreground/50">
                                    ·
                                  </span>
                                  <Badge
                                    variant="secondary"
                                    className="text-[10px] px-1.5 py-0 font-normal"
                                  >
                                    {tx.categoryName}
                                  </Badge>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`text-sm font-semibold tabular-nums mr-1 ${
                              isIncome
                                ? "text-emerald-600 dark:text-emerald-400"
                                : isTransfer
                                  ? "text-blue-600 dark:text-blue-400"
                                  : "text-rose-600 dark:text-rose-400"
                            }`}
                          >
                            {isIncome
                              ? formatRupiah(tx.amount, true)
                              : isTransfer
                                ? formatRupiah(tx.amount)
                                : formatRupiah(-tx.amount)}
                          </span>

                          {!isTransfer && (
                            <Button
                              variant="ghost"
                              size="icon"
                              disabled={isPending}
                              onClick={() => openEditDrawer(tx)}
                              aria-label="Edit transaksi"
                              className="h-8 w-8 text-muted-foreground hover:text-foreground"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                          )}

                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={isPending}
                            onClick={() => handleDelete(tx.id)}
                            aria-label="Hapus transaksi"
                            className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            </div>
          ))}

          {remainingCount > 0 && (
            <div className="flex justify-center pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setVisibleCount((c) => c + 15)}
                className="text-xs"
              >
                Muat lebih banyak ({remainingCount} transaksi lagi)
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Drawer Edit Transaksi */}
      <Drawer
        open={Boolean(editing)}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
      >
        <DrawerContent>
          <div className="mx-auto w-full max-w-md pb-6">
            <DrawerHeader>
              <DrawerTitle>Edit Transaksi</DrawerTitle>
              <DrawerDescription>
                Perbarui nominal, catatan, tanggal, dompet, atau kategori.
              </DrawerDescription>
            </DrawerHeader>

            <form onSubmit={handleSaveEdit} className="px-4 space-y-4">
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setEditType("expense");
                    setEditCategoryId("");
                  }}
                  className={`text-xs py-2 rounded-lg border font-medium transition-colors ${
                    editType === "expense"
                      ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/40"
                      : "text-muted-foreground border-border"
                  }`}
                >
                  Pengeluaran
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditType("income");
                    setEditCategoryId("");
                  }}
                  className={`text-xs py-2 rounded-lg border font-medium transition-colors ${
                    editType === "income"
                      ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/40"
                      : "text-muted-foreground border-border"
                  }`}
                >
                  Pemasukan
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium" htmlFor="edit-amount">
                    Nominal (Rp)
                  </label>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-medium text-muted-foreground">
                      Rp
                    </span>
                    <Input
                      id="edit-amount"
                      inputMode="numeric"
                      value={editAmountText}
                      onChange={(e) =>
                        setEditAmountText(formatDigitsInput(e.target.value))
                      }
                      className="pl-9 tabular-nums"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium" htmlFor="edit-date">
                    Tanggal
                  </label>
                  <Input
                    id="edit-date"
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium" htmlFor="edit-note">
                  Catatan
                </label>
                <Input
                  id="edit-note"
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  placeholder="Catatan transaksi"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium" htmlFor="edit-wallet">
                    Dompet
                  </label>
                  <select
                    id="edit-wallet"
                    value={editWalletId}
                    onChange={(e) => setEditWalletId(e.target.value)}
                    className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                  >
                    {wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    className="text-xs font-medium"
                    htmlFor="edit-category"
                  >
                    Kategori
                  </label>
                  <select
                    id="edit-category"
                    value={editCategoryId}
                    onChange={(e) => setEditCategoryId(e.target.value)}
                    className="w-full h-9 rounded-md border border-input bg-background px-2.5 text-xs"
                  >
                    <option value="">Pilih kategori...</option>
                    {editCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {editError && (
                <p className="text-xs text-destructive">{editError}</p>
              )}

              <Button type="submit" disabled={isPending} className="w-full">
                {isPending ? "Menyimpan..." : "Simpan Perubahan"}
              </Button>
            </form>
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
