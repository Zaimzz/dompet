"use client";

import { useState } from "react";
import {
  Bot,
  Briefcase,
  CheckCircle2,
  GraduationCap,
  Lightbulb,
  Loader2,
  Send,
  Sparkles,
} from "lucide-react";
import type { IncomeMode } from "@/lib/forecast-engine";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";

interface AdviceResult {
  summary: string;
  highlights: string[];
  recommendations: string[];
}

const QUICK_PROMPTS = [
  "Evaluasi keuanganku bulan ini",
  "Pengeluaranku paling boros di mana?",
  "Gimana cara paling realistis capai target tabunganku?",
  "Apakah aman belanja Rp 300.000 minggu ini?",
];

export function AiAdvisorTab() {
  const [incomeMode, setIncomeMode] = useState<IncomeMode>("scholarship");
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [advice, setAdvice] = useState<AdviceResult | null>(null);

  async function askAdvisor(customQuestion?: string) {
    const q = (customQuestion ?? question).trim();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/ai/advisor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: q || undefined,
          incomeMode,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error ?? "Gagal mendapatkan analisis AI.");
        return;
      }

      setAdvice(json.advice as AdviceResult);
      if (customQuestion) setQuestion(customQuestion);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menghubungi server AI."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Pengaturan Mode & Kotak Tanya */}
      <Card className="border-border/80">
        <CardContent className="p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <Bot className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold">
                  AI Financial Advisor
                </h2>
                <p className="text-xs text-muted-foreground">
                  Analisis personal berbasis data saldo, budget & targetmu
                  (Gemini AI).
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:inline-flex items-center rounded-lg bg-muted p-1 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setIncomeMode("scholarship")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  incomeMode === "scholarship"
                    ? "bg-background text-primary shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <GraduationCap className="h-3.5 w-3.5" />
                Beasiswa
              </button>
              <button
                type="button"
                onClick={() => setIncomeMode("regular")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  incomeMode === "regular"
                    ? "bg-background text-primary shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Briefcase className="h-3.5 w-3.5" />
                Berpenghasilan
              </button>
            </div>
          </div>

          {/* Quick Prompt Chips */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {QUICK_PROMPTS.map((p) => (
              <button
                key={p}
                type="button"
                disabled={loading}
                onClick={() => askAdvisor(p)}
                className="text-[11px] px-2.5 py-1 rounded-full border border-border text-muted-foreground hover:text-foreground hover:border-primary/50 transition-colors"
              >
                {p}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              askAdvisor();
            }}
            className="flex items-center gap-2"
          >
            <Input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Tanya apa saja tentang keuanganmu, atau biarkan kosong untuk review bulanan..."
              className="h-10 text-xs flex-1"
              disabled={loading}
            />
            <Button
              type="submit"
              disabled={loading}
              className="h-10 px-4 shrink-0 text-xs"
            >
              {loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
              ) : (
                <Send className="h-3.5 w-3.5 mr-1.5" />
              )}
              {loading ? "Menganalisis..." : "Tanya AI"}
            </Button>
          </form>

          {error && (
            <div className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2.5 text-xs text-destructive">
              {error}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Hasil Analisis AI */}
      {advice ? (
        <div className="space-y-4">
          <Card className="border-primary/30 bg-primary/5">
            <CardContent className="p-5 space-y-2">
              <div className="flex items-center gap-1.5 text-primary">
                <Sparkles className="h-4 w-4" />
                <span className="text-xs font-semibold">Ringkasan AI</span>
              </div>
              <p className="text-sm leading-relaxed text-foreground">
                {advice.summary}
              </p>
            </CardContent>
          </Card>

          {advice.highlights.length > 0 && (
            <Card className="border-border/80">
              <CardContent className="p-5 space-y-3">
                <div className="flex items-center gap-1.5 text-foreground">
                  <Lightbulb className="h-4 w-4 text-amber-500" />
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Temuan Penting
                  </h3>
                </div>
                <ul className="space-y-2 text-xs text-foreground/90">
                  {advice.highlights.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-500 shrink-0 mt-1.5" />
                      <span className="leading-relaxed">{item}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          {advice.recommendations.length > 0 && (
            <Card className="border-border/80">
              <CardContent className="p-5 space-y-3">
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Rekomendasi Aksi
                  </h3>
                </div>
                <div className="space-y-2.5">
                  {advice.recommendations.map((rec, idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-2.5 text-xs"
                    >
                      <span className="h-5 w-5 rounded-full bg-primary/10 text-primary font-semibold flex items-center justify-center shrink-0 text-[10px] mt-0.5">
                        {idx + 1}
                      </span>
                      <p className="leading-relaxed text-foreground/90">
                        {rec}
                      </p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      ) : (
        !loading && (
          <Card className="border-dashed">
            <CardContent className="py-10 text-center space-y-2">
              <Bot className="h-7 w-7 mx-auto text-muted-foreground/60" />
              <p className="text-sm font-medium">
                Siap menganalisis keuanganmu
              </p>
              <p className="text-xs text-muted-foreground max-w-xs mx-auto">
                Klik salah satu pertanyaan cepat di atas atau tekan{" "}
                <strong>Tanya AI</strong> untuk mendapatkan evaluasi bulan ini.
              </p>
            </CardContent>
          </Card>
        )
      )}
    </div>
  );
}
