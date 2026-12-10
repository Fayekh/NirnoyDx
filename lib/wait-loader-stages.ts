export type WaitLoaderMode = 'checkup' | 'prescription';
export type WaitLoaderLang = 'en' | 'bn';

export interface WaitLoaderStage {
  id: string;
  labelEn: string;
  labelBn: string;
}

export const SLOW_WAIT_HELPER_THRESHOLD_MS = 10000;

export const WAIT_LOADER_STAGES: Record<WaitLoaderMode, WaitLoaderStage[]> = {
  checkup: [
    {
      id: 'prepare-details',
      labelEn: 'Preparing details...',
      labelBn: 'তথ্য প্রস্তুত করা হচ্ছে...',
    },
    {
      id: 'review-symptoms',
      labelEn: 'Reviewing your symptoms & reports...',
      labelBn: 'আপনার লক্ষণ ও রিপোর্ট দেখা হচ্ছে...',
    },
    {
      id: 'check-safety',
      labelEn: 'Checking medicine safety...',
      labelBn: 'ঔষধের নিরাপত্তা যাচাই হচ্ছে...',
    },
    {
      id: 'prepare-summary',
      labelEn: 'Preparing your summary...',
      labelBn: 'আপনার সারসংক্ষেপ তৈরি হচ্ছে...',
    },
  ],
  prescription: [
    {
      id: 'prepare-photos',
      labelEn: 'Preparing photos...',
      labelBn: 'ছবি প্রস্তুত করা হচ্ছে...',
    },
    {
      id: 'read-prescription',
      labelEn: 'Reading prescription & strips...',
      labelBn: 'প্রেসক্রিপশন ও ঔষধের পাতা পড়া হচ্ছে...',
    },
    {
      id: 'match-medicines',
      labelEn: 'Matching medicines & prices...',
      labelBn: 'ঔষধ ও দাম মেলানো হচ্ছে...',
    },
    {
      id: 'check-safety',
      labelEn: 'Checking safety...',
      labelBn: 'নিরাপত্তা যাচাই করা হচ্ছে...',
    },
  ],
};

export const SLOW_WAIT_HELPER_COPY: Record<WaitLoaderLang, string> = {
  en: 'Taking a few extra seconds to double-check everything...',
  bn: 'সবকিছু ভালোভাবে যাচাই করতে আরও কয়েক সেকেন্ড সময় লাগছে...',
};

export function getWaitLoaderStages(mode: WaitLoaderMode): WaitLoaderStage[] {
  return WAIT_LOADER_STAGES[mode];
}

export function getStageLabel(
  stage: WaitLoaderStage,
  language: WaitLoaderLang
): string {
  return language === 'bn' ? stage.labelBn : stage.labelEn;
}

export function clampWaitStageIndex(
  stageIndex: number,
  mode: WaitLoaderMode
): number {
  const maxIndex = WAIT_LOADER_STAGES[mode].length - 1;
  if (!Number.isFinite(stageIndex) || stageIndex < 0) return 0;
  return Math.min(Math.floor(stageIndex), maxIndex);
}

/**
 * Computes a smooth horizontal progress scaleX ratio in [0.18, 0.94]
 * for the active stage index without implying a fake countdown timer.
 */
export function getWaitStageProgress(
  stageIndex: number,
  mode: WaitLoaderMode
): number {
  const stages = WAIT_LOADER_STAGES[mode];
  const clamped = clampWaitStageIndex(stageIndex, mode);
  if (stages.length <= 1) return 0.5;
  const fraction = clamped / (stages.length - 1);
  return Number((0.18 + fraction * 0.76).toFixed(3));
}

export function shouldShowSlowWaitHelper(elapsedMs: number): boolean {
  return Number.isFinite(elapsedMs) && elapsedMs >= SLOW_WAIT_HELPER_THRESHOLD_MS;
}
