"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  Camera,
  CornerDownLeft,
  Loader2,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import {
  parseQuickInput,
  type ParserCategory,
  type ParserWallet,
} from "@/lib/quick-parser";
import { formatDigitsInput, formatRupiah, NOMINAL_PRESETS } from "@/lib/format";
import {
  createTransaction,
  createTransfer,
} from "@/app/actions/transactions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";

interface QuickInputBarProps {
  wallets: ParserWallet[];
  categories: ParserCategory[];
}

export function QuickInputBar({ wallets, categories }: QuickInputBarProps) {
  const [txType, setTxType] = useState<"expense" | "income" | "transfer">(
    "expense"
  );
  const [inputMode, setInputMode] = useState<"form" | "quick">("form");

  // State mode Form (Dropdown nominal + manual)
  const [selectedPreset, setSelectedPreset] = useState<string>("");
  const [manualAmountText, setManualAmountText] = useState("");
  const [formNote, setFormNote] = useState("");

  // State mode Ketik Cepat
  const [text, setText] = useState("");

  // Pilihan dompet & kategori
  const [manualWalletId, setManualWalletId] = useState<string | null>(null);
  const [manualCategoryId, setManualCategoryId] = useState<string | null>(null);

  // State khusus mode Transfer
  const [fromWalletId, setFromWalletId] = useState<string>(
    wallets[0]?.id ?? ""
  );
  const [toWalletId, setToWalletId] = useState<string>(
    wallets[1]?.id ?? wallets[0]?.id ?? ""
  );
  const [transferPreset, setTransferPreset] = useState<string>("");
  const [transferManualText, setTransferManualText] = useState("");
  const [transferNote, setTransferNote] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // State Scan Struk AI + Anti-Duplikat
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scanDate, setScanDate] = useState<string | null>(null);
  const [duplicateWarning, setDuplicateWarning] = useState<{
    note: string;
    transactionDate: string;
    amount: number;
  } | null>(null);

  const parsed = useMemo(() => {
    if (txType === "transfer") {
      return parseQuickInput("", [], []);
    }
    const trimmed = text.trim();
    const inputForParser =
      txType === "income" && trimmed.length > 0 && !trimmed.startsWith("+")
        ? `+${trimmed}`
        : text;
    return parseQuickInput(inputForParser, wallets, categories);
  }, [text, txType, wallets, categories]);

  const transferAmount = useMemo(() => {
    if (transferPreset === "manual") {
      const digits = transferManualText.replace(/\D/g, "");
      if (!digits) return null;
      const num = parseInt(digits, 10);
      return num > 0 ? num : null;
    }
    if (!transferPreset) return null;
    const num = parseInt(transferPreset, 10);
    return num > 0 ? num : null;
  }, [transferPreset, transferManualText]);

  const formAmount = useMemo(() => {
    if (selectedPreset === "manual") {
      const digits = manualAmountText.replace(/\D/g, "");
      if (!digits) return null;
      const num = parseInt(digits, 10);
      return num > 0 ? num : null;
    }
    if (!selectedPreset) return null;
    const num = parseInt(selectedPreset, 10);
    return num > 0 ? num : null;
  }, [selectedPreset, manualAmountText]);

  const effectiveType: "expense" | "income" =
    inputMode === "quick" && txType !== "transfer"
      ? parsed.type
      : txType === "income"
        ? "income"
        : "expense";

  const effectiveWalletId =
    manualWalletId ?? (inputMode === "quick" ? parsed.walletId : null);

  const visibleCategories = useMemo(
    () =>
      txType === "transfer"
        ? []
        : categories.filter((c) => c.type === effectiveType),
    [categories, effectiveType, txType]
  );

  const validManualCategoryId = visibleCategories.some(
    (c) => c.id === manualCategoryId
  )
    ? manualCategoryId
    : null;

  const effectiveCategoryId =
    validManualCategoryId ??
    (inputMode === "quick" ? parsed.categoryId : null) ??
    null;

  const selectedWallet = wallets.find((w) => w.id === effectiveWalletId);
  const selectedCategory = visibleCategories.find(
    (c) => c.id === effectiveCategoryId
  );

  const activeAmount = inputMode === "form" ? formAmount : parsed.amount;
  const canSubmit = !isPending;
  const canSubmitTransfer = Boolean(
    transferAmount &&
      fromWalletId &&
      toWalletId &&
      fromWalletId !== toWalletId &&
      !isPending
  );

  const presets = NOMINAL_PRESETS;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeAmount) {
      setError(
        inputMode === "form"
          ? "Pilih nominal dari dropdown atau isi manual terlebih dahulu."
          : txType === "income"
            ? "Masukkan nominal dulu, misal: gaji 7.5jt bca"
            : "Masukkan nominal dulu, misal: kopi 25rb gopay"
      );
      return;
    }
    if (!effectiveWalletId && !effectiveCategoryId) {
      setError("Pilih dompet dan kategori terlebih dahulu.");
      return;
    }
    if (!effectiveWalletId) {
      setError("Pilih dompet terlebih dahulu.");
      return;
    }
    if (!effectiveCategoryId) {
      setError("Pilih kategori terlebih dahulu.");
      return;
    }

    const finalNote =
      inputMode === "form"
        ? formNote.trim() || (selectedCategory?.name ?? "Transaksi")
        : parsed.note || (selectedCategory?.name ?? "Transaksi");

    setError(null);
    startTransition(async () => {
      const res = await createTransaction({
        type: effectiveType,
        amount: activeAmount,
        walletId: effectiveWalletId,
        categoryId: effectiveCategoryId,
        note: finalNote,
        transactionDate: scanDate ?? undefined,
      });

      if (res?.error) {
        setError(res.error);
        return;
      }

      setText("");
      setSelectedPreset("");
      setManualAmountText("");
      setFormNote("");
      setManualWalletId(null);
      setManualCategoryId(null);
      setScanDate(null);
      setDuplicateWarning(null);
    });
  }

  async function compressImageToBase64(file: File): Promise<{
    base64: string;
    mimeType: string;
  }> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Gagal membaca file gambar"));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("File bukan gambar yang valid"));
        img.onload = () => {
          const maxDim = 1280;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            const ratio = Math.min(maxDim / width, maxDim / height);
            width = Math.round(width * ratio);
            height = Math.round(height * ratio);
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            reject(new Error("Canvas tidak tersedia"));
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL("image/jpeg", 0.8);
          const base64 = dataUrl.split(",")[1] ?? "";
          resolve({ base64, mimeType: "image/jpeg" });
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
  }

  async function handleReceiptFileChange(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setIsScanning(true);
    setError(null);
    setDuplicateWarning(null);

    try {
      const { base64, mimeType } = await compressImageToBase64(file);
      const res = await fetch("/api/ai/scan-receipt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: base64,
          mimeType,
          walletNames: wallets.map((w) => w.name),
          categoryNames: categories.map((c) => c.name),
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error ?? "Gagal membaca struk.");
        return;
      }

      const ai = json.data as {
        type: "expense" | "income";
        amount: number | null;
        walletName?: string | null;
        categoryName?: string | null;
        note: string;
        date?: string;
      };

      setTxType(ai.type);
      setInputMode("form");

      if (ai.amount) {
        setSelectedPreset("manual");
        setManualAmountText(formatDigitsInput(String(ai.amount)));
      }
      if (ai.note) {
        setFormNote(ai.note);
      }
      if (ai.date) {
        setScanDate(ai.date);
      }

      if (ai.walletName) {
        const matchedW = wallets.find(
          (w) => w.name.toLowerCase() === ai.walletName!.toLowerCase()
        );
        if (matchedW) setManualWalletId(matchedW.id);
      }

      if (ai.categoryName) {
        const matchedC = categories.find(
          (c) =>
            c.type === ai.type &&
            c.name.toLowerCase() === ai.categoryName!.toLowerCase()
        );
        if (matchedC) setManualCategoryId(matchedC.id);
      }

      if (json.possibleDuplicate && ai.amount) {
        setDuplicateWarning({
          note: json.possibleDuplicate.note,
          transactionDate: json.possibleDuplicate.transactionDate,
          amount: ai.amount,
        });
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memproses foto struk."
      );
    } finally {
      setIsScanning(false);
    }
  }

  function handleTransferSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!transferAmount) {
      setError("Pilih nominal transfer atau isi manual terlebih dahulu.");
      return;
    }
    if (fromWalletId === toWalletId) {
      setError("Dompet asal dan tujuan harus berbeda.");
      return;
    }

    setError(null);
    startTransition(async () => {
      const res = await createTransfer({
        fromWalletId,
        toWalletId,
        amount: transferAmount,
        note: transferNote,
      });

      if (res?.error) {
        setError(res.error);
        return;
      }

      setTransferPreset("");
      setTransferManualText("");
      setTransferNote("");
    });
  }

  return (
    <Card className="border-border/80 shadow-xs">
      <CardContent className="p-4 space-y-3">
        {/* Baris atas: Toggle Tipe Transaksi + Switch Mode Input */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="inline-flex items-center rounded-lg bg-muted p-1">
            <button
              type="button"
              onClick={() => {
                setTxType("expense");
                setSelectedPreset("");
                setManualCategoryId(null);
                setError(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                txType === "expense"
                  ? "bg-background text-rose-600 dark:text-rose-400 shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <ArrowUpRight className="h-3.5 w-3.5" />
              Pengeluaran
            </button>
            <button
              type="button"
              onClick={() => {
                setTxType("income");
                setSelectedPreset("");
                setManualCategoryId(null);
                setError(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                txType === "income"
                  ? "bg-background text-emerald-600 dark:text-emerald-400 shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <ArrowDownLeft className="h-3.5 w-3.5" />
              Pemasukan
            </button>
            <button
              type="button"
              onClick={() => {
                setTxType("transfer");
                setError(null);
                if (!fromWalletId && wallets[0]) setFromWalletId(wallets[0].id);
                if (!toWalletId && wallets[1]) setToWalletId(wallets[1].id);
              }}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                txType === "transfer"
                  ? "bg-background text-blue-600 dark:text-blue-400 shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              Transfer
            </button>
          </div>

          {txType !== "transfer" && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleReceiptFileChange}
                className="hidden"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isScanning || isPending}
                onClick={() => fileInputRef.current?.click()}
                className="h-7 px-2.5 text-[11px]"
              >
                {isScanning ? (
                  <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                ) : (
                  <Camera className="h-3 w-3 mr-1" />
                )}
                {isScanning ? "Membaca..." : "Scan Struk"}
              </Button>

              <div className="inline-flex items-center rounded-lg border border-border/80 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setInputMode("form");
                    setError(null);
                  }}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors ${
                    inputMode === "form"
                      ? "bg-muted text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <SlidersHorizontal className="h-3 w-3" />
                  Dropdown
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInputMode("quick");
                    setError(null);
                  }}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors ${
                    inputMode === "quick"
                      ? "bg-muted text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <Sparkles className="h-3 w-3" />
                  Ketik Cepat
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Peringatan Anti-Duplikat hasil Scan Struk */}
        {duplicateWarning && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 flex items-start gap-2 text-xs text-amber-700 dark:text-amber-300">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-semibold">
                Potensi transaksi ganda terdeteksi!
              </p>
              <p className="text-[11px] opacity-90">
                Sudah ada transaksi{" "}
                <strong>{formatRupiah(duplicateWarning.amount)}</strong> (
                &ldquo;{duplicateWarning.note}&rdquo;) pada tanggal{" "}
                {duplicateWarning.transactionDate}. Pastikan belum tercatat
                otomatis lewat MacroDroid sebelum klik Simpan.
              </p>
            </div>
          </div>
        )}

        {txType === "transfer" ? (
          <form onSubmit={handleTransferSubmit} className="space-y-3">
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
              <div className="space-y-1">
                <span className="text-[11px] text-muted-foreground">Dari</span>
                <select
                  value={fromWalletId}
                  onChange={(e) => setFromWalletId(e.target.value)}
                  className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
                >
                  {wallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>

              <ArrowRight className="h-4 w-4 text-muted-foreground mt-4" />

              <div className="space-y-1">
                <span className="text-[11px] text-muted-foreground">Ke</span>
                <select
                  value={toWalletId}
                  onChange={(e) => setToWalletId(e.target.value)}
                  className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
                >
                  {wallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <select
                value={transferPreset}
                onChange={(e) => {
                  setTransferPreset(e.target.value);
                  if (e.target.value !== "manual") {
                    setTransferManualText("");
                  }
                  if (error) setError(null);
                }}
                disabled={isPending}
                aria-label="Pilih nominal transfer"
                className="h-10 rounded-md border border-input bg-background px-3 text-sm tabular-nums sm:w-44 shrink-0 focus:outline-none focus:ring-2 focus:ring-ring/50"
              >
                <option value="">Pilih nominal...</option>
                {NOMINAL_PRESETS.map((val) => (
                  <option key={val} value={String(val)}>
                    {formatRupiah(val)}
                  </option>
                ))}
                <option value="manual">✎ Isi manual...</option>
              </select>

              {transferPreset === "manual" && (
                <div className="relative sm:w-40 shrink-0">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-medium text-muted-foreground">
                    Rp
                  </span>
                  <Input
                    value={transferManualText}
                    onChange={(e) => {
                      setTransferManualText(formatDigitsInput(e.target.value));
                      if (error) setError(null);
                    }}
                    inputMode="numeric"
                    placeholder="0"
                    autoFocus
                    disabled={isPending}
                    className="pl-9 h-10 text-sm tabular-nums"
                  />
                </div>
              )}

              <Input
                value={transferNote}
                onChange={(e) => setTransferNote(e.target.value)}
                placeholder="Catatan (opsional, misal: Top up GoPay)"
                className="h-10 text-sm flex-1"
                disabled={isPending}
                autoComplete="off"
              />
              <Button
                type="submit"
                disabled={!canSubmitTransfer}
                className="h-10 px-4 shrink-0"
              >
                {isPending ? "Memindah..." : "Transfer"}
              </Button>
            </div>

            {transferAmount && (
              <p className="text-xs text-muted-foreground tabular-nums">
                Nominal transfer:{" "}
                <span className="font-semibold text-foreground">
                  {formatRupiah(transferAmount)}
                </span>{" "}
                (tidak mengubah total pengeluaran bulanan)
              </p>
            )}
          </form>
        ) : (
          <>
            {inputMode === "form" ? (
              <form onSubmit={handleSubmit} className="space-y-2.5">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  {/* Dropdown Nominal + Opsi Manual */}
                  <select
                    value={selectedPreset}
                    onChange={(e) => {
                      setSelectedPreset(e.target.value);
                      if (e.target.value !== "manual") {
                        setManualAmountText("");
                      }
                      if (error) setError(null);
                    }}
                    disabled={isPending}
                    aria-label="Pilih nominal"
                    className="h-11 rounded-md border border-input bg-background px-3 text-sm tabular-nums sm:w-44 shrink-0 focus:outline-none focus:ring-2 focus:ring-ring/50"
                  >
                    <option value="">Pilih nominal...</option>
                    {presets.map((val) => (
                      <option key={val} value={String(val)}>
                        {formatRupiah(val)}
                      </option>
                    ))}
                    <option value="manual">✎ Isi manual...</option>
                  </select>

                  {/* Input Manual muncul saat pilih "Isi manual..." */}
                  {selectedPreset === "manual" && (
                    <div className="relative sm:w-40 shrink-0">
                      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-medium text-muted-foreground">
                        Rp
                      </span>
                      <Input
                        value={manualAmountText}
                        onChange={(e) => {
                          setManualAmountText(
                            formatDigitsInput(e.target.value)
                          );
                          if (error) setError(null);
                        }}
                        inputMode="numeric"
                        placeholder="0"
                        autoFocus
                        disabled={isPending}
                        className="pl-9 h-11 text-sm tabular-nums"
                      />
                    </div>
                  )}

                  {/* Input Catatan */}
                  <Input
                    value={formNote}
                    onChange={(e) => setFormNote(e.target.value)}
                    placeholder={
                      txType === "income"
                        ? "Catatan (misal: Gaji, Beasiswa, Sedekah)"
                        : "Catatan (misal: Kopi, Bensin, Top up)"
                    }
                    className="h-11 text-sm flex-1"
                    disabled={isPending}
                    autoComplete="off"
                  />

                  <Button
                    type="submit"
                    disabled={!canSubmit}
                    className="h-11 px-4 shrink-0"
                  >
                    {isPending ? (
                      "Menyimpan..."
                    ) : (
                      <>
                        Simpan
                        <CornerDownLeft className="ml-1.5 h-3.5 w-3.5" />
                      </>
                    )}
                  </Button>
                </div>
              </form>
            ) : (
              <>
                <form
                  onSubmit={handleSubmit}
                  className="flex items-center gap-2"
                >
                  <div className="relative flex-1">
                    <Sparkles className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      value={text}
                      onChange={(e) => {
                        setText(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder={
                        txType === "income"
                          ? 'Ketik cepat: "gaji 7.5jt bca" atau "bonus 500rb"'
                          : 'Ketik cepat: "kopi 25rb gopay" atau "bensin 50k"'
                      }
                      className="pl-9 h-11 text-sm"
                      disabled={isPending}
                      autoComplete="off"
                    />
                  </div>
                  <Button
                    type="submit"
                    disabled={!canSubmit}
                    className="h-11 px-4 shrink-0"
                  >
                    {isPending ? (
                      "Menyimpan..."
                    ) : (
                      <>
                        Simpan
                        <CornerDownLeft className="ml-1.5 h-3.5 w-3.5" />
                      </>
                    )}
                  </Button>
                </form>

                {/* Live Preview Chips (Mode Ketik Cepat) */}
                {text.trim().length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-xs pt-0.5">
                    <Badge
                      variant="secondary"
                      className={
                        effectiveType === "income"
                          ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                          : "bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20"
                      }
                    >
                      {effectiveType === "income" ? (
                        <ArrowDownLeft className="mr-1 h-3 w-3" />
                      ) : (
                        <ArrowUpRight className="mr-1 h-3 w-3" />
                      )}
                      {effectiveType === "income" ? "Pemasukan" : "Pengeluaran"}
                    </Badge>

                    <Badge
                      variant="outline"
                      className="tabular-nums font-semibold"
                    >
                      {parsed.amount ? formatRupiah(parsed.amount) : "Nominal ?"}
                    </Badge>

                    {selectedWallet && (
                      <Badge variant="secondary">
                        Dompet: {selectedWallet.name}
                      </Badge>
                    )}

                    {selectedCategory && (
                      <Badge variant="secondary">{selectedCategory.name}</Badge>
                    )}

                    {parsed.note && (
                      <span className="text-muted-foreground truncate max-w-[200px]">
                        Catatan: &ldquo;{parsed.note}&rdquo;
                      </span>
                    )}
                  </div>
                )}
              </>
            )}

            {/* Pilihan cepat Dompet & Kategori */}
            <div className="space-y-3 pt-1 border-t border-border/50">
              {wallets.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-medium text-muted-foreground block">
                    Dompet <span className="text-rose-500">*</span>
                  </span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {wallets.map((w) => {
                      const active = w.id === effectiveWalletId;
                      return (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => {
                            setManualWalletId(w.id);
                            if (error) setError(null);
                          }}
                          className={`text-xs px-3 py-1 rounded-full border transition-colors ${
                            active
                              ? "bg-primary text-primary-foreground border-primary font-medium"
                              : "bg-transparent text-muted-foreground border-border hover:text-foreground hover:border-foreground/30"
                          }`}
                        >
                          {w.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {visibleCategories.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-medium text-muted-foreground block">
                    Kategori <span className="text-rose-500">*</span>
                  </span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {visibleCategories.map((c) => {
                      const active = c.id === effectiveCategoryId;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setManualCategoryId(
                              validManualCategoryId === c.id ? null : c.id
                            );
                            if (error) setError(null);
                          }}
                          className={`text-xs px-3 py-1 rounded-full border transition-colors ${
                            active
                              ? "bg-primary text-primary-foreground border-primary font-medium"
                              : "bg-transparent text-muted-foreground border-border hover:text-foreground hover:border-foreground/30"
                          }`}
                        >
                          {c.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {error && <p className="text-xs text-destructive">{error}</p>}
      </CardContent>
    </Card>
  );
}
