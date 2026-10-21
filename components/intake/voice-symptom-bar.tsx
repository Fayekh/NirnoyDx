'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  Mic,
  Square,
  Play,
  Pause,
  Trash2,
  MessageSquareText,
  Volume2,
  Sparkles,
} from 'lucide-react';
import {
  GlassCard,
  GlassButton,
  GlassPill,
} from '@/components/ui/liquid-glass';
import { blobToBase64 } from '@/lib/media-preprocessor';
import type { VoiceNotePayload } from '@/types/kurenix';

export interface QuickSymptomChip {
  id: string;
  label: string;
  insertText: string;
}

export const QUICK_SYMPTOM_CHIPS: QuickSymptomChip[] = [
  {
    id: 'fever',
    label: 'জ্বর / Fever',
    insertText: '৩ দিন ধরে জ্বর এবং শরীর দুর্বল (Fever for 3 days)',
  },
  {
    id: 'headache',
    label: 'মাথা ব্যথা / Headache',
    insertText: 'তীব্র মাথা ব্যথা ও মাথা ঘোরা (Severe headache & dizziness)',
  },
  {
    id: 'acidity',
    label: 'বুক জ্বালাপোড়া / Acidity',
    insertText: 'খাবারের পর বুক জ্বালাপোড়া ও গ্যাস্ট্রিক (Heartburn & acidity after meals)',
  },
  {
    id: 'cough',
    label: 'কাশি / Cough',
    insertText: 'শুষ্ক কাশি ও শ্বাসকষ্ট (Dry cough & mild wheezing)',
  },
  {
    id: 'body_pain',
    label: 'শরীর ব্যথা / Body Pain',
    insertText: 'ঘাড় ও কোমরে তীব্র ব্যথা (Joint & musculoskeletal pain)',
  },
  {
    id: 'match_strip',
    label: 'প্রেসক্রিপশন ও ওষুধ মেলান / Match Strip',
    insertText: 'ডাক্তারের প্রেসক্রিপশনের সাথে ফার্মেসি থেকে দেওয়া ওষুধের পাতাগুলো মিলিয়ে দেখুন।',
  },
];

export interface VoiceSymptomBarProps {
  symptomText: string;
  onSymptomTextChange: (text: string) => void;
  voiceNote: VoiceNotePayload | null;
  onVoiceNoteChange: (note: VoiceNotePayload | null) => void;
}

export function VoiceSymptomBar({
  symptomText,
  onSymptomTextChange,
  voiceNote,
  onVoiceNoteChange,
}: VoiceSymptomBarProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerIntervalRef = useRef<number | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const audioObjectUrlRef = useRef<string | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);

  // Auto-resize textarea height cleanly as user types or clicks quick chips
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(Math.max(el.scrollHeight, 68), 180)}px`;
  }, [symptomText]);

  // Clean up timers & object URLs on unmount
  useEffect(() => {
    return () => {
      if (timerIntervalRef.current) {
        window.clearInterval(timerIntervalRef.current);
      }
      if (audioObjectUrlRef.current) {
        URL.revokeObjectURL(audioObjectUrlRef.current);
      }
    };
  }, []);

  const handleInsertChip = (chip: QuickSymptomChip) => {
    const current = symptomText.trim();
    if (!current) {
      onSymptomTextChange(chip.insertText);
      return;
    }
    if (current.includes(chip.insertText)) {
      return;
    }
    onSymptomTextChange(`${current} · ${chip.insertText}`);
  };

  const formatTimer = (totalSec: number): string => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins}:${secs < 10 ? `0${secs}` : secs}`;
  };

  const startRecording = async () => {
    setMicError(null);

    if (
      typeof window === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setMicError(
        'আপনার ব্রাউজারে মাইক্রোফোন সাপোর্ট নেই। অনুগ্রহ করে নিচে লক্ষণগুলো লিখুন।'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime =
        typeof MediaRecorder !== 'undefined' &&
        MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : typeof MediaRecorder !== 'undefined' &&
            MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';

      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      audioChunksRef.current = [];
      setRecordingSeconds(0);
      setIsRecording(true);

      const startedAt = Date.now();
      timerIntervalRef.current = window.setInterval(() => {
        setRecordingSeconds(Math.max(1, Math.round((Date.now() - startedAt) / 1000)));
      }, 250);

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        if (timerIntervalRef.current) {
          window.clearInterval(timerIntervalRef.current);
          timerIntervalRef.current = null;
        }
        stream.getTracks().forEach((track) => track.stop());
        setIsRecording(false);

        const durationSec = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });

        try {
          const base64Data = await blobToBase64(audioBlob);
          if (audioObjectUrlRef.current) {
            URL.revokeObjectURL(audioObjectUrlRef.current);
          }
          audioObjectUrlRef.current = URL.createObjectURL(audioBlob);

          onVoiceNoteChange({
            blob: audioBlob,
            base64Data,
            mimeType: 'audio/webm',
            durationSeconds: durationSec,
          });
        } catch {
          setMicError('অডিও প্রসেস করা যায়নি। আবার চেষ্টা করুন।');
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
    } catch {
      setMicError(
        'মাইক্রোফোন পারমিশন পাওয়া যায়নি। ব্রাউজার সেটিংস থেকে অনুমতি দিন অথবা টেক্সট বক্সে লিখুন।'
      );
      setIsRecording(false);
    }
  };

  const stopRecording = () => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    }
  };

  const togglePlayRecordedAudio = () => {
    if (!voiceNote) return;

    if (!audioObjectUrlRef.current) {
      audioObjectUrlRef.current = URL.createObjectURL(voiceNote.blob);
    }

    if (!audioPlayerRef.current) {
      const player = new Audio(audioObjectUrlRef.current);
      player.onended = () => setIsPlayingAudio(false);
      audioPlayerRef.current = player;
    }

    if (isPlayingAudio) {
      audioPlayerRef.current.pause();
      setIsPlayingAudio(false);
    } else {
      audioPlayerRef.current.currentTime = 0;
      audioPlayerRef.current.play().catch(() => setIsPlayingAudio(false));
      setIsPlayingAudio(true);
    }
  };

  const clearVoiceNote = () => {
    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current = null;
    }
    if (audioObjectUrlRef.current) {
      URL.revokeObjectURL(audioObjectUrlRef.current);
      audioObjectUrlRef.current = null;
    }
    setIsPlayingAudio(false);
    onVoiceNoteChange(null);
  };

  return (
    <GlassCard className="p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquareText className="h-4 w-4 text-violet-700 shrink-0" />
          <label
            htmlFor="kurenix-symptom-textarea"
            className="text-xs sm:text-sm font-semibold text-slate-900"
          >
            Bangla / Banglish Voice & Symptom Context · লক্ষণ বা সমস্যার কথা বলুন / লিখুন
          </label>
        </div>
        <span className="text-xs text-slate-600 flex items-center gap-1">
          <Sparkles className="h-3.5 w-3.5 text-violet-600" />
          <span>Supports Bangla, Banglish & English</span>
        </span>
      </div>

      {/* 1-Tap Quick-Insert Symptom Chips */}
      <div
        role="group"
        aria-label="Quick Insert Symptoms"
        className="flex items-center gap-2 overflow-x-auto pb-1"
      >
        {QUICK_SYMPTOM_CHIPS.map((chip) => {
          const isIncluded = symptomText.includes(chip.insertText);
          return (
            <GlassPill
              key={chip.id}
              active={isIncluded}
              tone="violet"
              onClick={() => handleInsertChip(chip)}
              className="min-h-[38px] px-3.5 py-1.5 text-xs"
            >
              + {chip.label}
            </GlassPill>
          );
        })}
      </div>

      {/* Unified Frosted Textarea + Liquid Glass Voice Recorder Bar */}
      <div className="relative rounded-2xl bg-white/85 backdrop-blur-2xl border border-violet-200/80 shadow-[inset_0_2px_4px_rgba(109,40,217,0.04),inset_0_1px_1px_rgba(255,255,255,0.9)] p-3 transition-all focus-within:border-violet-500 focus-within:ring-3 focus-within:ring-violet-500/20">
        <textarea
          ref={textareaRef}
          id="kurenix-symptom-textarea"
          rows={2}
          value={symptomText}
          onChange={(e) => onSymptomTextChange(e.target.value)}
          placeholder="কী সমস্যা হচ্ছে বা লক্ষণগুলো বলুন / লিখুন... (যেমন: ৩ দিন ধরে জ্বর, মাথা ঘোরা, ক্রিয়েটিনিন বেশি)"
          className="w-full resize-none bg-transparent text-sm sm:text-base text-slate-900 placeholder:text-slate-400 focus:outline-none leading-relaxed"
        />

        {/* Bottom Action Strip inside the Input Box */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 mt-2 border-t border-violet-200/60">
          {/* Left: Voice Recording Status / Playback Pill */}
          <div className="flex items-center gap-2.5">
            {isRecording ? (
              <div className="inline-flex items-center gap-2.5 rounded-full bg-violet-500/15 border border-violet-500/40 px-3.5 py-1.5 text-xs font-semibold text-violet-950">
                {/* Animated Liquid-Violet Waveform Bars */}
                <span className="flex items-end gap-0.5 h-3.5" aria-hidden="true">
                  <span className="w-1 h-2 bg-violet-500 rounded-full animate-pulse" />
                  <span className="w-1 h-3.5 bg-purple-600 rounded-full animate-pulse" />
                  <span className="w-1 h-2.5 bg-violet-500 rounded-full animate-pulse" />
                  <span className="w-1 h-3 bg-purple-600 rounded-full animate-pulse" />
                </span>
                <span>Recording Bangla Voice...</span>
                <span className="font-mono font-bold dosage-num">
                  {formatTimer(recordingSeconds)}
                </span>
              </div>
            ) : voiceNote ? (
              <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 dark:bg-emerald-400/15 border border-emerald-500/40 px-3 py-1 text-xs font-semibold text-emerald-950 dark:text-emerald-100">
                <Volume2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-300 shrink-0" />
                <span className="dosage-num">
                  Voice Note Ready ({formatTimer(voiceNote.durationSeconds)})
                </span>
                <button
                  type="button"
                  onClick={togglePlayRecordedAudio}
                  aria-label={isPlayingAudio ? 'Pause voice note' : 'Play voice note'}
                  className="min-h-[32px] px-2.5 py-0.5 rounded-full bg-emerald-600 text-white hover:bg-emerald-500 transition-colors inline-flex items-center gap-1 cursor-pointer"
                >
                  {isPlayingAudio ? (
                    <>
                      <Pause className="h-3 w-3" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3 w-3" />
                      <span>Play</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={clearVoiceNote}
                  aria-label="Delete recorded voice note"
                  className="min-h-[32px] min-w-[32px] rounded-full text-rose-600 dark:text-rose-300 hover:bg-rose-500/15 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <span className="text-xs text-slate-500 dark:text-slate-400">
                টাইপ করতে সমস্যা হলে মাইক্রোফোন বাটনে চাপ দিয়ে বাংলায় বলুন
              </span>
            )}
          </div>

          {/* Right: Tactile Liquid Glass Microphone Trigger */}
          <div className="flex items-center gap-2">
            {symptomText.trim().length > 0 && (
              <button
                type="button"
                onClick={() => onSymptomTextChange('')}
                className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 px-2 py-1 rounded-lg transition-colors cursor-pointer"
              >
                Clear Text
              </button>
            )}

            {isRecording ? (
              <GlassButton
                size="sm"
                variant="danger"
                leftIcon={<Square className="h-3.5 w-3.5 fill-current" />}
                onClick={stopRecording}
              >
                Stop ({formatTimer(recordingSeconds)})
              </GlassButton>
            ) : (
              <GlassButton
                size="sm"
                variant="primary"
                leftIcon={<Mic className="h-4 w-4" />}
                onClick={startRecording}
              >
                বাংলায় বলুন (Voice Note)
              </GlassButton>
            )}
          </div>
        </div>
      </div>

      {micError && (
        <p role="alert" className="text-xs font-medium text-amber-800 dark:text-amber-300">
          {micError}
        </p>
      )}
    </GlassCard>
  );
}
