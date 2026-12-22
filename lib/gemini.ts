const GEMINI_MODELS = [
  "gemini-flash-latest",
  "gemini-flash-lite-latest",
  "gemini-3.1-flash-lite",
];

export async function callGeminiJson(params: {
  apiKey: string;
  parts: Array<
    | { text: string }
    | { inline_data: { mime_type: string; data: string } }
  >;
  temperature?: number;
}): Promise<{ text: string; model: string }> {
  const { apiKey, parts, temperature = 0.2 } = params;

  let lastStatus = 500;
  let lastError = "Gemini API sedang sibuk, coba lagi beberapa detik.";

  for (const model of GEMINI_MODELS) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature,
          },
        }),
      }
    );

    if (res.ok) {
      const json = await res.json();
      const text: string =
        json?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
      if (text) {
        return { text, model };
      }
    }

    lastStatus = res.status;
    const errText = await res.text();
    lastError = `Gemini API error (${res.status}): ${errText.slice(0, 140)}`;

    // Hanya fallback otomatis jika error 503 (high demand), 429 (rate limit), atau 404
    if (res.status !== 503 && res.status !== 429 && res.status !== 404) {
      break;
    }
  }

  throw new Error(
    lastStatus === 503
      ? "Server Gemini sedang sangat padat. Tunggu beberapa detik lalu coba klik lagi."
      : lastError
  );
}
