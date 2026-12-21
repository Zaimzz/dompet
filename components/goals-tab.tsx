"use client";

import { useState, useTransition } from "react";
import { Plus, Sparkles, Target, Trash2 } from "lucide-react";
import {
  formatDigitsInput,
  formatFullDateId,
  formatRupiah,
  NOMINAL_PRESETS,
} from "@/lib/format";
import {
  contributeGoal,
  createGoal,
  deleteGoal,
} from "@/app/actions/goals";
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

export interface SavingsGoalRow {
  id: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  deadline: string | null;
  color: string;
}

const GOAL_COLORS = [
  "#059669", // Emerald
  "#3B82F6", // Blue
  "#06B6D4", // Cyan
  "#8B5CF6", // Violet
  "#F97316", // Orange
  "#EC4899", // Pink
];

interface GoalsTabProps {
  goals: SavingsGoalRow[];
  tableMissing: boolean;
}

export function GoalsTab({ goals, tableMissing }: GoalsTabProps) {
  // State Drawer Tambah Target
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [targetText, setTargetText] = useState("");
  const [initialText, setInitialText] = useState("");
  const [deadline, setDeadline] = useState("");
  const [color, setColor] = useState(GOAL_COLORS[0]);
  const [createError, setCreateError] = useState<string | null>(null);

  // State Drawer Setor Tabungan
  const [contributingGoal, setContributingGoal] =
    useState<SavingsGoalRow | null>(null);
  const [depositPreset, setDepositPreset] = useState<string>("");
  const [depositManualText, setDepositManualText] = useState("");
  const [depositError, setDepositError] = useState<string | null>(null);

  const [isPending, startTransition] = useTransition();

  if (tableMissing) {
    return (
      <Card className="border-amber-500/40 bg-amber-500/5">
        <CardContent className="p-5 space-y-2">
          <p className="text-sm font-semibold text-amber-600 dark:text-amber-400">
            Tabel `savings_goals` belum dibuat di Supabase
          </p>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Jalankan SQL untuk tabel `savings_goals` di{" "}
            <strong>Supabase SQL Editor</strong> terlebih dahulu, lalu refresh
            halaman ini.
          </p>
        </CardContent>
      </Card>
    );
  }

  const totalTarget = goals.reduce((sum, g) => sum + g.targetAmount, 0);
  const totalSaved = goals.reduce((sum, g) => sum + g.currentAmount, 0);
  const overallPercent =
    totalTarget > 0
      ? Math.min(100, Math.round((totalSaved / totalTarget) * 100))
      : 0;

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const targetAmount = parseInt(targetText.replace(/\D/g, "") || "0", 10);
    const currentAmount = parseInt(initialText.replace(/\D/g, "") || "0", 10);

    if (!name.trim()) {
      setCreateError("Nama target wajib diisi.");
      return;
    }
    if (!targetAmount || targetAmount <= 0) {
      setCreateError("Masukkan nominal target lebih dari 0.");
      return;
    }

    setCreateError(null);
    startTransition(async () => {
      const res = await createGoal({
        name: name.trim(),
        targetAmount,
        currentAmount,
        deadline: deadline || null,
        color,
      });

      if (res?.error) {
        setCreateError(res.error);
        return;
      }

      setName("");
      setTargetText("");
      setInitialText("");
      setDeadline("");
      setCreateOpen(false);
    });
  }

  function handleContribute(e: React.FormEvent) {
    e.preventDefault();
    if (!contributingGoal) return;
    const amount =
      depositPreset === "manual"
        ? parseInt(depositManualText.replace(/\D/g, "") || "0", 10)
        : parseInt(depositPreset || "0", 10);

    if (!amount || amount <= 0) {
      setDepositError("Pilih nominal setoran atau isi manual terlebih dahulu.");
      return;
    }

    setDepositError(null);
    startTransition(async () => {
      const res = await contributeGoal(contributingGoal.id, amount);
      if (res?.error) {
        setDepositError(res.error);
        return;
      }
      setDepositPreset("");
      setDepositManualText("");
      setContributingGoal(null);
    });
  }

  function handleDelete(id: string) {
    startTransition(async () => {
      await deleteGoal(id);
    });
  }

  return (
    <div className="space-y-5">
      {/* Ringkasan Target Tabungan */}
      <Card className="border-border/80">
        <CardContent className="p-5 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs text-muted-foreground">
                Total Tabungan Terkumpul
              </p>
              <p className="text-2xl font-bold tracking-tight tabular-nums mt-0.5">
                {formatRupiah(totalSaved)}
                {totalTarget > 0 && (
                  <span className="text-sm font-normal text-muted-foreground">
                    {" "}
                    / {formatRupiah(totalTarget)}
                  </span>
                )}
              </p>
            </div>

            <Button
              size="sm"
              onClick={() => {
                setCreateError(null);
                setCreateOpen(true);
              }}
              className="shrink-0"
            >
              <Plus className="h-4 w-4 mr-1" />
              Tambah
            </Button>
          </div>

          {totalTarget > 0 && (
            <div className="space-y-1.5">
              <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-300"
                  style={{ width: `${overallPercent}%` }}
                />
              </div>
              <p className="text-xs text-muted-foreground tabular-nums">
                {overallPercent}% dari total {goals.length} target tabungan
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Daftar Target Tabungan */}
      {goals.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-10 text-center space-y-2">
            <Target className="h-7 w-7 mx-auto text-muted-foreground/60" />
            <p className="text-sm font-medium">Belum ada target tabungan</p>
            <p className="text-xs text-muted-foreground max-w-xs mx-auto">
              Buat target seperti Dana Darurat, Beli Laptop, atau Liburan untuk
              memantau progres tabunganmu.
            </p>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setCreateOpen(true)}
              className="mt-2"
            >
              <Plus className="h-3.5 w-3.5 mr-1" />
              Buat Target Pertama
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {goals.map((g) => {
            const percent = Math.min(
              100,
              Math.round((g.currentAmount / g.targetAmount) * 100)
            );
            const remaining = Math.max(0, g.targetAmount - g.currentAmount);
            const isCompleted = g.currentAmount >= g.targetAmount;

            return (
              <Card key={g.id} className="border-border/80">
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: g.color }}
                        />
                        <p className="text-sm font-semibold truncate">
                          {g.name}
                        </p>
                        {isCompleted && (
                          <Badge
                            variant="secondary"
                            className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 text-[10px] px-1.5 py-0"
                          >
                            <Sparkles className="h-2.5 w-2.5 mr-1" />
                            Tercapai!
                          </Badge>
                        )}
                        {g.deadline && !isCompleted && (
                          <Badge
                            variant="secondary"
                            className="text-[10px] px-1.5 py-0 font-normal"
                          >
                            Target {formatFullDateId(g.deadline)}
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        <strong className="text-foreground">
                          {formatRupiah(g.currentAmount)}
                        </strong>{" "}
                        dari {formatRupiah(g.targetAmount)}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {!isCompleted && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isPending}
                          onClick={() => {
                            setContributingGoal(g);
                            setDepositPreset("");
                            setDepositManualText("");
                            setDepositError(null);
                          }}
                          className="h-8 text-xs"
                        >
                          <Plus className="h-3.5 w-3.5 mr-1" />
                          Setor
                        </Button>
                      )}
                      <Button
                        size="icon"
                        variant="ghost"
                        disabled={isPending}
                        onClick={() => handleDelete(g.id)}
                        aria-label="Hapus target"
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${percent}%`,
                          backgroundColor: g.color,
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs tabular-nums text-muted-foreground">
                      <span>
                        {isCompleted
                          ? "Target tercapai 100%"
                          : `Kurang ${formatRupiah(remaining)}`}
                      </span>
                      <span className="font-medium text-foreground">
                        {percent}%
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Drawer Tambah Target Tabungan */}
      <Drawer open={createOpen} onOpenChange={setCreateOpen}>
        <DrawerContent>
          <div className="mx-auto w-full max-w-md pb-6">
            <DrawerHeader>
              <DrawerTitle>Buat Target Tabungan Baru</DrawerTitle>
              <DrawerDescription>
                Tentukan tujuan finansialmu dan pantau progresnya tiap bulan.
              </DrawerDescription>
            </DrawerHeader>

            <form onSubmit={handleCreate} className="px-4 space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium" htmlFor="goal-name">
                  Nama Target
                </label>
                <Input
                  id="goal-name"
                  placeholder="Misal: Dana Darurat, Beli Laptop, Liburan"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium" htmlFor="goal-target">
                    Target Nominal (Rp)
                  </label>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-medium text-muted-foreground">
                      Rp
                    </span>
                    <Input
                      id="goal-target"
                      inputMode="numeric"
                      placeholder="10.000.000"
                      value={targetText}
                      onChange={(e) =>
                        setTargetText(formatDigitsInput(e.target.value))
                      }
                      className="pl-9 tabular-nums"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium" htmlFor="goal-init">
                    Sudah Terkumpul (Rp)
                  </label>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-medium text-muted-foreground">
                      Rp
                    </span>
                    <Input
                      id="goal-init"
                      inputMode="numeric"
                      placeholder="0"
                      value={initialText}
                      onChange={(e) =>
                        setInitialText(formatDigitsInput(e.target.value))
                      }
                      className="pl-9 tabular-nums"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium" htmlFor="goal-deadline">
                  Target Tanggal (Opsional)
                </label>
                <Input
                  id="goal-deadline"
                  type="date"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-medium block">Warna</span>
                <div className="flex items-center gap-2">
                  {GOAL_COLORS.map((c) => (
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

              {createError && (
                <p className="text-xs text-destructive">{createError}</p>
              )}

              <Button type="submit" disabled={isPending} className="w-full">
                {isPending ? "Menyimpan..." : "Simpan Target"}
              </Button>
            </form>
          </div>
        </DrawerContent>
      </Drawer>

      {/* Drawer Setor Tabungan */}
      <Drawer
        open={Boolean(contributingGoal)}
        onOpenChange={(open) => {
          if (!open) setContributingGoal(null);
        }}
      >
        <DrawerContent>
          <div className="mx-auto w-full max-w-md pb-6">
            <DrawerHeader>
              <DrawerTitle>
                Setor ke {contributingGoal?.name ?? ""}
              </DrawerTitle>
              <DrawerDescription>
                Tambahkan nominal tabungan yang baru kamu sisihkan.
              </DrawerDescription>
            </DrawerHeader>

            <form onSubmit={handleContribute} className="px-4 space-y-4">
              <div className="space-y-2">
                <label
                  className="text-xs font-medium"
                  htmlFor="deposit-preset"
                >
                  Nominal Setoran (Rp)
                </label>
                <select
                  id="deposit-preset"
                  value={depositPreset}
                  onChange={(e) => {
                    setDepositPreset(e.target.value);
                    if (e.target.value !== "manual") {
                      setDepositManualText("");
                    }
                    if (depositError) setDepositError(null);
                  }}
                  disabled={isPending}
                  className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-ring/50"
                >
                  <option value="">Pilih nominal...</option>
                  {NOMINAL_PRESETS.map((val) => (
                    <option key={val} value={String(val)}>
                      {formatRupiah(val)}
                    </option>
                  ))}
                  <option value="manual">✎ Isi manual...</option>
                </select>

                {depositPreset === "manual" && (
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-medium text-muted-foreground">
                      Rp
                    </span>
                    <Input
                      inputMode="numeric"
                      placeholder="500.000"
                      value={depositManualText}
                      onChange={(e) => {
                        setDepositManualText(formatDigitsInput(e.target.value));
                        if (depositError) setDepositError(null);
                      }}
                      className="pl-9 tabular-nums"
                      autoFocus
                    />
                  </div>
                )}
              </div>

              {depositError && (
                <p className="text-xs text-destructive">{depositError}</p>
              )}

              <Button type="submit" disabled={isPending} className="w-full">
                {isPending ? "Menyimpan..." : "Tambah ke Tabungan"}
              </Button>
            </form>
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
