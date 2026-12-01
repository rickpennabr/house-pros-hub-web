import { NextRequest, NextResponse } from 'next/server';
import { resolvePublicSiteUrl } from '@/lib/utils/publicSiteUrl';
import { sendDueReviewRequests, sendStartNotices } from '@/lib/crm/job-continuity';

/**
 * GET /api/cron/job-followups (daily). Authorize with CRON_SECRET.
 * "Your job starts ..." reminders, and review requests for jobs paid in full a few days ago.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || (request.headers.get('authorization') ?? '') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const baseUrl = resolvePublicSiteUrl(null);
  const today = new Date().toISOString().slice(0, 10);
  const startNotices = await sendStartNotices(baseUrl, today);
  const reviewRequests = await sendDueReviewRequests(baseUrl);
  return NextResponse.json({ startNotices, reviewRequests });
}
