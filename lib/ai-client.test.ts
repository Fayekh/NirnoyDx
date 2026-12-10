import test from 'node:test';
import assert from 'node:assert/strict';
import type { GenerateContentResponse } from '@google/genai';
import {
  buildHydrogenCompatibleConfig,
  generateValidatedJsonWithFallback,
  ClinicalTriageStepZodSchema,
  MultimodalExtractionZodSchema,
} from './ai-client.ts';
import {
  resolveUiLanguage,
  buildClinicalStepSchema,
  buildExtractionResponseSchema,
} from './ai-prompt-schemas.ts';

test('buildHydrogenCompatibleConfig strips all forbidden sampling parameters, thinking_budget, and upgrades minimal to LOW', () => {
  const sanitized = buildHydrogenCompatibleConfig(
    {
      temperature: 0.7,
      topP: 0.95,
      topK: 40,
      frequencyPenalty: 0.5,
      presencePenalty: 0.5,
      candidateCount: 2,
      thinkingBudget: 1024,
      thinking_budget: 512,
      maxOutputTokens: 2048,
      responseMimeType: 'application/json',
      thinkingConfig: {
        thinkingBudget: 2048,
        thinking_budget: 2048,
        thinkingLevel: 'minimal',
      },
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
  assert.equal('thinking_budget' in sanitized, false);
  assert.equal('maxOutputTokens' in sanitized, false);
  assert.equal(sanitized.responseMimeType, 'application/json');
  assert.ok(sanitized.thinkingConfig);
  const tc = sanitized.thinkingConfig as Record<string, unknown>;
  assert.equal('thinkingBudget' in tc, false);
  assert.equal('thinking_budget' in tc, false);
  assert.notEqual(String(tc.thinkingLevel).toLowerCase(), 'minimal');
  assert.equal(String(tc.thinkingLevel).toLowerCase(), 'medium');

  // Verify explicit 'minimal' passed as argument is also upgraded to LOW
  const upgraded = buildHydrogenCompatibleConfig({}, 'minimal' as unknown as 'low', true);
  assert.equal(
    String((upgraded.thinkingConfig as Record<string, unknown>).thinkingLevel).toLowerCase(),
    'low'
  );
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
                question: 'How high is the fever?',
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
  assert.equal(result.data.nextQuestions[0].question, 'How high is the fever?');
  assert.deepEqual(result.data.nextQuestions[0].options, []);
});

test('generateValidatedJsonWithFallback rotates immediately when a model hangs past timeoutMs and preserves scheduleRaw/mealTiming', async () => {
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
            prescribedDrugs: [
              {
                brandNameRaw: 'Napa',
                strengthRaw: '500 mg',
                scheduleRaw: '1+1+1',
                mealTiming: 'after_meal',
              },
            ],
            labBiomarkers: [
              {
                testName: 'HbA1c',
                value: '7.4',
                unit: '%',
                flag: 'HIGH',
                clinicalNote: 'Slightly above target range.',
              },
            ],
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
  assert.equal(result.data.prescribedDrugs[0].scheduleRaw, '1+1+1');
  assert.equal(result.data.prescribedDrugs[0].mealTiming, 'after_meal');
  assert.equal(result.data.labBiomarkers.length, 1);
  assert.equal(result.data.labBiomarkers[0].clinicalNote, 'Slightly above target range.');
  assert.deepEqual(result.data.dispensedStrips, []);
});

test('single-language prompt schemas request only uiLang patient fields while keeping Doctor Case Sheet fields English', () => {
  assert.equal(resolveUiLanguage('bn', 'en'), 'bn');
  assert.equal(resolveUiLanguage('en', 'bn'), 'en');
  assert.equal(resolveUiLanguage(undefined, 'bn'), 'bn');
  assert.equal(resolveUiLanguage(undefined, undefined), 'en');

  const bnStep = buildClinicalStepSchema('bn');
  const nextQuestionProps = (bnStep.properties?.nextQuestions?.items?.properties ?? {}) as Record<
    string,
    { description?: string }
  >;
  assert.ok('question' in nextQuestionProps);
  assert.equal('questionEn' in nextQuestionProps, false);
  assert.equal('questionBn' in nextQuestionProps, false);
  assert.match(nextQuestionProps.question.description ?? '', /Bangla/);

  // Doctor Case Sheet fields remain clinical English
  assert.ok('chiefComplaints' in (bnStep.properties ?? {}));
  assert.ok('doctorDiagnosisOnPad' in (bnStep.properties ?? {}));
  assert.ok('hpiClinicalProseOverride' in (bnStep.properties ?? {}));
  const visualFindingProps = (bnStep.properties?.visualFindings?.items?.properties ?? {}) as Record<
    string,
    unknown
  >;
  assert.ok('clinicalObservationEn' in visualFindingProps);
  assert.ok('finding' in visualFindingProps);

  const fullExtract = buildExtractionResponseSchema('bn', false);
  assert.ok('labBiomarkers' in (fullExtract.properties ?? {}));
  assert.ok('triage' in (fullExtract.properties ?? {}));
  const labProps = (fullExtract.properties?.labBiomarkers?.items?.properties ?? {}) as Record<
    string,
    { description?: string }
  >;
  assert.ok('clinicalNote' in labProps);
  assert.equal('clinicalNoteEn' in labProps, false);
  assert.equal('clinicalNoteBn' in labProps, false);

  const extractOnlySchema = buildExtractionResponseSchema('en', true);
  assert.equal('labBiomarkers' in (extractOnlySchema.properties ?? {}), false);
  assert.equal('triage' in (extractOnlySchema.properties ?? {}), false);
});
