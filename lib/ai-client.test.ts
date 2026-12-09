import test from 'node:test';
import assert from 'node:assert/strict';
import type { GenerateContentResponse } from '@google/genai';
import {
  buildHydrogenCompatibleConfig,
  generateValidatedJsonWithFallback,
  ClinicalTriageStepZodSchema,
  MultimodalExtractionZodSchema,
} from './ai-client.ts';

test('buildHydrogenCompatibleConfig strips all forbidden sampling parameters and low maxOutputTokens', () => {
  const sanitized = buildHydrogenCompatibleConfig(
    {
      temperature: 0.7,
      topP: 0.95,
      topK: 40,
      frequencyPenalty: 0.5,
      presencePenalty: 0.5,
      candidateCount: 2,
      thinkingBudget: 1024,
      maxOutputTokens: 2048,
      responseMimeType: 'application/json',
    } as Record<string, unknown>,
    'medium',
    true
  );

  assert.equal('temperature' in sanitized, false);
  assert.equal('topP' in sanitized, false);
  assert.equal('topK' in sanitized, false);
  assert.equal('frequencyPenalty' in sanitized, false);
  assert.equal('presencePenalty' in sanitized, false);
  assert.equal('candidateCount' in sanitized, false);
  assert.equal('thinkingBudget' in sanitized, false);
  assert.equal('maxOutputTokens' in sanitized, false);
  assert.equal(sanitized.responseMimeType, 'application/json');
  assert.ok(sanitized.thinkingConfig);
});

test('generateValidatedJsonWithFallback rotates on 429, 500, timeout, and malformed JSON, and applies Zod defaults', async () => {
  const attempted: string[] = [];
  let sawAbortSignal = false;

  const mockClient = {
    models: {
      generateContent: async (params: any): Promise<GenerateContentResponse> => {
        attempted.push(params.model);
        if (params.config?.abortSignal) {
          sawAbortSignal = true;
        }
        if (params.model === 'gemini-4-hydrogen') {
          throw Object.assign(new Error('429 RESOURCE_EXHAUSTED'), { status: 429 });
        }
        if (params.model === 'gemini-3.8-flash') {
          throw Object.assign(new Error('500 Internal Error'), { status: 500 });
        }
        if (params.model === 'gemini-3.6-flash') {
          return {
            text: '{ truncated invalid json',
          } as unknown as GenerateContentResponse;
        }
        // Returns sparse JSON missing optional arrays — Zod defaults must populate safe arrays
        return {
          text: JSON.stringify({
            isComplete: false,
            nextQuestions: [
              {
                id: 'q1',
                questionEn: 'How high is the fever?',
                questionBn: 'জ্বর কত ডিগ্রি?',
              },
            ],
          }),
        } as unknown as GenerateContentResponse;
      },
    },
  };

  const result = await generateValidatedJsonWithFallback({
    client: mockClient,
    contents: 'Fever for 2 days',
    thinkingLevel: 'low',
    timeoutMs: 5000,
    schema: ClinicalTriageStepZodSchema,
    modelsOverride: [
      'gemini-4-hydrogen',
      'gemini-3.8-flash',
      'gemini-3.6-flash',
      'gemini-3.5-flash-lite',
    ],
  });

  assert.equal(sawAbortSignal, true);
  assert.deepEqual(attempted, [
    'gemini-4-hydrogen',
    'gemini-3.8-flash',
    'gemini-3.6-flash',
    'gemini-3.5-flash-lite',
  ]);
  assert.equal(result.modelUsed, 'gemini-3.5-flash-lite');
  assert.deepEqual(result.data.chiefComplaints, []);
  assert.deepEqual(result.data.visualFindings, []);
  assert.deepEqual(result.data.extractedLabValues, []);
  assert.deepEqual(result.data.extractedPrescriptionMedicines, []);
  assert.equal(result.data.nextQuestions.length, 1);
  assert.deepEqual(result.data.nextQuestions[0].options, []);
});

test('generateValidatedJsonWithFallback rotates immediately when a model hangs past timeoutMs', async () => {
  const attempted: string[] = [];

  const mockClient = {
    models: {
      generateContent: async (params: any): Promise<GenerateContentResponse> => {
        attempted.push(params.model);
        if (params.model === 'gemini-4-hydrogen') {
          await new Promise((resolve) => setTimeout(resolve, 250));
          return { text: '{}' } as unknown as GenerateContentResponse;
        }
        return {
          text: JSON.stringify({
            isIrrelevantPhoto: false,
            prescribedDrugs: [{ brandNameRaw: 'Napa', strengthRaw: '500 mg' }],
          }),
        } as unknown as GenerateContentResponse;
      },
    },
  };

  const result = await generateValidatedJsonWithFallback({
    client: mockClient,
    contents: 'Check strip',
    thinkingLevel: 'medium',
    timeoutMs: 40,
    schema: MultimodalExtractionZodSchema,
    modelsOverride: ['gemini-4-hydrogen', 'gemini-3.8-flash'],
  });

  assert.deepEqual(attempted, ['gemini-4-hydrogen', 'gemini-3.8-flash']);
  assert.equal(result.modelUsed, 'gemini-3.8-flash');
  assert.equal(result.data.prescribedDrugs.length, 1);
  assert.equal(result.data.prescribedDrugs[0].brandNameRaw, 'Napa');
  assert.deepEqual(result.data.dispensedStrips, []);
  assert.deepEqual(result.data.labBiomarkers, []);
});
