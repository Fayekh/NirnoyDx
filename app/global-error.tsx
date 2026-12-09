'use client';

import { useEffect } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[NirnoyDx] Global error boundary caught an error:', error?.message);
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
    <html lang="en">
      <body className="min-h-screen bg-[#F4F6F4] text-[#111815] antialiased flex items-center justify-center px-5 py-12">
        <div className="w-full max-w-md bg-white rounded-3xl border border-[#E4EAE6] p-7 text-center shadow-xs">
          <div className="w-14 h-14 rounded-full bg-[#EAF0EC] text-[#133829] flex items-center justify-center mx-auto mb-5">
            <AlertCircle className="w-7 h-7" strokeWidth={2} />
          </div>
          <h1 className="text-[22px] leading-tight font-bold tracking-tight text-[#111815] mb-2">
            Something went wrong — tap to reload
          </h1>
          <p className="text-sm text-[#53645C] leading-relaxed mb-6">
            A quick refresh usually fixes this right away.
          </p>
          <button
            type="button"
            onClick={handleReload}
            className="w-full py-3.5 px-5 rounded-2xl bg-[#133829] text-white font-semibold text-sm inline-flex items-center justify-center gap-2 active:scale-[0.99] transition-transform cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Reload</span>
          </button>
        </div>
      </body>
    </html>
  );
}
