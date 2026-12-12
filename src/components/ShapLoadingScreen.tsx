import { useEffect, useRef, useState } from 'react';
import { mountShapLoaderScene } from './shapLoaderScene';

interface ShapLoadingScreenProps {
  minDisplayMs?: number;
}

export default function ShapLoadingScreen({ minDisplayMs = 3100 }: ShapLoadingScreenProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const [fadingOut, setFadingOut] = useState(false);
  const [unmounted, setUnmounted] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  // Track OS reduced-motion preference
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Mount Three.js 3D SHAP scene unless prefers-reduced-motion is enabled
  useEffect(() => {
    if (unmounted || prefersReducedMotion) return;
    const container = mountRef.current;
    if (!container) return;

    let handle: { dispose: () => void } | null = null;
    try {
      handle = mountShapLoaderScene(container, (pct) => {
        if (progressBarRef.current) {
          const ratio = Math.max(0.06, Math.min(1, pct / 100));
          progressBarRef.current.style.transform = `scaleX(${ratio})`;
        }
      });
    } catch {
      // Fallback gracefully to static logo + spinner if WebGL context cannot be created
      setPrefersReducedMotion(true);
    }

    return () => {
      handle?.dispose();
    };
  }, [prefersReducedMotion, unmounted]);

  // Wait for both app readiness (/api/health + fonts) AND minimum display duration (>= 2s)
  useEffect(() => {
    let cancelled = false;
    const startedAt = performance.now();

    const waitForHealth = async () => {
      try {
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 3500);
        await fetch('/api/health', { signal: controller.signal });
        window.clearTimeout(timer);
      } catch {
        // Proceed cleanly even if backend health check times out
      }
    };

    const waitForFonts = async () => {
      try {
        if (document.fonts && document.fonts.ready) {
          await Promise.race([
            document.fonts.ready,
            new Promise<void>((resolve) => window.setTimeout(resolve, 1200)),
          ]);
        }
      } catch {
        // Ignore font readiness errors
      }
    };

    const effectiveMinMs = Math.max(2000, minDisplayMs);

    Promise.all([waitForHealth(), waitForFonts()]).then(() => {
      if (cancelled) return;
      const elapsed = performance.now() - startedAt;
      const remaining = Math.max(0, effectiveMinMs - elapsed);

      window.setTimeout(() => {
        if (cancelled) return;
        if (progressBarRef.current) {
          progressBarRef.current.style.transform = 'scaleX(1)';
        }
        setFadingOut(true);
        window.setTimeout(() => {
          if (!cancelled) setUnmounted(true);
        }, 550);
      }, remaining);
    });

    return () => {
      cancelled = true;
    };
  }, [minDisplayMs]);

  if (unmounted) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading CreditGuard"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-end overflow-hidden bg-gradient-to-b from-[#040915] via-[#0a1630] to-[#071124] transition-opacity duration-500 ease-out ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Dedicated Three.js WebGL canvas container (no sibling HUD inside) */}
      {!prefersReducedMotion && (
        <div ref={mountRef} className="absolute inset-0 w-full h-full" aria-hidden="true" />
      )}

      {/* Reduced-motion fallback: static CreditGuard shield logo + subtle spinner */}
      {prefersReducedMotion && (
        <div className="flex flex-1 flex-col items-center justify-center gap-6 px-6">
          <div className="w-20 h-20 rounded-2xl bg-[#7A1F2B] border-2 border-[#E8A33D] flex items-center justify-center shadow-[0_0_36px_rgba(232,163,61,0.35)]">
            <svg viewBox="0 0 28 28" className="w-11 h-11" fill="none" aria-hidden="true">
              <path
                d="M14 3.5L22.5 7.2V13.8C22.5 18.8 18.9 22.9 14 24.5C9.1 22.9 5.5 18.8 5.5 13.8V7.2L14 3.5Z"
                stroke="#FBF5EC"
                strokeWidth="1.9"
                strokeLinejoin="round"
              />
              <path
                d="M10.2 14.3L12.9 17L18.1 11.2"
                stroke="#E8A33D"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <div
            className="w-7 h-7 rounded-full border-2 border-[#E8A33D]/25 border-t-[#E8A33D] animate-spin [animation-duration:1.4s]"
            aria-hidden="true"
          />
        </div>
      )}

      {/* Bottom brand title, thin progress bar & status label */}
      <div className="relative z-10 w-full max-w-xs sm:max-w-sm px-6 pb-10 sm:pb-12 flex flex-col items-center text-center pointer-events-none select-none">
        <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-[#FBF5EC]">
          CreditGuard
        </h1>

        <div className="mt-3.5 w-full h-[3px] rounded-full bg-white/15 overflow-hidden">
          <div
            ref={progressBarRef}
            className={`h-full w-full origin-left rounded-full bg-gradient-to-r from-[#14d8b4] via-[#E8A33D] to-[#ff5a4f] transition-transform duration-150 ease-out ${
              prefersReducedMotion ? 'scale-x-75' : 'scale-x-[0.08]'
            }`}
          />
        </div>

        <p className="mt-2.5 text-xs sm:text-[13px] font-medium tracking-wide text-slate-300/90">
          Analyzing your credit...
        </p>
      </div>
    </div>
  );
}
