'use client';

import React, { useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Pill,
  RefreshCw,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  compressMedicalImageFile,
  formatBytes,
  validateUploadFileCandidate,
  validateCombinedPayloadSize,
  FILE_TOO_LARGE_MESSAGE_EN,
  FILE_TOO_LARGE_MESSAGE_BN,
} from '@/lib/media-preprocessor';
import { cn } from '@/lib/utils';
import type { CompressedImageItem, UploadSlotType } from '@/types/medical';

interface SmartUploadTrayProps {
  images: CompressedImageItem[];
  onChange?: (images: CompressedImageItem[]) => void;
  onImagesChange?: (images: CompressedImageItem[]) => void;
  maxImages?: number;
  language?: 'bn' | 'en';
}

const SLOT_SHORT_LABELS: Record<
  UploadSlotType,
  { en: string; bn: string }
> = {
  PRESCRIPTION: { en: 'Rx', bn: 'প্রেসক্রিপশন' },
  MEDICINE_STRIP: { en: 'Strip', bn: 'পাতা' },
  LAB_REPORT: { en: 'Test', bn: 'টেস্ট' },
};

/**
 * Concentric-Ring Camera & Multi-Photo Upload Studio with 5ms Client-Side Quality Pre-Check
 * - Smooth counter-rotating orbital rings with satellite node markers
 * - Centered `w-36 h-36 rounded-full bg-[#133829] text-white` camera button
 * - Below the concentric circle, renders uploaded photo thumbnails as clean white `rounded-2xl` cards
 * - Displays `#B46914` amber warning banner (`bg-[#FBF0D1] text-[#8A4D0B] rounded-xl px-3 py-2 text-xs font-medium`)
 *   with a 1-tap "Replace" button whenever `item.qualityCheck.status !== "GOOD"`
 */
export function SmartUploadTray({
  images,
  onChange,
  onImagesChange,
  maxImages = 12,
  language = 'en',
}: SmartUploadTrayProps) {
  const [isCompressing, setIsCompressing] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [replacingId, setReplacingId] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] =
    useState<CompressedImageItem | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);

  const emitChange = (next: CompressedImageItem[]) => {
    onChange?.(next);
    onImagesChange?.(next);
  };

  const handleFilesSelected = async (files: FileList | File[]) => {
    const fileArray = Array.from(files);
    if (fileArray.length === 0) return;

    if (images.length + fileArray.length > maxImages) {
      setStatusNote(
        language === 'bn'
          ? FILE_TOO_LARGE_MESSAGE_BN
          : FILE_TOO_LARGE_MESSAGE_EN
      );
    }

    const remainingSlots = maxImages - images.length;
    if (remainingSlots <= 0) {
      setStatusNote(
        language === 'bn'
          ? FILE_TOO_LARGE_MESSAGE_BN
          : FILE_TOO_LARGE_MESSAGE_EN
      );
      return;
    }

    const validFiles: File[] = [];
    for (const file of fileArray.slice(0, remainingSlots)) {
      const check = validateUploadFileCandidate(file, 'image');
      if (!check.valid) {
        setStatusNote(
          language === 'bn'
            ? check.errorBn || FILE_TOO_LARGE_MESSAGE_BN
            : check.errorEn || FILE_TOO_LARGE_MESSAGE_EN
        );
        continue;
      }
      validFiles.push(file);
    }

    if (validFiles.length === 0) return;

    setIsCompressing(true);
    setStatusNote(null);

    try {
      const processed: CompressedImageItem[] = [];
      for (let i = 0; i < validFiles.length; i++) {
        const file = validFiles[i];
        const fallbackHint: UploadSlotType =
          images.length + i === 0 ? 'PRESCRIPTION' : 'MEDICINE_STRIP';
        const item = await compressMedicalImageFile(file, fallbackHint);
        processed.push(item);
      }

      const candidateImages = [...images, ...processed];
      const payloadCheck = validateCombinedPayloadSize({
        photos: candidateImages.map((img) => ({
          base64Data: img.base64Data,
          compressedSizeBytes: img.compressedSizeBytes,
        })),
      });

      if (!payloadCheck.valid) {
        setStatusNote(
          language === 'bn'
            ? payloadCheck.errorBn || FILE_TOO_LARGE_MESSAGE_BN
            : payloadCheck.errorEn || FILE_TOO_LARGE_MESSAGE_EN
        );
        return;
      }

      emitChange(candidateImages);
    } catch {
      setStatusNote(
        language === 'bn'
          ? 'ছবি প্রসেস করা যায়নি। আবার চেষ্টা করুন।'
          : 'Could not process image. Please try again.'
      );
    } finally {
      setIsCompressing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleReplaceFileSelected = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file || !replacingId) return;

    const check = validateUploadFileCandidate(file, 'image');
    if (!check.valid) {
      setStatusNote(
        language === 'bn'
          ? check.errorBn || FILE_TOO_LARGE_MESSAGE_BN
          : check.errorEn || FILE_TOO_LARGE_MESSAGE_EN
      );
      setReplacingId(null);
      return;
    }

    const targetItem = images.find((img) => img.id === replacingId);
    const fallbackSlot: UploadSlotType = targetItem?.slotType || 'PRESCRIPTION';

    setIsCompressing(true);
    setStatusNote(null);

    try {
      const newItem = await compressMedicalImageFile(file, fallbackSlot);
      const nextImages = images.map((img) =>
        img.id === replacingId ? newItem : img
      );
      const payloadCheck = validateCombinedPayloadSize({
        photos: nextImages.map((img) => ({
          base64Data: img.base64Data,
          compressedSizeBytes: img.compressedSizeBytes,
        })),
      });
      if (!payloadCheck.valid) {
        setStatusNote(
          language === 'bn'
            ? payloadCheck.errorBn || FILE_TOO_LARGE_MESSAGE_BN
            : payloadCheck.errorEn || FILE_TOO_LARGE_MESSAGE_EN
        );
        return;
      }
      emitChange(nextImages);
    } catch {
      setStatusNote(
        language === 'bn'
          ? 'ছবি পরিবর্তন করা যায়নি। আবার চেষ্টা করুন।'
          : 'Could not replace image. Please try again.'
      );
    } finally {
      setIsCompressing(false);
      setReplacingId(null);
      if (replaceInputRef.current) {
        replaceInputRef.current.value = '';
      }
    }
  };

  const handleTriggerUpload = () => {
    if (images.length >= maxImages) {
      setStatusNote(
        language === 'bn'
          ? FILE_TOO_LARGE_MESSAGE_BN
          : FILE_TOO_LARGE_MESSAGE_EN
      );
      return;
    }
    fileInputRef.current?.click();
  };

  const handleTriggerReplace = (id: string) => {
    setReplacingId(id);
    replaceInputRef.current?.click();
  };

  const handleRemoveImage = (id: string) => {
    emitChange(images.filter((img) => img.id !== id));
  };

  const cycleSlotType = (img: CompressedImageItem) => {
    const order: UploadSlotType[] = [
      'PRESCRIPTION',
      'MEDICINE_STRIP',
      'LAB_REPORT',
    ];
    const nextIdx = (order.indexOf(img.slotType) + 1) % order.length;
    emitChange(
      images.map((item) =>
        item.id === img.id ? { ...item, slotType: order[nextIdx] } : item
      )
    );
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragOver(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          void handleFilesSelected(e.dataTransfer.files);
        }
      }}
      className={cn(
        'relative flex flex-col items-center justify-center py-4 px-2 sm:px-5 w-full transition-all duration-200 rounded-2xl',
        isDragOver && 'ring-2 ring-[#133829]/40 bg-[#EAF0EC]/40'
      )}
    >
      {/* Ambient Breathing Radial Aura Behind the Rings */}
      <motion.div
        aria-hidden="true"
        animate={{ scale: [0.95, 1.08, 0.95], opacity: [0.25, 0.45, 0.25] }}
        transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
        className="pointer-events-none absolute h-56 w-56 rounded-full bg-[radial-gradient(circle,rgba(19,56,41,0.06)_0%,rgba(234,240,236,0)_70%)]"
      />

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={(e) => e.target.files && handleFilesSelected(e.target.files)}
        className="hidden"
        aria-label="Upload prescription, medicine strip, or test report photos"
      />

      <input
        ref={replaceInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => void handleReplaceFileSelected(e.target.files)}
        className="hidden"
        aria-label="Replace selected medical photo"
      />

      {/* Concentric Orbital Rings + Center Deep Forest Camera Button */}
      <div className="relative flex h-60 w-60 items-center justify-center">
        {/* Outer Ring (w-60 h-60) with slow orbital rotation & satellite dot */}
        <motion.div
          aria-hidden="true"
          animate={{ rotate: 360, scale: [1, 1.02, 1] }}
          transition={{
            rotate: { duration: 26, repeat: Infinity, ease: 'linear' },
            scale: { duration: 4.2, repeat: Infinity, ease: 'easeInOut' },
          }}
          className="pointer-events-none absolute h-60 w-60 rounded-full border border-[#CCD9D2]/90"
        >
          <span className="absolute -top-1 left-1/2 -translate-x-1/2 h-2 w-2 rounded-full bg-[#133829]/35 ring-4 ring-white/60" />
        </motion.div>

        {/* Middle Ring (w-48 h-48) with counter-rotation & subtle node */}
        <motion.div
          aria-hidden="true"
          animate={{ rotate: -360, scale: [1, 1.03, 1] }}
          transition={{
            rotate: { duration: 18, repeat: Infinity, ease: 'linear' },
            scale: {
              duration: 3.4,
              repeat: Infinity,
              ease: 'easeInOut',
              delay: 0.4,
            },
          }}
          className="pointer-events-none absolute h-48 w-48 rounded-full border border-[#C2D2CA]"
        >
          <span className="absolute bottom-2 right-5 h-1.5 w-1.5 rounded-full bg-[#133829]/45" />
        </motion.div>

        {/* Soft Ripple Ring on Hover/Idle */}
        <motion.div
          aria-hidden="true"
          animate={{ scale: [1, 1.16], opacity: [0.28, 0] }}
          transition={{ duration: 2.8, repeat: Infinity, ease: 'easeOut' }}
          className="pointer-events-none absolute h-36 w-36 rounded-full border border-[#133829]/30"
        />

        {/* Center Camera Button (w-36 h-36) */}
        <motion.button
          type="button"
          whileHover={{ scale: 1.04, y: -2 }}
          whileTap={{ scale: 0.96 }}
          transition={{ type: 'spring', stiffness: 420, damping: 24 }}
          onClick={handleTriggerUpload}
          disabled={isCompressing}
          className="group relative z-10 flex h-36 w-36 flex-col items-center justify-center gap-2 overflow-hidden rounded-full bg-[#133829] text-white shadow-[0_14px_30px_-8px_rgba(19,56,41,0.45)] cursor-pointer disabled:opacity-70"
        >
          {/* Subtle internal top lens reflection */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-4 top-1.5 h-8 rounded-full bg-gradient-to-b from-white/15 to-transparent opacity-80 group-hover:opacity-100 transition-opacity"
          />
          {isCompressing ? (
            <motion.span
              animate={{ rotate: [-15, 15, -15], scale: [0.95, 1.08, 0.95] }}
              transition={{ duration: 0.9, repeat: Infinity, ease: 'easeInOut' }}
              className="inline-flex"
            >
              <Pill className="h-7 w-7 text-white" />
            </motion.span>
          ) : (
            <Camera className="h-7 w-7 stroke-[1.8] transition-transform duration-200 group-hover:scale-110" />
          )}
          <span className="text-sm font-semibold tracking-tight">
            {language === 'bn' ? 'ছবি যোগ করুন' : 'Add photos'}
          </span>
          {images.length > 0 && (
            <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums">
              {images.length} / {maxImages}
            </span>
          )}
        </motion.button>
      </div>

      {/* Centered Caption Below Concentric Rings */}
      <p className="mt-3 text-center text-xs font-medium text-[#5C6C64]">
        {language === 'bn'
          ? 'আপনার প্রেসক্রিপশন · ঔষধের পাতা · টেস্ট রিপোর্ট আপলোড করুন'
          : 'Upload your prescription · strips · test report'}
      </p>

      {statusNote && (
        <p className="mt-2 text-center text-xs font-medium text-[#B46914]">
          {statusNote}
        </p>
      )}

      {/* Uploaded Photo Thumbnails as Clean White rounded-2xl Cards Below the Circle */}
      <AnimatePresence>
        {images.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            className="mt-4 w-full relative z-10 space-y-2.5"
          >
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-semibold text-[#53645C] tabular-nums">
                {language === 'bn'
                  ? `${images.length}টি ছবি যুক্ত (${maxImages}টির মধ্যে)`
                  : `${images.length} of ${maxImages} photos added`}
              </span>
              <button
                type="button"
                onClick={handleTriggerUpload}
                className="text-xs font-semibold text-[#133829] hover:underline cursor-pointer"
              >
                {language === 'bn' ? '+ আরও যোগ করুন' : '+ Add more'}
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              <AnimatePresence mode="popLayout">
                {images.map((img, idx) => {
                  const slotLabel =
                    language === 'bn'
                      ? SLOT_SHORT_LABELS[img.slotType].bn
                      : SLOT_SHORT_LABELS[img.slotType].en;
                  const quality = img.qualityCheck;
                  const hasWarning = quality && quality.status !== 'GOOD';
                  const warningText =
                    language === 'bn'
                      ? quality?.warningBn || quality?.warningEn
                      : quality?.warningEn || quality?.warningBn;

                  return (
                    <motion.div
                      key={img.id}
                      layout
                      initial={{ opacity: 0, scale: 0.96 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.92 }}
                      transition={{ duration: 0.16 }}
                      className={cn(
                        'flex flex-col gap-2 rounded-2xl bg-white border p-3 shadow-2xs transition-colors',
                        hasWarning ? 'border-[#B46914]/45' : 'border-[#E4EAE6]'
                      )}
                    >
                      <div className="flex items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <button
                            type="button"
                            onClick={() => setLightboxImage(img)}
                            className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-[#E4EAE6] bg-[#F4F6F4] cursor-pointer group"
                            aria-label={`Preview photo ${idx + 1}`}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={img.previewUrl}
                              alt={img.label}
                              className="h-full w-full object-cover"
                            />
                            <span className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 group-hover:opacity-100 transition-opacity">
                              <ZoomIn className="h-3.5 w-3.5 text-white" />
                            </span>
                          </button>

                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() => cycleSlotType(img)}
                                title="Tap to change type"
                                className="rounded-full bg-[#EAF0EC] px-2.5 py-0.5 text-[11px] font-semibold text-[#133829] cursor-pointer"
                              >
                                {slotLabel}
                              </button>

                              {!hasWarning && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#DFF5E8] px-2 py-0.5 text-[11px] font-medium text-[#157F4B]">
                                  <CheckCircle2 className="h-3 w-3" />
                                  <span>
                                    {language === 'bn' ? 'স্পষ্ট' : 'Clear'}
                                  </span>
                                </span>
                              )}

                              <span className="text-[11px] text-[#687870] tabular-nums">
                                {formatBytes(img.compressedSizeBytes)}
                              </span>
                            </div>

                            <p className="truncate text-xs font-medium text-[#111815]">
                              {img.label}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {!hasWarning && (
                            <button
                              type="button"
                              onClick={() => handleTriggerReplace(img.id)}
                              aria-label={`Replace photo ${idx + 1}`}
                              className="rounded-xl px-2 py-1 text-[11px] font-semibold text-[#53645C] hover:bg-[#EAF0EC] hover:text-[#133829] transition-colors cursor-pointer"
                            >
                              {language === 'bn' ? 'পরিবর্তন' : 'Replace'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveImage(img.id)}
                            aria-label={`Remove photo ${idx + 1}`}
                            className="rounded-full p-1.5 text-[#687870] hover:bg-[#FDE2E2] hover:text-[#C53030] transition-colors cursor-pointer"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      {hasWarning && (
                        <div className="bg-[#FBF0D1] text-[#8A4D0B] border border-[#B46914]/25 rounded-xl px-3 py-2 text-xs font-medium flex items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2 min-w-0">
                            <AlertTriangle className="h-4 w-4 text-[#B46914] shrink-0" />
                            <span className="leading-snug">{warningText}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleTriggerReplace(img.id)}
                            disabled={isCompressing}
                            aria-label={`Replace blurry or glared photo ${idx + 1}`}
                            className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-[#B46914] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#96560F] transition-colors cursor-pointer disabled:opacity-60"
                          >
                            <RefreshCw className="h-3 w-3" />
                            <span>
                              {language === 'bn' ? 'পরিবর্তন' : 'Replace'}
                            </span>
                          </button>
                        </div>
                      )}
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Lightbox Modal */}
      {typeof document !== 'undefined' &&
        lightboxImage &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Photo Zoom Preview"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
            onClick={() => setLightboxImage(null)}
          >
            <div
              className="max-h-[90vh] max-w-xl overflow-hidden rounded-3xl bg-white border border-[#E4EAE6] p-3 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-2 pb-2">
                <span className="text-xs font-semibold text-[#111815] tabular-nums">
                  {lightboxImage.label} ·{' '}
                  {formatBytes(lightboxImage.compressedSizeBytes)}
                </span>
                <button
                  type="button"
                  onClick={() => setLightboxImage(null)}
                  className="rounded-full bg-[#EAF0EC] p-1.5 text-[#133829] cursor-pointer"
                  aria-label="Close preview"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lightboxImage.previewUrl}
                alt={lightboxImage.label}
                className="max-h-[78vh] w-auto rounded-2xl object-contain mx-auto"
              />
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

