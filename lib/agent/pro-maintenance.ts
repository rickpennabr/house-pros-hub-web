/**
 * ProBot and maintenance visits:
 * - get_maintenance_on for a week or several days: each day's houses due, done or not (runMaintenanceDays).
 * - finish_visit: "mark the Lee visit done". A visit running on the clock is finished like the
 *   Finish button (PATCH finish); otherwise a visit already done is recorded with its hours and
 *   people (POST /api/crm/maintenance/visits/log), so its labor counts in the job's money.
 */
import { createServiceRoleClient } from '@/lib/supabase/server';
import type { OpenAiTool } from '@/lib/agent/tools';
import type { ChatProAction } from '@/lib/types/chat';
// pro-tools lists these tools; both sides only call each other at run time.
import { customerNames, planVisitDates, resolveDay, sameSound, todayIn, type ProToolResult } from '@/lib/agent/pro-tools';
import { pastDay } from '@/lib/agent/pro-money';
import { addDaysToDateKey, zonedLocalToUtc } from '@/lib/booking/businessHours';
import { redactForModel } from '@/lib/chat/probot-redact';
import type { CrmDb } from '@/lib/crm/crm-scope';

const MAX_DAYS = 14;
const OPEN_STATUSES = ['in_progress', 'on_break', 'paused'];
const said = (value: unknown, max = 80) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const plainText = (raw: string) => raw.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const weekdayOf = (key: string) => (new Date(`${key}T12:00:00Z`).getUTCDay() + 6) % 7; // 0 = Monday
const dayName = (key: string) => new Date(`${key}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });

export interface House {
  planId: string;
  customerId: string;
  customer: string;
  name: string;
  frequency: string;
  next: string | null;
  end: string | null;
  active: boolean;
  work: string | null;
}

export interface VisitLite {
  id: string;
  planId: string | null;
  customerId: string;
  status: string;
  startedAt: string;
  /** The visit's day in the pro's time zone. */
  day: string;
  notes: string | null;
  workerCount: number;
}

/* ---------- loading ---------- */

async function loadHouses(db: CrmDb, ownerId: string): Promise<House[]> {
  const { data } = await db
    .from('pro_crm_maintenance_plans')
    .select('id, customer_id, name, frequency, next_visit_date, end_date, is_active, scope_of_work')
    .eq('owner_id', ownerId)
    .limit(500);
  const rows = (data ?? []) as Array<{ id: string; customer_id: string; name: string; frequency: string; next_visit_date: string | null; end_date: string | null; is_active: boolean; scope_of_work: string | null }>;
  const names = await customerNames(db as never, ownerId, rows.map((row) => row.customer_id));
  return rows.map((row) => ({
    planId: row.id,
    customerId: row.customer_id,
    customer: names.get(row.customer_id) ?? 'Customer',
    name: row.name,
    frequency: row.frequency,
    next: row.next_visit_date,
    end: row.end_date,
    active: row.is_active,
    work: row.scope_of_work,
  }));
}

/** Visits (not cancelled) whose local day is from first to last. */
async function loadVisits(db: CrmDb, ownerId: string, first: string, last: string, timeZone: string): Promise<VisitLite[]> {
  const { data } = await db
    .from('pro_crm_maintenance_visits')
    .select('id, maintenance_plan_id, customer_id, status, started_at, notes, worker_count')
    .eq('owner_id', ownerId)
    .gte('started_at', `${addDaysToDateKey(first, -1)}T00:00:00Z`)
    .lt('started_at', `${addDaysToDateKey(last, 2)}T00:00:00Z`)
    .neq('status', 'cancelled')
    .limit(1000);
  return ((data ?? []) as Array<{ id: string; maintenance_plan_id: string | null; customer_id: string; status: string; started_at: string; notes: string | null; worker_count: number | null }>)
    .map((row) => ({
      id: row.id,
      planId: row.maintenance_plan_id,
      customerId: row.customer_id,
      status: row.status,
      startedAt: row.started_at,
      day: todayIn(timeZone, new Date(row.started_at)),
      notes: row.notes,
      workerCount: row.worker_count ?? 1,
    }))
    .filter((visit) => visit.day >= first && visit.day <= last);
}

/** A visit filed on this house, or on its customer with no house picked. */
const visitIsFor = (visit: Pick<VisitLite, 'planId' | 'customerId'>, house: Pick<House, 'planId' | 'customerId'>) =>
  visit.planId ? visit.planId === house.planId : visit.customerId === house.customerId;

/* ---------- reading: several days ---------- */

/** The days asked for: this week is Monday to Sunday (what is done shows too); otherwise from a day, 1 to 14 days. */
export function maintenanceRange(args: Record<string, unknown>, today: string): { days: string[] } | { error: string } {
  const run = (first: string, count: number) => ({ days: Array.from({ length: count }, (_, index) => addDaysToDateKey(first, index)) });
  const monday = addDaysToDateKey(today, -weekdayOf(today));
  if (args.week === 'this') return run(monday, 7);
  if (args.week === 'next') return run(addDaysToDateKey(monday, 7), 7);
  const daySaid = said(args.day, 40);
  const first = daySaid ? resolveDay(daySaid, today) : today;
  if (!first) return { error: `Ask which day they meant by "${daySaid}".` };
  const count = Math.round(Number(args.days));
  return run(first, Number.isFinite(count) && count >= 1 ? Math.min(count, MAX_DAYS) : 1);
}

export type DueStatus = 'done' | 'in progress' | 'not done' | 'to do';

/** Each day: the houses due (done, in progress, not done, still to do) and visits made that were not due. */
export function maintenanceDays(days: string[], houses: House[], visits: VisitLite[], today: string) {
  const last = days[days.length - 1];
  const dueDates = new Map(
    houses
      .filter((house) => house.active && house.next)
      .map((house) => [house.planId, new Set(planVisitDates(house.next!, house.frequency, last, house.end))])
  );
  const byPlan = new Map(houses.map((house) => [house.planId, house]));
  const byCustomer = new Map(houses.map((house) => [house.customerId, house]));
  const counts: Record<DueStatus, number> = { done: 0, 'in progress': 0, 'not done': 0, 'to do': 0 };
  const list = days.map((day) => {
    const onDay = visits.filter((visit) => visit.day === day);
    const used = new Set<string>();
    const due = houses
      .filter((house) => dueDates.get(house.planId)?.has(day))
      .map((house) => {
        const visit = onDay.find((row) => !used.has(row.id) && visitIsFor(row, house));
        if (visit) used.add(visit.id);
        const status: DueStatus = visit ? (visit.status === 'completed' ? 'done' : 'in progress') : day < today ? 'not done' : 'to do';
        counts[status] += 1;
        return {
          customer: house.customer,
          plan: house.name,
          status,
          ...(status === 'to do' && house.work ? { work: redactForModel(house.work).slice(0, 160) } : {}),
        };
      });
    const extra = onDay
      .filter((visit) => !used.has(visit.id))
      .map((visit) => {
        const house = (visit.planId && byPlan.get(visit.planId)) || byCustomer.get(visit.customerId);
        return { customer: house?.customer ?? 'Customer', plan: house?.name || null, status: visit.status === 'completed' ? 'done' : 'in progress', notDueThatDay: true };
      });
    return { day, dayName: dayName(day), ...(day === today ? { today: true } : {}), visits: [...due, ...extra] };
  });
  return { days: list.filter((day) => day.visits.length > 0), daysWithNothing: list.filter((day) => day.visits.length === 0).map((day) => day.dayName), counts };
}

export async function runMaintenanceDays(args: Record<string, unknown>, context: { userId: string; timeZone: string }): Promise<ProToolResult> {
  const today = todayIn(context.timeZone);
  const range = maintenanceRange(args, today);
  if ('error' in range) return { data: { error: range.error }, isError: true };
  const db = createServiceRoleClient() as unknown as CrmDb;
  const [houses, visits] = await Promise.all([
    loadHouses(db, context.userId),
    loadVisits(db, context.userId, range.days[0], range.days[range.days.length - 1], context.timeZone),
  ]);
  const customerIds = visits.filter((visit) => !houses.some((house) => house.customerId === visit.customerId)).map((visit) => visit.customerId);
  const extraNames = await customerNames(db as never, context.userId, customerIds);
  const withNames = [...houses];
  for (const [id, name] of extraNames) withNames.push({ planId: `none:${id}`, customerId: id, customer: name, name: '', frequency: '', next: null, end: null, active: false, work: null });
  return {
    data: {
      today,
      from: range.days[0],
      to: range.days[range.days.length - 1],
      ...maintenanceDays(range.days, withNames, visits, today),
      howToRead: '"not done" = due on a day already past with no visit logged. To mark one done, use finish_visit.',
    },
    isError: false,
  };
}

/* ---------- finish_visit ---------- */

export function finishVisitOpenAiTool(): OpenAiTool {
  return {
    type: 'function',
    function: {
      name: 'finish_visit',
      description:
        'Mark a maintenance visit done: "mark the Lee visit done", "we finished at the Smiths", "did the Johnson mowing yesterday, 2 hours, 3 of us". A visit running on the clock is finished (its time is counted). Otherwise the visit is recorded as done: if they did not say how long it took, ask first (and how many people, when it sounds like a crew). Prepares a card the pro confirms.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['house'],
        properties: {
          house: { type: 'string', description: 'The customer or the maintenance plan, as they said it ("Lee", "the Smith lawn").' },
          day: { type: 'string', description: 'The day of the visit as they said it ("yesterday", "monday"). Default: today.' },
          hours: { type: 'number', description: 'How long the visit took, in hours (1.5 for an hour and a half). Not needed when it is running on the clock.' },
          people: { type: 'integer', description: 'How many people worked, if they said.' },
          start_time: { type: 'string', description: 'When it started, 24-hour ("08:30"), if they said.' },
          note: { type: 'string', description: 'Anything to note on the visit, in their words.' },
        },
      },
    },
  };
}

const HOUSE_STOP_WORDS = new Set(['the', 'visit', 'house', 'job', 'at', 'for', 'of', 'mr', 'mrs', 'ms', 'la', 'el', 'de', 'do', 'da', 'casa', 'visita']);

/** Houses whose plan name and customer together have every word said. */
export function matchHouses(houses: House[], words: string): House[] {
  const wanted = plainText(words)
    .replace(/'s\b/g, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length >= 2 && !HOUSE_STOP_WORDS.has(word));
  if (wanted.length === 0) return [];
  const found = houses.filter((house) => {
    const pool = plainText(`${house.name} ${house.customer}`).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    return wanted.every((word) => pool.some((real) => real.startsWith(word) || sameSound(word, real)));
  });
  const active = found.filter((house) => house.active);
  return active.length ? active : found;
}

const houseLabel = (house: House) => `${house.customer} (${house.name})`;

export function durationText(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

function dayLabel(day: string, today: string): string {
  if (day === today) return 'Today';
  if (day === addDaysToDateKey(today, -1)) return 'Yesterday';
  return new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

/** The card that finishes a visit running on the clock, as the Finish button does. */
export function finishRunningCard(house: House, visit: VisitLite, args: { people?: number; note?: string }, now: number, timeZone: string): ChatProAction {
  const started = new Date(visit.startedAt);
  const clock = started.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone });
  const people = args.people && args.people !== visit.workerCount ? args.people : null;
  const notes = args.note ? [visit.notes, args.note].filter(Boolean).join('\n').slice(0, 4000) : null;
  return {
    kind: 'finish_visit',
    title: `Finish the visit at ${house.customer}?`,
    lines: [
      house.name,
      `Started ${clock} (${durationText((now - started.getTime()) / 1000)} ago)${visit.status === 'in_progress' ? '' : ' · on a break now'}`,
      ...(people ? [`${people} people`] : []),
      ...(args.note ? [`Note: ${args.note}`] : []),
    ],
    url: `/api/crm/maintenance/visits/${visit.id}`,
    method: 'PATCH',
    body: { finish: true, ...(people ? { workerCount: people } : {}), ...(notes ? { notes } : {}) },
    openUrl: `/crm/maintenance/visits/${visit.id}`,
    say: `The visit at ${house.customer} is still on the clock. Tap Confirm to finish it now.`,
  };
}

export interface PastVisit {
  day: string;
  startedAt: string;
  endedAt: string;
  people: number;
  note: string;
}

/** When a visit already done ran: from the start time they said, or ending now (today), or from 9 AM. */
export function pastVisitTimes(
  args: Record<string, unknown>,
  today: string,
  now: number,
  timeZone: string
): PastVisit | { error: string } {
  const hours = Number(args.hours);
  if (!Number.isFinite(hours) || hours <= 0) return { error: 'Ask how long the visit took (and how many people worked, if it was a crew).' };
  if (hours > 16) return { error: 'That is more than 16 hours. Ask how long the visit took.' };
  const daySaid = said(args.day, 40);
  const day = daySaid ? pastDay(daySaid, today) : today;
  if (!day) return { error: `Ask which day they meant by "${daySaid}".` };
  if (day > today) return { error: 'That day has not come yet. A visit is marked done on the day it was made.' };
  const length = Math.round(hours * 3_600_000);
  const time = said(args.start_time, 5);
  let start: number;
  if (/^\d{1,2}:\d{2}$/.test(time)) {
    start = zonedLocalToUtc(day, time.padStart(5, '0'), timeZone).getTime();
    if (!Number.isFinite(start)) return { error: `Ask what time it started ("${time}" is not a time).` };
    if (start + length > now) return { error: 'That would end later than now. Ask when it started, or how long it took.' };
  } else if (day === today) {
    start = now - length;
  } else {
    start = zonedLocalToUtc(day, '09:00', timeZone).getTime();
  }
  const people = Math.round(Number(args.people));
  return {
    day,
    startedAt: new Date(start).toISOString(),
    endedAt: new Date(start + length).toISOString(),
    people: Number.isFinite(people) && people >= 1 ? Math.min(people, 50) : 1,
    note: said(args.note, 1000),
  };
}

/** The card that records a visit already done. */
export function logVisitCard(house: House, visit: PastVisit, today: string, timeZone: string): ChatProAction {
  const seconds = (new Date(visit.endedAt).getTime() - new Date(visit.startedAt).getTime()) / 1000;
  const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone });
  return {
    kind: 'finish_visit',
    title: `Mark the visit at ${house.customer} done?`,
    lines: [
      house.name,
      `${dayLabel(visit.day, today)}, ${clock(visit.startedAt)} – ${clock(visit.endedAt)} · ${durationText(seconds)}`,
      ...(visit.people > 1 ? [`${visit.people} people · ${durationText(seconds * visit.people)} of work`] : []),
      ...(visit.note ? [`Note: ${visit.note}`] : []),
    ],
    url: '/api/crm/maintenance/visits/log',
    body: {
      customerId: house.customerId,
      maintenancePlanId: house.planId,
      startedAt: visit.startedAt,
      endedAt: visit.endedAt,
      visitDate: visit.day,
      workerCount: visit.people,
      notes: visit.note || null,
    },
    openUrl: '/crm/maintenance/visits/{id}',
    say: `Here's the visit at ${house.customer} to mark done. Tap Confirm to save it.`,
  };
}

export async function prepareFinishVisit(
  args: Record<string, unknown>,
  context: { userId: string; timeZone: string }
): Promise<{ action: ChatProAction } | { error: string }> {
  const words = said(args.house);
  if (!words) return { error: 'Ask which house or customer.' };
  const db = createServiceRoleClient() as unknown as CrmDb;
  const houses = await loadHouses(db, context.userId);
  if (houses.length === 0) return { error: 'They have no maintenance houses yet: a visit is filed on a house (Maintenance in the CRM). Tell them.' };
  const found = matchHouses(houses, words);
  if (found.length === 0) return { error: `No maintenance house matches "${words}". Their houses: ${houses.filter((house) => house.active).slice(0, 6).map(houseLabel).join('; ')}. Ask which one.` };
  if (found.length > 1) return { error: `Several houses match: ${found.slice(0, 5).map(houseLabel).join('; ')}. Ask which one.` };
  const house = found[0];
  const today = todayIn(context.timeZone);
  const now = Date.now();
  const daySaid = said(args.day, 40);
  const people = Math.round(Number(args.people));
  const note = said(args.note, 1000);

  // A visit running now for this house is finished, not recorded twice.
  if (!daySaid || pastDay(daySaid, today) === today) {
    const { data: open } = await db
      .from('pro_crm_maintenance_visits')
      .select('id, maintenance_plan_id, customer_id, status, started_at, notes, worker_count')
      .eq('owner_id', context.userId)
      .in('status', OPEN_STATUSES)
      .limit(5);
    const running = ((open ?? []) as Array<{ id: string; maintenance_plan_id: string | null; customer_id: string; status: string; started_at: string; notes: string | null; worker_count: number | null }>)
      .map((row) => ({ id: row.id, planId: row.maintenance_plan_id, customerId: row.customer_id, status: row.status, startedAt: row.started_at, day: today, notes: row.notes, workerCount: row.worker_count ?? 1 }))
      .find((visit) => visitIsFor(visit, house));
    if (running) {
      return { action: finishRunningCard(house, running, { people: Number.isFinite(people) && people >= 1 ? Math.min(people, 50) : undefined, note }, now, context.timeZone) };
    }
  }

  const visit = pastVisitTimes(args, today, now, context.timeZone);
  if ('error' in visit) return visit;
  const already = (await loadVisits(db, context.userId, visit.day, visit.day, context.timeZone)).find(
    (row) => row.status === 'completed' && visitIsFor(row, house)
  );
  if (already) return { error: `A visit at ${house.customer} is already marked done for ${dayLabel(visit.day, today).toLowerCase()}. Tell them; ask if they meant another day.` };
  return { action: logVisitCard(house, visit, today, context.timeZone) };
}
