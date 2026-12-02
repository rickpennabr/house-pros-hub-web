/** Small HTML helpers shared by the invoice emails. Server only. */

/** Brand color mixed with white, for a light panel behind the totals (email-safe hex). */
export function emailTint(color: string, strength = 0.1): string {
  const hex = color.replace('#', '');
  const mix = (offset: number) => {
    const channel = parseInt(hex.slice(offset, offset + 2), 16);
    return Math.round(255 - (255 - channel) * strength)
      .toString(16)
      .padStart(2, '0');
  };
  return '#' + mix(0) + mix(2) + mix(4);
}

export function escapeEmailHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function emailMoney(cents: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
}

export function safeEmailColor(value: string | null | undefined): string {
  return value && /^#[0-9a-fA-F]{6}$/.test(value) ? value : '#000000';
}
