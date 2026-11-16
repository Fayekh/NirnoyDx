import {
  GoogleGenAI,
  ThinkingLevel,
  type GenerateContentConfig,
  type GenerateContentParameters,
  type GenerateContentResponse,
} from '@google/genai';

export type AdaptiveThinkingLevel = 'low' | 'medium' | 'high';

/**
 * Default 5-tier Free-Tier Gemini model cascade order:
 * 1. process.env.GEMINI_PRIMARY_MODEL || "gemini-4-hydrogen"
 * 2. process.env.GEMINI_FALLBACK_MODEL || "gemini-3.8-flash"
 * 3. "gemini-3.6-flash"
 * 4. "gemini-3.5-flash-lite"
 * 5. "gemini-3.1-flash-lite"
 */
export const DEFAULT_FREE_TIER_CASCADE = [
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
] as const;

/**
 * Checks whether a model name is a retired/unsupported legacy model
 * (such as gemini-1.5-*, gemini-2.0-*, gemini-2.5-*, or gemini-pro).
 */
export function isSupportedModernGeminiModel(model: string): boolean {
  const normalized = (model || '').trim().toLowerCase();
  if (!normalized) return false;
  if (
    normalized.includes('gemini-1.5') ||
    normalized.includes('gemini-2.0') ||
    normalized.includes('gemini-2.5') ||
    normalized === 'gemini-pro'
  ) {
    return false;
  }
  return true;
}

/**
 * Returns the centralized 5-tier Free-Tier model rotation queue, reading
 * GEMINI_PRIMARY_MODEL and GEMINI_FALLBACK_MODEL first and cascading through:
 * 1. process.env.GEMINI_PRIMARY_MODEL || "gemini-4-hydrogen"
 * 2. process.env.GEMINI_FALLBACK_MODEL || "gemini-3.8-flash"
 * 3. "gemini-3.6-flash"
 * 4. "gemini-3.5-flash-lite"
 * 5. "gemini-3.1-flash-lite"
 */
export function getModelRotationQueue(): string[] {
  const rawPrimary = (process.env.GEMINI_PRIMARY_MODEL || '').trim();
  const rawFallback = (process.env.GEMINI_FALLBACK_MODEL || '').trim();

  const primary = isSupportedModernGeminiModel(rawPrimary)
    ? rawPrimary
    : 'gemini-4-hydrogen';
  const fallback1 = isSupportedModernGeminiModel(rawFallback)
    ? rawFallback
    : 'gemini-3.8-flash';

  const candidates = [
    primary,
    fallback1,
    'gemini-3.6-flash',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
  ];

  // Ensure all 5 default cascade models are present if env vars overrode primary/fallback1
  for (const fallbackModel of DEFAULT_FREE_TIER_CASCADE) {
    if (!candidates.includes(fallbackModel)) {
      candidates.push(fallbackModel);
    }
  }

  return Array.from(new Set(candidates.filter(isSupportedModernGeminiModel)));
}

/**
 * Maps our task-specific thinking level ("low" | "medium" | "high") to the
 * @google/genai SDK uppercase ThinkingLevel enum.
 */
export function mapAdaptiveThinkingLevel(
  level: AdaptiveThinkingLevel
): ThinkingLevel {
  switch (level) {
    case 'low':
      return ThinkingLevel.LOW;
    case 'medium':
      return ThinkingLevel.MEDIUM;
    case 'high':
    default:
      return ThinkingLevel.HIGH;
  }
}

/**
 * Enforces Gemini 4 Hydrogen API compatibility rules on any GenerateContentConfig:
 * 1. Strips legacy sampling parameters (`temperature`, `topP`, `topK`, `candidateCount`)
 *    and unsupported `thinkingBudget`.
 * 2. Removes low hardcoded `maxOutputTokens` caps (< 32768) so internal thinking tokens
 *    and structured JSON `responseSchema` tokens never truncate each other.
 * 3. Attaches `thinkingConfig: { thinkingLevel }` when requested.
 */
export function buildHydrogenCompatibleConfig(
  rawConfig?: GenerateContentConfig & Record<string, unknown>,
  thinkingLevel?: AdaptiveThinkingLevel,
  includeThinkingConfig = true
): GenerateContentConfig {
  const sanitized: Record<string, unknown> = { ...(rawConfig || {}) };

  // 1. Strip deprecated/legacy sampling parameters that cause 400 errors or are ignored on gemini-4-hydrogen
  delete sanitized.temperature;
  delete sanitized.topP;
  delete sanitized.topK;
  delete sanitized.candidateCount;

  // 2. Remove low maxOutputTokens caps (< 32768) so thinking + JSON output tokens are never truncated
  if (typeof sanitized.maxOutputTokens === 'number') {
    if (sanitized.maxOutputTokens < 32768) {
      delete sanitized.maxOutputTokens;
    }
  }

  // 3. Configure thinkingConfig with ThinkingLevel enum (never thinkingBudget)
  if (!includeThinkingConfig) {
    delete sanitized.thinkingConfig;
  } else if (thinkingLevel) {
    sanitized.thinkingConfig = {
      thinkingLevel: mapAdaptiveThinkingLevel(thinkingLevel),
    };
  } else if (
    sanitized.thinkingConfig &&
    typeof sanitized.thinkingConfig === 'object'
  ) {
    const existingThinking = {
      ...(sanitized.thinkingConfig as Record<string, unknown>),
    };
    delete existingThinking.thinkingBudget;
    if (Object.keys(existingThinking).length > 0) {
      sanitized.thinkingConfig = existingThinking;
    } else {
      delete sanitized.thinkingConfig;
    }
  }

  return sanitized as GenerateContentConfig;
}

/**
 * Determines whether an error is a 400 Bad Request specifically triggered by
 * `thinkingConfig` / `thinkingLevel` incompatibility on a fallback model.
 */
export function isThinkingConfigValidationError(err: unknown): boolean {
  const status =
    (err as { status?: number; statusCode?: number })?.status ??
    (err as { status?: number; statusCode?: number })?.statusCode;
  const message = String(
    (err as { message?: string })?.message || err || ''
  ).toLowerCase();

  const is400 =
    status === 400 ||
    message.includes('400') ||
    message.includes('invalid_argument') ||
    message.includes('invalid argument');

  if (!is400) return false;

  // Do not confuse an invalid API key 400 with a thinkingConfig 400
  if (message.includes('api_key_invalid') || message.includes('api key not valid')) {
    return false;
  }

  return (
    message.includes('thinking') ||
    message.includes('thinkinglevel') ||
    message.includes('thinking_level') ||
    message.includes('thinkingconfig') ||
    message.includes('thinking_config') ||
    message.includes('invalid_argument') ||
    message.includes('invalid argument') ||
    message.includes('unsupported')
  );
}

/**
 * Determines whether an error should trigger cascading to the next model in the
 * 5-tier free model rotation queue (429 rate limit/quota, 503 overloaded, 404 model availability,
 * timeout, or 5xx transient server error).
 */
export function isCascadeRetryableError(err: unknown): boolean {
  const status =
    (err as { status?: number; statusCode?: number })?.status ??
    (err as { status?: number; statusCode?: number })?.statusCode;
  const message = String(
    (err as { message?: string })?.message || err || ''
  ).toLowerCase();

  // Stop cascading if the API key itself is invalid or unauthorized
  if (
    status === 403 ||
    message.includes('api_key_invalid') ||
    message.includes('api key not valid') ||
    message.includes('permission_denied')
  ) {
    return false;
  }

  if (
    status === 429 ||
    status === 503 ||
    status === 404 ||
    status === 500 ||
    status === 502 ||
    status === 504 ||
    status === 400
  ) {
    return true;
  }

  return /429|503|404|500|502|504|timeout|timed out|quota|rate|resource_exhausted|not found|unavailable|overloaded|model|empty json|empty response/i.test(
    message
  );
}

export interface GenerateWithFallbackOptions {
  contents: GenerateContentParameters['contents'];
  config?: GenerateContentConfig & Record<string, unknown>;
  thinkingLevel?: AdaptiveThinkingLevel;
  timeoutMs?: number;
  apiKey?: string;
  /** Optional custom client instance (useful for unit testing) */
  client?: {
    models: {
      generateContent: (
        params: GenerateContentParameters
      ) => Promise<GenerateContentResponse>;
    };
  };
  /** Optional override for model queue */
  modelsOverride?: string[];
}

export interface GenerateWithFallbackResult {
  response: GenerateContentResponse;
  text: string;
  modelUsed: string;
  tierIndex: number;
  retriedWithoutThinkingConfig: boolean;
}

/**
 * Creates a server-side GoogleGenAI client with the required 'aistudio-build' User-Agent header.
 */
export function createServerGeminiClient(apiKey?: string): GoogleGenAI | null {
  const resolvedKey = (apiKey ?? process.env.GEMINI_API_KEY ?? '').trim();
  if (!resolvedKey || resolvedKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey: resolvedKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

/**
 * Centralized Gemini 4 Hydrogen + 5-Tier Free Model Cascade helper.
 *
 * Cascades through:
 *   1. process.env.GEMINI_PRIMARY_MODEL || "gemini-4-hydrogen"
 *   2. process.env.GEMINI_FALLBACK_MODEL || "gemini-3.8-flash"
 *   3. "gemini-3.6-flash"
 *   4. "gemini-3.5-flash-lite"
 *   5. "gemini-3.1-flash-lite"
 *
 * Automatically strips legacy sampling parameters (`temperature`, `topP`, `topK`),
 * prevents low `maxOutputTokens` truncation, applies `thinkingConfig.thinkingLevel`,
 * and retries a model once without `thinkingConfig` if a fallback model throws a 400 error.
 */
export async function generateWithFallback(
  options: GenerateWithFallbackOptions
): Promise<GenerateWithFallbackResult> {
  const ai = options.client ?? createServerGeminiClient(options.apiKey);
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured');
  }

  const modelsQueue =
    options.modelsOverride && options.modelsOverride.length > 0
      ? options.modelsOverride
      : getModelRotationQueue();

  const timeoutMs = options.timeoutMs ?? 25000;
  let lastError: unknown = null;

  const callModelWithTimeout = async (
    modelName: string,
    configToUse: GenerateContentConfig
  ): Promise<GenerateContentResponse> => {
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    try {
      const response = await Promise.race([
        ai.models.generateContent({
          model: modelName,
          contents: options.contents,
          config: configToUse,
        }),
        new Promise<never>((_, reject) => {
          timeoutId = setTimeout(
            () =>
              reject(
                Object.assign(
                  new Error(`Timeout (${timeoutMs}ms) on model ${modelName}`),
                  { status: 503 }
                )
              ),
            timeoutMs
          );
        }),
      ]);
      if (timeoutId) clearTimeout(timeoutId);
      return response;
    } catch (err) {
      if (timeoutId) clearTimeout(timeoutId);
      throw err;
    }
  };

  for (let tierIndex = 0; tierIndex < modelsQueue.length; tierIndex++) {
    const modelName = modelsQueue[tierIndex];
    const hasThinkingLevel = Boolean(
      options.thinkingLevel || options.config?.thinkingConfig
    );

    const primaryConfig = buildHydrogenCompatibleConfig(
      options.config,
      options.thinkingLevel,
      true
    );

    try {
      const response = await callModelWithTimeout(modelName, primaryConfig);
      const text = (response.text ?? '').trim();
      if (!text) {
        throw Object.assign(
          new Error(`Empty response text from model ${modelName}`),
          { status: 503 }
        );
      }

      return {
        response,
        text,
        modelUsed: modelName,
        tierIndex,
        retriedWithoutThinkingConfig: false,
      };
    } catch (err: unknown) {
      lastError = err;

      // Rule 2.3: If a fallback model in the cascade does not support a specific
      // thinkingConfig field and throws a 400 error, automatically retry that model once without thinkingConfig.
      if (hasThinkingLevel && isThinkingConfigValidationError(err)) {
        try {
          const configWithoutThinking = buildHydrogenCompatibleConfig(
            options.config,
            undefined,
            false
          );
          const retryResponse = await callModelWithTimeout(
            modelName,
            configWithoutThinking
          );
          const retryText = (retryResponse.text ?? '').trim();
          if (retryText) {
            return {
              response: retryResponse,
              text: retryText,
              modelUsed: modelName,
              tierIndex,
              retriedWithoutThinkingConfig: true,
            };
          }
        } catch (retryErr: unknown) {
          lastError = retryErr;
          if (!isCascadeRetryableError(retryErr)) {
            throw retryErr;
          }
          continue;
        }
      }

      if (!isCascadeRetryableError(err)) {
        throw err;
      }
      // Otherwise continue cascading to the next free-tier model in the queue
    }
  }

  throw (
    lastError ||
    new Error('All 5 free-tier Gemini models in cascade failed or timed out.')
  );
}

/**
 * Safely strips Markdown code fences (e.g. ```json ... ``` or ``` ... ```)
 * and surrounding whitespace before JSON parsing so fallback models that wrap
 * JSON in markdown fences never crash JSON.parse.
 */
export function stripMarkdownJsonFences(rawText: string): string {
  const trimmed = (rawText || '').trim();
  if (!trimmed) return '{}';

  const fencedMatch = trimmed.match(/^```(?:json|JSON)?\s*([\s\S]*?)\s*```$/);
  if (fencedMatch && fencedMatch[1]) {
    return fencedMatch[1].trim();
  }

  // Handle cases where model prefixes/suffixes prose around a fenced block
  const embeddedFence = trimmed.match(/```(?:json|JSON)?\s*([\s\S]*?)\s*```/);
  if (embeddedFence && embeddedFence[1]) {
    return embeddedFence[1].trim();
  }

  // If there is leading/trailing non-JSON text around an object or array, extract it cleanly
  const firstBrace = trimmed.indexOf('{');
  const firstBracket = trimmed.indexOf('[');
  if (
    firstBrace !== -1 &&
    (firstBracket === -1 || firstBrace < firstBracket)
  ) {
    const lastBrace = trimmed.lastIndexOf('}');
    if (lastBrace > firstBrace) {
      return trimmed.slice(firstBrace, lastBrace + 1).trim();
    }
  } else if (firstBracket !== -1) {
    const lastBracket = trimmed.lastIndexOf(']');
    if (lastBracket > firstBracket) {
      return trimmed.slice(firstBracket, lastBracket + 1).trim();
    }
  }

  return trimmed;
}

/**
 * Parses Gemini output text into JSON after safely stripping markdown code fences.
 */
export function safeParseGeminiJson<T = unknown>(
  rawText: string,
  fallbackValue?: T
): T {
  const cleaned = stripMarkdownJsonFences(rawText);
  try {
    return JSON.parse(cleaned) as T;
  } catch (err) {
    if (fallbackValue !== undefined) {
      return fallbackValue;
    }
    throw err;
  }
}

