"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const upsertBudgetSchema = z.object({
  categoryId: z.string().uuid("Pilih kategori terlebih dahulu"),
  month: z.string().regex(/^\d{4}-\d{2}$/, "Format bulan tidak valid"),
  amountLimit: z.number().int().positive("Nominal budget harus lebih dari 0"),
});

export type UpsertBudgetInput = z.infer<typeof upsertBudgetSchema>;

export async function upsertBudget(input: UpsertBudgetInput) {
  const parsed = upsertBudgetSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data budget tidak valid" };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Sesi habis, silakan login kembali." };

  const { error } = await supabase.from("budgets").upsert(
    {
      user_id: user.id,
      category_id: parsed.data.categoryId,
      month: parsed.data.month,
      amount_limit: parsed.data.amountLimit,
    },
    { onConflict: "user_id,category_id,month" }
  );

  if (error) return { error: error.message };

  revalidatePath("/budget");
  revalidatePath("/");
  return { success: true };
}

export async function deleteBudget(id: string) {
  if (!id) return { error: "ID budget tidak valid" };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Sesi habis, silakan login kembali." };

  const { error } = await supabase
    .from("budgets")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return { error: error.message };

  revalidatePath("/budget");
  revalidatePath("/");
  return { success: true };
}
