'use client';

import React, { useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Camera,
  Upload,
  FileText,
  Pill,
  FlaskConical,
  Trash2,
  ZoomIn,
  X,
  Zap,
  Sparkles,
  Loader2,
} from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { Camera as CapacitorCamera, CameraResultType, CameraSource } from '@capacitor/camera';
import {
  GlassCard,
  GlassButton,
  LIQUID_SPRING,
} from '@/components/ui/liquid-glass';
import {
  compressMedicalImage,
  formatBytes,
} from '@/lib/media-preprocessor';
import type { CompressedMediaItem } from '@/types/kurenix';

const MAX_PHOTOS = 4;

export interface SmartUploadTrayProps {
  items: CompressedMediaItem[];
  onItemsChange: (items: CompressedMediaItem[]) => void;
}

/**
 * Generates a realistic high-resolution synthetic medical image (Prescription or Medicine Strip)
 * on an HTML5 canvas so users can test the real client-side WebP compression pipeline with 1 tap.
 */
async function createSyntheticMedicalFile(
  kind: 'prescription' | 'strip'
): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = 1400;
  canvas.height = 1050;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Crisp clinical paper or metallic foil background
    ctx.fillStyle = kind === 'prescription' ? '#f8fafc' : '#e2e8f0';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle texture lines so the raw image is ~350KB+ before WebP compression
    for (let y = 0; y < canvas.height; y += 6) {
      ctx.fillStyle =
        y % 12 === 0 ? 'rgba(124, 58, 237, 0.06)' : 'rgba(15, 23, 42, 0.04)';
      ctx.fillRect(0, y, canvas.width, 2);
    }

    ctx.fillStyle = '#7c3aed';
    ctx.fillRect(60, 60, canvas.width - 120, 110);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 38px sans-serif';
    ctx.fillText(
      kind === 'prescription'
        ? 'DHAKA MEDICAL SPECIALIST CHAMBER — Rx PRESCRIPTION'
        : 'HEALTHCARE PHARMACEUTICALS LTD — FOIL STRIP',
      95,
      128
    );

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 46px sans-serif';
    if (kind === 'prescription') {
      ctx.fillText('Patient: Amma (52F) · Dx: GERD & Type-2 Diabetes', 95, 270);
      ctx.font = 'bold 42px monospace';
      ctx.fillText('1. Cap. Sergel 20 mg — 1+0+1 (30 mins before meal)', 95, 380);
      ctx.fillText('2. Tab. Napa Extend 665 mg — 1+0+1 (for fever/pain)', 95, 465);
      ctx.fillText('3. Tab. Bizoran 5/20 mg — 0+0+1 (after dinner)', 95, 550);
      ctx.fillStyle = '#6d28d9';
      ctx.font = '34px sans-serif';
      ctx.fillText('Lab Note: S. Creatinine 1.6 mg/dL · Avoid NSAIDs', 95, 670);
    } else {
      ctx.fillText('Maxpro 20 mg Tablet (Esomeprazole 20 mg)', 95, 290);
      ctx.font = 'bold 40px monospace';
      ctx.fillText('Dispensed Strip · Mfg: Renata Limited', 95, 385);
      ctx.fillText('Strength: 20 mg · DAR No: 271-402-018', 95, 470);
      ctx.fillStyle = '#b45309';
      ctx.font = '34px sans-serif';
      ctx.fillText(
        'Pharmacy Brand Substitution Check: Same Generic as Sergel 20 mg',
        95,
        580
      );
    }
  }

  const pngBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to create demo blob'))),
      'image/png',
      1.0
    );
  });

  const fileName =
    kind === 'prescription'
      ? 'dr_prescription_dhaka_rx.png'
      : 'dispensed_medicine_strip_maxpro_20mg.png';

  return new File([pngBlob], fileName, {
    type: 'image/png',
    lastModified: Date.now(),
  });
}

export function SmartUploadTray({
  items,
  onItemsChange,
}: SmartUploadTrayProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [isCompressing, setIsCompressing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [zoomedItem, setZoomedItem] = useState<CompressedMediaItem | null>(null);

  const processFiles = async (selectedFiles: File[]) => {
    setErrorMessage(null);
    const remainingSlots = MAX_PHOTOS - items.length;
    if (remainingSlots <= 0) {
      setErrorMessage(
        'সর্বোচ্চ ৪টি ছবি একসাথে দেওয়া যাবে (Maximum 4 photos allowed at once).'
      );
      return;
    }

    const validImageFiles = selectedFiles
      .filter((f) => f.type.startsWith('image/') || /\.(jpg|jpeg|png|webp|heic)$/i.test(f.name))
      .slice(0, remainingSlots);

    if (validImageFiles.length === 0) {
      setErrorMessage('অনুগ্রহ করে বৈধ ছবির ফাইল (JPG, PNG, WebP) নির্বাচন করুন।');
      return;
    }

    setIsCompressing(true);
    try {
      const startIndex = items.length;
      const compressedBatch = await Promise.all(
        validImageFiles.map((file, idx) =>
          compressMedicalImage(file, startIndex + idx)
        )
      );
      onItemsChange([...items, ...compressedBatch]);
    } catch {
      setErrorMessage('ছবি অপ্টিমাইজ করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
    } finally {
      setIsCompressing(false);
    }
  };

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const filesArray = Array.from(e.target.files);
    e.target.value = '';
    await processFiles(filesArray);
  };

  const handleNativeOrWebCamera = async () => {
    setErrorMessage(null);
    if (items.length >= MAX_PHOTOS) {
      setErrorMessage('সর্বোচ্চ ৪টি ছবি যোগ করা হয়েছে।');
      return;
    }

    if (Capacitor.isNativePlatform()) {
      try {
        const photo = await CapacitorCamera.getPhoto({
          quality: 85,
          allowEditing: false,
          resultType: CameraResultType.Uri,
          source: CameraSource.Prompt,
        });

        if (photo.webPath) {
          const response = await fetch(photo.webPath);
          const blob = await response.blob();
          const nativeFile = new File(
            [blob],
            `camera_capture_${Date.now()}.${photo.format || 'jpg'}`,
            { type: `image/${photo.format || 'jpeg'}` }
          );
          await processFiles([nativeFile]);
          return;
        }
      } catch {
        // Fallback to standard file input if user cancels or permission falls back
      }
    }

    cameraInputRef.current?.click();
  };

  const handleLoadSamplePhotos = async () => {
    setErrorMessage(null);
    setIsCompressing(true);
    try {
      const [rxFile, stripFile] = await Promise.all([
        createSyntheticMedicalFile('prescription'),
        createSyntheticMedicalFile('strip'),
      ]);
      const compressedBatch = await Promise.all([
        compressMedicalImage(rxFile, 0),
        compressMedicalImage(stripFile, 1),
      ]);
      // Clean up old object URLs
      items.forEach((old) => URL.revokeObjectURL(old.previewUrl));
      onItemsChange(compressedBatch);
    } catch {
      setErrorMessage('ডেমো ছবি তৈরি করতে সমস্যা হয়েছে।');
    } finally {
      setIsCompressing(false);
    }
  };

  const handleRemoveItem = (id: string) => {
    const target = items.find((item) => item.id === id);
    if (target) {
      URL.revokeObjectURL(target.previewUrl);
    }
    onItemsChange(items.filter((item) => item.id !== id));
  };

  const totalOriginalBytes = items.reduce((acc, item) => acc + item.originalSizeBytes, 0);
  const totalCompressedBytes = items.reduce(
    (acc, item) => acc + item.compressedSizeBytes,
    0
  );
  const savingsPercent =
    totalOriginalBytes > 0
      ? Math.max(
          0,
          Math.round(((totalOriginalBytes - totalCompressedBytes) / totalOriginalBytes) * 100)
        )
      : 0;

  return (
    <>
      <GlassCard className="p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              <Camera className="h-5 w-5 text-violet-600 shrink-0" />
              <span>Unified Smart Photo Tray · এক জায়গায় ১–৪টি ছবি দিন</span>
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Upload your Prescription, Medicine Foil Strips, or Lab Reports together in any order.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-violet-800 dosage-num">
              {items.length} / {MAX_PHOTOS} Photos
            </span>
            <GlassButton
              size="sm"
              variant="secondary"
              leftIcon={<Sparkles className="h-3.5 w-3.5 text-violet-600" />}
              isLoading={isCompressing}
              onClick={handleLoadSamplePhotos}
            >
              Load Sample Rx + Strip
            </GlassButton>
          </div>
        </div>

        {/* Hidden File Inputs for Gallery & Direct Camera Capture */}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*"
          onChange={handleFileInputChange}
          className="sr-only"
          aria-label="Upload prescription, medicine strip, or lab report photos"
        />
        <input
          ref={cameraInputRef}
          type="file"
          multiple
          accept="image/*"
          capture="environment"
          onChange={handleFileInputChange}
          className="sr-only"
          aria-label="Capture photo with rear camera"
        />

        {/* Luminous Liquid Glass Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={async (e) => {
            e.preventDefault();
            setIsDragging(false);
            if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
              await processFiles(Array.from(e.dataTransfer.files));
            }
          }}
          className={`relative rounded-3xl border-2 border-dashed transition-all duration-200 p-5 sm:p-7 text-center ${
            isDragging
              ? 'border-violet-500 bg-violet-500/10 scale-[1.01]'
              : 'border-violet-300/80 bg-white/60 hover:border-violet-500/70'
          }`}
        >
          {/* 3 Floating Glass Mini-Icons Indicating Supported Medical Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-2xl mx-auto mb-5">
            <div className="liquid-glass-panel rounded-2xl p-3 flex items-center gap-3 text-left">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-600/15 text-violet-700">
                <FileText className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs font-bold text-slate-900">
                  ১. প্রেসক্রিপশন
                </p>
                <p className="text-[11px] text-slate-600">
                  Doctor&apos;s Prescription
                </p>
              </div>
            </div>

            <div className="liquid-glass-panel rounded-2xl p-3 flex items-center gap-3 text-left">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-purple-600/15 text-purple-700">
                <Pill className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs font-bold text-slate-900">
                  ২. ওষুধের পাতা
                </p>
                <p className="text-[11px] text-slate-600">
                  Medicine Foil Strips
                </p>
              </div>
            </div>

            <div className="liquid-glass-panel rounded-2xl p-3 flex items-center gap-3 text-left">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-fuchsia-600/15 text-fuchsia-700">
                <FlaskConical className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs font-bold text-slate-900">
                  ৩. টেস্ট রিপোর্ট
                </p>
                <p className="text-[11px] text-slate-600">
                  Lab Report (Optional)
                </p>
              </div>
            </div>
          </div>

          <p className="text-xs sm:text-sm text-slate-700 font-medium max-w-xl mx-auto mb-4">
            আলাদা বক্সে আপলোড করার প্রয়োজন নেই—প্রেসক্রিপশন ও ওষুধের পাতার ছবি একসাথে তুলুন বা গ্যালারি থেকে সিলেক্ট করুন।
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <GlassButton
              variant="primary"
              size="md"
              leftIcon={<Camera className="h-4 w-4" />}
              isLoading={isCompressing}
              loadingText="Optimizing WebP..."
              disabled={items.length >= MAX_PHOTOS}
              onClick={handleNativeOrWebCamera}
            >
              ছবি তুলুন (Snap Camera)
            </GlassButton>

            <GlassButton
              variant="secondary"
              size="md"
              leftIcon={<Upload className="h-4 w-4" />}
              disabled={items.length >= MAX_PHOTOS || isCompressing}
              onClick={() => fileInputRef.current?.click()}
            >
              গ্যালারি থেকে নিন (Select 1–4 Photos)
            </GlassButton>
          </div>

          {isCompressing && (
            <div className="mt-3 inline-flex items-center gap-2 text-xs font-semibold text-violet-800">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Shrinking to 1024px WebP (0.78 quality) for instant AI OCR...</span>
            </div>
          )}
        </div>

        {errorMessage && (
          <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-400">
            {errorMessage}
          </p>
        )}

        {/* Compressed WebP Thumbnail Grid */}
        {items.length > 0 && (
          <div className="space-y-3 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700 dosage-num">
              <span className="font-semibold flex items-center gap-1.5 text-violet-800">
                <Zap className="h-3.5 w-3.5 text-violet-600" />
                Client-Side WebP Preprocessor Active: {formatBytes(totalOriginalBytes)} →{' '}
                {formatBytes(totalCompressedBytes)} ({savingsPercent}% smaller)
              </span>
              <button
                type="button"
                onClick={() => {
                  items.forEach((i) => URL.revokeObjectURL(i.previewUrl));
                  onItemsChange([]);
                }}
                className="text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
              >
                Clear All ({items.length})
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {items.map((item) => (
                <motion.div
                  key={item.id}
                  layout
                  initial={{ opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.94 }}
                  transition={LIQUID_SPRING}
                  className="group relative rounded-2xl liquid-glass-panel overflow-hidden flex flex-col justify-between"
                >
                  <div className="relative h-40 w-full bg-purple-950/5 overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.previewUrl}
                      alt={item.detectedSlotHint || item.file.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />

                    {/* Top Overlay Controls: Zoom & Remove */}
                    <div className="absolute top-2 right-2 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setZoomedItem(item)}
                        aria-label={`Zoom preview ${item.file.name}`}
                        className="h-8 w-8 rounded-xl bg-slate-900/75 text-white backdrop-blur-md flex items-center justify-center hover:bg-violet-600 transition-colors cursor-pointer"
                      >
                        <ZoomIn className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(item.id)}
                        aria-label={`Remove ${item.file.name}`}
                        className="h-8 w-8 rounded-xl bg-rose-600/85 text-white backdrop-blur-md flex items-center justify-center hover:bg-rose-500 transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Metadata & Compression Stats Footer */}
                  <div className="p-3 space-y-1 text-xs">
                    <p className="font-bold text-slate-900 truncate">
                      {item.detectedSlotHint || 'Medical Image'}
                    </p>
                    <div className="flex items-center justify-between text-[11px] text-violet-800 font-semibold dosage-num">
                      <span>WebP · {formatBytes(item.compressedSizeBytes)}</span>
                      <span className="text-slate-500 line-through">
                        {formatBytes(item.originalSizeBytes)}
                      </span>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        )}
      </GlassCard>

      {/* Lightbox Zoom Modal for Inspecting Milligram Text Clarity */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {zoomedItem && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-md"
                onClick={() => setZoomedItem(null)}
              >
                <motion.div
                  initial={{ scale: 0.94, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.94, opacity: 0 }}
                  transition={LIQUID_SPRING}
                  role="dialog"
                  aria-modal="true"
                  aria-label="Zoomed Medical Photo Preview"
                  className="relative max-w-4xl w-full rounded-3xl bg-white/95 backdrop-blur-3xl border border-white/90 ring-1 ring-purple-500/15 shadow-2xl p-4 sm:p-6 space-y-3"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between gap-4">
                    <div className="text-xs sm:text-sm font-bold text-slate-900 dosage-num">
                      {zoomedItem.detectedSlotHint} · WebP (
                      {formatBytes(zoomedItem.compressedSizeBytes)})
                    </div>
                    <button
                      type="button"
                      aria-label="Close zoom preview"
                      onClick={() => setZoomedItem(null)}
                      className="h-9 w-9 rounded-xl bg-slate-900/75 text-white flex items-center justify-center hover:bg-violet-700 cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="max-h-[75vh] overflow-auto rounded-2xl bg-purple-950/10 flex items-center justify-center p-2 gemini-scrollbar">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={zoomedItem.previewUrl}
                      alt={zoomedItem.file.name}
                      referrerPolicy="no-referrer"
                      className="max-h-[70vh] w-auto object-contain rounded-xl"
                    />
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}
