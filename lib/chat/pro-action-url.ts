/**
 * The Hub page a ProBot Confirm card opens when it is done: "{id}" becomes the id the API returned
 * ("/crm/invoices/{id}", "/crm/customers?open={id}"); before there is an id, the page without it.
 */
export function resolveOpenUrl(openUrl: string | undefined, createdId: string | null): string | undefined {
  if (!openUrl || !openUrl.includes('{id}')) return openUrl;
  if (createdId) return openUrl.replace('{id}', encodeURIComponent(createdId));
  return openUrl.replace(/[/?][^/?]*\{id\}.*$/, '');
}
