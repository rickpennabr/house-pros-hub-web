'use client';
import { uploadWithProgress } from '@/lib/upload/uploadWithProgress';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Eraser, Sparkles } from 'lucide-react';
import {
  dateInputValue,
  priceBoardExampleFor,
  promoExampleFor,
  promoTemplatesFor,
  type PromoExample,
} from '@/lib/billboard/promo-examples';
import { PickerSelect } from '@/components/ui/PickerSelect';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  GripVertical,
  ImageIcon,
  LayoutGrid,
  Megaphone,
  Pencil,
  Plus,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { FileDropZone } from '@/components/ui/FileDropZone';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { DeleteConfirmModal } from '@/components/ui/DeleteConfirmModal';
import { BillboardSlidePreview, ProBillboardPlayer } from '@/components/billboard/ProBillboardPlayer';
import { liveSlides } from '@/lib/billboard/live';
import { BILLBOARD_MAX_PROMO_PHOTOS, isBillboardVideoUrl } from '@/lib/billboard/promo-media';
import {
  BILLBOARD_MAX_PRICE_TIERS,
  BILLBOARD_MAX_SLIDES,
  type BillboardKind,
  type BillboardPriceTier,
  type BillboardSlide,
} from '@/lib/billboard/types';
import { getCsrfToken } from '@/lib/utils/csrf';
import { BILLBOARD_RAW_VIDEO_MAX_MB, BILLBOARD_VIDEO_MAX_MB, BILLBOARD_VIDEO_MAX_SECONDS, shrinkBillboardVideo } from '@/lib/billboard/shrinkVideo';

interface ProBillboardManagerProps {
  businessId: string;
  businessName: string;
  publicHref: string;
  /** What the business says it does (trade, licenses, services, name): picks the example promotion. */
  tradeHints?: Array<string | null | undefined>;
}

interface Draft {
  id?: string;
  kind: BillboardKind;
  mediaUrl: string | null;
  /** Promotion photos 2 to 5 (mediaUrl is the first). Empty with a video or one photo. */
  extraMediaUrls: string[];
  headline: string;
  body: string;
  badge: string;
  ctaLabel: string;
  ctaUrl: string;
  /** Promotion look: a classic offer, or a price board with price cards. */
  style: PromoStyle;
  priceTiers: BillboardPriceTier[];
  isActive: boolean;
  durationSeconds: number;
  startsOn: string;
  endsOn: string;
}

type PromoStyle = 'classic' | 'prices';

const DURATIONS = [5, 8, 12, 20];

/** Three empty cards to start a price board. */
function starterTiers(): BillboardPriceTier[] {
  return [
    { label: 'Small', note: 'Starts at', price: '' },
    { label: 'Medium', note: 'Starts at', price: '' },
    { label: 'Large', note: 'Starts at', price: '' },
  ];
}

/** Cards worth saving: the ones with a label or a price. */
function filledTiers(tiers: BillboardPriceTier[]): BillboardPriceTier[] {
  return tiers
    .map((tier) => ({ label: tier.label.trim(), note: tier.note.trim(), price: tier.price.trim() }))
    .filter((tier) => tier.label || tier.price);
}

function emptyDraft(kind: BillboardKind = 'image'): Draft {
  return {
    kind,
    mediaUrl: null,
    extraMediaUrls: [],
    headline: '',
    body: '',
    badge: '',
    ctaLabel: '',
    ctaUrl: '',
    style: 'classic',
    priceTiers: [],
    isActive: true,
    durationSeconds: 8,
    startsOn: '',
    endsOn: '',
  };
}

function draftFromSlide(slide: BillboardSlide): Draft {
  return {
    id: slide.id,
    kind: slide.kind,
    mediaUrl: slide.mediaUrl,
    extraMediaUrls: slide.kind === 'promotion' ? [...(slide.extraMediaUrls ?? [])] : [],
    headline: slide.headline ?? '',
    body: slide.body ?? '',
    badge: slide.badge ?? '',
    ctaLabel: slide.ctaLabel ?? '',
    ctaUrl: slide.ctaUrl ?? '',
    style: slide.priceTiers && slide.priceTiers.length > 0 ? 'prices' : 'classic',
    priceTiers: (slide.priceTiers ?? []).map((tier) => ({ ...tier })),
    isActive: slide.isActive,
    durationSeconds: slide.durationSeconds,
    startsOn: slide.startsOn ?? '',
    endsOn: slide.endsOn ?? '',
  };
}

function payloadFromDraft(draft: Draft) {
  return {
    kind: draft.kind,
    mediaUrl: draft.mediaUrl,
    extraMediaUrls: draft.kind === 'promotion' && draft.mediaUrl && draft.extraMediaUrls.length > 0 ? draft.extraMediaUrls : null,
    headline: draft.headline.trim() || null,
    body: draft.body.trim() || null,
    badge: draft.badge.trim() || null,
    ctaLabel: draft.ctaLabel.trim() || null,
    ctaUrl: draft.ctaUrl.trim() || null,
    priceTiers: draft.kind === 'promotion' && draft.style === 'prices' ? filledTiers(draft.priceTiers) : null,
    isActive: draft.isActive,
    durationSeconds: draft.durationSeconds,
    startsOn: draft.startsOn || null,
    endsOn: draft.endsOn || null,
  };
}

const iconButton =
  'flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border-2 border-black bg-white text-black hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40';

export function ProBillboardManager({ businessId, businessName, publicHref, tradeHints = [] }: ProBillboardManagerProps) {
  const t = useTranslations('proBillboard');
  const [slides, setSlides] = useState<BillboardSlide[]>([]);
  const [stillPhoto, setStillPhoto] = useState<{ url: string | null; position: string | null } | null>(null);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [uploading, setUploading] = useState(false);
  /** Percent while a video is being shrunk in the browser, before it uploads. */
  const [preparing, setPreparing] = useState<number | null>(null);
  /** A note about the upload that is not an error, like a video cut to 30 seconds. */
  const [mediaNote, setMediaNote] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<BillboardSlide | null>(null);
  const [deleting, setDeleting] = useState(false);
  // Drag a slide to reorder it, the same way as the business Images tab.
  const dragFromRef = useRef<number | null>(null);
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  /** The example filled the form: show "Clear all" next to the example button. */
  const [exampleShown, setExampleShown] = useState(false);
  const example = useMemo(() => promoExampleFor([...tradeHints, businessName]), [tradeHints, businessName]);

  const priceExample = useMemo(() => priceBoardExampleFor([...tradeHints, businessName]), [tradeHints, businessName]);

  /** Every promotion template: this business's trade first, then any-trade offers, then other trades. */
  const templates = useMemo(() => promoTemplatesFor([...tradeHints, businessName]), [tradeHints, businessName]);
  const templateOptions = useMemo(
    () =>
      templates.map((template) => ({
        value: template.id,
        label: template.forThisBusiness ? `★ ${template.name}` : template.name,
        detail: `${template.trade} · ${template.badge}`,
      })),
    [templates]
  );
  /** The template picked in the list (its trade shows in the note under it). */
  const [templateId, setTemplateId] = useState('');
  const pickedTemplate = templates.find((template) => template.id === templateId) ?? null;

  /** Fill the promotion with an example for this business's trade (painting when unknown). */
  function showExample(picked: PromoExample = example) {
    if (!draft) return;
    const today = new Date();
    const pageUrl = typeof window === 'undefined' ? '' : `${window.location.origin}${publicHref}`;
    if (draft.style === 'prices') {
      setDraft({
        ...draft,
        kind: 'promotion',
        headline: priceExample.headline,
        body: priceExample.body ?? '',
        badge: priceExample.badge,
        ctaLabel: priceExample.ctaLabel,
        ctaUrl: pageUrl,
        priceTiers: priceExample.tiers,
        durationSeconds: 8,
        startsOn: dateInputValue(today),
        endsOn: dateInputValue(today, 30),
      });
      setExampleShown(true);
      setError(null);
      return;
    }
    setDraft({
      ...draft,
      kind: 'promotion',
      headline: picked.headline,
      body: picked.body,
      badge: picked.badge,
      ctaLabel: picked.ctaLabel,
      ctaUrl: pageUrl,
      durationSeconds: 8,
      startsOn: dateInputValue(today),
      endsOn: dateInputValue(today, picked.days),
    });
    setExampleShown(true);
    setError(null);
  }

  /** Empty every field again (keeps the slide type and any photo already added). */
  function clearAll() {
    if (!draft) return;
    setDraft({
      ...emptyDraft(draft.kind),
      id: draft.id,
      mediaUrl: draft.mediaUrl,
      extraMediaUrls: draft.extraMediaUrls,
      style: draft.style,
      priceTiers: draft.style === 'prices' ? starterTiers() : [],
    });
    setExampleShown(false); setTemplateId('');
    setError(null);
  }
  const playing = useMemo(() => liveSlides(slides), [slides]);

  const explain = useCallback(
    (code: string) => {
      const known: Record<string, string> = {
        headline_required: t('errors.headline_required'),
        media_required: t('errors.media_required'),
        media_invalid: t('errors.media_invalid'),
        link_invalid: t('errors.link_invalid'),
        dates_invalid: t('errors.dates_invalid'),
        cta_incomplete: t('errors.cta_incomplete'),
        too_many: t('errors.too_many'),
        unavailable: t('errors.unavailable'),
        reorder_invalid: t('errors.reorder_invalid'),
        tiers_required: t('errors.tiers_required'),
        tiers_invalid: t('errors.tiers_invalid'),
        tiers_unavailable: t('errors.tiers_unavailable'),
        video_cannot_shrink: t('errors.video_cannot_shrink'),
        media_list_unavailable: t('errors.media_list_unavailable'),
        too_many_photos: t('errors.too_many_photos', { max: BILLBOARD_MAX_PROMO_PHOTOS }),
        invalid: t('errors.invalid'),
        video_too_big: t('errors.video_too_big'),
        image_too_big: t('errors.image_too_big'),
        upload_failed: t('errors.upload_failed'),
        generic: t('errors.generic'),
      };
      return known[code] ?? t('errors.generic');
    },
    [t],
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/businesses/${businessId}/billboard?manage=1`, { credentials: 'include' });
      const data = (await response.json().catch(() => ({}))) as {
        slides?: BillboardSlide[];
        stillPhoto?: { url: string | null; position: string | null };
        error?: string;
      };
      if (!response.ok) {
        setError(explain(data.error || 'generic'));
        setSlides([]);
        return;
      }
      setSlides(data.slides ?? []);
      setStillPhoto(data.stillPhoto ?? null);
      setError(null);
    } catch {
      setError(explain('generic'));
    } finally {
      setLoading(false);
    }
  }, [businessId, explain]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function authed(path: string, method: string, body?: unknown) {
    const csrf = await getCsrfToken();
    const response = await fetch(path, {
      method,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': csrf,
      },
      body: JSON.stringify(body ? { ...(body as object), csrfToken: csrf } : { csrfToken: csrf }),
    });
    const data = (await response.json().catch(() => ({}))) as { error?: string; slide?: BillboardSlide; slides?: BillboardSlide[] };
    if (!response.ok) throw new Error(data.error || 'generic');
    return data;
  }

  /**
   * A video is shrunk to a 1080p MP4 in the browser first (a 180MB 4K clip becomes ~15MB). If this
   * browser cannot, the original goes up when it fits the 50MB limit.
   */
  async function prepareFile(file: File): Promise<File> {
    if (!file.type.startsWith('video/')) return file;
    setPreparing(0);
    try {
      const shrunk = await shrinkBillboardVideo(file, (percent) => setPreparing(percent));
      if (shrunk.ok) {
        if (shrunk.trimmed) setMediaNote(t('videoTrimmed', { seconds: BILLBOARD_VIDEO_MAX_SECONDS }));
        return shrunk.file;
      }
      if (file.size > BILLBOARD_VIDEO_MAX_MB * 1024 * 1024) throw new Error('video_cannot_shrink');
      return file;
    } finally {
      setPreparing(null);
    }
  }

  /**
   * Send one file to the billboard bucket: ask our server for a one-time link, send the file straight
   * to storage (big videos never pass through our server), then have the server check it.
   * Throws the error code on failure.
   */
  async function sendFile(original: File): Promise<{ url: string; kind: string }> {
    const file = await prepareFile(original);
    const csrf = await getCsrfToken();
    const signResponse = await fetch('/api/storage/upload-pro-billboard', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
      body: JSON.stringify({ businessId, contentType: file.type, size: file.size, csrfToken: csrf }),
    });
    const signed = (await signResponse.json().catch(() => ({}))) as { signedUrl?: string; path?: string; error?: string };
    if (!signResponse.ok || !signed.signedUrl || !signed.path) throw new Error(signed.error || 'upload_failed');

    const form = new FormData();
    form.append('cacheControl', '3600');
    form.append('', file);
    const put = await uploadWithProgress(signed.signedUrl, { method: 'PUT', credentials: 'omit', body: form, label: original.name });
    if (!put.ok) throw new Error(put.status === 413 ? (file.type.startsWith('video/') ? 'video_too_big' : 'image_too_big') : 'upload_failed');

    const confirmResponse = await fetch('/api/storage/upload-pro-billboard/confirm', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
      body: JSON.stringify({ businessId, path: signed.path, csrfToken: csrf }),
    });
    const data = (await confirmResponse.json().catch(() => ({}))) as { url?: string; kind?: string; error?: string };
    if (!confirmResponse.ok || !data.url) throw new Error(data.error || 'upload_failed');
    return { url: data.url, kind: data.kind ?? 'image' };
  }

  /**
   * Promotion backgrounds: up to 5 photos, or one video. A video replaces the photos; photos replace a
   * video. Photos past the fifth are left out with a message.
   */
  async function uploadPromoMedia(files: File[]) {
    if (!draft) return;
    setUploading(true);
    setError(null);
    setMediaNote(null);
    try {
      const video = files.find((file) => file.type.startsWith('video/'));
      if (video) {
        const sent = await sendFile(video);
        if (sent.kind !== 'video') throw new Error('media_invalid');
        setDraft((current) => (current ? { ...current, mediaUrl: sent.url, extraMediaUrls: [] } : current));
        return;
      }
      const currentList = draft.mediaUrl && !isBillboardVideoUrl(draft.mediaUrl) ? [draft.mediaUrl, ...draft.extraMediaUrls] : [];
      const room = BILLBOARD_MAX_PROMO_PHOTOS - currentList.length;
      const chosen = files.slice(0, Math.max(0, room));
      if (files.length > chosen.length) setError(explain('too_many_photos'));
      for (const file of chosen) {
        const sent = await sendFile(file);
        if (sent.kind === 'video') throw new Error('media_invalid');
        setDraft((current) => {
          if (!current) return current;
          const list = current.mediaUrl && !isBillboardVideoUrl(current.mediaUrl) ? [current.mediaUrl, ...current.extraMediaUrls] : [];
          if (list.length >= BILLBOARD_MAX_PROMO_PHOTOS) return current;
          const next = [...list, sent.url];
          return { ...current, mediaUrl: next[0], extraMediaUrls: next.slice(1) };
        });
      }
    } catch (err) {
      setError(explain(err instanceof Error ? err.message : 'upload_failed'));
    } finally {
      setUploading(false);
    }
  }

  /** Take one promotion background out (a photo or the video). */
  function removeBackground(url: string) {
    setDraft((current) => {
      if (!current) return current;
      const next = [current.mediaUrl, ...current.extraMediaUrls].filter((item): item is string => Boolean(item) && item !== url);
      return { ...current, mediaUrl: next[0] ?? null, extraMediaUrls: next.slice(1) };
    });
  }

  async function upload(file: File) {
    if (!draft) return;
    setUploading(true);
    setError(null);
    setMediaNote(null);
    try {
      let data: { url: string; kind: string };
      try {
        data = await sendFile(file);
      } catch (err) {
        setError(explain(err instanceof Error ? err.message : 'upload_failed'));
        return;
      }
      const expectVideo = draft.kind === 'video';
      if (expectVideo && data.kind !== 'video') {
        setError(explain('media_invalid'));
        return;
      }
      if (!expectVideo && data.kind === 'video') {
        setError(explain('media_invalid'));
        return;
      }
      setDraft({ ...draft, mediaUrl: data.url });
    } catch {
      setError(explain('upload_failed'));
    } finally {
      setUploading(false);
    }
  }

  function localProblem(draftToSave: Draft): string | null {
    if (draftToSave.kind === 'promotion' && !draftToSave.headline.trim()) return explain('headline_required');
    if ((draftToSave.kind === 'image' || draftToSave.kind === 'video') && !draftToSave.mediaUrl) return explain('media_required');
    if (draftToSave.kind === 'promotion' && draftToSave.style === 'prices') {
      const tiers = filledTiers(draftToSave.priceTiers);
      if (tiers.length === 0 || tiers.some((tier) => !tier.price)) return explain('tiers_required');
    }
    const hasLabel = Boolean(draftToSave.ctaLabel.trim());
    const hasUrl = Boolean(draftToSave.ctaUrl.trim());
    if (hasLabel !== hasUrl) return explain('cta_incomplete');
    if (draftToSave.startsOn && draftToSave.endsOn && draftToSave.endsOn < draftToSave.startsOn) return explain('dates_invalid');
    return null;
  }

  async function save() {
    if (!draft) return;
    const problem = localProblem(draft);
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const path = draft.id
        ? `/api/businesses/${businessId}/billboard/${draft.id}`
        : `/api/businesses/${businessId}/billboard`;
      await authed(path, draft.id ? 'PATCH' : 'POST', payloadFromDraft(draft));
      setExampleShown(false); setTemplateId(''); setDraft(null);
      await load();
    } catch (err) {
      setError(explain(err instanceof Error ? err.message : 'generic'));
    } finally {
      setSaving(false);
    }
  }

  async function move(index: number, direction: -1 | 1) {
    await moveTo(index, index + direction);
  }

  async function moveTo(index: number, target: number) {
    if (index === target || target < 0 || target >= slides.length) return;
    const next = slides.slice();
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    setSlides(next);
    try {
      const data = await authed(`/api/businesses/${businessId}/billboard`, 'PATCH', {
        orderedIds: next.map((slide) => slide.id),
      });
      if (data.slides) setSlides(data.slides);
    } catch (err) {
      setError(explain(err instanceof Error ? err.message : 'generic'));
      await load();
    }
  }

  async function toggle(slide: BillboardSlide) {
    try {
      await authed(`/api/businesses/${businessId}/billboard/${slide.id}`, 'PATCH', {
        ...payloadFromDraft(draftFromSlide(slide)),
        isActive: !slide.isActive,
      });
      await load();
    } catch (err) {
      setError(explain(err instanceof Error ? err.message : 'generic'));
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await authed(`/api/businesses/${businessId}/billboard/${pendingDelete.id}`, 'DELETE');
      setPendingDelete(null);
      await load();
    } catch (err) {
      setError(explain(err instanceof Error ? err.message : 'generic'));
    } finally {
      setDeleting(false);
    }
  }

  function changeKind(kind: BillboardKind) {
    if (!draft) return;
    const mediaStillFits = kind === 'promotion' || kind === draft.kind;
    setDraft({
      ...draft,
      kind,
      mediaUrl: mediaStillFits ? draft.mediaUrl : null,
      extraMediaUrls: kind === 'promotion' ? draft.extraMediaUrls : [],
    });
  }

  function changeStyle(style: PromoStyle) {
    if (!draft) return;
    const priceTiers = style === 'prices' && draft.priceTiers.length === 0 ? starterTiers() : draft.priceTiers;
    setDraft({ ...draft, style, priceTiers });
    setExampleShown(false); setTemplateId('');
  }

  function changeTier(index: number, field: keyof BillboardPriceTier, value: string) {
    if (!draft) return;
    setDraft({
      ...draft,
      priceTiers: draft.priceTiers.map((tier, tierIndex) => (tierIndex === index ? { ...tier, [field]: value } : tier)),
    });
  }

  /** What the slide being edited looks like on the board, before it is saved. */
  const previewSlide = useMemo((): BillboardSlide | null => {
    if (!draft || draft.kind !== 'promotion') return null;
    const payload = payloadFromDraft(draft);
    return {
      id: draft.id ?? 'preview',
      businessId,
      kind: 'promotion',
      mediaUrl: payload.mediaUrl,
      extraMediaUrls: payload.extraMediaUrls,
      headline: payload.headline,
      body: payload.body,
      badge: payload.badge,
      ctaLabel: payload.ctaLabel,
      ctaUrl: payload.ctaUrl,
      priceTiers: payload.priceTiers && payload.priceTiers.length > 0 ? payload.priceTiers : null,
      sortOrder: 0,
      isActive: true,
      durationSeconds: payload.durationSeconds,
      startsOn: null,
      endsOn: null,
      createdAt: '',
      updatedAt: '',
    };
  }, [draft, businessId]);

  const kindMeta: Record<BillboardKind, { label: string; icon: typeof ImageIcon }> = {
    image: { label: t('kinds.image'), icon: ImageIcon },
    video: { label: t('kinds.video'), icon: Video },
    promotion: { label: t('kinds.promotion'), icon: Megaphone },
  };

  return (
    <div className="space-y-4 p-3 md:p-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-sm text-gray-600">{t('intro', { name: businessName })}</p>
          <Link href={publicHref} className="cursor-pointer text-sm font-medium text-black underline">
            {t('viewPage')}
          </Link>
        </div>
        <Button
          type="button"
          size="sm"
          onClick={() => {
            setError(null);
            setExampleShown(false); setTemplateId('');
            setDraft(emptyDraft());
          }}
          disabled={slides.length >= BILLBOARD_MAX_SLIDES || draft !== null}
        >
          {t('add')}
        </Button>
      </div>

      {playing.length > 0 ? (
        <ProBillboardPlayer slides={playing} businessName={businessName} />
      ) : (
        <div className="relative flex h-[200px] items-center justify-center overflow-hidden rounded-lg border-2 border-black bg-black px-4 text-center text-sm text-white md:h-[300px]">
          {stillPhoto?.url ? (
            // The current still photo: what the public page shows while nothing is scheduled.
            <Image
              src={stillPhoto.url}
              alt={businessName}
              fill
              unoptimized
              className="object-cover"
              style={{ objectPosition: stillPhoto.position || '50% 50%' }}
              sizes="(max-width: 1200px) 100vw, 1200px"
            />
          ) : null}
          <span className={stillPhoto?.url ? 'absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-4 pb-3 pt-8 text-left' : ''}>
            {t('nothingLive')}
          </span>
        </div>
      )}

      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      {mediaNote ? <p className="text-sm text-gray-700">{mediaNote}</p> : null}
      {loading ? <p className="text-sm text-gray-500">{t('loading')}</p> : null}

      {!loading && slides.length === 0 ? <p className="text-sm text-gray-600">{t('empty')}</p> : null}

      <ul className="space-y-2">
        {slides.map((slide, index) => {
          const meta = kindMeta[slide.kind];
          const Icon = meta.icon;
          return (
            <li
              key={slide.id}
              draggable
              onDragStart={(event) => {
                dragFromRef.current = index;
                event.dataTransfer.effectAllowed = 'move';
                event.dataTransfer.setData('text/plain', String(index));
                const from = index;
                requestAnimationFrame(() => setDraggingIndex(from));
              }}
              onDragOver={(event) => {
                if (dragFromRef.current === null) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = 'move';
                if (dragOverIndex !== index) setDragOverIndex(index);
              }}
              onDrop={(event) => {
                event.preventDefault();
                const from = dragFromRef.current;
                dragFromRef.current = null;
                setDraggingIndex(null);
                setDragOverIndex(null);
                if (from === null || from === index) return;
                void moveTo(from, index);
              }}
              onDragEnd={() => {
                dragFromRef.current = null;
                setDraggingIndex(null);
                setDragOverIndex(null);
              }}
              aria-label={t('dragSlide', { index: index + 1 })}
              className={`flex cursor-grab gap-2 rounded-lg border-2 border-black bg-white p-2 active:cursor-grabbing ${
                draggingIndex === index ? 'opacity-40' : ''
              } ${
                dragOverIndex === index && draggingIndex !== null && draggingIndex !== index
                  ? 'outline outline-2 outline-offset-2 outline-black'
                  : ''
              }`}
            >
              <span className="flex shrink-0 items-center text-gray-500" aria-hidden>
                <GripVertical className="h-4 w-4" />
              </span>
              <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-md bg-black">
                {slide.mediaUrl && slide.kind !== 'video' && !isBillboardVideoUrl(slide.mediaUrl) ? (
                  <Image src={slide.mediaUrl} alt="" fill unoptimized draggable={false} className="object-cover" sizes="64px" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-white">
                    <Icon className="h-6 w-6" />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-black">
                  {slide.kind === 'promotion' && slide.priceTiers && slide.priceTiers.length > 0 ? t('style.prices') : meta.label}
                </p>
                <p className="truncate text-sm text-gray-700">{slide.headline || slide.badge || t('noCaption')}</p>
                <p className="text-xs text-gray-500">
                  {slide.isActive ? t('onBoard') : t('hidden')}
                  {slide.kind !== 'video' ? ` · ${t('seconds', { count: slide.durationSeconds })}` : ''}
                  {slide.startsOn || slide.endsOn ? ` · ${slide.startsOn || '…'} – ${slide.endsOn || '…'}` : ''}
                </p>
              </div>
              <div className="flex shrink-0 flex-col gap-1">
                <button type="button" className={iconButton} aria-label={t('moveUp')} disabled={index === 0} onClick={() => void move(index, -1)}>
                  <ChevronUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  className={iconButton}
                  aria-label={t('moveDown')}
                  disabled={index === slides.length - 1}
                  onClick={() => void move(index, 1)}
                >
                  <ChevronDown className="h-4 w-4" />
                </button>
              </div>
              <div className="flex shrink-0 flex-col gap-1">
                <button type="button" className={iconButton} aria-label={slide.isActive ? t('hide') : t('show')} onClick={() => void toggle(slide)}>
                  {slide.isActive ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                </button>
                <button type="button" className={iconButton} aria-label={t('edit')} onClick={() => { setError(null); setExampleShown(false); setTemplateId(''); setDraft(draftFromSlide(slide)); }}>
                  <Pencil className="h-4 w-4" />
                </button>
                <button type="button" className={iconButton} aria-label={t('delete')} onClick={() => setPendingDelete(slide)}>
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      {draft ? (
        <div className="space-y-3 rounded-lg border-2 border-black p-3">
          <h2 className="text-base font-bold text-black">{draft.id ? t('edit') : t('add')}</h2>
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(kindMeta) as BillboardKind[]).map((kind) => {
              const Icon = kindMeta[kind].icon;
              const selected = draft.kind === kind;
              return (
                <button
                  key={kind}
                  type="button"
                  onClick={() => changeKind(kind)}
                  className={`flex cursor-pointer flex-col items-center gap-1 rounded-lg border-2 px-2 py-2 text-xs font-medium ${
                    selected ? 'border-black bg-black text-white' : 'border-black bg-white text-black hover:bg-gray-50'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {kindMeta[kind].label}
                </button>
              );
            })}
          </div>

          {draft.kind === 'promotion' ? (
            <div className="space-y-1">
              <p className="text-sm font-medium text-black">{t('style.title')}</p>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { style: 'classic', label: t('style.classic'), hint: t('style.classicHint'), icon: Megaphone },
                    { style: 'prices', label: t('style.prices'), hint: t('style.pricesHint'), icon: LayoutGrid },
                  ] as const
                ).map((option) => {
                  const Icon = option.icon;
                  const selected = draft.style === option.style;
                  return (
                    <button
                      key={option.style}
                      type="button"
                      onClick={() => changeStyle(option.style)}
                      aria-pressed={selected}
                      className={`flex cursor-pointer items-start gap-2 rounded-lg border-2 border-black p-2 text-left ${
                        selected ? 'bg-black text-white' : 'bg-white text-black hover:bg-gray-50'
                      }`}
                    >
                      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                      <span>
                        <span className="block text-sm font-bold">{option.label}</span>
                        <span className={`block text-xs ${selected ? 'text-white/75' : 'text-gray-600'}`}>{option.hint}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {previewSlide ? (
            <div className="space-y-1">
              <p className="text-xs font-medium text-gray-600">{t('preview')}</p>
              <BillboardSlidePreview slide={previewSlide} businessName={businessName} />
            </div>
          ) : null}

          {draft.kind === 'promotion' ? (
            <div className="space-y-2">
              <FileDropZone
                accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"
                multiple
                maxSizeMb={BILLBOARD_RAW_VIDEO_MAX_MB}
                disabled={uploading}
                label={preparing !== null ? t('preparingVideo', { percent: preparing }) : uploading ? t('uploading') : t('promoMedia.label', { max: BILLBOARD_MAX_PROMO_PHOTOS })}
                hint={t('promoMedia.hint')}
                onFiles={(files) => void uploadPromoMedia(files)}
              />
              {draft.mediaUrl ? (
                <ul className="flex flex-wrap gap-2">
                  {[draft.mediaUrl, ...draft.extraMediaUrls].map((url, index) => (
                    <li key={url} className="relative h-16 w-16 overflow-hidden rounded-md border-2 border-black bg-black">
                      {isBillboardVideoUrl(url) ? (
                        <video src={url} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                      ) : (
                        <Image src={url} alt="" fill unoptimized className="object-cover" sizes="64px" />
                      )}
                      <span className="absolute bottom-0.5 left-0.5 rounded-md bg-black/75 px-1 text-[10px] font-bold text-white">
                        {isBillboardVideoUrl(url) ? <Video className="h-3 w-3" aria-hidden /> : index + 1}
                      </span>
                      <button
                        type="button"
                        className="absolute right-0.5 top-0.5 flex h-5 w-5 cursor-pointer items-center justify-center rounded-md bg-white text-black shadow hover:bg-gray-100"
                        aria-label={t('promoMedia.remove', { number: index + 1 })}
                        disabled={uploading}
                        onClick={() => removeBackground(url)}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          {draft.kind !== 'promotion' ? (
          <FileDropZone
            accept={draft.kind === 'video' ? 'video/mp4,video/webm,video/quicktime' : 'image/jpeg,image/png,image/webp'}
            maxSizeMb={draft.kind === 'video' ? BILLBOARD_RAW_VIDEO_MAX_MB : 5}
            disabled={uploading}
            label={preparing !== null ? t('preparingVideo', { percent: preparing }) : uploading ? t('uploading') : draft.kind === 'video' ? t('uploadVideo') : t('uploadImage')}
            hint={draft.kind === 'video' ? t('videoHint') : t('imageHint')}
            onFiles={(files) => {
              const file = files[0];
              if (file) void upload(file);
            }}
          />
          ) : null}
          {draft.kind !== 'promotion' && draft.mediaUrl ? (
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-xs text-gray-600">{t('fileReady')}</p>
              <button type="button" className="cursor-pointer text-sm font-medium underline" onClick={() => setDraft({ ...draft, mediaUrl: null })}>
                {t('removeFile')}
              </button>
            </div>
          ) : null}

          {draft.kind === 'promotion' ? (
            <div className="flex flex-wrap items-center gap-2">
              {draft.style === 'prices' ? (
                <button
                  type="button"
                  onClick={() => showExample()}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-lg border-2 border-black bg-white px-3 py-1.5 text-sm font-medium text-black hover:bg-gray-50"
                >
                  <Sparkles className="h-4 w-4 text-red-600" aria-hidden />
                  {t('example.show')}
                </button>
              ) : (
                <div className="w-full">
                  <p className="mb-1 flex items-center gap-1.5 text-sm font-medium text-black">
                    <Sparkles className="h-4 w-4 text-red-600" aria-hidden />
                    {t('templates.label')}
                  </p>
                  <PickerSelect
                    value={templateId}
                    options={templateOptions}
                    placeholder={t('templates.placeholder', { count: templates.length })}
                    aria-label={t('templates.label')}
                    onChange={(id) => {
                      const picked = templates.find((template) => template.id === id);
                      setTemplateId(id);
                      if (picked) showExample(picked);
                    }}
                  />
                  <p className="mt-1 text-xs text-gray-600">{t('templates.hint')}</p>
                </div>
              )}
              {exampleShown ? (
                <>
                  <button
                    type="button"
                    onClick={clearAll}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-lg border-2 border-black bg-white px-3 py-1.5 text-sm font-medium text-black hover:bg-gray-50"
                  >
                    <Eraser className="h-4 w-4" aria-hidden />
                    {t('example.clear')}
                  </button>
                  <span className="text-xs text-gray-600">{t('example.note', {
                      trade: draft.style === 'prices' ? priceExample.trade : (pickedTemplate?.trade ?? example.trade),
                    })}</span>
                </>
              ) : null}
            </div>
          ) : null}

          <label className="block text-sm font-medium text-black">
            {t('headline')}
            {draft.kind === 'promotion' ? ' *' : ''}
            <Input className="mt-1" value={draft.headline} maxLength={80} onChange={(event) => setDraft({ ...draft, headline: event.target.value })} />
          </label>

          {draft.kind === 'promotion' ? (
            <>
              <label className="block text-sm font-medium text-black">
                {t('body')}
                <textarea
                  value={draft.body}
                  maxLength={240}
                  rows={3}
                  onChange={(event) => setDraft({ ...draft, body: event.target.value })}
                  className="mt-1 w-full rounded-lg border-2 border-black bg-white p-2 text-black focus:outline-none"
                />
              </label>
              <label className="block text-sm font-medium text-black">
                {t('badge')}
                <Input className="mt-1" value={draft.badge} maxLength={24} placeholder={t('badgePlaceholder')} onChange={(event) => setDraft({ ...draft, badge: event.target.value })} />
              </label>
              {draft.style === 'prices' ? (
                <div className="space-y-2 rounded-lg border-2 border-black p-2">
                  <div>
                    <p className="text-sm font-bold text-black">{t('tiers.title')}</p>
                    <p className="text-xs text-gray-600">{t('tiers.hint')}</p>
                  </div>
                  {draft.priceTiers.map((tier, index) => (
                    <div key={index} className="flex items-end gap-2">
                      <span className="mb-2 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-black text-xs font-bold text-white">
                        {index + 1}
                      </span>
                      <div className="grid min-w-0 flex-1 grid-cols-3 gap-2">
                        <label className="block text-xs font-medium text-black">
                          {t('tiers.label')}
                          <Input className="mt-1" value={tier.label} maxLength={20} placeholder={t('tiers.labelPlaceholder')} onChange={(event) => changeTier(index, 'label', event.target.value)} />
                        </label>
                        <label className="block text-xs font-medium text-black">
                          {t('tiers.note')}
                          <Input className="mt-1" value={tier.note} maxLength={20} placeholder={t('tiers.notePlaceholder')} onChange={(event) => changeTier(index, 'note', event.target.value)} />
                        </label>
                        <label className="block text-xs font-medium text-black">
                          {t('tiers.price')} *
                          <Input className="mt-1" value={tier.price} maxLength={12} placeholder="$60" onChange={(event) => changeTier(index, 'price', event.target.value)} />
                        </label>
                      </div>
                      <button
                        type="button"
                        className={`${iconButton} mb-1`}
                        aria-label={t('tiers.remove', { number: index + 1 })}
                        disabled={draft.priceTiers.length <= 1}
                        onClick={() => setDraft({ ...draft, priceTiers: draft.priceTiers.filter((_, tierIndex) => tierIndex !== index) })}
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                  {draft.priceTiers.length < BILLBOARD_MAX_PRICE_TIERS ? (
                    <button
                      type="button"
                      onClick={() => setDraft({ ...draft, priceTiers: [...draft.priceTiers, { label: '', note: 'Starts at', price: '' }] })}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-lg border-2 border-black bg-white px-3 py-1.5 text-sm font-medium text-black hover:bg-gray-50"
                    >
                      <Plus className="h-4 w-4" aria-hidden />
                      {t('tiers.add')}
                    </button>
                  ) : null}
                </div>
              ) : null}
              <div className="grid gap-3 md:grid-cols-2">
                <label className="block text-sm font-medium text-black">
                  {t('ctaLabel')}
                  <Input className="mt-1" value={draft.ctaLabel} maxLength={32} onChange={(event) => setDraft({ ...draft, ctaLabel: event.target.value })} />
                </label>
                <label className="block text-sm font-medium text-black">
                  {t('ctaUrl')}
                  <Input className="mt-1" value={draft.ctaUrl} placeholder="https://" onChange={(event) => setDraft({ ...draft, ctaUrl: event.target.value })} />
                </label>
              </div>
            </>
          ) : null}

          <div className="grid gap-3 md:grid-cols-3">
            {draft.kind !== 'video' ? (
              <label className="block text-sm font-medium text-black">
                {t('duration')}
                <Select className="mt-1" value={String(draft.durationSeconds)} onChange={(event) => setDraft({ ...draft, durationSeconds: Number(event.target.value) })}>
                  {DURATIONS.map((seconds) => (
                    <option key={seconds} value={seconds}>
                      {t('seconds', { count: seconds })}
                    </option>
                  ))}
                </Select>
              </label>
            ) : (
              <p className="text-sm text-gray-600 md:col-span-1">{t('videoPlaysOnce')}</p>
            )}
            <label className="block text-sm font-medium text-black">
              {t('starts')}
              <Input className="mt-1" type="date" value={draft.startsOn} onChange={(event) => setDraft({ ...draft, startsOn: event.target.value })} />
            </label>
            <label className="block text-sm font-medium text-black">
              {t('ends')}
              <Input className="mt-1" type="date" value={draft.endsOn} onChange={(event) => setDraft({ ...draft, endsOn: event.target.value })} />
            </label>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-black">
            <input
              type="checkbox"
              checked={draft.isActive}
              onChange={(event) => setDraft({ ...draft, isActive: event.target.checked })}
              className="h-4 w-4 accent-black"
            />
            {t('onBoard')}
          </label>

          <div className="flex gap-2">
            <Button type="button" size="sm" onClick={() => void save()} disabled={saving || uploading}>
              {saving ? t('saving') : t('save')}
            </Button>
            <Button type="button" size="sm" variant="secondary" onClick={() => { setExampleShown(false); setTemplateId(''); setDraft(null); }} disabled={saving}>
              {t('cancel')}
            </Button>
          </div>
        </div>
      ) : null}

      <DeleteConfirmModal
        isOpen={pendingDelete !== null}
        title={t('deleteTitle')}
        message={t('deleteMessage')}
        busy={deleting}
        onCancel={() => {
          if (!deleting) setPendingDelete(null);
        }}
        onConfirm={() => void confirmDelete()}
        confirmLabel={t('delete')}
        busyLabel={t('deleting')}
        cancelLabel={t('cancel')}
      />
    </div>
  );
}
