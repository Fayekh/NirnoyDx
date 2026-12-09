import imageCompression from 'browser-image-compression';
import type {
  CompressedMediaItem,
  ImageQualityDiagnostic,
  MediaSlotHint,
} from '@/types/kurenix';

/**
 * Pure 5ms pixel luminance, Laplacian sharpness variance, and foil specular glare analyzer.
 * Operates on a 256x256 RGBA pixel buffer.
 */
export function analyzePixelDataQuality(
  rgba: Uint8ClampedArray | number[],
  width = 256,
  height = 256
): ImageQualityDiagnostic {
  const totalPixels = width * height;
  if (totalPixels <= 0 || rgba.length < totalPixels * 4) {
    return {
      status: 'GOOD',
      sharpnessScore: 100,
      glarePercent: 0,
    };
  }

  const lum = new Float32Array(totalPixels);
  let totalLum = 0;

  for (let i = 0; i < totalPixels; i++) {
    const idx = i * 4;
    const r = rgba[idx];
    const g = rgba[idx + 1];
    const b = rgba[idx + 2];
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    lum[i] = y;
    totalLum += y;
  }

  const meanLuminance = totalLum / totalPixels;

  // Center 70% crop for Foil Specular Glare Check (distinguishing metallic foil from white paper)
  const x70Start = Math.floor(width * 0.15);
  const x70End = Math.floor(width * 0.85);
  const y70Start = Math.floor(height * 0.15);
  const y70End = Math.floor(height * 0.85);
  const center70Count = Math.max(1, (x70End - x70Start) * (y70End - y70Start));
  const center70Lum = new Float32Array(center70Count);

  let c70Idx = 0;
  let clippedSpecularCount = 0;

  for (let y = y70Start; y < y70End; y++) {
    const rowOffset = y * width;
    for (let x = x70Start; x < x70End; x++) {
      const p = rowOffset + x;
      center70Lum[c70Idx++] = lum[p];
      const rgbaIdx = p * 4;
      if (
        rgba[rgbaIdx] >= 252 &&
        rgba[rgbaIdx + 1] >= 252 &&
        rgba[rgbaIdx + 2] >= 252
      ) {
        clippedSpecularCount++;
      }
    }
  }

  center70Lum.sort();
  const mid = Math.floor(center70Count / 2);
  const medianLuminance =
    center70Count % 2 === 0
      ? (center70Lum[mid - 1] + center70Lum[mid]) / 2
      : center70Lum[mid];

  const rawGlarePercent = (clippedSpecularCount / center70Count) * 100;
  const glarePercent = Number(rawGlarePercent.toFixed(1));

  // Center 80% region for Motion Blur Check (discrete Laplacian [0, 1, 0, 1, -4, 1, 0, 1, 0])
  const x80Start = Math.max(1, Math.floor(width * 0.1));
  const x80End = Math.min(width - 1, Math.floor(width * 0.9));
  const y80Start = Math.max(1, Math.floor(height * 0.1));
  const y80End = Math.min(height - 1, Math.floor(height * 0.9));

  let sumLap = 0;
  let sumLapSq = 0;
  let lapCount = 0;

  for (let y = y80Start; y < y80End; y++) {
    const row = y * width;
    const prevRow = (y - 1) * width;
    const nextRow = (y + 1) * width;
    for (let x = x80Start; x < x80End; x++) {
      const lap =
        lum[prevRow + x] +
        lum[row + x - 1] -
        4 * lum[row + x] +
        lum[row + x + 1] +
        lum[nextRow + x];
      sumLap += lap;
      sumLapSq += lap * lap;
      lapCount++;
    }
  }

  const meanLap = lapCount > 0 ? sumLap / lapCount : 0;
  const variance =
    lapCount > 0 ? Math.max(0, sumLapSq / lapCount - meanLap * meanLap) : 100;
  const sharpnessScore = Number(variance.toFixed(1));

  // 1. Low-Light Check: If mean luminance < 42 -> TOO_DARK
  if (meanLuminance < 42) {
    return {
      status: 'TOO_DARK',
      sharpnessScore,
      glarePercent,
      warningEn: 'Too dark · Turn on room light or flash',
      warningBn: 'অতিরিক্ত অন্ধকার · আলোতে ছবি তুলুন',
    };
  }

  // 2. Foil Specular Glare Check: median luminance < 205 AND clipped specular pixels > 11% -> FOIL_GLARE
  if (medianLuminance < 205 && rawGlarePercent > 11) {
    return {
      status: 'FOIL_GLARE',
      sharpnessScore,
      glarePercent,
      warningEn: 'Tube-light glare on foil · Tilt strip 15°',
      warningBn:
        'ওষুধের পাতায় আলোর ঝলকানি · পাতাটি সামান্য বাঁকা করে ছবি তুলুন',
    };
  }

  // 3. Motion Blur Check (Laplacian Variance): variance < 75 -> BLURRY
  if (variance < 75) {
    return {
      status: 'BLURRY',
      sharpnessScore,
      glarePercent,
      warningEn: 'Blurry photo · Hold steady so mg numbers are sharp',
      warningBn: 'ছবিটি ঝাপসা · ওষুধের mg স্পষ্ট করতে হাত স্থির রাখুন',
    };
  }

  return {
    status: 'GOOD',
    sharpnessScore,
    glarePercent,
  };
}

/**
 * 5ms Client-Side Foil Glare, Motion Blur & Low-Light Pre-Check.
 * Draws the HTMLImageElement onto an offscreen 256x256 <canvas> to inspect pixel luminance,
 * Laplacian sharpness variance, and metallic foil specular glare.
 */
export function analyzeMedicalImageQuality(
  imgElement: HTMLImageElement
): ImageQualityDiagnostic {
  const SIZE = 256;
  if (typeof document === 'undefined') {
    return {
      status: 'GOOD',
      sharpnessScore: 120,
      glarePercent: 0,
    };
  }

  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  if (!ctx) {
    return {
      status: 'GOOD',
      sharpnessScore: 120,
      glarePercent: 0,
    };
  }

  ctx.drawImage(imgElement, 0, 0, SIZE, SIZE);
  const imageData = ctx.getImageData(0, 0, SIZE, SIZE);
  return analyzePixelDataQuality(imageData.data, SIZE, SIZE);
}

async function loadImageElementFromBlob(blob: Blob): Promise<HTMLImageElement> {
  const bitmapUrl = URL.createObjectURL(blob);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const imageEl = new Image();
      imageEl.onload = () => resolve(imageEl);
      imageEl.onerror = (err) => reject(err);
      imageEl.src = bitmapUrl;
    });
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

/**
 * Formats byte counts into crisp human-readable strings (e.g. "5.2 MB", "84 KB")
 * suitable for tabular-nums display badges.
 */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B';
  }

  const k = 1024;
  if (bytes < k) {
    return `${Math.round(bytes)} B`;
  }

  const kb = bytes / k;
  if (kb < 1000) {
    return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  }

  const mb = kb / k;
  return `${mb.toFixed(1)} MB`;
}

/**
 * Strips any `data:*;base64,` prefix so the string is ready for `@google/genai` `inlineData`.
 */
export function stripDataUrlPrefix(dataUrlOrBase64: string): string {
  const commaIdx = dataUrlOrBase64.indexOf(',');
  if (commaIdx !== -1 && dataUrlOrBase64.slice(0, commaIdx).includes('base64')) {
    return dataUrlOrBase64.slice(commaIdx + 1).trim();
  }
  return dataUrlOrBase64.trim();
}

/**
 * Infers a helpful slot hint badge from filename or upload index.
 */
export function detectSlotHintFromFilename(
  filename: string,
  index = 0
): MediaSlotHint {
  const lower = filename.toLowerCase();
  if (
    lower.includes('strip') ||
    lower.includes('foil') ||
    lower.includes('pill') ||
    lower.includes('tablet') ||
    lower.includes('capsule') ||
    lower.includes('med')
  ) {
    return 'Medicine Strip (ঔষধের পাতা)';
  }
  if (
    lower.includes('lab') ||
    lower.includes('test') ||
    lower.includes('report') ||
    lower.includes('creatinine') ||
    lower.includes('cbc') ||
    lower.includes('sgpt')
  ) {
    return 'Lab Report (টেস্ট রিপোর্ট)';
  }
  if (
    lower.includes('rx') ||
    lower.includes('presc') ||
    lower.includes('doctor')
  ) {
    return 'Prescription (প্রেসক্রিপশন)';
  }

  const cycle: MediaSlotHint[] = [
    'Prescription (প্রেসক্রিপশন)',
    'Medicine Strip (ঔষধের পাতা)',
    'Lab Report (টেস্ট রিপোর্ট)',
  ];
  return cycle[index % cycle.length];
}

/**
 * Converts a Blob or File into a raw Base64 string (stripped of data URL header).
 */
export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(stripDataUrlPrefix(reader.result));
      } else {
        reject(new Error('Failed to convert Blob to base64 string.'));
      }
    };
    reader.onerror = () => {
      reject(reader.error || new Error('FileReader error while reading Blob.'));
    };
    reader.readAsDataURL(blob);
  });
}

/**
 * HTML5 Canvas high-contrast WebP compression fallback & sharpener.
 * Ensures any browser environment produces a genuine `image/webp` at <= 1024px max dimension
 * and 0.78 quality in under 200ms while preserving tiny milligram typography on foil strips.
 */
async function compressViaCanvasWebP(
  sourceBlob: Blob,
  maxDimension = 1024,
  quality = 0.78
): Promise<{
  blob: Blob;
  width: number;
  height: number;
  qualityCheck: ImageQualityDiagnostic;
}> {
  const img = await loadImageElementFromBlob(sourceBlob);
  const qualityCheck = analyzeMedicalImageQuality(img);

  let targetWidth = img.naturalWidth || img.width || 800;
  let targetHeight = img.naturalHeight || img.height || 600;

  if (targetWidth > maxDimension || targetHeight > maxDimension) {
    if (targetWidth >= targetHeight) {
      targetHeight = Math.round((targetHeight * maxDimension) / targetWidth);
      targetWidth = maxDimension;
    } else {
      targetWidth = Math.round((targetWidth * maxDimension) / targetHeight);
      targetHeight = maxDimension;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D Canvas context unavailable for WebP compression.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  const webpBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) {
          resolve(b);
        } else {
          reject(new Error('Canvas toBlob failed to encode image/webp.'));
        }
      },
      'image/webp',
      quality
    );
  });

  return {
    blob: webpBlob,
    width: targetWidth,
    height: targetHeight,
    qualityCheck,
  };
}

/**
 * Compresses a medical camera photo (Prescription, Medicine Foil Strip, or Lab Report)
 * to `maxWidthOrHeight: 1024`, `image/webp` at `0.78` quality, and runs the 5ms
 * client-side foil glare, blur, and low-light pre-check (`analyzeMedicalImageQuality`).
 */
export async function compressMedicalImage(
  file: File,
  index = 0
): Promise<CompressedMediaItem> {
  const originalSizeBytes = file.size;
  let finalWebpFile: File;
  let width: number | undefined;
  let height: number | undefined;
  let qualityCheck: ImageQualityDiagnostic = {
    status: 'GOOD',
    sharpnessScore: 120,
    glarePercent: 0,
  };

  try {
    const sourceImg = await loadImageElementFromBlob(file);
    qualityCheck = analyzeMedicalImageQuality(sourceImg);
    width = sourceImg.naturalWidth || sourceImg.width || undefined;
    height = sourceImg.naturalHeight || sourceImg.height || undefined;
  } catch {
    // Fallback will compute qualityCheck if needed
  }

  try {
    const compressedBlob = await imageCompression(file, {
      maxSizeMB: 0.14,
      maxWidthOrHeight: 1024,
      useWebWorker: true,
      fileType: 'image/webp',
      initialQuality: 0.78,
      alwaysKeepResolution: false,
    });

    const cleanName = file.name.replace(/\.[^/.]+$/, '') + '.webp';
    finalWebpFile = new File([compressedBlob], cleanName, {
      type: 'image/webp',
      lastModified: Date.now(),
    });
  } catch {
    // Fallback to deterministic HTML5 Canvas WebP encoder
    const canvasResult = await compressViaCanvasWebP(file, 1024, 0.78);
    const cleanName = file.name.replace(/\.[^/.]+$/, '') + '.webp';
    finalWebpFile = new File([canvasResult.blob], cleanName, {
      type: 'image/webp',
      lastModified: Date.now(),
    });
    width = canvasResult.width;
    height = canvasResult.height;
    qualityCheck = canvasResult.qualityCheck;
  }

  const base64Data = await blobToBase64(finalWebpFile);
  const previewUrl = URL.createObjectURL(finalWebpFile);
  const id = `media_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  return {
    id,
    file: finalWebpFile,
    previewUrl,
    base64Data,
    mimeType: 'image/webp',
    originalSizeBytes,
    compressedSizeBytes: finalWebpFile.size,
    detectedSlotHint: detectSlotHintFromFilename(file.name, index),
    width,
    height,
    qualityCheck,
  };
}

import type { CompressedImageItem, UploadSlotType } from '@/types/medical';

export async function compressMedicalImageFile(
  file: File,
  fallbackSlot: UploadSlotType = 'PRESCRIPTION'
): Promise<CompressedImageItem> {
  const item = await compressMedicalImage(file, 0);
  const lower = file.name.toLowerCase();
  let slotType: UploadSlotType = fallbackSlot;
  if (
    lower.includes('strip') ||
    lower.includes('foil') ||
    lower.includes('pill')
  ) {
    slotType = 'MEDICINE_STRIP';
  } else if (
    lower.includes('lab') ||
    lower.includes('report') ||
    lower.includes('cbc')
  ) {
    slotType = 'LAB_REPORT';
  } else if (lower.includes('rx') || lower.includes('presc')) {
    slotType = 'PRESCRIPTION';
  }

  const ratio =
    item.originalSizeBytes > 0
      ? Math.max(
          0,
          Math.round(
            ((item.originalSizeBytes - item.compressedSizeBytes) /
              item.originalSizeBytes) *
              100
          )
        )
      : 0;

  return {
    id: item.id,
    slotType,
    label: file.name || slotType,
    previewUrl: item.previewUrl,
    base64DataUrl: `data:${item.mimeType};base64,${item.base64Data}`,
    base64Data: item.base64Data,
    mimeType: item.mimeType,
    originalSizeBytes: item.originalSizeBytes,
    compressedSizeBytes: item.compressedSizeBytes,
    compressionRatioPercent: ratio,
    qualityCheck: item.qualityCheck,
  };
}

export async function compressMedicalImages(
  files: File[],
  maxCount = 12
): Promise<CompressedImageItem[]> {
  const sliced = files.slice(0, maxCount);
  const results: CompressedImageItem[] = [];
  for (let i = 0; i < sliced.length; i++) {
    const slotHint: UploadSlotType =
      i === 0 ? 'PRESCRIPTION' : 'MEDICINE_STRIP';
    const item = await compressMedicalImageFile(sliced[i], slotHint);
    results.push(item);
  }
  return results;
}

export async function captureFromNativeOrWebCamera(
  defaultSlot: UploadSlotType = 'PRESCRIPTION'
): Promise<CompressedImageItem | null> {
  try {
    const { Camera, CameraResultType, CameraSource } = await import(
      '@capacitor/camera'
    );
    const photo = await Camera.getPhoto({
      quality: 82,
      allowEditing: false,
      resultType: CameraResultType.DataUrl,
      source: CameraSource.Camera,
      width: 1024,
    });

    if (!photo.dataUrl) return null;
    const res = await fetch(photo.dataUrl);
    const blob = await res.blob();
    const file = new File([blob], `camera_${Date.now()}.webp`, {
      type: blob.type || 'image/webp',
    });
    return compressMedicalImageFile(file, defaultSlot);
  } catch {
    return null;
  }
}

export async function createSampleDemoImage(
  slotType: UploadSlotType
): Promise<CompressedImageItem> {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 400;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = slotType === 'PRESCRIPTION' ? '#F8FAFF' : '#EEF3FB';
    ctx.fillRect(0, 0, 640, 400);

    ctx.strokeStyle = '#6671DB';
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 18, 604, 364);

    ctx.fillStyle = '#1E2440';
    ctx.font = 'bold 24px sans-serif';
    if (slotType === 'PRESCRIPTION') {
      ctx.fillText('Rx — Dr. M. Rahman (FCPS Medicine)', 42, 72);
      ctx.font = '20px monospace';
      ctx.fillStyle = '#4E5AC0';
      ctx.fillText('1. Cap. Sergel 20 mg — 1+0+1 (Before Meal)', 42, 135);
      ctx.fillText('2. Tab. Napa Extend 665 mg — 1+0+1 (After Meal)', 42, 185);
      ctx.fillText('3. Tab. Rolac 10 mg — 1+0+1 (3 Days)', 42, 235);
    } else {
      ctx.fillText('DISPENSED FOIL STRIP — Renata Limited', 42, 72);
      ctx.font = 'bold 28px monospace';
      ctx.fillStyle = '#6671DB';
      ctx.fillText('Maxpro 20 mg (Esomeprazole USP)', 42, 155);
      ctx.font = '18px monospace';
      ctx.fillStyle = '#1E2440';
      ctx.fillText('Batch: MX204 · DAR No: 271-402-067', 42, 215);
    }
  }

  const dataUrl = canvas.toDataURL('image/webp', 0.82);
  const rawBase64 = stripDataUrlPrefix(dataUrl);
  const approxBytes = Math.round((rawBase64.length * 3) / 4);

  return {
    id: `sample_${slotType}_${Date.now()}_${Math.random()
      .toString(36)
      .slice(2, 6)}`,
    slotType,
    label:
      slotType === 'PRESCRIPTION'
        ? 'Sample_Prescription_Rx.webp'
        : 'Sample_Maxpro_20mg_Strip.webp',
    previewUrl: dataUrl,
    base64DataUrl: dataUrl,
    base64Data: rawBase64,
    mimeType: 'image/webp',
    originalSizeBytes: approxBytes * 4,
    compressedSizeBytes: approxBytes,
    compressionRatioPercent: 75,
    qualityCheck: {
      status: 'GOOD',
      sharpnessScore: 240,
      glarePercent: 0,
    },
  };
}

/**
 * Maximum combined compressed payload size (3.2 MB) to prevent 413 Request Entity Too Large errors.
 */
export const MAX_COMBINED_PAYLOAD_BYTES = Math.floor(3.2 * 1024 * 1024); // 3,355,443 bytes
export const MAX_SINGLE_RAW_IMAGE_BYTES = 25 * 1024 * 1024; // 25 MB raw image before WebP compression
export const MAX_SINGLE_VIDEO_BYTES = Math.floor(3.0 * 1024 * 1024); // 3.0 MB silent 8s video cap

export const FILE_TOO_LARGE_MESSAGE_EN =
  'File is too large. Please upload up to 12 photos or a short 8-second clip.';
export const FILE_TOO_LARGE_MESSAGE_BN =
  'ফাইলটি অনেক বড়। অনুগ্রহ করে সর্বোচ্চ ১২টি ছবি অথবা ৮ সেকেন্ডের ছোট ভিডিও আপলোড করুন।';

export interface UploadValidationResult {
  valid: boolean;
  reason?: 'UNSUPPORTED_TYPE' | 'FILE_TOO_LARGE' | 'PAYLOAD_EXCEEDED';
  messageEn?: string;
  messageBn?: string;
  errorEn?: string;
  errorBn?: string;
  errorMessage?: string;
  totalBytes?: number;
}

/**
 * Validates an individual file before processing to reject unsupported file formats or huge raw videos/files.
 */
export function validateUploadFileCandidate(
  file: {
    type?: string;
    size?: number;
    name?: string;
  },
  secondArg: 'bn' | 'en' | 'image' | 'video' = 'en'
): UploadValidationResult {
  const mime = (file.type || '').toLowerCase();
  const name = (file.name || '').toLowerCase();
  const size = typeof file.size === 'number' ? file.size : 0;
  const language: 'bn' | 'en' = secondArg === 'bn' ? 'bn' : 'en';
  const localizedMsg =
    language === 'bn' ? FILE_TOO_LARGE_MESSAGE_BN : FILE_TOO_LARGE_MESSAGE_EN;

  const isImage =
    mime.startsWith('image/') ||
    /\.(jpg|jpeg|png|webp|heic|heif|bmp)$/i.test(name);
  const isVideo =
    mime.startsWith('video/') || /\.(mp4|webm|mov|m4v)$/i.test(name);

  if (!isImage && !isVideo) {
    return {
      valid: false,
      reason: 'UNSUPPORTED_TYPE',
      messageEn: FILE_TOO_LARGE_MESSAGE_EN,
      messageBn: FILE_TOO_LARGE_MESSAGE_BN,
      errorEn: FILE_TOO_LARGE_MESSAGE_EN,
      errorBn: FILE_TOO_LARGE_MESSAGE_BN,
      errorMessage: localizedMsg,
    };
  }

  if (isVideo && size > MAX_SINGLE_VIDEO_BYTES) {
    return {
      valid: false,
      reason: 'FILE_TOO_LARGE',
      messageEn: FILE_TOO_LARGE_MESSAGE_EN,
      messageBn: FILE_TOO_LARGE_MESSAGE_BN,
      errorEn: FILE_TOO_LARGE_MESSAGE_EN,
      errorBn: FILE_TOO_LARGE_MESSAGE_BN,
      errorMessage: localizedMsg,
    };
  }

  if (isImage && size > MAX_SINGLE_RAW_IMAGE_BYTES) {
    return {
      valid: false,
      reason: 'FILE_TOO_LARGE',
      messageEn: FILE_TOO_LARGE_MESSAGE_EN,
      messageBn: FILE_TOO_LARGE_MESSAGE_BN,
      errorEn: FILE_TOO_LARGE_MESSAGE_EN,
      errorBn: FILE_TOO_LARGE_MESSAGE_BN,
      errorMessage: localizedMsg,
    };
  }

  return { valid: true, totalBytes: size };
}

export type MediaPayloadItemLike = {
  base64Data?: string;
  base64DataUrl?: string;
  sizeBytes?: number;
  compressedSizeBytes?: number;
};

export type MediaPayloadInput =
  | MediaPayloadItemLike[]
  | {
      photos?: MediaPayloadItemLike[];
      silentVideo?: { base64Data?: string } | null;
      voiceAudio?: { base64Data?: string } | null;
    };

/**
 * Estimates total binary bytes across compressed photos + optional silent video clip + audio
 * and enforces the strict 3.2 MB combined limit before sending to API routes.
 */
export function validateCombinedPayloadSize(
  itemsOrBundle: MediaPayloadInput,
  secondArg?: number | string,
  language: 'bn' | 'en' = 'en'
): UploadValidationResult {
  const maxCount = typeof secondArg === 'number' ? secondArg : 12;
  const extraVideoBase64 =
    typeof secondArg === 'string' && secondArg.length > 0
      ? secondArg
      : undefined;
  const localizedMsg =
    language === 'bn' ? FILE_TOO_LARGE_MESSAGE_BN : FILE_TOO_LARGE_MESSAGE_EN;

  const items: MediaPayloadItemLike[] = Array.isArray(itemsOrBundle)
    ? itemsOrBundle
    : Array.isArray(itemsOrBundle.photos)
      ? itemsOrBundle.photos
      : [];

  if (items.length > maxCount) {
    return {
      valid: false,
      reason: 'PAYLOAD_EXCEEDED',
      messageEn: FILE_TOO_LARGE_MESSAGE_EN,
      messageBn: FILE_TOO_LARGE_MESSAGE_BN,
      errorEn: FILE_TOO_LARGE_MESSAGE_EN,
      errorBn: FILE_TOO_LARGE_MESSAGE_BN,
      errorMessage: localizedMsg,
    };
  }

  let totalBytes = 0;
  for (const item of items) {
    if (typeof item.sizeBytes === 'number' && item.sizeBytes > 0) {
      totalBytes += item.sizeBytes;
    } else if (
      typeof item.compressedSizeBytes === 'number' &&
      item.compressedSizeBytes > 0
    ) {
      totalBytes += item.compressedSizeBytes;
    } else if (
      typeof item.base64Data === 'string' &&
      item.base64Data.length > 0
    ) {
      const stripped = stripDataUrlPrefix(item.base64Data);
      totalBytes += Math.ceil((stripped.length * 3) / 4);
    } else if (
      typeof item.base64DataUrl === 'string' &&
      item.base64DataUrl.length > 0
    ) {
      const stripped = stripDataUrlPrefix(item.base64DataUrl);
      totalBytes += Math.ceil((stripped.length * 3) / 4);
    }
  }

  if (!Array.isArray(itemsOrBundle)) {
    const bundleVid = itemsOrBundle.silentVideo?.base64Data;
    if (bundleVid) {
      const stripped = stripDataUrlPrefix(bundleVid);
      totalBytes += Math.ceil((stripped.length * 3) / 4);
    }
    const bundleAud = itemsOrBundle.voiceAudio?.base64Data;
    if (bundleAud) {
      const stripped = stripDataUrlPrefix(bundleAud);
      totalBytes += Math.ceil((stripped.length * 3) / 4);
    }
  }

  if (extraVideoBase64) {
    const strippedVid = stripDataUrlPrefix(extraVideoBase64);
    totalBytes += Math.ceil((strippedVid.length * 3) / 4);
  }

  if (totalBytes > MAX_COMBINED_PAYLOAD_BYTES) {
    return {
      valid: false,
      reason: 'PAYLOAD_EXCEEDED',
      messageEn: FILE_TOO_LARGE_MESSAGE_EN,
      messageBn: FILE_TOO_LARGE_MESSAGE_BN,
      errorEn: FILE_TOO_LARGE_MESSAGE_EN,
      errorBn: FILE_TOO_LARGE_MESSAGE_BN,
      errorMessage: localizedMsg,
      totalBytes,
    };
  }

  return { valid: true, totalBytes };
}

/**
 * Dynamically detects a supported MediaRecorder video MIME type (`video/webm` or `video/mp4`)
 * across Android Chrome, desktop browsers, and iOS Safari. Returns null if MediaRecorder is unavailable.
 */
export function detectSupportedVideoMimeType(): string | null {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
    return null;
  }

  const candidates = [
    'video/webm;codecs=vp8',
    'video/webm;codecs=vp9',
    'video/webm',
    'video/mp4;codecs=avc1',
    'video/mp4',
  ];

  if (typeof MediaRecorder.isTypeSupported === 'function') {
    for (const mime of candidates) {
      try {
        if (MediaRecorder.isTypeSupported(mime)) {
          return mime;
        }
      } catch {
        // Ignore and try next candidate
      }
    }
  }

  return 'video/webm';
}

/**
 * Maximum serialized JSON HTTP body size (3.8 MB) to stay safely under
 * Vercel Hobby's 4.5 MB request body limit after Base64 + JSON overhead.
 */
export const MAX_SERIALIZED_JSON_PAYLOAD_BYTES = Math.floor(3.8 * 1024 * 1024);

/**
 * Measures the exact UTF-8 byte length of a serialized JSON body using `new Blob([jsonBody]).size`
 * in browsers (with a UTF-8 TextEncoder/Buffer fallback in Node tests).
 */
export function measureSerializedJsonBytes(jsonBody: string): number {
  if (!jsonBody) return 0;
  if (typeof Blob !== 'undefined') {
    try {
      return new Blob([jsonBody]).size;
    } catch {
      // Fall through to TextEncoder
    }
  }
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(jsonBody).byteLength;
  }
  return jsonBody.length;
}

export interface SerializablePhotoInput {
  id?: string;
  base64Data: string;
  mimeType?: string;
}

/**
 * Re-compresses a Base64 photo at smaller dimensions and lower WebP quality via HTML5 Canvas.
 * Returns the original photo if running in a non-browser environment or if Canvas fails.
 */
async function recompressBase64Photo(
  photo: SerializablePhotoInput,
  maxDimension: number,
  quality: number
): Promise<SerializablePhotoInput> {
  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    !photo.base64Data
  ) {
    return photo;
  }

  try {
    const mime = photo.mimeType || 'image/webp';
    const dataUrl = photo.base64Data.startsWith('data:')
      ? photo.base64Data
      : `data:${mime};base64,${photo.base64Data}`;
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const { blob: smallerBlob } = await compressViaCanvasWebP(
      blob,
      maxDimension,
      quality
    );
    const smallerBase64 = await blobToBase64(smallerBlob);
    if (smallerBase64 && smallerBase64.length < photo.base64Data.length) {
      return {
        ...photo,
        base64Data: smallerBase64,
        mimeType: 'image/webp',
      };
    }
  } catch {
    // Keep original photo if recompression is unsupported
  }

  return photo;
}

export interface EnsureJsonPayloadResult {
  ok: boolean;
  jsonBody: string;
  byteSize: number;
  recompressed: boolean;
  errorEn?: string;
  errorBn?: string;
}

/**
 * Verifies that the serialized JSON request body stays under 3.8 MB (`new Blob([jsonBody]).size`).
 * If it exceeds 3.8 MB and photos are attached, progressively re-compresses the photos at lower
 * resolution/quality before warning the user cleanly instead of triggering an HTTP 413 error.
 */
export async function ensureJsonPayloadUnderLimit<
  TPhoto extends SerializablePhotoInput,
>(options: {
  photos: TPhoto[];
  buildBody: (photos: TPhoto[]) => unknown;
  maxBytes?: number;
}): Promise<EnsureJsonPayloadResult> {
  const maxBytes = options.maxBytes ?? MAX_SERIALIZED_JSON_PAYLOAD_BYTES;
  let currentPhotos = options.photos;
  let jsonBody = JSON.stringify(options.buildBody(currentPhotos));
  let byteSize = measureSerializedJsonBytes(jsonBody);

  if (byteSize <= maxBytes) {
    return { ok: true, jsonBody, byteSize, recompressed: false };
  }

  if (currentPhotos.length > 0) {
    const passes: Array<{ maxDim: number; quality: number }> = [
      { maxDim: 768, quality: 0.56 },
      { maxDim: 600, quality: 0.42 },
    ];

    for (const pass of passes) {
      currentPhotos = (await Promise.all(
        currentPhotos.map((p) =>
          recompressBase64Photo(p, pass.maxDim, pass.quality)
        )
      )) as TPhoto[];
      jsonBody = JSON.stringify(options.buildBody(currentPhotos));
      byteSize = measureSerializedJsonBytes(jsonBody);
      if (byteSize <= maxBytes) {
        return { ok: true, jsonBody, byteSize, recompressed: true };
      }
    }
  }

  return {
    ok: false,
    jsonBody,
    byteSize,
    recompressed: currentPhotos !== options.photos,
    errorEn: FILE_TOO_LARGE_MESSAGE_EN,
    errorBn: FILE_TOO_LARGE_MESSAGE_BN,
  };
}
