/** Promotion backgrounds: up to 5 photos that take turns behind the offer, or one video. */
export const BILLBOARD_MAX_PROMO_PHOTOS = 5;

export function isBillboardVideoUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const path = url.split(/[?#]/)[0].toLowerCase();
  return path.endsWith('.mp4') || path.endsWith('.webm') || path.endsWith('.mov');
}

/** Every background of a slide in order: the main media first, then the extra photos. */
export function slideBackgrounds(slide: { mediaUrl: string | null; extraMediaUrls?: string[] | null }): string[] {
  return [slide.mediaUrl, ...(slide.extraMediaUrls ?? [])].filter((url): url is string => Boolean(url));
}
