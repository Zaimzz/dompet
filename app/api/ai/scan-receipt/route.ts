import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { toLocalIsoDate } from "@/lib/format";

const requestSchema = z.object({
  imageBase64: z.string().min(50),
  mimeType: z
    .string()
    .regex(/^image\/(jpeg|jpg|png|webp|heic|heif)$/i)
    .default("image/jpeg"),
  walletNames: z.array(z.string()).default([]),
  categoryNames: z.array(z.string()).default([]),
});

const geminiOutputSchema = z.object({
  type: z.enum(["expense", "income"]).default("expense"),
  amount: z.number().int().positive().nullable(),
  walletName: z.string().nullable().optional(),
  categoryName: z.string().nullable().optional(),
  note: z.string().default(""),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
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
    return NextResponse.json({ error: "Payload tidak valid" }, { status: 400 });
  }

  const parsedReq = requestSchema.safeParse(body);
  if (!parsedReq.success) {
    return NextResponse.json(
      { error: "Format gambar tidak didukung. Gunakan JPG, PNG, atau WebP." },
      { status: 400 }
    );
  }

  const { imageBase64, mimeType, walletNames, categoryNames } = parsedReq.data;
  const todayIso = toLocalIsoDate(new Date());

  const prompt = `Kamu adalah asisten pembaca struk belanja & bukti transfer Indonesia.
Ekstrak informasi transaksi dari gambar ini ke dalam JSON valid dengan struktur persis:
{
  "type": "expense" atau "income",
  "amount": angka bulat Rupiah tanpa titik/koma (contoh: 45000) atau null jika tidak terbaca,
  "walletName": pilih satu yang paling cocok dari [${walletNames.join(", ")}] atau "Cash" jika struk kertas tunai, atau null,
  "categoryName": pilih satu yang paling cocok dari [${categoryNames.join(", ")}] atau null,
  "note": nama toko/merchant dan ringkasan singkat (maksimal 50 karakter, misal "Indomaret - Kopi & Roti"),
  "date": tanggal transaksi format "YYYY-MM-DD" atau "${todayIso}" jika tidak terbaca
}
Hanya kembalikan JSON murni tanpa teks tambahan.`;

  try {
    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                {
                  inline_data: {
                    mime_type: mimeType,
                    data: imageBase64,
                  },
                },
              ],
            },
          ],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.1,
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

    const parsedAi = geminiOutputSchema.safeParse(JSON.parse(rawText));
    if (!parsedAi.success) {
      return NextResponse.json(
        { error: "Struk kurang jelas, coba foto ulang dengan pencahayaan lebih terang." },
        { status: 422 }
      );
    }

    const result = parsedAi.data;
    const txDate = result.date ?? todayIso;

    // Pengecekan anti-duplikat: cek apakah transaksi dengan nominal sama sudah tercatat di tanggal yang sama
    let possibleDuplicate: {
      id: string;
      note: string;
      transactionDate: string;
    } | null = null;

    if (result.amount) {
      const { data: existing } = await supabase
        .from("transactions")
        .select("id, note, transaction_date")
        .eq("user_id", user.id)
        .eq("amount", result.amount)
        .eq("transaction_date", txDate)
        .limit(1);

      if (existing && existing.length > 0) {
        possibleDuplicate = {
          id: existing[0].id,
          note: existing[0].note || "Transaksi",
          transactionDate: existing[0].transaction_date,
        };
      }
    }

    return NextResponse.json({
      ok: true,
      data: {
        ...result,
        date: txDate,
      },
      possibleDuplicate,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Gagal membaca struk: ${err.message}`
            : "Gagal membaca struk.",
      },
      { status: 500 }
    );
  }
}
