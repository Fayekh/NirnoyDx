import {
  GoogleGenAI,
  ThinkingLevel,
  type GenerateContentConfig,
  type GenerateContentParameters,
  type GenerateContentResponse,
} from '@google/genai';
import { z } from 'zod';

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

export const DEFAULT_MODEL_TIMEOUT_MS = 25000;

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
  level: AdaptiveThinkingLevel | string
): ThinkingLevel {
  const normalized = String(level ?? '').trim().toLowerCase();
  switch (normalized) {
    case 'minimal':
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
 * Enforces Gemini 4 Hydrogen & Flash cascade compatibility rules on any GenerateContentConfig:
 * 1. Strictly strips `temperature`, `topP`, `topK`, `frequencyPenalty`, `presencePenalty`,
 *    `candidateCount`, and unsupported `thinkingBudget`.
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

  // 1. Strictly strip deprecated/incompatible sampling parameters & thinking_budget
  delete sanitized.temperature;
  delete sanitized.topP;
  delete sanitized.topK;
  delete sanitized.frequencyPenalty;
  delete sanitized.presencePenalty;
  delete sanitized.candidateCount;
  delete sanitized.thinkingBudget;
  delete sanitized.thinking_budget;

  // 2. Remove low maxOutputTokens caps (< 32768) so thinking + JSON output never truncate
  if (typeof sanitized.maxOutputTokens === 'number') {
    if (sanitized.maxOutputTokens < 32768) {
      delete sanitized.maxOutputTokens;
    }
  }

  // 3. Configure thinkingConfig with ThinkingLevel enum (never thinkingBudget/thinking_budget or minimal)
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
    delete existingThinking.thinking_budget;

    if (typeof existingThinking.thinkingLevel === 'string') {
      const normalizedLevel = existingThinking.thinkingLevel
        .trim()
        .toLowerCase();
      if (normalizedLevel === 'minimal') {
        existingThinking.thinkingLevel = ThinkingLevel.LOW;
      } else if (
        normalizedLevel === 'low' ||
        normalizedLevel === 'medium' ||
        normalizedLevel === 'high'
      ) {
        existingThinking.thinkingLevel = mapAdaptiveThinkingLevel(
          normalizedLevel as AdaptiveThinkingLevel
        );
      } else {
        delete existingThinking.thinkingLevel;
      }
    }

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

  if (
    message.includes('api_key_invalid') ||
    message.includes('api key not valid')
  ) {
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
 * Determines whether an error should immediately rotate to the next model in the
 * 5-tier free cascade (429, 500, 503, 502, 504, 404, 400, timeout, AbortError,
 * or JSON parse/schema validation failure).
 */
export function isCascadeRetryableError(err: unknown): boolean {
  const status =
    (err as { status?: number; statusCode?: number })?.status ??
    (err as { status?: number; statusCode?: number })?.statusCode;
  const name = String((err as { name?: string })?.name || '').toLowerCase();
  const message = String(
    (err as { message?: string })?.message || err || ''
  ).toLowerCase();

  // Never keep cascading if the API key itself is invalid or unauthorized
  if (
    status === 403 ||
    message.includes('api_key_invalid') ||
    message.includes('api key not valid') ||
    message.includes('permission_denied')
  ) {
    return false;
  }

  if (
    name === 'timeouterror' ||
    name === 'aborterror' ||
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    status === 404 ||
    status === 400
  ) {
    return true;
  }

  return /429|500|502|503|504|404|timeout|timed out|abort|quota|rate|resource_exhausted|not found|unavailable|overloaded|model|empty json|empty response|json parse|schema validation|unexpected token|unexpected end of json/i.test(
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

export interface GenerateValidatedJsonOptions<TSchema extends z.ZodTypeAny>
  extends GenerateWithFallbackOptions {
  schema: TSchema;
}

export interface GenerateValidatedJsonResult<TData>
  extends GenerateWithFallbackResult {
  data: TData;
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
 * Safely strips Markdown code fences (e.g. ```json ... ``` or ``` ... ```)
 * and surrounding prose before JSON parsing so fallback models never crash JSON.parse.
 */
export function stripMarkdownJsonFences(rawText: string): string {
  const trimmed = (rawText || '').trim();
  if (!trimmed) return '{}';

  const fencedMatch = trimmed.match(/^```(?:json|JSON)?\s*([\s\S]*?)\s*```$/);
  if (fencedMatch && fencedMatch[1]) {
    return fencedMatch[1].trim();
  }

  const embeddedFence = trimmed.match(/```(?:json|JSON)?\s*([\s\S]*?)\s*```/);
  if (embeddedFence && embeddedFence[1]) {
    return embeddedFence[1].trim();
  }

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

/**
 * Internal helper that executes a single model attempt with a strict `AbortSignal.timeout(timeoutMs)`
 * passed to the SDK config AND a Promise.race guard so hangs are always cancelled within `timeoutMs`.
 */
async function callModelWithAbortTimeout(
  ai: NonNullable<GenerateWithFallbackOptions['client']>,
  modelName: string,
  contents: GenerateContentParameters['contents'],
  baseConfig: GenerateContentConfig,
  timeoutMs: number
): Promise<GenerateContentResponse> {
  const abortSignal =
    typeof AbortSignal !== 'undefined' &&
    typeof AbortSignal.timeout === 'function'
      ? AbortSignal.timeout(timeoutMs)
      : undefined;

  const configWithSignal: GenerateContentConfig = abortSignal
    ? { ...baseConfig, abortSignal }
    : baseConfig;

  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  try {
    const response = await Promise.race([
      ai.models.generateContent({
        model: modelName,
        contents,
        config: configWithSignal,
      }),
      new Promise<never>((_, reject) => {
        timeoutId = setTimeout(
          () =>
            reject(
              Object.assign(
                new Error(`Timeout (${timeoutMs}ms) on model ${modelName}`),
                { status: 503, name: 'TimeoutError' }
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
 * Strictly strips forbidden sampling params (`temperature`, `topP`, `topK`,
 * `frequencyPenalty`, `presencePenalty`, low `maxOutputTokens`), applies
 * `AbortSignal.timeout(25000)` per model attempt, and rotates immediately on
 * `429`, `500`, `503`, timeout, or empty response.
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

  const timeoutMs = options.timeoutMs ?? DEFAULT_MODEL_TIMEOUT_MS;
  let lastError: unknown = null;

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
      const response = await callModelWithAbortTimeout(
        ai,
        modelName,
        options.contents,
        primaryConfig,
        timeoutMs
      );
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

      // Retry same model once without thinkingConfig if a fallback model rejects thinkingLevel
      if (hasThinkingLevel && isThinkingConfigValidationError(err)) {
        try {
          const configWithoutThinking = buildHydrogenCompatibleConfig(
            options.config,
            undefined,
            false
          );
          const retryResponse = await callModelWithAbortTimeout(
            ai,
            modelName,
            options.contents,
            configWithoutThinking,
            timeoutMs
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
    }
  }

  throw (
    lastError ||
    new Error('All 5 free-tier Gemini models in cascade failed or timed out.')
  );
}

/**
 * Centralized JSON + Zod-validated AI generator across the 5-tier free cascade.
 * If a model returns invalid JSON or fails `schema.safeParse()`, immediately
 * rotates to the next model in the cascade instead of crashing downstream `.map()` calls.
 */
export async function generateValidatedJsonWithFallback<
  TSchema extends z.ZodTypeAny,
>(
  options: GenerateValidatedJsonOptions<TSchema>
): Promise<GenerateValidatedJsonResult<z.infer<TSchema>>> {
  const ai = options.client ?? createServerGeminiClient(options.apiKey);
  if (!ai) {
    throw new Error('GEMINI_API_KEY is not configured');
  }

  const modelsQueue =
    options.modelsOverride && options.modelsOverride.length > 0
      ? options.modelsOverride
      : getModelRotationQueue();

  const timeoutMs = options.timeoutMs ?? DEFAULT_MODEL_TIMEOUT_MS;
  let lastError: unknown = null;

  const parseAndValidate = (rawText: string, modelName: string) => {
    const cleaned = stripMarkdownJsonFences(rawText);
    let rawJson: unknown;
    try {
      rawJson = JSON.parse(cleaned);
    } catch (parseErr) {
      throw Object.assign(
        new Error(
          `JSON parse failure on model ${modelName}: ${
            parseErr instanceof Error ? parseErr.message : 'invalid JSON'
          }`
        ),
        { status: 503 }
      );
    }

    const validated = options.schema.safeParse(rawJson);
    if (!validated.success) {
      throw Object.assign(
        new Error(
          `Zod schema validation failed on model ${modelName}: ${validated.error.issues
            .slice(0, 3)
            .map((i) => `${i.path.join('.')}: ${i.message}`)
            .join('; ')}`
        ),
        { status: 503 }
      );
    }

    return validated.data as z.infer<TSchema>;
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
      const response = await callModelWithAbortTimeout(
        ai,
        modelName,
        options.contents,
        primaryConfig,
        timeoutMs
      );
      const text = (response.text ?? '').trim();
      if (!text) {
        throw Object.assign(
          new Error(`Empty response text from model ${modelName}`),
          { status: 503 }
        );
      }

      const data = parseAndValidate(text, modelName);
      return {
        data,
        response,
        text,
        modelUsed: modelName,
        tierIndex,
        retriedWithoutThinkingConfig: false,
      };
    } catch (err: unknown) {
      lastError = err;

      if (hasThinkingLevel && isThinkingConfigValidationError(err)) {
        try {
          const configWithoutThinking = buildHydrogenCompatibleConfig(
            options.config,
            undefined,
            false
          );
          const retryResponse = await callModelWithAbortTimeout(
            ai,
            modelName,
            options.contents,
            configWithoutThinking,
            timeoutMs
          );
          const retryText = (retryResponse.text ?? '').trim();
          if (retryText) {
            const data = parseAndValidate(retryText, modelName);
            return {
              data,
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
    }
  }

  throw (
    lastError ||
    new Error('All 5 free-tier Gemini models in cascade failed or timed out.')
  );
}

// ============================================================================
// SHARED ZOD VALIDATION SCHEMAS (SAFE DEFAULTS TO PREVENT CLIENT .map() CRASHES)
// ============================================================================

const safeString = (fallback = '') =>
  z
    .union([z.string(), z.number(), z.null(), z.undefined()])
    .transform((v) => (v === null || v === undefined ? fallback : String(v)))
    .catch(fallback);

const safeOptionalString = () =>
  z
    .union([z.string(), z.number(), z.null(), z.undefined()])
    .transform((v) => {
      if (v === null || v === undefined) return undefined;
      const s = String(v).trim();
      return s.length > 0 ? s : undefined;
    })
    .catch(undefined);

const safeBoolean = (fallback = false) =>
  z.boolean().catch(fallback);

const safeNumber = (fallback = 0) =>
  z
    .union([z.number(), z.string()])
    .transform((v) => {
      const n = typeof v === 'number' ? v : Number.parseFloat(v);
      return Number.isFinite(n) ? n : fallback;
    })
    .catch(fallback);

const safeStringArray = () =>
  z
    .array(safeString(''))
    .transform((arr) => arr.map((s) => s.trim()).filter(Boolean))
    .catch([]);

/**
 * Zod schema for `/api/clinical-triage` structured AI step responses.
 */
export const ClinicalTriageStepZodSchema = z.object({
  isComplete: safeBoolean(false),
  redFlagShortCircuit: safeBoolean(false),
  isIrrelevantPhoto: safeBoolean(false),
  inputStatus: z.enum(['VALID', 'IRRELEVANT']).catch('VALID'),
  skippedPhotoCount: safeNumber(0),
  userMessageEn: safeOptionalString(),
  userMessageBn: safeOptionalString(),
  extractedPrescriptionMedicines: safeStringArray(),
  doctorDiagnosisOnPad: safeOptionalString(),
  chiefComplaints: z
    .array(
      z.object({
        symptom: safeString(''),
        duration: safeString('Not specified (assumed recent onset)'),
      })
    )
    .catch([]),
  visualFindings: z
    .array(
      z.object({
        source: safeString('PHOTO'),
        finding: safeOptionalString(),
        findingEn: safeString(''),
        findingBn: safeString(''),
        clinicalObservationEn: safeString(''),
      })
    )
    .catch([]),
  extractedLabValues: z
    .array(
      z.object({
        testName: safeString(''),
        value: safeString(''),
        unit: safeString(''),
        flag: safeString('NORMAL'),
        summary: safeOptionalString(),
        summaryEn: safeString(''),
        summaryBn: safeString(''),
      })
    )
    .catch([]),
  nextQuestions: z
    .array(
      z.object({
        id: safeString('q-followup'),
        question: safeOptionalString(),
        questionEn: safeString(''),
        questionBn: safeString(''),
        targetField: safeString('general'),
        targetTier: safeString('HPI'),
        options: z
          .array(
            z.object({
              label: safeOptionalString(),
              labelEn: safeString(''),
              labelBn: safeString(''),
              value: safeString(''),
            })
          )
          .catch([]),
        allowCustomText: safeBoolean(true),
      })
    )
    .catch([]),
  hpiClinicalProseOverride: safeOptionalString(),
  suspectedConditionGroup: safeOptionalString(),
  symptomPeakTime: safeOptionalString(),
  onsetBucket: safeOptionalString(),
  usedProfileContext: safeStringArray(),
  questionsForDoctorEn: safeStringArray(),
  questionsForDoctorBn: safeStringArray(),
});

export type ValidatedClinicalTriageStep = z.infer<
  typeof ClinicalTriageStepZodSchema
>;

/**
 * Zod schema for `/api/verify` (`lib/gemini-extractor.ts`) multimodal extraction.
 * Accepts both single-language (`clinicalNote`, `name`, `probabilityNote`,
 * `recommendedSpecialist`, `questionsForDoctor`) and legacy bilingual keys.
 */
export const MultimodalExtractionZodSchema = z.object({
  isIrrelevantPhoto: safeBoolean(false),
  inputStatus: z
    .enum(['VALID', 'IRRELEVANT', 'WRONG_TAB_SYMPTOM'])
    .catch('VALID'),
  skippedPhotoCount: safeNumber(0),
  userMessageEn: safeOptionalString(),
  userMessageBn: safeOptionalString(),
  prescribedDrugs: z
    .array(
      z.object({
        brandNameRaw: safeString(''),
        genericHint: safeOptionalString(),
        strengthRaw: safeString(''),
        dosageForm: safeString('Tablet'),
        scheduleRaw: safeOptionalString(),
        mealTiming: safeOptionalString(),
        frequencyRaw: safeOptionalString(),
        mealInstructionRaw: safeOptionalString(),
        durationRaw: safeString(''),
        visualConfidence: safeNumber(0.85),
        isCutOrUnclear: safeBoolean(false),
      })
    )
    .catch([]),
  dispensedStrips: z
    .array(
      z.object({
        brandNameOnStrip: safeString(''),
        genericNamePrintedOnStrip: safeOptionalString(),
        strengthOnStrip: safeString(''),
        dosageFormOnStrip: safeString('Tablet'),
        manufacturerOnStrip: safeOptionalString(),
        expiryDateOnStrip: safeOptionalString(),
        visualConfidence: safeNumber(0.85),
        isCutOrUnclear: safeBoolean(false),
      })
    )
    .catch([]),
  labBiomarkers: z
    .array(
      z.object({
        testName: safeString(''),
        value: safeString(''),
        unit: safeString(''),
        referenceRange: safeOptionalString(),
        flag: z
          .enum(['NORMAL', 'HIGH', 'LOW', 'CRITICAL'])
          .catch('NORMAL'),
        clinicalNote: safeOptionalString(),
        clinicalNoteBn: safeString(''),
        clinicalNoteEn: safeString(''),
      })
    )
    .catch([]),
  structuredSymptoms: z
    .object({
      normalizedSymptoms: safeStringArray(),
      voiceTranscriptBangla: safeOptionalString(),
      doctorDiagnosisOnPad: safeOptionalString(),
    })
    .catch({
      normalizedSymptoms: [],
      voiceTranscriptBangla: undefined,
      doctorDiagnosisOnPad: undefined,
    }),
  triage: z
    .object({
      possibleConditionCategories: z
        .array(
          z.object({
            name: safeOptionalString(),
            nameBn: safeString(''),
            nameEn: safeString(''),
            probabilityNote: safeOptionalString(),
            probabilityNoteBn: safeString(''),
            probabilityNoteEn: safeString(''),
          })
        )
        .catch([]),
      urgencyLevel: z
        .enum(['ROUTINE', 'SOON', 'URGENT_ER'])
        .catch('ROUTINE'),
      recommendedSpecialist: safeOptionalString(),
      recommendedSpecialistBn: safeString(''),
      recommendedSpecialistEn: safeString(''),
      questionsForDoctor: safeStringArray(),
      questionsForDoctorBn: safeStringArray(),
      questionsForDoctorEn: safeStringArray(),
    })
    .optional()
    .catch(undefined),
  questionsForDoctorEn: safeStringArray(),
  questionsForDoctorBn: safeStringArray(),
  usedProfileContext: safeStringArray(),
});

export type ValidatedMultimodalExtraction = z.infer<
  typeof MultimodalExtractionZodSchema
>;

/**
 * Zod schema for specialist directory live-search JSON arrays.
 */
export const SpecialistDoctorListZodSchema = z
  .array(
    z.object({
      doctor_name: safeString(''),
      qualifications: safeString('MBBS, FCPS'),
      designation: safeString('Consultant Specialist'),
      institute: safeString(''),
      chamber_name: safeString(''),
      chamber_address: safeString(''),
      visiting_hours: safeString('5:00 PM – 9:00 PM (Closed Friday)'),
      appointment_phone: safeString(''),
      source_url: safeOptionalString(),
    })
  )
  .catch([]);

export type ValidatedSpecialistDoctorList = z.infer<
  typeof SpecialistDoctorListZodSchema
>;
