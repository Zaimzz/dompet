import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { toLocalIsoDate } from "@/lib/format";

const requestSchema = z.object({
  question: z.string().max(400).optional(),
  incomeMode: z.enum(["scholarship", "regular"]).default("scholarship"),
});

const advisorOutputSchema = z.object({
  summary: z.string(),
  highlights: z.array(z.string()).max(4).default([]),
  recommendations: z.array(z.string()).max(4).default([]),
});

export async function POST(request: NextRequest) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "GEMINI_API_KEY belum dipasang di .env.local / Vercel Environment Variables.",
      },
      { status: 503 }
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const parsedReq = requestSchema.safeParse(body);
  const question = parsedReq.success ? (parsedReq.data.question?.trim() ?? "") : "";
  const incomeMode = parsedReq.success ? parsedReq.data.incomeMode : "scholarship";

  const now = new Date();
  const todayIso = toLocalIsoDate(now);
  const currentMonth = todayIso.slice(0, 7);

  const [
    { data: wallets },
    { data: categories },
    { data: allTx },
    { data: budgets },
    { data: subs },
    { data: goals },
  ] = await Promise.all([
    supabase
      .from("wallets")
      .select("id, name, initial_balance")
      .eq("is_archived", false),
    supabase.from("categories").select("id, name, type"),
    supabase
      .from("transactions")
      .select("type, amount, wallet_id, to_wallet_id, category_id, note, transaction_date")
      .order("transaction_date", { ascending: false })
      .limit(300),
    supabase.from("budgets").select("category_id, amount_limit").eq("month", currentMonth),
    supabase
      .from("subscriptions")
      .select("name, amount, billing_cycle, due_day")
      .eq("is_active", true),
    supabase
      .from("savings_goals")
      .select("name, target_amount, current_amount, deadline"),
  ]);

  const walletBalances = new Map<string, number>();
  for (const w of wallets ?? []) {
    walletBalances.set(w.id, Number(w.initial_balance) || 0);
  }

  const categoryMap = new Map((categories ?? []).map((c) => [c.id, c.name]));

  let monthlyIncome = 0;
  let monthlyExpense = 0;
  const expenseByCategory = new Map<string, number>();

  for (const tx of allTx ?? []) {
    const amt = Number(tx.amount) || 0;
    if (tx.type === "income") {
      if (walletBalances.has(tx.wallet_id)) {
        walletBalances.set(tx.wallet_id, (walletBalances.get(tx.wallet_id) ?? 0) + amt);
      }
      if (tx.transaction_date.startsWith(currentMonth)) {
        monthlyIncome += amt;
      }
    } else if (tx.type === "expense") {
      if (walletBalances.has(tx.wallet_id)) {
        walletBalances.set(tx.wallet_id, (walletBalances.get(tx.wallet_id) ?? 0) - amt);
      }
      if (tx.transaction_date.startsWith(currentMonth)) {
        monthlyExpense += amt;
        const catName = tx.category_id
          ? (categoryMap.get(tx.category_id) ?? "Lainnya")
          : "Lainnya";
        expenseByCategory.set(catName, (expenseByCategory.get(catName) ?? 0) + amt);
      }
    } else if (tx.type === "transfer") {
      if (walletBalances.has(tx.wallet_id)) {
        walletBalances.set(tx.wallet_id, (walletBalances.get(tx.wallet_id) ?? 0) - amt);
      }
      if (tx.to_wallet_id && walletBalances.has(tx.to_wallet_id)) {
        walletBalances.set(
          tx.to_wallet_id,
          (walletBalances.get(tx.to_wallet_id) ?? 0) + amt
        );
      }
    }
  }

  const totalBalance = Array.from(walletBalances.values()).reduce((a, b) => a + b, 0);

  const financialContext = {
    tanggalHariIni: todayIso,
    statusPendapatan:
      incomeMode === "scholarship"
        ? "Mahasiswa / mengandalkan beasiswa per semester (belum berpenghasilan tetap)"
        : "Sudah berpenghasilan rutin bulanan",
    totalSaldoRp: totalBalance,
    pemasukanBulanIniRp: monthlyIncome,
    pengeluaranBulanIniRp: monthlyExpense,
    topPengeluaranBulanIni: Array.from(expenseByCategory.entries())
      .map(([kategori, totalRp]) => ({ kategori, totalRp }))
      .sort((a, b) => b.totalRp - a.totalRp),
    budgetBulanIni: (budgets ?? []).map((b) => ({
      kategori: categoryMap.get(b.category_id) ?? "Kategori",
      batasRp: Number(b.amount_limit) || 0,
      terpakaiRp: expenseByCategory.get(categoryMap.get(b.category_id) ?? "") ?? 0,
    })),
    langgananAktif: (subs ?? []).map((s) => ({
      nama: s.name,
      nominalRp: Number(s.amount) || 0,
      siklus: s.billing_cycle,
      jatuhTempoTgl: s.due_day,
    })),
    targetTabungan: (goals ?? []).map((g) => ({
      nama: g.name,
      terkumpulRp: Number(g.current_amount) || 0,
      targetRp: Number(g.target_amount) || 0,
      deadline: g.deadline,
    })),
  };

  const userTask = question
    ? `Pertanyaan spesifik pengguna: "${question}"\nJawab pertanyaan tersebut secara langsung dan konkret berdasarkan data keuangan di atas.`
    : "Berikan evaluasi keuangan bulan ini secara jujur, ramah, dan sangat spesifik berdasarkan angka di atas.";

  const prompt = `Kamu adalah AI Financial Advisor pribadi untuk aplikasi "Dompet" berbahasa Indonesia yang santai, suportif, dan berbasis angka nyata (bukan saran klise).

Data keuangan pengguna saat ini (JSON):
${JSON.stringify(financialContext)}

${userTask}

Kembalikan JSON valid dengan format persis:
{
  "summary": "Ringkasan/jawaban utama 2-3 kalimat yang langsung menyebut angka Rupiah spesifik dari data pengguna.",
  "highlights": ["3 poin temuan menarik/penting dari data pengguna (singkat, 1 kalimat per poin)"],
  "recommendations": ["3 langkah aksi konkret dan realistis dengan nominal Rupiah yang disarankan"]
}
Hanya kembalikan JSON murni tanpa teks lain.`;

  try {
    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.4,
          },
        }),
      }
    );

    if (!geminiRes.ok) {
      const errText = await geminiRes.text();
      return NextResponse.json(
        { error: `Gemini API error (${geminiRes.status}): ${errText.slice(0, 140)}` },
        { status: 502 }
      );
    }

    const geminiJson = await geminiRes.json();
    const rawText: string =
      geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";

    const parsedAi = advisorOutputSchema.safeParse(JSON.parse(rawText));
    if (!parsedAi.success) {
      return NextResponse.json(
        { error: "Respon AI tidak sesuai format, coba klik ulang." },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      advice: parsedAi.data,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Gagal menghubungi AI Advisor: ${err.message}`
            : "Gagal menghubungi AI Advisor.",
      },
      { status: 500 }
    );
  }
}
