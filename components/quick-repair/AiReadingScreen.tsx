'use client';

import { useEffect, useState } from 'react';
import { Check, Sparkles } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/Button';

interface AiReadingScreenProps {
  /** Photo previews the AI is reading (blob: or signed URLs). Up to 3 are shown. */
  photos: string[];
  /** Stop waiting and type the description yourself. */
  onSkip: () => void;
}

const PHASES = ['aiPhaseLook', 'aiPhaseFind', 'aiPhaseWrite'] as const;
/** Time on each phase before the next one lights up (the last one stays until the answer comes). */
const PHASE_MS = 2200;

/**
 * Quick FIX step 2 while the AI reads the photos: the photos with a scanning light, the steps it is
 * on, and shimmering lines where the description is being written. Replaced by the normal step 2
 * (with the description filled in) as soon as the AI answers.
 */
export function AiReadingScreen({ photos, onSkip }: AiReadingScreenProps) {
  const t = useTranslations('procam');
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    if (phase >= PHASES.length - 1) return;
    const timer = window.setTimeout(() => setPhase((current) => current + 1), PHASE_MS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  const shown = photos.slice(0, 3);

  return (
    <section className="hph-ai-reading space-y-5" aria-live="polite" aria-busy="true">
      <style>{`
        @keyframes hph-ai-scan { 0% { transform: translateY(-110%); } 100% { transform: translateY(110%); } }
        @keyframes hph-ai-shimmer { 0% { background-position: -200% 0; } 100% { background-position: 200% 0; } }
        @keyframes hph-ai-glow { 0%, 100% { opacity: .35; } 50% { opacity: .9; } }
        @keyframes hph-ai-spark { 0%, 100% { transform: scale(.6); opacity: 0; } 50% { transform: scale(1); opacity: 1; } }
        @keyframes hph-ai-border { 0% { background-position: 0% 50%; } 100% { background-position: 200% 50%; } }
        .hph-ai-reading .ai-scan { animation: hph-ai-scan 1.8s cubic-bezier(.45,0,.55,1) infinite alternate; }
        .hph-ai-reading .ai-shimmer {
          background: linear-gradient(90deg, #e5e7eb 0%, #f3f4f6 20%, #fecaca 40%, #f3f4f6 60%, #e5e7eb 100%);
          background-size: 200% 100%;
          animation: hph-ai-shimmer 1.6s linear infinite;
        }
        .hph-ai-reading .ai-glow { animation: hph-ai-glow 2.4s ease-in-out infinite; }
        .hph-ai-reading .ai-spark { animation: hph-ai-spark 1.6s ease-in-out infinite; }
        .hph-ai-reading .ai-border {
          background: linear-gradient(90deg, #000, #dc2626, #000, #dc2626, #000);
          background-size: 200% 100%;
          animation: hph-ai-border 3s linear infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .hph-ai-reading .ai-scan, .hph-ai-reading .ai-shimmer, .hph-ai-reading .ai-glow,
          .hph-ai-reading .ai-spark, .hph-ai-reading .ai-border { animation: none; }
        }
      `}</style>

      <div>
        <p className="flex items-center gap-2 text-lg font-bold text-black">
          <Sparkles className="h-5 w-5 text-red-600" aria-hidden />
          {t('aiReadingTitle')}
        </p>
        <p className="mt-1 text-sm text-gray-700">{t('aiReadingBody')}</p>
      </div>

      {/* Photos under a moving scan light, inside an animated black/red frame. */}
      <div className="ai-border rounded-lg p-[3px]">
        <div className={`grid gap-1 rounded-md bg-black p-1 ${shown.length === 1 ? 'grid-cols-1' : shown.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
          {shown.map((src, index) => (
            <div key={src} className={`relative overflow-hidden rounded-md bg-gray-900 ${shown.length === 1 ? 'aspect-video' : 'aspect-square'}`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- local blob previews */}
              <img src={src} alt="" className="h-full w-full object-cover opacity-90" />
              {/* Fine grid, like the AI is measuring the photo. */}
              <div
                className="ai-glow pointer-events-none absolute inset-0"
                style={{
                  backgroundImage:
                    'linear-gradient(rgba(255,255,255,.12) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.12) 1px, transparent 1px)',
                  backgroundSize: '24px 24px',
                }}
              />
              {/* Scan light. */}
              <div className="ai-scan pointer-events-none absolute inset-x-0 top-0 h-full" style={{ animationDelay: `${index * 0.35}s` }}>
                <div className="absolute inset-x-0 top-1/2 h-16 -translate-y-1/2 bg-gradient-to-b from-transparent via-red-500/35 to-transparent" />
                <div className="absolute inset-x-0 top-1/2 h-0.5 bg-red-500 shadow-[0_0_12px_2px_rgba(239,68,68,.9)]" />
              </div>
              {/* Sparkles where it is "looking". */}
              {[
                { top: '22%', left: '28%', delay: '0s' },
                { top: '64%', left: '70%', delay: '.5s' },
                { top: '40%', left: '82%', delay: '1s' },
              ].map((spot) => (
                <Sparkles
                  key={spot.delay}
                  className="ai-spark pointer-events-none absolute h-4 w-4 text-white drop-shadow"
                  style={{ top: spot.top, left: spot.left, animationDelay: `${parseFloat(spot.delay) + index * 0.3}s` }}
                  aria-hidden
                />
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* What it is doing now. */}
      <ol className="space-y-2">
        {PHASES.map((key, index) => {
          const done = index < phase;
          const active = index === phase;
          return (
            <li key={key} className={`flex items-center gap-2 text-sm ${index > phase ? 'text-gray-400' : 'text-black'}`}>
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 ${
                  done ? 'border-black bg-black text-white' : active ? 'border-red-600' : 'border-gray-300'
                }`}
                aria-hidden
              >
                {done ? <Check className="h-3 w-3" /> : active ? <span className="ai-glow h-2 w-2 rounded-full bg-red-600" /> : null}
              </span>
              <span className={active ? 'font-medium' : undefined}>{t(key)}</span>
            </li>
          );
        })}
      </ol>

      {/* The description being written. */}
      <div className="rounded-lg border-2 border-black p-3" aria-hidden>
        <div className="space-y-2">
          <div className="ai-shimmer h-3 w-11/12 rounded-md" />
          <div className="ai-shimmer h-3 w-full rounded-md" style={{ animationDelay: '.15s' }} />
          <div className="ai-shimmer h-3 w-4/5 rounded-md" style={{ animationDelay: '.3s' }} />
          <div className="ai-shimmer h-3 w-2/3 rounded-md" style={{ animationDelay: '.45s' }} />
        </div>
      </div>

      <div className="flex justify-end">
        <Button type="button" variant="ghost" onClick={onSkip}>
          {t('aiReadingSkip')}
        </Button>
      </div>
    </section>
  );
}
