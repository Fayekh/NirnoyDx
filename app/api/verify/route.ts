import { NextRequest, NextResponse } from 'next/server';
import { extractMultimodalMedicalData } from '@/lib/gemini-extractor';
import { runDeterministicClinicalAudit } from '@/lib/clinical-audit-engine';
import type { VerificationRequestPayload } from '@/types/kurenix';

export async function POST(req: NextRequest) {
  const requestStart = Date.now();

  try {
    const body = (await req.json()) as Partial<VerificationRequestPayload>;

    if (!body || !body.profile) {
      return NextResponse.json(
        {
          error:
            'অনুগ্রহ করে রোগীর প্রোফাইল নির্বাচন করুন (Missing patient profile in request payload).',
        },
        { status: 400 }
      );
    }

    const hasImages = Array.isArray(body.images) && body.images.length > 0;
    const hasVoice = Boolean(body.voiceAudio && body.voiceAudio.base64Data);
    const hasSymptomText = Boolean(body.symptomText && body.symptomText.trim().length > 0);

    if (!hasImages && !hasVoice && !hasSymptomText) {
      return NextResponse.json(
        {
          error:
            'যাচাই করার জন্য অন্তত একটি ছবি (প্রেসক্রিপশন/ওষুধের পাতা), ভয়েস নোট অথবা লক্ষণ লিখুন (Please provide at least one image, voice note, or symptom description).',
        },
        { status: 400 }
      );
    }

    const payload: VerificationRequestPayload = {
      profile: body.profile,
      images: Array.isArray(body.images) ? body.images.slice(0, 4) : [],
      voiceAudio: body.voiceAudio,
      symptomText: body.symptomText,
      language: body.language === 'en' ? 'en' : 'bn',
    };

    const extraction = await extractMultimodalMedicalData(payload);
    const auditResponse = await runDeterministicClinicalAudit(
      extraction,
      payload.profile
    );

    auditResponse.meta.processingTimeMs = Math.max(
      auditResponse.meta.processingTimeMs,
      Date.now() - requestStart
    );

    return NextResponse.json(auditResponse, { status: 200 });
  } catch (err: unknown) {
    const message =
      err instanceof Error
        ? err.message
        : 'Internal server error during medical verification.';

    return NextResponse.json(
      {
        error: `যাচাইকরণ প্রক্রিয়ায় ত্রুটি হয়েছে: ${message}`,
      },
      { status: 500 }
    );
  }
}
