"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { toLocalIsoDate } from "@/lib/format";

const createTransactionSchema = z.object({
  type: z.enum(["expense", "income"]),
  amount: z.number().int().positive("Nominal harus lebih dari 0"),
  walletId: z.string().uuid("Pilih dompet terlebih dahulu"),
  categoryId: z.string().uuid("Pilih kategori terlebih dahulu"),
  note: z.string().max(200).default(""),
  transactionDate: z.string().optional(),
});

export type CreateTransactionInput = z.infer<typeof createTransactionSchema>;

function revalidateAll() {
  revalidatePath("/");
  revalidatePath("/transactions");
  revalidatePath("/budget");
  revalidatePath("/analytics");
}

export async function createTransaction(input: CreateTransactionInput) {
  const parsed = createTransactionSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data tidak valid" };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Sesi habis, silakan login kembali." };
  }

  const { error } = await supabase.from("transactions").insert({
    user_id: user.id,
    type: parsed.data.type,
    amount: parsed.data.amount,
    wallet_id: parsed.data.walletId,
    category_id: parsed.data.categoryId,
    note: parsed.data.note.trim(),
    transaction_date: parsed.data.transactionDate ?? toLocalIsoDate(),
  });

  if (error) {
    return { error: error.message };
  }

  revalidateAll();
  return { success: true };
}

const updateTransactionSchema = z.object({
  type: z.enum(["expense", "income"]),
  amount: z.number().int().positive("Nominal harus lebih dari 0"),
  walletId: z.string().uuid("Pilih dompet terlebih dahulu"),
  categoryId: z.string().uuid("Pilih kategori terlebih dahulu"),
  note: z.string().max(200).default(""),
  transactionDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal tidak valid"),
});

export type UpdateTransactionInput = z.infer<typeof updateTransactionSchema>;

export async function updateTransaction(
  id: string,
  input: UpdateTransactionInput
) {
  if (!id) return { error: "ID transaksi tidak valid" };

  const parsed = updateTransactionSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data tidak valid" };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Sesi habis, silakan login kembali." };

  const { error } = await supabase
    .from("transactions")
    .update({
      type: parsed.data.type,
      amount: parsed.data.amount,
      wallet_id: parsed.data.walletId,
      category_id: parsed.data.categoryId,
      note: parsed.data.note.trim(),
      transaction_date: parsed.data.transactionDate,
    })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return { error: error.message };

  revalidateAll();
  return { success: true };
}

const createTransferSchema = z
  .object({
    fromWalletId: z.string().uuid("Pilih dompet asal"),
    toWalletId: z.string().uuid("Pilih dompet tujuan"),
    amount: z.number().int().positive("Nominal transfer harus lebih dari 0"),
    note: z.string().max(200).default(""),
    transactionDate: z.string().optional(),
  })
  .refine((data) => data.fromWalletId !== data.toWalletId, {
    message: "Dompet asal dan tujuan tidak boleh sama",
  });

export type CreateTransferInput = z.infer<typeof createTransferSchema>;

export async function createTransfer(input: CreateTransferInput) {
  const parsed = createTransferSchema.safeParse(input);
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Data transfer tidak valid",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Sesi habis, silakan login kembali." };
  }

  const { error } = await supabase.from("transactions").insert({
    user_id: user.id,
    type: "transfer",
    amount: parsed.data.amount,
    wallet_id: parsed.data.fromWalletId,
    to_wallet_id: parsed.data.toWalletId,
    category_id: null,
    note: parsed.data.note.trim() || "Transfer antar dompet",
    transaction_date: parsed.data.transactionDate ?? toLocalIsoDate(),
  });

  if (error) {
    return { error: error.message };
  }

  revalidateAll();
  return { success: true };
}

export async function deleteTransaction(id: string) {
  if (!id) return { error: "ID transaksi tidak valid" };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Sesi habis, silakan login kembali." };
  }

  const { error } = await supabase
    .from("transactions")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    return { error: error.message };
  }

  revalidateAll();
  return { success: true };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
