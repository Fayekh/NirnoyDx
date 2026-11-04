'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Mic, Square, Play, Pause, X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface VoiceSymptomBarProps {
  symptomsText?: string;
  value?: string;
  onSymptomsTextChange?: (text: string) => void;
  onChange?: (text: string) => void;
  audioBase64?: string;
  audioMimeType?: string;
  onAudioChange?: (base64?: string, mimeType?: string) => void;
  language?: 'bn' | 'en';
  placeholder?: string;
  showSymptomPills?: boolean;
}

export const VERIFY_SYMPTOM_PILLS: { id: string; en: string; bn: string }[] = [
  { id: 'fever', en: 'Fever', bn: 'জ্বর' },
  { id: 'headache', en: 'Headache', bn: 'মাথাব্যথা' },
  { id: 'stomach', en: 'Stomach pain', bn: 'পেট ব্যথা' },
  { id: 'cough', en: 'Cough', bn: 'কাশি' },
  { id: 'breathless', en: 'Breathless', bn: 'শ্বাসকষ্ট' },
  { id: 'weakness', en: 'Weakness', bn: 'দুর্বলতা' },
];

function getSupportedRecorderMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) {
        return mime;
      }
    } catch {
      // Ignore
    }
  }
  return '';
}

/**
 * Minimal Sage Symptom Input Bar + Soft Sage Mic Button + Wrapped Selectable Symptom Pills
 * Supports cross-browser MediaRecorder (Chrome/Android WebM & iOS Safari MP4) + optional live SpeechRecognition.
 */
export function VoiceSymptomBar({
  symptomsText: symptomsTextProp,
  value,
  onSymptomsTextChange,
  onChange,
  audioBase64,
  onAudioChange,
  language = 'en',
  placeholder,
  showSymptomPills = true,
}: VoiceSymptomBarProps) {
  const symptomsText = value !== undefined ? value : symptomsTextProp || '';
  const [localAudioBase64, setLocalAudioBase64] = useState<string | undefined>(
    audioBase64
  );

  const effectiveAudioBase64 =
    audioBase64 !== undefined ? audioBase64 : localAudioBase64;

  const emitTextChange = (next: string) => {
    onSymptomsTextChange?.(next);
    onChange?.(next);
  };
  const emitAudioChange = (b64?: string, mime?: string) => {
    setLocalAudioBase64(b64);
    onAudioChange?.(b64, mime);
  };

  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const speechRecRef = useRef<any>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
      if (speechRecRef.current) {
        try {
          speechRecRef.current.stop();
        } catch {
          // Ignore
        }
      }
    };
  }, [audioPreviewUrl]);

  const isPillSelected = (pillLabel: string) => {
    return symptomsText.toLowerCase().includes(pillLabel.toLowerCase());
  };

  const handleTogglePill = (pillLabel: string) => {
    const parts = symptomsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const exists = parts.some(
      (p) => p.toLowerCase() === pillLabel.toLowerCase()
    );

    if (exists) {
      const filtered = parts.filter(
        (p) => p.toLowerCase() !== pillLabel.toLowerCase()
      );
      emitTextChange(filtered.join(', '));
    } else {
      emitTextChange([...parts, pillLabel].join(', '));
    }
  };

  const startRecording = async () => {
    setMicError(null);
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setMicError(
        language === 'bn'
          ? 'মাইক্রোফোন সাপোর্ট নেই। লিখে জানান।'
          : 'Microphone unavailable. Please type above.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const supportedMime = getSupportedRecorderMimeType();
      const recorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime })
        : new MediaRecorder(stream);
      const actualMime =
        recorder.mimeType || supportedMime || 'audio/webm';

      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(chunksRef.current, { type: actualMime });
        const previewUrl = URL.createObjectURL(blob);
        setAudioPreviewUrl(previewUrl);

        const reader = new FileReader();
        reader.onloadend = () => {
          const result = typeof reader.result === 'string' ? reader.result : '';
          const commaIdx = result.indexOf(',');
          const rawB64 = commaIdx >= 0 ? result.slice(commaIdx + 1) : result;
          emitAudioChange(rawB64, actualMime.split(';')[0]);
        };
        reader.readAsDataURL(blob);
      };

      // Also start browser SpeechRecognition if available for instant live transcription
      const SpeechRec =
        typeof window !== 'undefined'
          ? (window as any).SpeechRecognition ||
            (window as any).webkitSpeechRecognition
          : null;
      if (SpeechRec) {
        try {
          const recognition = new SpeechRec();
          recognition.lang = language === 'bn' ? 'bn-BD' : 'en-US';
          recognition.interimResults = false;
          recognition.continuous = false;
          recognition.onresult = (event: any) => {
            const transcript = event?.results?.[0]?.[0]?.transcript?.trim();
            if (transcript) {
              const combined = symptomsText.trim()
                ? `${symptomsText.trim()}, ${transcript}`
                : transcript;
              emitTextChange(combined);
            }
          };
          recognition.start();
          speechRecRef.current = recognition;
        } catch {
          // SpeechRecognition is optional enhancement
        }
      }

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);

      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((prev) => {
          if (prev >= 45) {
            stopRecording();
            return prev;
          }
          return prev + 1;
        });
      }, 1000);
    } catch {
      setMicError(
        language === 'bn'
          ? 'মাইক্রোফোন অনুমতি পাওয়া যায়নি।'
          : 'Microphone permission denied.'
      );
    }
  };

  const stopRecording = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // Ignore
      }
      speechRecRef.current = null;
    }
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== 'inactive'
    ) {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const clearRecording = () => {
    if (audioPreviewUrl) {
      URL.revokeObjectURL(audioPreviewUrl);
    }
    setAudioPreviewUrl(null);
    setIsPlaying(false);
    setRecordingSeconds(0);
    emitAudioChange(undefined, undefined);
  };

  const togglePlayAudio = () => {
    if (!audioPlayerRef.current) return;
    if (isPlaying) {
      audioPlayerRef.current.pause();
      setIsPlaying(false);
    } else {
      audioPlayerRef.current.play();
      setIsPlaying(true);
    }
  };

  const resolvedPlaceholder =
    placeholder ||
    (language === 'bn'
      ? 'লক্ষণ বলুন বা লিখুন...'
      : 'Write or speak symptoms...');

  return (
    <div className="space-y-3">
      {/* White rounded-xl Input Bar with Soft Sage (#EAF0EC) Mic Button on the right */}
      <div className="relative flex items-center rounded-xl bg-white border border-[#E4EAE6] px-3.5 sm:px-4 py-2.5 focus-within:border-[#133829] transition-colors duration-150">
        <input
          type="text"
          value={symptomsText}
          onChange={(e) => emitTextChange(e.target.value)}
          placeholder={resolvedPlaceholder}
          className="w-full min-w-0 bg-transparent pr-2.5 text-[13px] sm:text-sm text-[#111815] placeholder:text-[#7A8A82] focus:outline-none"
        />

        <button
          type="button"
          onClick={isRecording ? stopRecording : startRecording}
          aria-label={isRecording ? 'Stop voice recording' : 'Record voice note'}
          className={cn(
            'flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl transition-colors duration-150 cursor-pointer',
            isRecording
              ? 'bg-[#C53030] text-white animate-pulse'
              : 'bg-[#EAF0EC] text-[#133829] hover:bg-[#DCE6E0]'
          )}
        >
          {isRecording ? (
            <Square className="h-4 w-4" />
          ) : (
            <Mic className="h-4 w-4 stroke-[2]" />
          )}
        </button>
      </div>

      {/* Active Recording or Recorded Voice Note Pill */}
      {isRecording && (
        <div className="flex items-center justify-between rounded-xl bg-[#EAF0EC] px-3.5 py-2 text-xs font-semibold text-[#133829] tabular-nums">
          <span className="inline-flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#C53030] animate-ping" />
            {language === 'bn' ? 'ভয়েস রেকর্ড হচ্ছে...' : 'Recording voice...'}
          </span>
          <span>00:{String(recordingSeconds).padStart(2, '0')}</span>
        </div>
      )}

      {audioPreviewUrl && !isRecording && effectiveAudioBase64 && (
        <div className="flex items-center justify-between rounded-xl bg-[#EAF0EC] px-3.5 py-2 text-xs font-semibold text-[#133829]">
          <audio
            ref={audioPlayerRef}
            src={audioPreviewUrl}
            onEnded={() => setIsPlaying(false)}
            className="hidden"
          />
          <button
            type="button"
            onClick={togglePlayAudio}
            className="inline-flex items-center gap-1.5 cursor-pointer"
          >
            {isPlaying ? (
              <Pause className="h-3.5 w-3.5" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            <span>
              {language === 'bn' ? 'ভয়েস নোট শুনুন' : 'Voice note attached'}
            </span>
          </button>
          <button
            type="button"
            onClick={clearRecording}
            aria-label="Remove voice note"
            className="rounded-full p-1 hover:bg-black/10 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {micError && (
        <p className="text-xs font-medium text-[#B46914] px-1">{micError}</p>
      )}

      {/* Wrapped Selectable Symptom Pills so all 6 are always visible & clickable on desktop and mobile */}
      {showSymptomPills && (
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 pt-0.5">
          {VERIFY_SYMPTOM_PILLS.map((pill) => {
            const label = language === 'bn' ? pill.bn : pill.en;
            const active = isPillSelected(label);
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => handleTogglePill(label)}
                className={cn(
                  'shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all duration-150 cursor-pointer select-none',
                  active
                    ? 'bg-[#133829] text-white border-[#133829] font-semibold shadow-2xs'
                    : 'bg-white text-[#111815] border-[#E4EAE6] hover:border-[#133829]/40 hover:bg-[#EAF0EC]/50'
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
