import type { SupabaseClient } from '@supabase/supabase-js';

const SIGNOUT_TIMEOUT_MS = 4000;

async function fetchWithTimeout(input: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * End the session on the server (revokes the refresh token and expires auth cookies),
 * then drop the in-memory browser session.
 *
 * The browser client's signOut alone can leave the cookie in place when middleware
 * rewrote it, so the next navigation still looks like the previous user.
 */
export async function signOutSession(
  supabase: SupabaseClient,
  options: { everywhere?: boolean } = {}
): Promise<void> {
  let serverCleared = false;
  try {
    const response = await fetchWithTimeout(
      '/api/auth/logout',
      {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ everywhere: options.everywhere === true }),
      },
      SIGNOUT_TIMEOUT_MS
    );
    serverCleared = response.ok;
  } catch {
    serverCleared = false;
  }

  try {
    await Promise.race([
      // The server already revoked it: just drop it here. If the server was unreachable, revoke from
      // the browser with the same reach (this device, or every device when asked).
      supabase.auth.signOut({ scope: serverCleared || !options.everywhere ? 'local' : 'global' }),
      new Promise<void>((resolve) => {
        setTimeout(resolve, SIGNOUT_TIMEOUT_MS);
      }),
    ]);
  } catch (error) {
    console.error('Error signing out:', error);
  }
}
