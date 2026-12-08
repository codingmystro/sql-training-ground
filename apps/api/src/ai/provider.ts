import type { AppConfig } from "../config.js";

export interface AIGenerateParams {
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
}

export interface AIProvider {
  readonly name: string;
  readonly model: string;
  isConfigured(): boolean;
  generateText(params: AIGenerateParams): Promise<string>;
  generateJson<T = unknown>(params: AIGenerateParams): Promise<T>;
}

/** Strips optional ```json ... ``` markdown fences and parses JSON safely. */
export function extractJsonObject<T = unknown>(raw: string): T {
  const trimmed = raw.trim();
  const fenceMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  const candidate = fenceMatch?.[1]?.trim() ?? trimmed;

  try {
    return JSON.parse(candidate) as T;
  } catch {
    // Attempt extracting outermost { ... }
    const start = candidate.indexOf("{");
    const end = candidate.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1)) as T;
    }
    throw new Error("AI response did not contain valid JSON.");
  }
}

async function fetchWithRetry(
  url: string,
  init: RequestInit,
  maxRetries = 2
): Promise<Response> {
  let attempt = 0;
  let lastError: Error | undefined;

  while (attempt <= maxRetries) {
    try {
      const res = await fetch(url, init);
      if (res.status === 429 || res.status === 503) {
        if (attempt === maxRetries) return res;
        const delayMs = 1200 * Math.pow(2, attempt);
        await new Promise((r) => setTimeout(r, delayMs));
        attempt++;
        continue;
      }
      return res;
    } catch (err) {
      lastError = err as Error;
      if (attempt === maxRetries) throw lastError;
      await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
      attempt++;
    }
  }
  throw lastError ?? new Error("Network request failed");
}

/**
 * Default AI Provider: Google Gemini API (Free Tier friendly, supports responseMimeType JSON).
 */
export class GeminiProvider implements AIProvider {
  readonly name = "gemini";
  readonly model: string;
  private readonly apiKey: string;
  private readonly baseUrl: string;

  constructor(opts: { apiKey: string; model: string; baseUrl?: string }) {
    this.apiKey = opts.apiKey;
    this.model = opts.model;
    this.baseUrl = opts.baseUrl || "https://generativelanguage.googleapis.com/v1beta";
  }

  isConfigured(): boolean {
    return this.apiKey.length > 0;
  }

  async generateText(params: AIGenerateParams): Promise<string> {
    return this.callGemini(params, false);
  }

  async generateJson<T = unknown>(params: AIGenerateParams): Promise<T> {
    const raw = await this.callGemini(params, true);
    return extractJsonObject<T>(raw);
  }

  private async callGemini(params: AIGenerateParams, jsonMode: boolean): Promise<string> {
    if (!this.isConfigured()) {
      throw new Error("GEMINI_API_KEY is not configured in .env.");
    }

    const url = `${this.baseUrl}/models/${encodeURIComponent(this.model)}:generateContent?key=${encodeURIComponent(this.apiKey)}`;
    const body = {
      systemInstruction: {
        parts: [{ text: params.systemPrompt }],
      },
      contents: [
        {
          role: "user",
          parts: [{ text: params.userPrompt }],
        },
      ],
      generationConfig: {
        temperature: params.temperature ?? (jsonMode ? 0.35 : 0.45),
        ...(jsonMode ? { responseMimeType: "application/json" } : {}),
      },
    };

    const res = await fetchWithRetry(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Gemini API error (${res.status}): ${errText.slice(0, 300)}`);
    }

    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    if (!text.trim()) {
      throw new Error("Gemini API returned an empty response.");
    }
    return text;
  }
}

/**
 * Local Offline AI Provider: Ollama (http://127.0.0.1:11434)
 */
export class OllamaProvider implements AIProvider {
  readonly name = "ollama";
  readonly model: string;
  private readonly baseUrl: string;

  constructor(opts: { model: string; baseUrl?: string }) {
    this.model = opts.model;
    this.baseUrl = (opts.baseUrl || "http://127.0.0.1:11434").replace(/\/$/, "");
  }

  isConfigured(): boolean {
    return true;
  }

  async generateText(params: AIGenerateParams): Promise<string> {
    return this.callOllama(params, false);
  }

  async generateJson<T = unknown>(params: AIGenerateParams): Promise<T> {
    const raw = await this.callOllama(params, true);
    return extractJsonObject<T>(raw);
  }

  private async callOllama(params: AIGenerateParams, jsonMode: boolean): Promise<string> {
    const res = await fetchWithRetry(`${this.baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: this.model,
        stream: false,
        ...(jsonMode ? { format: "json" } : {}),
        options: { temperature: params.temperature ?? 0.35 },
        messages: [
          { role: "system", content: params.systemPrompt },
          { role: "user", content: params.userPrompt },
        ],
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Ollama error (${res.status}): ${errText.slice(0, 250)}`);
    }
    const data = (await res.json()) as { message?: { content?: string } };
    const text = data.message?.content ?? "";
    if (!text.trim()) throw new Error("Ollama returned an empty response.");
    return text;
  }
}

/**
 * OpenAI-Compatible Provider (OpenAI, Groq, DeepSeek, LM Studio)
 */
export class OpenAICompatibleProvider implements AIProvider {
  readonly name = "openai";
  readonly model: string;
  private readonly apiKey: string;
  private readonly baseUrl: string;

  constructor(opts: { apiKey: string; model: string; baseUrl?: string }) {
    this.apiKey = opts.apiKey;
    this.model = opts.model;
    this.baseUrl = (opts.baseUrl || "https://api.openai.com/v1").replace(/\/$/, "");
  }

  isConfigured(): boolean {
    return this.apiKey.length > 0;
  }

  async generateText(params: AIGenerateParams): Promise<string> {
    return this.callOpenAI(params, false);
  }

  async generateJson<T = unknown>(params: AIGenerateParams): Promise<T> {
    const raw = await this.callOpenAI(params, true);
    return extractJsonObject<T>(raw);
  }

  private async callOpenAI(params: AIGenerateParams, jsonMode: boolean): Promise<string> {
    if (!this.isConfigured()) {
      throw new Error("AI_API_KEY is not configured for OpenAI-compatible provider.");
    }
    const res = await fetchWithRetry(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        temperature: params.temperature ?? 0.35,
        ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
        messages: [
          { role: "system", content: params.systemPrompt },
          { role: "user", content: params.userPrompt },
        ],
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`OpenAI-compatible API error (${res.status}): ${errText.slice(0, 250)}`);
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content ?? "";
    if (!text.trim()) throw new Error("Provider returned an empty response.");
    return text;
  }
}

export function createAIProvider(config: AppConfig): AIProvider {
  if (config.ai.provider === "ollama") {
    return new OllamaProvider({
      model: config.ai.model,
      baseUrl: config.ai.baseUrl,
    });
  }
  if (config.ai.provider === "openai") {
    return new OpenAICompatibleProvider({
      apiKey: config.ai.apiKey,
      model: config.ai.model,
      baseUrl: config.ai.baseUrl,
    });
  }
  return new GeminiProvider({
    apiKey: config.ai.apiKey,
    model: config.ai.model,
    baseUrl: config.ai.baseUrl,
  });
}
