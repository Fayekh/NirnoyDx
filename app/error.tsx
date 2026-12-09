'use client';

import { useEffect } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[NirnoyDx] Route error boundary caught an error:', error?.message);
  }, [error]);

  const handleReload = () => {
    try {
      reset();
    } catch {
      if (typeof window !== 'undefined') {
        window.location.reload();
      }
    }
  };

  return (
    <div className="min-h-[70vh] bg-[#F4F6F4] flex items-center justify-center px-5 py-12">
      <div className="w-full max-w-md bg-white rounded-3xl border border-[#E4EAE6] p-7 text-center shadow-xs">
        <div className="w-14 h-14 rounded-full bg-[#EAF0EC] text-[#133829] flex items-center justify-center mx-auto mb-5">
          <AlertCircle className="w-7 h-7" strokeWidth={2} />
        </div>
        <h1 className="text-[22px] leading-tight font-bold tracking-tight text-[#111815] mb-2">
          Something went wrong — tap to reload
        </h1>
        <p className="text-sm text-[#53645C] leading-relaxed mb-6">
          Please try again. Your saved profiles and recent checks stay safe on this device.
        </p>
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={handleReload}
            className="w-full py-3.5 px-5 rounded-2xl bg-[#133829] text-white font-semibold text-sm inline-flex items-center justify-center gap-2 active:scale-[0.99] transition-transform cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Reload</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined') {
                window.location.href = '/';
              }
            }}
            className="w-full py-3 px-5 rounded-2xl bg-[#EAF0EC] text-[#133829] font-medium text-sm active:scale-[0.99] transition-transform cursor-pointer"
          >
            Go to Home
          </button>
        </div>
      </div>
    </div>
  );
}
