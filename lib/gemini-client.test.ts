import test from 'node:test';
import assert from 'node:assert/strict';
import { ThinkingLevel, type GenerateContentResponse } from '@google/genai';
import {
  DEFAULT_FREE_TIER_CASCADE,
  buildHydrogenCompatibleConfig,
  generateWithFallback,
  getModelRotationQueue,
  isThinkingConfigValidationError,
} from './gemini-client.ts';

test('getModelRotationQueue returns exact 5-tier free model cascade with gemini-4-hydrogen primary', () => {
  const prevPrimary = process.env.GEMINI_PRIMARY_MODEL;
  const prevFallback = process.env.GEMINI_FALLBACK_MODEL;
  delete process.env.GEMINI_PRIMARY_MODEL;
  delete process.env.GEMINI_FALLBACK_MODEL;

  try {
    const queue = getModelRotationQueue();
    assert.deepEqual(queue, [
      'gemini-4-hydrogen',
      'gemini-3.8-flash',
      'gemini-3.6-flash',
      'gemini-3.5-flash-lite',
      'gemini-3.1-flash-lite',
    ]);
    assert.deepEqual(queue, [...DEFAULT_FREE_TIER_CASCADE]);
  } finally {
    if (prevPrimary !== undefined) process.env.GEMINI_PRIMARY_MODEL = prevPrimary;
    if (prevFallback !== undefined) process.env.GEMINI_FALLBACK_MODEL = prevFallback;
  }
});

test('buildHydrogenCompatibleConfig strips temperature, topP, topK, low maxOutputTokens, and maps thinkingLevel', () => {
  const sanitized = buildHydrogenCompatibleConfig(
    {
      systemInstruction: 'Clinical test',
      temperature: 0.2,
      topP: 0.9,
      topK: 40,
      maxOutputTokens: 4096,
      responseMimeType: 'application/json',
    },
    'high',
    true
  );

  assert.equal('temperature' in sanitized, false);
  assert.equal('topP' in sanitized, false);
  assert.equal('topK' in sanitized, false);
  assert.equal('maxOutputTokens' in sanitized, false);
  assert.equal(sanitized.systemInstruction, 'Clinical test');
  assert.deepEqual(sanitized.thinkingConfig, {
    thinkingLevel: ThinkingLevel.HIGH,
  });

  // High maxOutputTokens (>= 32768) is preserved
  const withHighMax = buildHydrogenCompatibleConfig(
    { maxOutputTokens: 32768 },
    'low',
    true
  );
  assert.equal(withHighMax.maxOutputTokens, 32768);
  assert.deepEqual(withHighMax.thinkingConfig, {
    thinkingLevel: ThinkingLevel.LOW,
  });
});

test('generateWithFallback cascades across 429 and 503 errors and returns modelUsed', async () => {
  const attemptedModels: string[] = [];

  const mockClient = {
    models: {
      generateContent: async (params: any): Promise<GenerateContentResponse> => {
        attemptedModels.push(params.model);
        if (params.model === 'gemini-4-hydrogen') {
          throw Object.assign(new Error('429 RESOURCE_EXHAUSTED'), { status: 429 });
        }
        if (params.model === 'gemini-3.8-flash') {
          throw Object.assign(new Error('503 Model Overloaded'), { status: 503 });
        }
        return {
          text: JSON.stringify({ ok: true, answeredBy: params.model }),
        } as unknown as GenerateContentResponse;
      },
    },
  };

  const result = await generateWithFallback({
    client: mockClient,
    contents: 'Check prescription',
    thinkingLevel: 'high',
    modelsOverride: [
      'gemini-4-hydrogen',
      'gemini-3.8-flash',
      'gemini-3.6-flash',
      'gemini-3.5-flash-lite',
      'gemini-3.1-flash-lite',
    ],
  });

  assert.deepEqual(attemptedModels, [
    'gemini-4-hydrogen',
    'gemini-3.8-flash',
    'gemini-3.6-flash',
  ]);
  assert.equal(result.modelUsed, 'gemini-3.6-flash');
  assert.equal(result.tierIndex, 2);
  assert.equal(result.retriedWithoutThinkingConfig, false);
});

test('generateWithFallback retries the same model once without thinkingConfig on 400 validation error', async () => {
  const callHistory: Array<{ model: string; hasThinkingConfig: boolean }> = [];

  const mockClient = {
    models: {
      generateContent: async (params: any): Promise<GenerateContentResponse> => {
        const hasThinkingConfig = Boolean(params.config?.thinkingConfig);
        callHistory.push({ model: params.model, hasThinkingConfig });

        if (params.model === 'gemini-4-hydrogen') {
          throw Object.assign(new Error('429 Quota Exceeded'), { status: 429 });
        }

        if (params.model === 'gemini-3.8-flash' && hasThinkingConfig) {
          throw Object.assign(
            new Error('400 INVALID_ARGUMENT: thinkingConfig is not supported'),
            { status: 400 }
          );
        }

        return {
          text: '{"status":"ok"}',
        } as unknown as GenerateContentResponse;
      },
    },
  };

  assert.equal(
    isThinkingConfigValidationError({
      status: 400,
      message: '400 INVALID_ARGUMENT: thinkingConfig is not supported',
    }),
    true
  );

  const result = await generateWithFallback({
    client: mockClient,
    contents: 'Triage round 1',
    thinkingLevel: 'low',
    modelsOverride: [
      'gemini-4-hydrogen',
      'gemini-3.8-flash',
      'gemini-3.6-flash',
    ],
  });

  assert.deepEqual(callHistory, [
    { model: 'gemini-4-hydrogen', hasThinkingConfig: true },
    { model: 'gemini-3.8-flash', hasThinkingConfig: true },
    { model: 'gemini-3.8-flash', hasThinkingConfig: false },
  ]);
  assert.equal(result.modelUsed, 'gemini-3.8-flash');
  assert.equal(result.retriedWithoutThinkingConfig, true);
});

test('stripMarkdownJsonFences and safeParseGeminiJson safely strip markdown code fences before JSON.parse', async () => {
  const { stripMarkdownJsonFences, safeParseGeminiJson } = await import(
    './gemini-client.ts'
  );
  const fenced = '```json\n{"status":"ok","items":[1,2]}\n```';
  assert.equal(stripMarkdownJsonFences(fenced), '{"status":"ok","items":[1,2]}');
  const parsed = safeParseGeminiJson<{ status: string; items: number[] }>(fenced);
  assert.equal(parsed.status, 'ok');
  assert.deepEqual(parsed.items, [1, 2]);
});

