'use client';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { PharmacyStockStatusRow } from '@/lib/pharmacy-radar-engine';

let browserSupabaseClient: SupabaseClient | null = null;

export function getBrowserSupabaseClient(): SupabaseClient | null {
  if (typeof window === 'undefined') return null;
  if (browserSupabaseClient) return browserSupabaseClient;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

  if (
    !supabaseUrl ||
    !supabaseAnonKey ||
    supabaseUrl.includes('your-project.supabase.co') ||
    supabaseAnonKey.includes('your-')
  ) {
    return null;
  }

  try {
    browserSupabaseClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
    return browserSupabaseClient;
  } catch {
    return null;
  }
}

const BROADCAST_CHANNEL_NAME = 'nirnoydx_pharmacy_realtime_v1';
const WINDOW_EVENT_NAME = 'nirnoydx:pharmacy-stock-change';

export interface RealtimeStockEventPayload {
  type: 'PING_CREATED' | 'STATUS_UPDATED';
  row: PharmacyStockStatusRow;
}

/**
 * Broadcasts a stock status change across same-origin tabs and components
 * so instant real-time updates work even when testing in local preview environments.
 */
export function emitLocalStockRealtimeEvent(
  payload: RealtimeStockEventPayload
): void {
  if (typeof window === 'undefined') return;

  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      bc.postMessage(payload);
      bc.close();
    }
  } catch {
    // Ignore BroadcastChannel errors
  }

  try {
    window.dispatchEvent(
      new CustomEvent<RealtimeStockEventPayload>(WINDOW_EVENT_NAME, {
        detail: payload,
      })
    );
  } catch {
    // Ignore CustomEvent errors
  }
}

/**
 * Subscribes to local BroadcastChannel + CustomEvent updates for `pharmacy_stock_status`.
 */
export function subscribeLocalStockRealtimeEvents(
  onEvent: (payload: RealtimeStockEventPayload) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  let bc: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      bc.onmessage = (ev) => {
        if (ev?.data?.row) {
          onEvent(ev.data as RealtimeStockEventPayload);
        }
      };
    }
  } catch {
    bc = null;
  }

  const handleWindowEvent = (ev: Event) => {
    const customEv = ev as CustomEvent<RealtimeStockEventPayload>;
    if (customEv?.detail?.row) {
      onEvent(customEv.detail);
    }
  };

  window.addEventListener(WINDOW_EVENT_NAME, handleWindowEvent);

  return () => {
    window.removeEventListener(WINDOW_EVENT_NAME, handleWindowEvent);
    if (bc) {
      try {
        bc.close();
      } catch {
        // Ignore close errors
      }
    }
  };
}

const HOLD_BROADCAST_CHANNEL_NAME = 'nirnoydx_pharmacy_hold_realtime_v1';
const HOLD_WINDOW_EVENT_NAME = 'nirnoydx:pharmacy-hold-change';

export interface RealtimeHoldEventPayload {
  type: 'HOLD_CREATED' | 'HOLD_UPDATED';
  hold: {
    id: string;
    pharmacy_id: string;
    brand_id?: number | null;
    brand_name: string;
    generic_name?: string | null;
    strength?: string | null;
    quantity: number;
    pickup_code: string;
    status: string;
    requires_prescription: boolean;
    created_at: string;
    expires_at: string;
    updated_at?: string;
  };
}

export function emitLocalHoldRealtimeEvent(
  payload: RealtimeHoldEventPayload
): void {
  if (typeof window === 'undefined') return;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel(HOLD_BROADCAST_CHANNEL_NAME);
      bc.postMessage(payload);
      bc.close();
    }
  } catch {
    // Ignore
  }
  try {
    window.dispatchEvent(
      new CustomEvent<RealtimeHoldEventPayload>(HOLD_WINDOW_EVENT_NAME, {
        detail: payload,
      })
    );
  } catch {
    // Ignore
  }
}

export function subscribeLocalHoldRealtimeEvents(
  onEvent: (payload: RealtimeHoldEventPayload) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  let bc: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel(HOLD_BROADCAST_CHANNEL_NAME);
      bc.onmessage = (ev) => {
        if (ev?.data?.hold) {
          onEvent(ev.data as RealtimeHoldEventPayload);
        }
      };
    }
  } catch {
    bc = null;
  }

  const handleWindowEvent = (ev: Event) => {
    const customEv = ev as CustomEvent<RealtimeHoldEventPayload>;
    if (customEv?.detail?.hold) {
      onEvent(customEv.detail);
    }
  };

  window.addEventListener(HOLD_WINDOW_EVENT_NAME, handleWindowEvent);
  return () => {
    window.removeEventListener(HOLD_WINDOW_EVENT_NAME, handleWindowEvent);
    if (bc) {
      try {
        bc.close();
      } catch {
        // Ignore
      }
    }
  };
}

/**
 * Plays a gentle two-tone clinical counter chime via Web Audio API when a new
 * PENDING stock request arrives at the pharmacy counter.
 */
export function playPharmacyCounterChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(587.33, now); // D5
    osc1.frequency.setValueAtTime(880, now + 0.11); // A5

    gain1.gain.setValueAtTime(0.001, now);
    gain1.gain.exponentialRampToValueAtTime(0.14, now + 0.02);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

    osc1.connect(gain1);
    gain1.connect(ctx.destination);

    osc1.start(now);
    osc1.stop(now + 0.35);

    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 500);
  } catch {
    // Ignore audio context autoplay restrictions if user hasn't interacted yet
  }
}
