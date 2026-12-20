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
  categoryId: z.string().uuid().nullable(),
  note: z.string().max(200).default(""),
  transactionDate: z.string().optional(),
});

export type CreateTransactionInput = z.infer<typeof createTransactionSchema>;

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

  revalidatePath("/");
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

  revalidatePath("/");
  return { success: true };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
