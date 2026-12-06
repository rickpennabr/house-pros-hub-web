/**
 * ProBot and the pro's appointments.
 * - get_calendar reads one day or a few (up to 14): business hours, what is busy, and the free
 *   times between ("when am I free Thursday?", "what's my week?").
 * - change_appointment PREPARES moving, cancelling, or marking done or no-show one appointment
 *   ("move Maria to Thursday at 10", "cancel my 2 o'clock", "John didn't show"). It can be a visit a
 *   customer booked online (pro_estimate_bookings, PATCH /api/crm/bookings/[id], which emails the
 *   customer), or an event on the pro's own calendar (pro_crm_tasks, /api/crm/tasks/[id]).
 * Nothing changes until the pro taps Confirm, and the same API checks run then.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { createServiceRoleClient } from '@/lib/supabase/server';
import type { OpenAiTool } from '@/lib/agent/tools';
// pro-tools lists these tools; both sides only call each other at run time.
import { customerNames, resolveDay, sameSound, todayIn, type ProToolResult } from '@/lib/agent/pro-tools';
import { planDays, weekdayOf } from '@/lib/agent/pro-actions-calendar';
import {
  addDaysToDateKey,
  dateKeyInZone,
  dayKeyForDateKey,
  DEFAULT_TIMEZONE,
  minutesOf,
  zonedLocalToUtc,
  type WeekSchedule,
} from '@/lib/booking/businessHours';
import { loadBusinessBookingWindow, type BusinessBookingWindow } from '@/lib/booking/loadBookingWindow';
import { isOneWeekBlock, recurringOccurrences, type RecurringBlock } from '@/lib/booking/recurringBlocks';
import { bookingPersonName, bookingProfileNames } from '@/lib/booking/timeOffClash';
import { openSlotsForDay, slotIsOpen } from '@/lib/booking/openSlots';
import { canChangeAppointment, CHANGE_LOCKED_ERROR, slotIsFarEnough } from '@/lib/booking/appointmentPolicy';
import { redactForModel } from '@/lib/chat/probot-redact';
import type { ChatProAction } from '@/lib/types/chat';

type Db = ReturnType<typeof createServiceRoleClient>;

/** Most days get_calendar reads at once. */
export const MAX_CALENDAR_DAYS = 14;
/** How far ahead change_appointment looks for one to move or cancel. */
const LOOK_AHEAD_DAYS = 120;
/** How far back it looks for one to mark done or no-show. */
const LOOK_BACK_DAYS = 14;
/** Free gaps shorter than this are not worth saying. */
export const MIN_FREE_MINUTES = 15;
/** Lines a Confirm card keeps (lib/chat/proagent-policy.ts trims to this). */
const CARD_LINES = 5;
const DAY_MS = 86_400_000;
const HM = /^([01]?\d|2[0-3]):([0-5]\d)$/;

export interface Appointment {
  source: 'booking' | 'task';
  id: string;
  /** The business a booking is on (its hours and slots); null for the pro's own events. */
  businessId: string | null;
  /** The booking's business time zone, or the pro's for their own events. */
  timeZone: string;
  /** Who it is with: the customer, or the "meeting with" name. */
  name: string | null;
  /** The service booked, or Estimate visit / Follow-up / Meeting / the event's own label. */
  what: string;
  startAt: string;
  endAt: string;
}

export interface Range {
  start: number;
  end: number;
}

const TASK_LABEL: Record<string, string> = {
  estimate_appointment: 'Estimate visit',
  business_meeting: 'Meeting',
  follow_up: 'Follow-up',
};

const clockIn = (instant: string | number, timeZone: string) =>
  new Date(instant).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone });

const whenIn = (instant: string | number, timeZone: string) =>
  new Date(instant).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone });

const dayTitle = (dateKey: string) =>
  new Date(`${dateKey}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' });

/** "14:00" for an instant in a time zone. */
function hmIn(instant: string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone }).formatToParts(new Date(instant));
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? '00';
  return `${part('hour')}:${part('minute')}`;
}

function hm(raw: unknown): string | null {
  const match = typeof raw === 'string' ? raw.trim().match(HM) : null;
  return match ? `${match[1].padStart(2, '0')}:${match[2]}` : null;
}

const said = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

/* ---------- free times ---------- */

/** A day's business hours as instants, narrowed to the special "available" windows when that day has any. */
export function openRanges(schedule: WeekSchedule, timeZone: string, dateKey: string, available: Range[]): Range[] {
  const day = schedule[dayKeyForDateKey(dateKey, timeZone)];
  if (!day?.open || minutesOf(day.start) == null || minutesOf(day.end) == null) return [];
  const start = zonedLocalToUtc(dateKey, day.start, timeZone).getTime();
  const end = zonedLocalToUtc(dateKey, day.end, timeZone).getTime();
  if (!(end > start)) return [];
  if (available.length === 0) return [{ start, end }];
  return available
    .map((window) => ({ start: Math.max(start, window.start), end: Math.min(end, window.end) }))
    .filter((range) => range.end > range.start)
    .sort((a, b) => a.start - b.start);
}

/** The open hours minus everything busy, from notBefore on; gaps under MIN_FREE_MINUTES are dropped. */
export function freeWindows(open: Range[], busy: Range[], notBefore = -Infinity): Range[] {
  const sorted = busy.filter((item) => item.end > item.start).sort((a, b) => a.start - b.start);
  const free: Range[] = [];
  for (const window of open) {
    let cursor = Math.max(window.start, notBefore);
    for (const item of sorted) {
      if (cursor >= window.end) break;
      if (item.end <= cursor || item.start >= window.end) continue;
      if (item.start > cursor) free.push({ start: cursor, end: item.start });
      cursor = Math.max(cursor, item.end);
    }
    if (cursor < window.end) free.push({ start: cursor, end: window.end });
  }
  return free.filter((range) => range.end - range.start >= MIN_FREE_MINUTES * 60_000);
}

/** What get_calendar reads for the days asked. */
export interface CalendarRows {
  appointments: Appointment[];
  timeOff: Array<{ start_at: string; end_at: string; note: string | null }>;
  /** Special "available" windows (they limit a day to those hours). */
  available: Range[];
  repeating: RecurringBlock[];
}

export interface CalendarDay {
  date: string;
  day: string;
  /** "8:00 AM – 5:00 PM", "closed", or "not set". */
  hours: string;
  busy: Array<{ when: string; what: string }>;
  /** Free times inside the hours. Left out for past days and when hours are not set. */
  free?: string[];
}

function appointmentLabel(appointment: Appointment): string {
  if (appointment.source === 'booking') return `${appointment.what} · ${appointment.name ?? 'Customer'} (booked online)`;
  return appointment.name ? `${appointment.what} · ${appointment.name}` : appointment.what;
}

const noteText = (note: string | null | undefined) => (note && note.trim() ? ` · ${redactForModel(note.trim().slice(0, 120))}` : '');

/** One day of the calendar: hours, what is busy (in time order), and the free times between. */
export function calendarDay(
  dateKey: string,
  rows: CalendarRows,
  schedule: WeekSchedule | null,
  timeZone: string,
  now: Date,
  today: string
): CalendarDay {
  const dayStart = zonedLocalToUtc(dateKey, '00:00', timeZone).getTime();
  const dayEnd = zonedLocalToUtc(addDaysToDateKey(dateKey, 1), '00:00', timeZone).getTime();
  const touches = (start: number, end: number) => start < dayEnd && end > dayStart;
  const items: Array<Range & { what: string }> = [];
  for (const appointment of rows.appointments) {
    const start = Date.parse(appointment.startAt);
    const end = Date.parse(appointment.endAt);
    if (touches(start, end)) items.push({ start, end, what: appointmentLabel(appointment) });
  }
  for (const row of rows.timeOff) {
    const start = Date.parse(row.start_at);
    const end = Date.parse(row.end_at);
    if (touches(start, end)) items.push({ start, end, what: `Time off${noteText(row.note)}` });
  }
  for (const item of recurringOccurrences(rows.repeating, dateKey, dateKey, timeZone)) {
    const start = Date.parse(item.start);
    const end = Date.parse(item.end);
    const every = isOneWeekBlock(item.block) ? 'Busy' : 'Busy (every week)';
    if (touches(start, end)) items.push({ start, end, what: `${every}${noteText(item.block.note)}` });
  }
  items.sort((a, b) => a.start - b.start);

  const available = rows.available.filter((window) => touches(window.start, window.end));
  const open = schedule ? openRanges(schedule, timeZone, dateKey, available) : [];
  const clock = (instant: number) => clockIn(instant, timeZone);
  const span = (range: Range) => `${clock(range.start)} – ${clock(range.end)}`;
  const day: CalendarDay = {
    date: dateKey,
    day: dayTitle(dateKey),
    hours: !schedule ? 'not set' : open.length === 0 ? 'closed' : open.map(span).join(', '),
    busy: items.map((item) => ({
      when: item.start <= dayStart && item.end >= dayEnd ? 'all day' : span({ start: Math.max(item.start, dayStart), end: Math.min(item.end, dayEnd) }),
      what: item.what,
    })),
  };
  if (schedule && dateKey >= today) {
    // Today: from now on, rounded up to the next quarter hour.
    const quarter = 15 * 60_000;
    const notBefore = dateKey === today ? Math.ceil(now.getTime() / quarter) * quarter : -Infinity;
    day.free = freeWindows(open, items, notBefore).map(span);
  }
  return day;
}

/** The days to read: what the pro said, the whole week asked for, or the next 7 days. */
export function calendarDays(args: Record<string, unknown>, today: string): { ok: true; days: string[] } | { ok: false; error: string } {
  const run = (first: string, count: number) => ({ ok: true as const, days: Array.from({ length: count }, (_, index) => addDaysToDateKey(first, index)) });
  if (!said(args.from_day, 40)) {
    if (args.week === 'next') return run(addDaysToDateKey(today, 7 - weekdayOf(today)), 7);
    if (args.week === 'this') {
      // Today to Sunday; on a Sunday, today and the week after it.
      const left = 6 - weekdayOf(today);
      return run(today, left === 0 ? 8 : left + 1);
    }
    return run(today, 7);
  }
  return planDays(args, today, { allowPast: true, maxDays: MAX_CALENDAR_DAYS });
}

/* ---------- reading ---------- */

/** Bookings (confirmed) and the pro's own calendar events that overlap from..to, in time order. */
export async function loadAppointments(db: Db, ownerId: string, from: Date, to: Date, proTimeZone: string): Promise<Appointment[]> {
  const { data: businesses } = await db.from('businesses').select('id, timezone').eq('owner_id', ownerId);
  const zones = new Map((businesses ?? []).map((row) => [row.id, row.timezone || DEFAULT_TIMEZONE]));
  const [bookings, tasks] = await Promise.all([
    zones.size
      ? db
          .from('pro_estimate_bookings')
          .select('id, business_id, customer_user_id, guest_first_name, guest_last_name, service_name, slot_start_at, slot_end_at')
          .in('business_id', [...zones.keys()])
          .eq('status', 'confirmed')
          .lt('slot_start_at', to.toISOString())
          .gt('slot_end_at', from.toISOString())
          .order('slot_start_at', { ascending: true })
          .limit(300)
      : Promise.resolve({ data: [] }),
    db
      .from('pro_crm_tasks')
      .select('id, task_type, other_label, customer_id, meeting_with, start_at, end_at')
      .eq('owner_id', ownerId)
      .lt('start_at', to.toISOString())
      .gt('end_at', from.toISOString())
      .order('start_at', { ascending: true })
      .limit(300),
  ]);
  const bookingRows = (bookings.data ?? []) as Array<{
    id: string;
    business_id: string;
    customer_user_id: string | null;
    guest_first_name: string | null;
    guest_last_name: string | null;
    service_name: string | null;
    slot_start_at: string;
    slot_end_at: string;
  }>;
  const taskRows = tasks.data ?? [];
  const [profiles, customers] = await Promise.all([
    bookingProfileNames(db, bookingRows),
    customerNames(db, ownerId, taskRows.map((row) => row.customer_id ?? '')),
  ]);
  const list: Appointment[] = [
    ...bookingRows.map((row) => ({
      source: 'booking' as const,
      id: row.id,
      businessId: row.business_id,
      timeZone: zones.get(row.business_id) ?? proTimeZone,
      name: bookingPersonName(row, profiles),
      what: row.service_name?.trim() || 'Estimate visit',
      startAt: row.slot_start_at,
      endAt: row.slot_end_at,
    })),
    ...taskRows.map((row) => ({
      source: 'task' as const,
      id: row.id,
      businessId: null,
      timeZone: proTimeZone,
      name: (row.customer_id ? customers.get(row.customer_id) : null) ?? row.meeting_with?.trim() ?? null,
      what: TASK_LABEL[row.task_type] ?? row.other_label?.trim() ?? 'Event',
      startAt: row.start_at,
      endAt: row.end_at,
    })),
  ];
  return list.sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt));
}

/** The business whose hours the free times use: the first one with hours set, else the first one. */
async function hoursBusiness(db: Db, ownerId: string): Promise<BusinessBookingWindow | null> {
  const { data } = await db.from('businesses').select('id').eq('owner_id', ownerId).eq('is_active', true).order('created_at', { ascending: true }).limit(5);
  let first: BusinessBookingWindow | null = null;
  for (const row of data ?? []) {
    const window = await loadBusinessBookingWindow(db, row.id).catch(() => null);
    if (!window) continue;
    if (window.hoursConfigured) return window;
    first ??= window;
  }
  return first;
}

export function getCalendarOpenAiTool(): OpenAiTool {
  return {
    type: 'function',
    function: {
      name: 'get_calendar',
      description:
        'The pro\x27s calendar for one day or several (up to 14): business hours, what is busy (visits customers booked online, visits and meetings on their calendar, time off, repeating busy times) and the free times between. Use for "when am I free Thursday?", "what\x27s my week?", "what\x27s open next week?", "can I fit a job in Friday morning?". Leave every field out for the next 7 days.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          from_day: { type: 'string', description: 'First day as the pro said it ("thursday", "tomorrow", "the 14th").' },
          to_day: { type: 'string', description: 'Last day, only for several days ("friday").' },
          week: { type: 'string', enum: ['this', 'next'], description: 'When they said "this week" or "next week" (with or without day names).' },
        },
      },
    },
  };
}

export async function runGetCalendar(args: Record<string, unknown>, context: { userId: string; timeZone: string }): Promise<ProToolResult> {
  const db = createServiceRoleClient();
  const business = await hoursBusiness(db, context.userId);
  const timeZone = business?.timezone ?? context.timeZone;
  const today = todayIn(timeZone);
  const planned = calendarDays(args, today);
  if (!planned.ok) return { data: { error: planned.error }, isError: true };
  const { days } = planned;
  const from = zonedLocalToUtc(days[0], '00:00', timeZone);
  const to = zonedLocalToUtc(addDaysToDateKey(days[days.length - 1], 1), '00:00', timeZone);
  const [appointments, blocks, repeating] = await Promise.all([
    loadAppointments(db, context.userId, from, to, timeZone),
    db
      .from('pro_crm_availability')
      .select('start_at, end_at, type, note')
      .eq('owner_id', context.userId)
      .lt('start_at', to.toISOString())
      .gt('end_at', from.toISOString()),
    // The table is newer than the generated Supabase types.
    (db as unknown as SupabaseClient)
      .from('pro_recurring_blocks')
      .select('id, weekdays, start_time, end_time, every_weeks, starts_on, ends_on, note')
      .eq('owner_id', context.userId),
  ]);
  const blockRows = blocks.data ?? [];
  const rows: CalendarRows = {
    appointments,
    timeOff: blockRows.filter((row) => row.type === 'unavailable'),
    available: blockRows.filter((row) => row.type === 'available').map((row) => ({ start: Date.parse(row.start_at), end: Date.parse(row.end_at) })),
    repeating: (repeating.error ? [] : (repeating.data ?? [])) as RecurringBlock[],
  };
  const schedule = business?.hoursConfigured ? business.schedule : null;
  const now = new Date();
  return {
    data: {
      today,
      ...(schedule
        ? {}
        : { note: 'Their business hours are not set in the CRM, so free times are not worked out; only busy times are listed. Say so, and that setting their hours shows free times.' }),
      days: days.map((day) => calendarDay(day, rows, schedule, timeZone, now, today)),
    },
    isError: false,
  };
}

/* ---------- change_appointment ---------- */

export type AppointmentChange = 'move' | 'cancel' | 'done' | 'no_show';
const CHANGES: AppointmentChange[] = ['move', 'cancel', 'done', 'no_show'];

export function changeAppointmentOpenAiTool(): OpenAiTool {
  return {
    type: 'function',
    function: {
      name: 'change_appointment',
      description:
        'Prepare moving or cancelling an appointment, or marking a customer\x27s visit done or a no-show: a visit a customer booked online, or a visit, follow-up or meeting on the pro\x27s calendar. "Move Maria to Thursday at 10", "cancel my 2 o\x27clock", "push the Lee estimate to 3", "John didn\x27t show up". A customer who booked online gets an email when it is moved or cancelled. The pro must tap Confirm.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['change'],
        properties: {
          change: { type: 'string', enum: CHANGES },
          who: { type: 'string', description: 'The customer or person, as said ("Maria", "the Lees"), or what it is ("paver estimate", "meeting").' },
          day: { type: 'string', description: 'The day the appointment is on now, as said ("today", "tuesday", "the 8th").' },
          time: { type: 'string', description: 'Its start time now, 24-hour ("14:00" for "my 2 o\x27clock").' },
          new_day: { type: 'string', description: 'For move: the new day as said. Leave out when only the time changes.' },
          new_time: { type: 'string', description: 'For move: the new start time, 24-hour ("10:00").' },
        },
      },
    },
  };
}

const STOP_WORDS = new Set(['my', 'the', 'with', 'and', 'for', 'de', 'del', 'con', 'com', 'la', 'el', 'los', 'las', 'da', 'do', 'appointment', 'cita', 'agendamento']);

/** Appointments that fit what the pro said: the day, the start time, and names or words that sound the same. */
export function matchAppointments(
  list: Appointment[],
  filter: { who: string; day: string | null; time: string | null },
  timeZone: string
): Appointment[] {
  const words = filter.who
    .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
    .split(/\s+/)
    .filter((word) => word.length >= 2 && !STOP_WORDS.has(word.toLowerCase()));
  return list.filter((appointment) => {
    if (filter.day && dateKeyInZone(new Date(appointment.startAt), timeZone) !== filter.day) return false;
    if (filter.time && hmIn(appointment.startAt, timeZone) !== filter.time) return false;
    if (words.length === 0) return true;
    const pool = [...(appointment.name ?? '').split(/\s+/), ...appointment.what.split(/[\s·]+/)].filter(Boolean);
    return words.every((word) => pool.some((real) => sameSound(word, real)));
  });
}

/** "Maria Lopez · Paver estimate · Tue, Dec 8, 9:00 AM" */
function appointmentLine(appointment: Appointment): string {
  return [appointment.name, appointment.what, whenIn(appointment.startAt, appointment.timeZone)].filter(Boolean).join(' · ');
}

const firstName = (appointment: Appointment) => (appointment.name ?? '').split(/\s+/)[0] || 'The customer';

/** The Confirm card for one appointment and the change, once the new time (for move) checks out. */
export function appointmentCard(
  appointment: Appointment,
  change: AppointmentChange,
  move?: { startAt: string; endAt: string; overlaps?: Appointment[] }
): ChatProAction {
  const booking = appointment.source === 'booking';
  const who = [appointment.name, appointment.what].filter(Boolean).join(' · ');
  const when = whenIn(appointment.startAt, appointment.timeZone);
  const base = {
    kind: 'change_appointment' as const,
    url: booking ? `/api/crm/bookings/${appointment.id}` : `/api/crm/tasks/${appointment.id}`,
    openUrl: '/crm/calendar',
  };
  if (change === 'move' && move) {
    const newWhen = whenIn(move.startAt, appointment.timeZone);
    const clash = move.overlaps?.[0];
    const heads = clash ? `Heads up: overlaps ${appointmentLine(clash)}` : '';
    // A booking: the email line, then any overlap. Their own event: the overlap, else who is not emailed.
    const after = booking
      ? [`${firstName(appointment)} gets an email with the new time.`, heads]
      : [heads || (appointment.name ? `${appointment.name} is not emailed; let them know yourself.` : '')];
    return {
      ...base,
      title: 'Move this appointment?',
      lines: [who, `From: ${when}`, `To: ${newWhen}`, ...after.filter(Boolean)].slice(0, CARD_LINES),
      method: 'PATCH',
      body: booking ? { slotStartAt: move.startAt, slotEndAt: move.endAt } : { startAt: move.startAt, endAt: move.endAt },
      say: `Here's the move: ${who} from ${when} to ${newWhen}.${booking ? ` ${firstName(appointment)} gets an email with the new time.` : ''} Tap Confirm to move it.`,
    };
  }
  if (change === 'cancel') {
    if (!booking) {
      return {
        ...base,
        title: 'Remove from your calendar?',
        lines: [who, when, ...(appointment.name ? [`${appointment.name} is not emailed; let them know yourself.`] : [])],
        method: 'DELETE',
        body: {},
        say: `Here's ${who} on ${when}. Tap Confirm to take it off your calendar.`,
      };
    }
    return {
      ...base,
      title: 'Cancel this appointment?',
      lines: [who, when, `${firstName(appointment)} gets an email that it is cancelled. This can't be undone.`],
      method: 'PATCH',
      body: { status: 'cancelled' },
      say: `Here's the cancel for ${who} on ${when}. ${firstName(appointment)} gets an email once you tap Confirm.`,
    };
  }
  const noShow = change === 'no_show';
  return {
    ...base,
    title: noShow ? 'Mark as a no-show?' : 'Mark this visit done?',
    lines: [who, when, ...(noShow ? ['No email goes out.'] : [])],
    method: 'PATCH',
    body: { status: noShow ? 'no_show' : 'completed' },
    say: `Here's ${who} on ${when}. Tap Confirm to mark it ${noShow ? 'a no-show' : 'done'}.`,
  };
}

const WEEKDAY_SAID = /^(last |next |this |el |la |o |a )?(monday|tuesday|wednesday|thursday|friday|saturday|sunday|lunes|martes|miercoles|jueves|viernes|sabado|domingo|segunda|terca|quarta|quinta|sexta)(-feira)?$/;

/** The day the appointment is on, as the pro said it; a day name means the last one for done or no-show. */
export function appointmentDay(raw: string, today: string, past: boolean): { day: string } | { error: string } {
  const plain = raw.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  let day = resolveDay(plain.replace(/^last\s+/, ''), today);
  if (!day) return { error: `Ask which day the appointment is on; "${raw}" is not a day I can read.` };
  if (past && day > today && WEEKDAY_SAID.test(plain)) day = addDaysToDateKey(day, -7);
  if (past && day > today) return { error: 'That day has not come yet; a visit is marked done or a no-show once it happened. Ask which visit they mean.' };
  if (!past && day < today) return { error: 'That day already passed. Ask which appointment they mean.' };
  return { day };
}

/** The booking's open start times on a day, for a visit as long as this one (the pro's own rules, not customers'). */
async function openTimesLine(db: Db, appointment: Appointment, dateKey: string, now: Date): Promise<string> {
  if (!appointment.businessId) return '';
  const minutes = Math.round((Date.parse(appointment.endAt) - Date.parse(appointment.startAt)) / 60_000);
  const result = await openSlotsForDay(db, appointment.businessId, dateKey, now, appointment.id, { visitMinutes: minutes, applyRules: false }).catch(() => null);
  if (!result?.bookingEnabled) return '';
  const slots = result.slots.filter((slot) => slotIsFarEnough(new Date(slot.start), now));
  if (slots.length === 0) return ` Nothing is open for a ${minutes}-minute visit on ${dayTitle(dateKey)}; ask for another day.`;
  const shown = slots.slice(0, 8).map((slot) => clockIn(slot.start, appointment.timeZone));
  return ` Open times on ${dayTitle(dateKey)}: ${shown.join(', ')}${slots.length > 8 ? ` and ${slots.length - 8} more` : ''}.`;
}

export async function prepareChangeAppointment(
  args: Record<string, unknown>,
  context: { userId: string; timeZone: string }
): Promise<{ action: ChatProAction } | { error: string }> {
  const change = CHANGES.find((value) => value === args.change);
  if (!change) return { error: 'Ask whether they want to move it, cancel it, or mark it done or a no-show.' };
  const who = said(args.who, 80);
  const daySaid = said(args.day, 40);
  const time = hm(args.time);
  if (!who && !daySaid && !time) return { error: 'Ask which appointment: whose, or the day and time.' };

  const timeZone = context.timeZone;
  const today = todayIn(timeZone);
  const now = new Date();
  const past = change === 'done' || change === 'no_show';
  let day: string | null = null;
  if (daySaid) {
    const found = appointmentDay(daySaid, today, past);
    if ('error' in found) return found;
    day = found.day;
  }

  const db = createServiceRoleClient();
  const from = day
    ? zonedLocalToUtc(day, '00:00', timeZone)
    : past
      ? new Date(now.getTime() - LOOK_BACK_DAYS * DAY_MS)
      : zonedLocalToUtc(today, '00:00', timeZone);
  const to = day ? zonedLocalToUtc(addDaysToDateKey(day, 1), '00:00', timeZone) : past ? now : new Date(now.getTime() + LOOK_AHEAD_DAYS * DAY_MS);
  const loaded = await loadAppointments(db, context.userId, from, to, timeZone);
  // Done and no-show are for visits that already started; move and cancel for ones from today on.
  const list = loaded.filter((item) => (past ? Date.parse(item.startAt) <= now.getTime() : Date.parse(item.startAt) >= from.getTime()));

  let found = matchAppointments(list, { who, day, time }, timeZone);
  // "My 2 o'clock" with no day: today's, when there is one.
  if (time && !day) {
    const todays = found.filter((item) => dateKeyInZone(new Date(item.startAt), timeZone) === today);
    if (todays.length) found = todays;
  }
  if (found.length === 0) {
    const range = day ? `on ${dayTitle(day)}` : past ? 'in the last two weeks' : 'coming up';
    if (list.length === 0) return { error: `There are no appointments ${range}. Tell them.` };
    const shown = (past ? list.slice(-4).reverse() : list.slice(0, 4)).map(appointmentLine);
    return { error: `No appointment ${range} matches that. Here is what there is: ${shown.join('; ')}. Ask which one they meant.` };
  }
  if (found.length > 1) {
    return { error: `Several appointments match: ${found.slice(0, 5).map(appointmentLine).join('; ')}. Ask which one (by name, day or time).` };
  }

  const appointment = found[0];
  const booking = appointment.source === 'booking';
  const start = new Date(appointment.startAt);
  if (past && !booking) {
    return { error: `${appointmentLine(appointment)} is an event on their own calendar; only visits customers booked online can be marked done or a no-show. Tell them.` };
  }
  if (booking && !past && !canChangeAppointment(start, now, 'confirmed')) {
    return { error: `${CHANGE_LOCKED_ERROR} ${appointmentLine(appointment)} is too soon to change from the Hub. Tell them to call the customer.` };
  }
  if (change !== 'move') return { action: appointmentCard(appointment, change) };

  // Move: a new day, a new time, or both.
  const newDaySaid = said(args.new_day, 40);
  const newTime = hm(args.new_time);
  if (!newDaySaid && !newTime) return { error: `Ask when to move ${appointmentLine(appointment)} to (the day and time).` };
  const localToday = todayIn(appointment.timeZone);
  const newDay = newDaySaid ? resolveDay(newDaySaid, localToday) : dateKeyInZone(start, appointment.timeZone);
  if (!newDay) return { error: `Ask which day to move it to; "${newDaySaid}" is not a day I can read.` };
  if (newDay < localToday) return { error: 'That day already passed. Ask which day to move it to.' };
  if (!newTime) {
    const open = booking ? await openTimesLine(db, appointment, newDay, now) : '';
    return { error: `Ask what time on ${dayTitle(newDay)}.${open}` };
  }
  const newStart = zonedLocalToUtc(newDay, newTime, appointment.timeZone);
  const newEnd = new Date(newStart.getTime() + (Date.parse(appointment.endAt) - start.getTime()));
  if (newStart.getTime() === start.getTime()) return { error: `That is already its time (${whenIn(appointment.startAt, appointment.timeZone)}). Ask when to move it to.` };
  if (newStart.getTime() <= now.getTime()) return { error: 'That time already passed. Ask for another time.' };

  if (booking && appointment.businessId) {
    if (!slotIsFarEnough(newStart, now)) return { error: 'The new time has to be at least 2 hours from now. Ask for a later time.' };
    const open = await slotIsOpen(db, appointment.businessId, newStart, newEnd, appointment.id, { applyRules: false });
    if (open === 'disabled') {
      return { error: 'Their online booking is turned off, so a booked visit cannot be moved from here. Tell them to turn booking back on in the CRM, or cancel it and agree a new time with the customer.' };
    }
    if (open !== 'ok') {
      const why = open === 'invalid' ? 'is not one of their booking times (outside their hours or between slots)' : 'is not open (another visit, time off, or travel time)';
      return { error: `${clockIn(newStart.getTime(), appointment.timeZone)} on ${dayTitle(newDay)} ${why}.${await openTimesLine(db, appointment, newDay, now)} Ask which time.` };
    }
    // Their own events do not block a move by the pro (openSlots ownEvents), but the card names one.
    const there = await loadAppointments(db, context.userId, newStart, newEnd, timeZone).catch(() => []);
    const overlaps = there.filter((item) => item.source === 'task');
    return { action: appointmentCard(appointment, 'move', { startAt: newStart.toISOString(), endAt: newEnd.toISOString(), overlaps }) };
  }

  // Their own event: no booking slots, but say what else is on the calendar then.
  const sameDay = await loadAppointments(db, context.userId, newStart, newEnd, timeZone).catch(() => []);
  const overlaps = sameDay.filter((item) => item.id !== appointment.id);
  return { action: appointmentCard(appointment, 'move', { startAt: newStart.toISOString(), endAt: newEnd.toISOString(), overlaps }) };
}
