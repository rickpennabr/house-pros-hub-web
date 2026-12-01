/**
 * Prefer the Google review link saved on the business (Links → Google Reviews).
 * Fall back to the Hub feedback page when there is a public slug.
 */
export function pickReviewUrl(input: {
  googleReviewUrl?: string | null;
  slug?: string | null;
  baseUrl: string;
  locale?: string;
}): string | null {
  const google = input.googleReviewUrl?.trim();
  if (google) {
    return google.startsWith('http://') || google.startsWith('https://') ? google : `https://${google}`;
  }
  const slug = input.slug?.trim();
  if (slug) return `${input.baseUrl}/${input.locale ?? 'en'}/business/${slug}/feedback`;
  return null;
}
