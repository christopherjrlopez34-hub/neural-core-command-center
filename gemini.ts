import { GoogleGenAI } from "@google/genai";

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  // Defer validation until the first model call so health checks can still start.
}

const client = apiKey ? new GoogleGenAI({ apiKey }) : null;

export function getGeminiModel() {
  return process.env.GEMINI_MODEL || "gemini-2.5-flash";
}

export async function generateGeminiText(prompt: string): Promise<string> {
  if (!client) throw new Error("GEMINI_API_KEY is not configured");
  const model = getGeminiModel();
  let lastError: unknown;

  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const response = await client.models.generateContent({
        model,
        contents: prompt,
        config: { temperature: 0.2 }
      });
      const text = response.text?.trim();
      if (!text) throw new Error("Gemini returned an empty response");
      return text;
    } catch (error: any) {
      lastError = error;
      const status = Number(error?.status || error?.code || 0);
      const retryable = status === 429 || status === 503 || status === 500 ||
        /429|503|overloaded|temporarily unavailable|rate.?limit/i.test(String(error?.message || ""));
      if (!retryable || attempt === 3) break;
      await new Promise(resolve => setTimeout(resolve, 700 * (2 ** attempt)));
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Gemini request failed");
}

export async function generateGeminiJson<T = Record<string, unknown>>(prompt: string): Promise<T> {
  if (!client) throw new Error("GEMINI_API_KEY is not configured");
  const model = getGeminiModel();
  let lastError: unknown;

  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const response = await client.models.generateContent({
        model,
        contents: prompt,
        config: {
          temperature: 0.1,
          responseMimeType: "application/json"
        }
      });
      const raw = response.text?.trim();
      if (!raw) throw new Error("Gemini returned an empty JSON response");
      return JSON.parse(raw.replace(/^\`\`\`(?:json)?\s*/i, "").replace(/\s*\`\`\`$/, "")) as T;
    } catch (error: any) {
      lastError = error;
      const status = Number(error?.status || error?.code || 0);
      const retryable = status === 429 || status === 503 || status === 500 ||
        /429|503|overloaded|temporarily unavailable|rate.?limit/i.test(String(error?.message || ""));
      if (!retryable || attempt === 3) break;
      await new Promise(resolve => setTimeout(resolve, 700 * (2 ** attempt)));
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Gemini JSON request failed");
}
