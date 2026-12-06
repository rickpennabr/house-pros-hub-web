/**
 * ProBot's block_time: "close next week Monday to Wednesday 7 to 1", "take Friday off", "every
 * Tuesday afternoon I'm busy". It only PREPARES time off: the pro sees the exact dates, hours and any
 * customer already booked inside, then Confirm calls the normal calendar API with their session.
 * One time → /api/crm/availability (one row per day); every week → /api/crm/recurring-blocks.
 * The done card has Undo. unblock_time is the other way: "open Saturday", "I'm free Tuesday after all".
 */
import { createServiceRoleClient } from '@/lib/supabase/server';
import type { OpenAiTool } from '@/lib/agent/tools';
import { resolveDay, todayIn } from '@/lib/agent/pro-tools';
import type { SupabaseClient } from '@supabase/supabase-js';
import { addDaysToDateKey, dateKeyInZone, zonedLocalToUtc } from '@/lib/booking/businessHours';
import { isOneWeekBlock, recurringOccurrences, type RecurringBlock } from '@/lib/booking/recurringBlocks';
import { bookingsInRanges, bookingsInRecurringBlock, type ClashingBooking, type TimeRange } from '@/lib/booking/timeOffClash';
import type { ChatProAction } from '@/lib/types/chat';

/** Most days one request may block, same as the API. */
export const MAX_BLOCK_DAYS = 31;

/** Removes several blocks at once (unblock_time, and Undo on block_time). */
const REMOVE_URL = '/api/crm/availability/remove';

/** Lines a Confirm card keeps (lib/chat/proagent-policy.ts trims to this). */
const CARD_LINES = 5;

export function blockTimeOpenAiTool(): OpenAiTool {
  return {
    type: 'function',
    function: {
      name: 'block_time',
      description:
        'Prepare time off on the pro\x27s calendar so customers cannot book it: "close next week Monday to Wednesday 7am to 1pm", "take Friday off", "I\x27m busy every Tuesday 2 to 4". One time unless they say every week. Customers already booked inside are listed on the card (they keep their visit). The pro must tap Confirm.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['from_day'],
        properties: {
          from_day: { type: 'string', description: 'First day as the pro said it ("monday", "tomorrow", "the 14th").' },
          to_day: { type: 'string', description: 'Last day, only for several days in a row ("wednesday"). Leave out for one day.' },
          week: {
            type: 'string',
            enum: ['this', 'next'],
            description: 'Only when they said "this week" or "next week" with day names.',
          },
          start_time: { type: 'string', description: '24-hour start, e.g. "07:00". Leave out for the whole day.' },
          end_time: { type: 'string', description: '24-hour end, e.g. "13:00". Leave out for the whole day.' },
          all_day: { type: 'boolean', description: 'True only when they said the whole day, all day, closed or off that day.' },
          every_week: { type: 'boolean', description: 'True only when they said every week, each week or from now on. "Next week only" is false.' },
          note: { type: 'string', description: 'Why, if they said (vacation, another job). Customers never see it.' },
        },
      },
    },
  };
}

const HM = /^([01]?\d|2[0-3]):([0-5]\d)$/;
const WEEKDAY_INDEX: Record<string, number> = {
  monday: 0, tuesday: 1, wednesday: 2, thursday: 3, friday: 4, saturday: 5, sunday: 6,
  lunes: 0, martes: 1, miercoles: 2, jueves: 3, viernes: 4, sabado: 5, domingo: 6,
  segunda: 0, terca: 1, quarta: 2, quinta: 3, sexta: 4,
};

export function weekdayOf(dateKey: string): number {
  return (new Date(`${dateKey}T12:00:00Z`).getUTCDay() + 6) % 7; // 0 = Monday
}

/** "monday", "next monday", "segunda-feira" → 0..6, or null when it is not a day name. */
function weekdayWord(raw: string): number | null {
  const word = raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/^(next|this|el|la|o|a|proximo|proxima)\s+/, '')
    .replace(/-feira$/, '');
  return word in WEEKDAY_INDEX ? WEEKDAY_INDEX[word] : null;
}

/** A day the pro said, inside "this week" / "next week" (Monday to Sunday) when they gave one. */
function dayFor(raw: string, week: 'this' | 'next' | null, today: string): string | null {
  const weekday = week ? weekdayWord(raw) : null;
  if (weekday !== null && week) {
    const monday = addDaysToDateKey(today, -weekdayOf(today) + (week === 'next' ? 7 : 0));
    return addDaysToDateKey(monday, weekday);
  }
  return resolveDay(raw, today);
}

function hm(raw: unknown): string | null {
  const match = typeof raw === 'string' ? raw.trim().match(HM) : null;
  return match ? `${match[1].padStart(2, '0')}:${match[2]}` : null;
}

export type TimeOffPlan =
  | {
      ok: true;
      days: string[];
      /** null = the whole day. */
      hours: { start: string; end: string } | null;
      everyWeek: boolean;
      note: string | null;
    }
  | { ok: false; error: string };

/**
 * The days the pro named (from_day, to_day, week), or the one question ProBot must ask. Reading the
 * calendar (get_calendar) may look at past days and fewer of them at once.
 */
export function planDays(
  args: Record<string, unknown>,
  today: string,
  options: { allowPast?: boolean; maxDays?: number } = {}
): { ok: true; days: string[] } | { ok: false; error: string } {
  const maxDays = options.maxDays ?? MAX_BLOCK_DAYS;
  const said = (value: unknown) => (typeof value === 'string' ? value.trim().slice(0, 40) : '');
  const week = args.week === 'this' || args.week === 'next' ? args.week : null;
  const fromSaid = said(args.from_day);
  if (!fromSaid) return { ok: false, error: 'Ask which day or days they mean.' };
  // On a Sunday, "this week" / "next week" with day names can mean the week starting tomorrow or the
  // one after (weeks here run Monday to Sunday, many people count from Sunday). Ask, don't pick.
  if (week && weekdayOf(today) === 6 && weekdayWord(fromSaid) !== null) {
    const tomorrow = addDaysToDateKey(today, 1);
    const weekAfter = addDaysToDateKey(today, 8);
    return {
      ok: false,
      error: `Ask which week they mean: starting tomorrow (${dayLabel(tomorrow)}) or the week after (${dayLabel(weekAfter)}). Then call again with exact dates (from_day "${tomorrow}" or "${weekAfter}") and no week.`,
    };
  }
  const from = dayFor(fromSaid, week, today);
  if (!from) return { ok: false, error: `Ask which day they meant; "${fromSaid}" is not a day I can read.` };
  const toSaid = said(args.to_day);
  // "From the 14th to Wednesday": a day name for the last day is the first one on or after the first day.
  const toWeekday = toSaid && !week ? weekdayWord(toSaid) : null;
  const to = !toSaid
    ? from
    : toWeekday !== null
      ? addDaysToDateKey(from, (toWeekday - weekdayOf(from) + 7) % 7)
      : dayFor(toSaid, week, today);
  if (!to) return { ok: false, error: `Ask which day is the last one; "${toSaid}" is not a day I can read.` };
  if (to < from) return { ok: false, error: 'The last day comes before the first one. Ask which days they meant.' };
  if (from < today && !options.allowPast) return { ok: false, error: 'That day already passed. Ask which day they meant.' };

  const days: string[] = [];
  for (let key = from; key <= to; key = addDaysToDateKey(key, 1)) {
    days.push(key);
    if (days.length > maxDays) {
      return {
        ok: false,
        error: maxDays === MAX_BLOCK_DAYS ? `That is more than ${maxDays} days. Ask them to do a month or less at a time.` : `That is more than ${maxDays} days. Look at ${maxDays} days or fewer at a time.`,
      };
    }
  }
  return { ok: true, days };
}

/** What the pro asked for, as exact days and hours, or the one question ProBot must ask. */
export function planTimeOff(args: Record<string, unknown>, today: string): TimeOffPlan {
  const planned = planDays(args, today);
  if (!planned.ok) return planned;
  const { days } = planned;

  const start = hm(args.start_time);
  const end = hm(args.end_time);
  let hours: { start: string; end: string } | null = null;
  if (start || end) {
    if (!start) return { ok: false, error: 'Ask from what time.' };
    if (!end) return { ok: false, error: 'Ask until what time.' };
    if (end <= start) return { ok: false, error: 'The end time is before the start time. Ask for the hours again.' };
    hours = { start, end };
  } else if (args.all_day !== true) {
    return { ok: false, error: 'Ask if they want the whole day off, or only certain hours (from what time to what time).' };
  }

  const note = typeof args.note === 'string' && args.note.trim() ? args.note.trim().slice(0, 200) : null;
  return { ok: true, days, hours, everyWeek: args.every_week === true, note };
}

/** The exact time each one-time day blocks, in the pro's time zone. */
export function rangesFor(days: string[], hours: { start: string; end: string } | null, timeZone: string): TimeRange[] {
  return days.map((day) => ({
    start: zonedLocalToUtc(day, hours?.start ?? '00:00', timeZone).toISOString(),
    end: (hours ? zonedLocalToUtc(day, hours.end, timeZone) : zonedLocalToUtc(addDaysToDateKey(day, 1), '00:00', timeZone)).toISOString(),
  }));
}

const dayLabel = (key: string, weekday: 'long' | 'short' = 'short') =>
  new Date(`${key}T12:00:00Z`).toLocaleDateString('en-US', { weekday, month: 'short', day: 'numeric', timeZone: 'UTC' });

const clock = (value: string) => {
  const [h, m] = value.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};

const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function bookedLine(booking: ClashingBooking): string {
  const when = new Date(booking.startAt).toLocaleString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: booking.timezone,
  });
  return `${booking.name} · ${when}`;
}

/** Card lines and the body for the API, from a plan and the bookings it covers. */
export function blockTimeAction(
  plan: Extract<TimeOffPlan, { ok: true }>,
  clashes: ClashingBooking[],
  timeZone: string
): ChatProAction {
  const weekdays = [...new Set(plan.days.map(weekdayOf))].sort((a, b) => a - b);
  const first = plan.days[0];
  const last = plan.days[plan.days.length - 1];
  const when = plan.everyWeek
    ? `Every ${weekdays.map((day) => WEEKDAY_NAMES[day]).join(', ')} · starting ${dayLabel(first)}`
    : plan.days.length === 1
      ? dayLabel(first, 'long')
      : `${dayLabel(first)} – ${dayLabel(last)} (${plan.days.length} days)`;
  const hoursLine = plan.hours ? `${clock(plan.hours.start)} – ${clock(plan.hours.end)}${plan.days.length > 1 || plan.everyWeek ? ' each day' : ''}` : 'All day';
  // A card keeps at most CARD_LINES lines (proagent-policy trims the rest), so the note shares the
  // hours line and two bookings at most are named; the rest are counted.
  const booked = clashes.length <= 2 ? clashes.map(bookedLine) : [bookedLine(clashes[0]), `+ ${clashes.length - 1} more booked`];
  const lines = [
    when,
    plan.note ? `${hoursLine} · ${plan.note}` : hoursLine,
    ...(clashes.length
      ? ['Already booked here (they keep the visit; move or cancel it in your calendar):', ...booked]
      : ['Customers can\x27t book these times.']),
  ].slice(0, CARD_LINES);
  const heads = clashes.length
    ? ` Heads up: ${clashes.length === 1 ? `${clashes[0].name} is` : `${clashes.length} customers are`} already booked in that time and keep${clashes.length === 1 ? 's' : ''} the visit.`
    : '';
  const say = `Here is the time off: ${when}, ${hoursLine.toLowerCase()}.${heads} Tap Confirm to block it.`;

  if (plan.everyWeek) {
    return {
      kind: 'block_time',
      title: 'Block this time every week?',
      lines,
      url: '/api/crm/recurring-blocks',
      body: {
        weekdays,
        startTime: plan.hours?.start ?? '00:00',
        endTime: plan.hours?.end ?? '23:59',
        everyWeeks: 1,
        startsOn: first,
        note: plan.note,
        allowOverlap: true,
      },
      openUrl: '/crm/calendar',
      say,
      undo: { url: REMOVE_URL, key: 'recurringIds' },
    };
  }
  return {
    kind: 'block_time',
    title: 'Block this time?',
    lines,
    url: '/api/crm/availability',
    body: {
      type: 'unavailable',
      ranges: rangesFor(plan.days, plan.hours, timeZone).map((range) => ({ startAt: range.start, endAt: range.end })),
      note: plan.note,
      // The bookings inside are on the card the pro confirms.
      allowOverlap: true,
    },
    openUrl: '/crm/calendar',
    say,
    undo: { url: REMOVE_URL, key: 'ids' },
  };
}

export async function prepareBlockTime(
  args: Record<string, unknown>,
  context: { userId: string; timeZone: string }
): Promise<{ action: ChatProAction } | { error: string }> {
  const plan = planTimeOff(args, todayIn(context.timeZone));
  if (!plan.ok) return { error: plan.error };
  const db = createServiceRoleClient();
  const clashes = plan.everyWeek
    ? await bookingsInRecurringBlock(db, context.userId, {
        weekdays: [...new Set(plan.days.map(weekdayOf))].sort((a, b) => a - b),
        start_time: plan.hours?.start ?? '00:00',
        end_time: plan.hours?.end ?? '23:59',
        every_weeks: 1,
        starts_on: plan.days[0],
        ends_on: null,
        note: null,
      }).catch(() => [])
    : await bookingsInRanges(db, context.userId, rangesFor(plan.days, plan.hours, context.timeZone)).catch(() => []);
  return { action: blockTimeAction(plan, clashes, context.timeZone) };
}

/* ---------- unblock_time: "open Saturday", "I'm free Tuesday after all" ---------- */

export function unblockTimeOpenAiTool(): OpenAiTool {
  return {
    type: 'function',
    function: {
      name: 'unblock_time',
      description:
        'Prepare removing time off so customers can book those days again: "open Saturday this week", "I\x27m free Tuesday after all", "remove my time off next week". It removes the whole time-off blocks on those days; the card lists each one with its hours. The pro must tap Confirm.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['from_day'],
        properties: {
          from_day: { type: 'string', description: 'First day as the pro said it ("saturday", "tomorrow", "the 14th").' },
          to_day: { type: 'string', description: 'Last day, only for several days in a row.' },
          week: { type: 'string', enum: ['this', 'next'], description: 'Only when they said "this week" or "next week" with day names.' },
          remove_repeating: {
            type: 'boolean',
            description: 'True only when they said to remove a repeating (every week) busy time for good. One week of it cannot be skipped.',
          },
        },
      },
    },
  };
}

/** Time off found on the days the pro named. */
export interface FoundTimeOff {
  oneOff: Array<{ id: string; start_at: string; end_at: string; note: string | null }>;
  repeating: RecurringBlock[];
}

function timeOffLabel(row: FoundTimeOff['oneOff'][number], timeZone: string): string {
  const startKey = dateKeyInZone(new Date(row.start_at), timeZone);
  const endKey = dateKeyInZone(new Date(new Date(row.end_at).getTime() - 1), timeZone);
  const time = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone });
  const wholeDays =
    row.start_at === zonedLocalToUtc(startKey, '00:00', timeZone).toISOString() &&
    row.end_at === zonedLocalToUtc(addDaysToDateKey(endKey, 1), '00:00', timeZone).toISOString();
  const label =
    startKey !== endKey
      ? `${dayLabel(startKey)} – ${dayLabel(endKey)}${wholeDays ? '' : ` (${time(row.start_at)} – ${time(row.end_at)})`}`
      : `${dayLabel(startKey)} · ${wholeDays ? 'All day' : `${time(row.start_at)} – ${time(row.end_at)}`}`;
  return row.note ? `${label} · ${row.note}` : label;
}

function repeatingLabel(block: RecurringBlock): string {
  const days = block.weekdays.map((day) => WEEKDAY_NAMES[day]).join(', ');
  const every = isOneWeekBlock(block) ? `${days} (one week only)` : block.every_weeks > 1 ? `Every ${block.every_weeks} weeks, ${days}` : `Every ${days}`;
  return `${every} · ${clock(block.start_time)} – ${clock(block.end_time)}`;
}

/** The card for removing what was found, or what ProBot must say or ask instead. */
export function unblockTimeAction(found: FoundTimeOff, removeRepeating: boolean, timeZone: string): { action: ChatProAction } | { error: string } {
  const repeatingLabels = found.repeating.map(repeatingLabel);
  if (found.oneOff.length === 0 && found.repeating.length === 0) {
    return { error: 'Nothing is blocked on those days (no time off and no repeating busy time). Tell them those days are already open.' };
  }
  if (found.oneOff.length === 0 && !removeRepeating) {
    return {
      error: `Those days are blocked only by a repeating busy time: ${repeatingLabels.join('; ')}. One week of it cannot be skipped yet. Ask if they want the whole repeating busy time removed; if yes, call again with remove_repeating true.`,
    };
  }
  const items = [...found.oneOff.map((row) => timeOffLabel(row, timeZone)), ...(removeRepeating ? repeatingLabels : [])];
  const shown = items.length <= 3 ? items : [...items.slice(0, 2), `+ ${items.length - 2} more`];
  const kept = !removeRepeating && repeatingLabels.length ? repeatingLabels[0] : null;
  const lines = [...shown, kept ? `Stays (repeats every week): ${kept}` : 'Customers can book these times again.'].slice(0, CARD_LINES);
  const count = items.length === 1 ? 'this time off' : `these ${items.length} time-off blocks`;
  return {
    action: {
      kind: 'unblock_time',
      title: items.length === 1 ? 'Remove this time off?' : `Remove ${items.length} time-off blocks?`,
      lines,
      url: REMOVE_URL,
      body: {
        ids: found.oneOff.map((row) => row.id),
        recurringIds: removeRepeating ? found.repeating.map((block) => block.id) : [],
      },
      openUrl: '/crm/calendar',
      say: `I found ${count}: ${items.slice(0, 2).join('; ')}${items.length > 2 ? ' and more' : ''}.${kept ? ` Your repeating busy time stays (${kept}).` : ''} Tap Confirm to open it up again.`,
    },
  };
}

export async function prepareUnblockTime(
  args: Record<string, unknown>,
  context: { userId: string; timeZone: string }
): Promise<{ action: ChatProAction } | { error: string }> {
  const planned = planDays(args, todayIn(context.timeZone));
  if (!planned.ok) return { error: planned.error };
  const first = planned.days[0];
  const last = planned.days[planned.days.length - 1];
  const from = zonedLocalToUtc(first, '00:00', context.timeZone).toISOString();
  const to = zonedLocalToUtc(addDaysToDateKey(last, 1), '00:00', context.timeZone).toISOString();
  const db = createServiceRoleClient();
  const [oneOff, repeating] = await Promise.all([
    db
      .from('pro_crm_availability')
      .select('id, start_at, end_at, note')
      .eq('owner_id', context.userId)
      .eq('type', 'unavailable')
      .lt('start_at', to)
      .gt('end_at', from)
      .order('start_at', { ascending: true }),
    // The table is newer than the generated Supabase types.
    (db as unknown as SupabaseClient)
      .from('pro_recurring_blocks')
      .select('id, weekdays, start_time, end_time, every_weeks, starts_on, ends_on, note')
      .eq('owner_id', context.userId),
  ]);
  if (oneOff.error) return { error: 'Could not read the calendar right now. Tell them to try again in a moment.' };
  const blocks = (repeating.error ? [] : (repeating.data ?? [])) as RecurringBlock[];
  const found: FoundTimeOff = {
    oneOff: oneOff.data ?? [],
    repeating: blocks.filter((block) => recurringOccurrences([block], first, last, context.timeZone).length > 0),
  };
  return unblockTimeAction(found, args.remove_repeating === true, context.timeZone);
}
