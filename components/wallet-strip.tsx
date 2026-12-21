"use client";

import { useState, useTransition } from "react";
import { Archive, Pencil, Plus } from "lucide-react";
import { formatDigitsInput, formatRupiah } from "@/lib/format";
import {
  archiveWallet,
  createWallet,
  updateWallet,
  type WalletFormInput,
} from "@/app/actions/wallets";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";

export interface WalletCardItem {
  id: string;
  name: string;
  type: "cash" | "bank" | "ewallet" | "savings";
  initial_balance: number;
  color: string;
  balance: number;
}

const WALLET_TYPES: { value: WalletFormInput["type"]; label: string }[] = [
  { value: "cash", label: "Cash" },
  { value: "bank", label: "Bank" },
  { value: "ewallet", label: "E-Wallet" },
  { value: "savings", label: "Tabungan" },
];

const WALLET_COLORS = [
  "#10B981", // Emerald
  "#3B82F6", // Blue
  "#06B6D4", // Cyan
  "#8B5CF6", // Violet
  "#F97316", // Orange
  "#EC4899", // Pink
  "#71717A", // Zinc
];

export function WalletStrip({ wallets }: { wallets: WalletCardItem[] }) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<WalletCardItem | null>(null);

  const [name, setName] = useState("");
  const [type, setType] = useState<WalletFormInput["type"]>("bank");
  const [initialBalance, setInitialBalance] = useState("0");
  const [color, setColor] = useState(WALLET_COLORS[1]);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function openCreate() {
    setEditing(null);
    setName("");
    setType("ewallet");
    setInitialBalance("");
    setColor(WALLET_COLORS[3]);
    setError(null);
    setOpen(true);
  }

  function openEdit(wallet: WalletCardItem) {
    setEditing(wallet);
    setName(wallet.name);
    setType(wallet.type);
    setInitialBalance(
      wallet.initial_balance ? formatDigitsInput(String(wallet.initial_balance)) : ""
    );
    setColor(wallet.color || WALLET_COLORS[1]);
    setError(null);
    setOpen(true);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const numericBalance = parseInt(
      initialBalance.replace(/[^\d-]/g, "") || "0",
      10
    );

    if (Number.isNaN(numericBalance)) {
      setError("Saldo awal harus berupa angka");
      return;
    }

    setError(null);
    startTransition(async () => {
      const payload: WalletFormInput = {
        name,
        type,
        initialBalance: numericBalance,
        color,
      };

      const res = editing
        ? await updateWallet(editing.id, payload)
        : await createWallet(payload);

      if (res?.error) {
        setError(res.error);
        return;
      }

      setOpen(false);
    });
  }

  function handleArchive() {
    if (!editing) return;
    setError(null);
    startTransition(async () => {
      const res = await archiveWallet(editing.id);
      if (res?.error) {
        setError(res.error);
        return;
      }
      setOpen(false);
    });
  }

  return (
    <>
      <div className="flex items-center justify-between px-1">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Dompet
        </h2>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          <Plus className="h-3.5 w-3.5" />
          Tambah Dompet
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        {wallets.map((w) => (
          <button
            key={w.id}
            type="button"
            onClick={() => openEdit(w)}
            className="text-left group focus:outline-none"
          >
            <Card className="border-border/80 group-hover:border-foreground/30 transition-colors h-full">
              <CardContent className="p-3.5 space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: w.color ?? "#71717A" }}
                    />
                    <span className="text-xs text-muted-foreground truncate">
                      {w.name}
                    </span>
                  </div>
                  <Pencil className="h-3 w-3 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                </div>
                <p className="text-sm font-semibold tabular-nums truncate">
                  {formatRupiah(w.balance)}
                </p>
              </CardContent>
            </Card>
          </button>
        ))}
      </div>

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <div className="mx-auto w-full max-w-md pb-6">
            <DrawerHeader>
              <DrawerTitle>
                {editing ? `Edit Dompet ${editing.name}` : "Tambah Dompet Baru"}
              </DrawerTitle>
              <DrawerDescription>
                {editing
                  ? "Ubah nama, warna, atau atur saldo awal dompet ini."
                  : "Pisahkan saldo Cash, Bank, E-Wallet, atau Tabungan."}
              </DrawerDescription>
            </DrawerHeader>

            <form onSubmit={handleSubmit} className="px-4 space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium" htmlFor="wallet-name">
                  Nama Dompet
                </label>
                <Input
                  id="wallet-name"
                  placeholder="Misal: OVO, Mandiri, Dana Darurat"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-medium block">Tipe Dompet</span>
                <div className="grid grid-cols-4 gap-1.5">
                  {WALLET_TYPES.map((t) => (
                    <button
                      key={t.value}
                      type="button"
                      onClick={() => setType(t.value)}
                      className={`text-xs py-2 rounded-lg border transition-colors ${
                        type === t.value
                          ? "bg-foreground text-background border-foreground font-medium"
                          : "bg-transparent text-muted-foreground border-border hover:text-foreground"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium" htmlFor="wallet-balance">
                  Saldo Awal (Rp)
                </label>
                <Input
                  id="wallet-balance"
                  inputMode="numeric"
                  placeholder="0"
                  value={initialBalance}
                  onChange={(e) =>
                    setInitialBalance(formatDigitsInput(e.target.value))
                  }
                  className="tabular-nums"
                />
                <p className="text-[11px] text-muted-foreground">
                  Saldo saat ini = Saldo Awal + total pemasukan − pengeluaran.
                </p>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-medium block">Warna Penanda</span>
                <div className="flex items-center gap-2">
                  {WALLET_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      aria-label={`Pilih warna ${c}`}
                      className={`h-7 w-7 rounded-full transition-transform ${
                        color === c
                          ? "ring-2 ring-foreground ring-offset-2 ring-offset-background scale-105"
                          : "opacity-80 hover:opacity-100"
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              {error && <p className="text-xs text-destructive">{error}</p>}

              <div className="flex items-center gap-2 pt-2">
                {editing && wallets.length > 1 && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isPending}
                    onClick={handleArchive}
                    className="text-destructive hover:text-destructive"
                  >
                    <Archive className="h-4 w-4 mr-1.5" />
                    Arsipkan
                  </Button>
                )}
                <Button type="submit" disabled={isPending} className="flex-1">
                  {isPending
                    ? "Menyimpan..."
                    : editing
                      ? "Simpan Perubahan"
                      : "Tambah Dompet"}
                </Button>
              </div>
            </form>
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}
