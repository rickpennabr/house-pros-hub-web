'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Pause, Play } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { BILLBOARD_VIDEO_CAP_SECONDS, type BillboardSlide } from '@/lib/billboard/types';
import { isBillboardVideoUrl, slideBackgrounds } from '@/lib/billboard/promo-media';

const FRAME = 'relative h-[200px] w-full overflow-hidden bg-black md:h-[300px] lg:h-[350px]';

const KEYFRAMES =
  '@keyframes hph-billboard-bar { from { width: 0% } to { width: 100% } }' +
  '@keyframes hph-billboard-rise { from { opacity: 0; transform: translateY(18px) } to { opacity: 1; transform: none } }' +
  '@keyframes hph-billboard-drop { from { opacity: 0; transform: translateY(-12px) } to { opacity: 1; transform: none } }' +
  '@keyframes hph-billboard-zoom { from { transform: scale(1.08) } to { transform: scale(1) } }' +
  '@keyframes hph-billboard-drift { from { transform: scale(1) } to { transform: scale(1.12) } }' +
  '@keyframes hph-billboard-fade { from { opacity: 0 } to { opacity: 1 } }' +
  '@keyframes hph-billboard-pop { 0% { opacity: 0; transform: scale(0.6) } 100% { opacity: 1; transform: scale(1) } }';

/** On a price board the price cards rise and pop again this often, while the photos keep changing. */
const PRICE_REPLAY_SECONDS = 5;

/** A promotion with several photos shows the next one this often. */
const PHOTO_SECONDS = 5;

/** Where each photo's slow zoom heads, so turns drift different ways. */
const DRIFT_ORIGINS = ['30% 40%', '70% 35%', '50% 70%', '25% 65%', '75% 60%'];

function isPriceBoard(slide: BillboardSlide): boolean {
  return slide.kind === 'promotion' && Boolean(slide.priceTiers && slide.priceTiers.length > 0);
}

/** How long a slide stays before the next one. */
function slideSeconds(slide: BillboardSlide): number {
  return slide.durationSeconds;
}

/** One slide as it shows on the board, without the player controls: the editor's live preview. */
export function BillboardSlidePreview({ slide, businessName }: { slide: BillboardSlide; businessName: string }) {
  return (
    <div className={`${FRAME} rounded-lg border-2 border-black`}>
      <style>{KEYFRAMES}</style>
      <SlideFace slide={slide} businessName={businessName} />
    </div>
  );
}

interface ProBillboardPlayerProps {
  slides: BillboardSlide[];
  businessName: string;
}

/** A price that starts with a number ("60", "1,200", "99/mo") gets a dollar sign; "$60" or "Free" stay as typed. */
function priceWithDollar(price: string): string {
  const text = price.trim();
  return /^\d/.test(text) ? `$${text}` : text;
}

/** A house drawn small, medium or large: shows which card is the smaller or bigger job without words. */
function HouseSize({ index, count }: { index: number; count: number }) {
  // 2 cards: small and large. 3: small, medium, large. 4: small, medium, medium, large.
  const size = count <= 1 ? 1 : Math.round((index * 2) / (count - 1));
  const RED = '#ED3237';
  const INK = '#363435';
  const GLASS = '#FFFFFF';
  return (
    <svg viewBox="0 -1 48 32" className="mx-auto mb-1 hidden h-6 w-9 md:block" aria-hidden>
      {size === 0 ? (
        // Small: a cottage
        <g>
          <rect x="16" y="17" width="16" height="13" fill={INK} />
          <path d="M13 18.5L24 9.5L35 18.5" fill="none" stroke={RED} strokeWidth="3" strokeLinejoin="miter" />
          <rect x="22" y="23" width="4" height="7" fill={GLASS} />
        </g>
      ) : null}
      {size === 1 ? (
        // Medium: a wider house with a chimney and two windows
        <g>
          <rect x="30" y="6" width="4" height="8" fill={INK} />
          <rect x="9" y="15" width="30" height="15" fill={INK} />
          <path d="M6 16.5L24 4.5L42 16.5" fill="none" stroke={RED} strokeWidth="3" strokeLinejoin="miter" />
          <rect x="13" y="19" width="5" height="4" fill={GLASS} />
          <rect x="30" y="19" width="5" height="4" fill={GLASS} />
          <rect x="21.75" y="22" width="4.5" height="8" fill={GLASS} />
        </g>
      ) : null}
      {size === 2 ? (
        // Large: a two-story house
        <g>
          <rect x="4" y="12" width="40" height="18" fill={INK} />
          <path d="M1.5 13.5L24 0.5L46.5 13.5" fill="none" stroke={RED} strokeWidth="3" strokeLinejoin="miter" />
          <rect x="9" y="15" width="5" height="4" fill={GLASS} />
          <rect x="21.5" y="15" width="5" height="4" fill={GLASS} />
          <rect x="34" y="15" width="5" height="4" fill={GLASS} />
          <rect x="9" y="22.5" width="5" height="4" fill={GLASS} />
          <rect x="34" y="22.5" width="5" height="4" fill={GLASS} />
          <rect x="21.5" y="22" width="5" height="8" fill={GLASS} />
        </g>
      ) : null}
    </svg>
  );
}

/**
 * What sits behind a promotion: one photo, up to 5 photos taking turns (a new one every
 * PHOTO_SECONDS), or one muted video that loops.
 */
function PromoBackground({
  slide,
  alt,
  zoom,
  paused = false,
}: {
  slide: BillboardSlide;
  alt: string;
  zoom?: boolean;
  paused?: boolean;
}) {
  const backgrounds = slideBackgrounds(slide);
  const [shown, setShown] = useState(0);
  const count = backgrounds.length;
  const video = count === 1 && isBillboardVideoUrl(backgrounds[0]);
  const photoSeconds = PHOTO_SECONDS;

  useEffect(() => {
    if (count < 2 || paused) return;
    const timer = window.setInterval(() => setShown((current) => current + 1), photoSeconds * 1000);
    return () => window.clearInterval(timer);
  }, [count, photoSeconds, paused]);

  // Price board: every photo gets its own slow zoom and drift each time it comes up. Only the photo
  // on top and the one under it are drawn; keyed by turn so each new turn starts its own motion.
  if (zoom && count > 0 && !video) {
    const turns = shown === 0 ? [0] : [shown - 1, shown];
    return (
      <>
        {turns.map((turn) => {
          const url = backgrounds[turn % count];
          const isTop = turn === shown;
          return (
            <div
              key={`turn-${turn}`}
              className={`absolute inset-0 ${isTop && turn > 0 ? 'motion-safe:animate-[hph-billboard-fade_0.9s_ease-out_both]' : ''}`}
            >
              <Image
                src={url}
                alt={isTop ? alt : ''}
                fill
                unoptimized
                className="object-cover motion-safe:animate-[hph-billboard-drift_var(--hph-drift)_linear_both]"
                style={
                  {
                    '--hph-drift': `${photoSeconds + 1}s`,
                    transformOrigin: DRIFT_ORIGINS[turn % DRIFT_ORIGINS.length],
                  } as CSSProperties
                }
                sizes="(max-width: 1200px) 100vw, 1200px"
              />
            </div>
          );
        })}
        {/* Load the other photos ahead of their turn. */}
        <div className="hidden" aria-hidden>
          {backgrounds.map((url) => (
            <Image key={url} src={url} alt="" width={16} height={16} unoptimized loading="eager" />
          ))}
        </div>
      </>
    );
  }

  if (count === 0) return null;
  if (video) {
    return (
      <video
        className="absolute inset-0 h-full w-full object-cover"
        src={backgrounds[0]}
        autoPlay
        muted
        loop
        playsInline
        aria-hidden
      />
    );
  }
  return (
    <>
      {backgrounds.map((url, index) => (
        <Image
          key={url}
          src={url}
          alt={index === shown % count ? alt : ''}
          fill
          unoptimized
          className={`object-cover transition-opacity duration-700 ${index === shown % count ? 'opacity-100' : 'opacity-0'} ${
            zoom ? 'motion-safe:animate-[hph-billboard-zoom_14s_ease-out_both]' : ''
          }`}
          sizes="(max-width: 1200px) 100vw, 1200px"
        />
      ))}
    </>
  );
}

/**
 * Price board promotion: the headline banner, button and price cards come in as soon as the slide
 * shows. The photos keep changing behind them, and every PRICE_REPLAY_SECONDS the price cards rise
 * and pop again.
 */
function PriceBoardFace({ slide, businessName, paused = false }: { slide: BillboardSlide; businessName: string; paused?: boolean }) {
  const tiers = slide.priceTiers ?? [];
  const headline = slide.headline?.trim() || businessName;
  const offerMs = 0;
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => setRound((current) => current + 1), PRICE_REPLAY_SECONDS * 1000);
    return () => window.clearInterval(timer);
  }, [paused]);

  return (
    <div className="absolute inset-0 overflow-hidden">
      {slide.mediaUrl ? (
        <PromoBackground slide={slide} alt={headline} zoom paused={paused} />
      ) : (
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_#3f3f46_0%,_#09090b_70%)]" />
      )}
      <div className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-black/75 via-black/30 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />

      <div className="absolute inset-x-0 top-2 flex flex-col items-center gap-1 px-14 md:top-5 md:gap-2 md:px-32">
        <div
          style={{ animationDelay: `${offerMs}ms` }}
          className="max-w-full rounded-lg bg-black/85 px-3 py-1.5 text-center shadow-2xl ring-1 ring-white/15 backdrop-blur-sm motion-safe:animate-[hph-billboard-drop_0.6s_cubic-bezier(0.2,0.8,0.2,1)_both] md:px-4 md:py-2"
        >
          {slide.badge ? (
            <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-yellow-300 md:text-[10px]">{slide.badge}</p>
          ) : null}
          <h2 className="line-clamp-2 text-sm font-extrabold leading-tight tracking-tight text-white md:text-xl lg:text-2xl">
            {headline}
          </h2>
          {slide.body ? <p className="mt-0.5 hidden text-xs text-white/80 md:line-clamp-1">{slide.body}</p> : null}
        </div>
        {/* Keyed by round: a new round mounts the cards again, so they rise and pop again. */}
        <ul key={`round-${round}`} className="mt-1 flex w-full items-end justify-center gap-1.5 md:mt-2 md:gap-2">
          {tiers.map((tier, index) => (
            <li
              key={`${tier.label}-${index}`}
              style={{ animationDelay: `${offerMs + (round === 0 ? 400 : 0) + index * 150}ms` }}
              className="min-w-0 max-w-[88px] flex-1 overflow-hidden rounded-lg bg-white text-center shadow-[0_10px_30px_rgba(0,0,0,0.45)] ring-1 ring-black/10 motion-safe:animate-[hph-billboard-rise_0.55s_cubic-bezier(0.2,0.8,0.2,1)_both] md:max-w-[104px] lg:max-w-[116px]"
            >
              <div className="h-1 bg-red-600" />
              <div className="px-1 pb-1.5 pt-1 md:px-2 md:pb-2 md:pt-1.5">
                <HouseSize index={index} count={tiers.length} />
                {tier.label ? (
                  <p className="truncate text-[10px] font-extrabold uppercase tracking-wide text-black md:text-xs">{tier.label}</p>
                ) : null}
                {tier.note ? <p className="truncate text-[8px] font-medium text-gray-500 md:text-[10px]">{tier.note}</p> : null}
                <p
                  style={{ animationDelay: `${offerMs + (round === 0 ? 750 : 350) + index * 150}ms` }}
                  className="truncate text-base font-black leading-none tracking-tight text-green-600 motion-safe:animate-[hph-billboard-pop_0.45s_cubic-bezier(0.3,1.5,0.5,1)_both] md:mt-0.5 md:text-xl lg:text-2xl"
                >
                  {priceWithDollar(tier.price)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </div>

      {/* Make Appointment sits near the bottom, below the photo. */}
      {slide.ctaLabel && slide.ctaUrl ? (
        <div className="absolute inset-x-0 bottom-4 flex justify-center md:bottom-6">
          <a
            href={slide.ctaUrl}
            target="_blank"
            rel="noopener noreferrer"
            style={{ animationDelay: `${offerMs + 900}ms` }}
            className="cursor-pointer rounded-md bg-red-600 px-2.5 py-1 text-[10px] font-bold text-white shadow-lg hover:bg-red-700 motion-safe:animate-[hph-billboard-pop_0.45s_cubic-bezier(0.3,1.5,0.5,1)_both] md:rounded-lg md:px-3 md:py-1.5 md:text-xs"
          >
            {slide.ctaLabel}
          </a>
        </div>
      ) : null}
    </div>
  );
}

function SlideFace({ slide, businessName, paused = false }: { slide: BillboardSlide; businessName: string; paused?: boolean }) {
  if (isPriceBoard(slide)) {
    return <PriceBoardFace slide={slide} businessName={businessName} paused={paused} />;
  }
  const caption = slide.headline?.trim() || '';
  const showCaption = slide.kind !== 'promotion' && caption;
  return (
    <div className="absolute inset-0">
      {slide.kind === 'promotion' ? (
        <PromoBackground slide={slide} alt={slide.headline?.trim() || businessName} paused={paused} />
      ) : slide.mediaUrl && slide.kind !== 'video' ? (
        <Image
          src={slide.mediaUrl}
          alt={caption || businessName}
          fill
          unoptimized
          className="object-cover"
          sizes="(max-width: 1200px) 100vw, 1200px"
        />
      ) : null}
      {slide.kind === 'promotion' ? (
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/55 to-black/20" />
      ) : null}
      {showCaption ? (
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-3 pt-10 md:p-4">
          <p className="max-w-xl text-base font-bold text-white md:text-2xl">{caption}</p>
        </div>
      ) : null}
      {slide.kind === 'promotion' ? (
        <div className="absolute inset-0 flex flex-col justify-end p-3 pb-10 md:p-5 md:pb-12">
          {slide.badge ? (
            <span className="mb-2 w-fit rounded-md bg-yellow-400 px-2 py-1 text-xs font-bold uppercase tracking-wide text-black">
              {slide.badge}
            </span>
          ) : null}
          <h2 className="max-w-xl text-xl font-bold leading-tight text-white md:text-4xl">{slide.headline}</h2>
          {slide.body ? <p className="mt-1 max-w-xl text-sm text-white/90 md:text-base">{slide.body}</p> : null}
          {slide.ctaLabel && slide.ctaUrl ? (
            <a
              href={slide.ctaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 w-fit cursor-pointer rounded-lg bg-white px-3 py-2 text-sm font-bold text-black"
            >
              {slide.ctaLabel}
            </a>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Rotates a business's billboard slides in the hero slot: photos hold, videos play muted, promotions read like an outdoor board.
 */
export function ProBillboardPlayer({ slides, businessName }: ProBillboardPlayerProps) {
  const t = useTranslations('proBillboard');
  const [index, setIndex] = useState(0);
  const [tick, setTick] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = slides.length;
  const safeIndex = count === 0 ? 0 : index % count;
  const slide = slides[safeIndex];
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const node = videoRef.current;
    if (!node || slide?.kind !== 'video') return;
    node.muted = true;
    if (paused) {
      node.pause();
      return;
    }
    void node.play().catch(() => setPaused(true));
  }, [paused, slide, tick]);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) setPaused(true);
  }, []);

  // One slide on the board plays on without stopping: its photos and prices keep going on their own.
  const continuous = count === 1 && slide?.kind !== 'video';

  useEffect(() => {
    if (!slide || paused || slide.kind === 'video' || continuous) return;
    const timer = window.setTimeout(() => {
      setIndex((current) => (current + 1) % count);
      setTick((current) => current + 1);
    }, slideSeconds(slide) * 1000);
    return () => window.clearTimeout(timer);
  }, [slide, paused, count, tick, continuous]);

  useEffect(() => {
    if (!slide || slide.kind !== 'video' || paused) return;
    const timer = window.setTimeout(() => {
      setIndex((current) => (current + 1) % count);
      setTick((current) => current + 1);
    }, BILLBOARD_VIDEO_CAP_SECONDS * 1000);
    return () => window.clearTimeout(timer);
  }, [slide, paused, count, tick]);

  if (!slide) return null;

  const barSeconds = slide.kind === 'video' ? BILLBOARD_VIDEO_CAP_SECONDS : slideSeconds(slide);

  const advance = () => {
    setIndex((current) => (current + 1) % count);
    setTick((current) => current + 1);
  };

  return (
    <div className={FRAME} role="region" aria-label={t('playerLabel', { name: businessName })}>
      <style>{KEYFRAMES}</style>
      <div key={`${slide.id}-${tick}`} className="absolute inset-0">
        <SlideFace slide={slide} businessName={businessName} paused={paused} />
        {slide.kind === 'video' && slide.mediaUrl ? (
          <video
            key={`${slide.mediaUrl}-${tick}`}
            ref={videoRef}
            className="absolute inset-0 z-10 h-full w-full object-cover"
            src={slide.mediaUrl}
            muted
            playsInline
            onEnded={advance}
          />
        ) : null}
      </div>
      <div className="absolute left-2 top-2 z-20 rounded-md bg-black/70 px-2 py-1 text-xs font-medium text-white">
        {t('slideOf', { current: safeIndex + 1, total: count })}
      </div>
      <button
        type="button"
        onClick={() => setPaused((current) => !current)}
        className="absolute bottom-3 left-2 z-20 flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-black/70 text-white"
        aria-label={paused ? t('play') : t('pause')}
      >
        {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
      </button>
      {count > 1 ? (
        <div className="absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 gap-1">
          {slides.map((item, itemIndex) => (
            <button
              key={item.id}
              type="button"
              aria-label={t('goToSlide', { number: itemIndex + 1 })}
              onClick={() => {
                setIndex(itemIndex);
                setTick((current) => current + 1);
              }}
              className={`h-1.5 cursor-pointer rounded-sm ${itemIndex === safeIndex ? 'w-6 bg-white' : 'w-3 bg-white/50'}`}
            />
          ))}
        </div>
      ) : null}
      <div className={`absolute inset-x-0 bottom-0 z-20 h-1 bg-white/30 ${continuous ? 'hidden' : ''}`}>
        <div
          key={`bar-${slide.id}-${tick}`}
          className="h-full bg-white"
          style={{
            width: paused ? '0%' : undefined,
            animation: paused ? undefined : `hph-billboard-bar ${barSeconds}s linear forwards`,
          }}
        />
      </div>
    </div>
  );
}

interface ProBillboardStageProps {
  businessId: string;
  businessName: string;
  isOwner: boolean;
  manageHref: string;
  children: ReactNode;
}

/** Plays the live board in the hero. With nothing scheduled, the still photo stays. */
export function ProBillboardStage({ businessId, businessName, isOwner, manageHref, children }: ProBillboardStageProps) {
  const t = useTranslations('proBillboard');
  const [slides, setSlides] = useState<BillboardSlide[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/businesses/${businessId}/billboard`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { slides?: BillboardSlide[] } | null) => {
        if (!cancelled) setSlides(data?.slides ?? []);
      })
      .catch(() => {
        if (!cancelled) setSlides([]);
      });
    return () => {
      cancelled = true;
    };
  }, [businessId]);

  // Still loading: keep the photo's space but hide it, so it doesn't flash before the board.
  if (!slides) {
    return (
      <div className="bg-black">
        <div className="invisible">{children}</div>
      </div>
    );
  }
  if (slides.length === 0) return <>{children}</>;

  return (
    <div className="relative">
      <ProBillboardPlayer slides={slides} businessName={businessName} />
      {isOwner ? (
        <Link
          href={manageHref}
          className="absolute right-2 top-2 z-30 flex h-8 cursor-pointer items-center rounded-lg border-2 border-black bg-white px-3 text-sm font-medium text-black shadow hover:bg-gray-50"
        >
          {t('ownerEdit')}
        </Link>
      ) : null}
    </div>
  );
}
