"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const walletSchema = z.object({
  name: z.string().trim().min(1, "Nama dompet wajib diisi").max(40),
  type: z.enum(["cash", "bank", "ewallet", "savings"]),
  initialBalance: z.number().int().default(0),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#3B82F6"),
});

export type WalletFormInput = z.infer<typeof walletSchema>;

export async function createWallet(input: WalletFormInput) {
  const parsed = walletSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data dompet tidak valid" };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Sesi habis, silakan login kembali." };

  const { error } = await supabase.from("wallets").insert({
    user_id: user.id,
    name: parsed.data.name,
    type: parsed.data.type,
    initial_balance: parsed.data.initialBalance,
    color: parsed.data.color,
  });

  if (error) {
    if (error.code === "23505") {
      return { error: "Nama dompet sudah ada, gunakan nama lain." };
    }
    return { error: error.message };
  }

  revalidatePath("/");
  return { success: true };
}

export async function updateWallet(id: string, input: WalletFormInput) {
  if (!id) return { error: "ID dompet tidak valid" };

  const parsed = walletSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data dompet tidak valid" };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Sesi habis, silakan login kembali." };

  const { error } = await supabase
    .from("wallets")
    .update({
      name: parsed.data.name,
      type: parsed.data.type,
      initial_balance: parsed.data.initialBalance,
      color: parsed.data.color,
    })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    if (error.code === "23505") {
      return { error: "Nama dompet sudah ada, gunakan nama lain." };
    }
    return { error: error.message };
  }

  revalidatePath("/");
  return { success: true };
}

export async function archiveWallet(id: string) {
  if (!id) return { error: "ID dompet tidak valid" };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Sesi habis, silakan login kembali." };

  const { error } = await supabase
    .from("wallets")
    .update({ is_archived: true })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return { error: error.message };

  revalidatePath("/");
  return { success: true };
}
