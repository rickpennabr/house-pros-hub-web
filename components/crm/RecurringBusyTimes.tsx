'use client';

import { useCallback, useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Pencil, Plus, Repeat, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { DAY_KEYS, formatHm, weekdayLabel, type WeekSchedule } from '@/lib/booking/businessHours';
import {
  dayOutsideHours,
  hoursForDays,
  isOneWeekBlock,
  oneWeekEndsOn,
  type RecurringBlock,
} from '@/lib/booking/recurringBlocks';
import { TIME_OFF_CLASH_CODE, type ClashingBooking } from '@/lib/booking/timeOffClash';
import { TimeOffClashNotice } from '@/components/crm/TimeOffClashNotice';

/** 0 = one week only: the chosen days in the 7 days from the start date, then it stops. */
const EVERY_OPTIONS = [0, 1, 2, 3, 4] as const;

/**
 * Repeating busy times under the weekly hours: e.g. every Monday and Tuesday 2:30–4:30 PM,
 * or every other Friday. Booking slots that overlap one are not offered to customers.
 */
export function RecurringBusyTimes({
  blocks,
  onChanged,
  loaded = true,
  schedule,
}: {
  loaded?: boolean;
  /** The pro's weekly hours: new busy times start from them and must fit inside them. */
  schedule?: WeekSchedule | null;
  blocks: RecurringBlock[];
  /** Called after an add or remove so the calendar reloads. */
  onChanged: () => void;
}) {
  const t = useTranslations('proCalendar');
  const locale = useLocale();
  const [adding, setAdding] = useState(false);
  /** The busy time being changed, or null when the form adds a new one. */
  const [editingId, setEditingId] = useState<string | null>(null);
  /** An "until" date set earlier on a repeating busy time; kept when it is edited (the form has no field for it). */
  const [keptEndsOn, setKeptEndsOn] = useState<string | null>(null);
  const [days, setDays] = useState<number[]>([]);
  const [start, setStart] = useState('08:00');
  const [end, setEnd] = useState('17:00');
  /** Until the pro types a time, From/To follow the hours of the picked days. */
  const [timesTouched, setTimesTouched] = useState(false);
  const [every, setEvery] = useState(1);
  const [startsOn, setStartsOn] = useState(() => new Date().toLocaleDateString('en-CA'));
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Customers already booked inside the busy time; shown before it is saved anyway. */
  const [clash, setClash] = useState<ClashingBooking[] | null>(null);

  /** Any change to the form: a booking list shown for the old values no longer applies. */
  const edit = <T,>(set: (value: T) => void) => (value: T) => {
    setClash(null);
    set(value);
  };

  const applyHours = (pickedDays: number[]) => {
    const hours = hoursForDays(schedule, pickedDays);
    if (!hours) return;
    setStart(hours.start);
    setEnd(hours.end);
  };

  const toggleDay = (day: number) => {
    const next = days.includes(day) ? days.filter((value) => value !== day) : [...days, day].sort();
    setClash(null);
    setDays(next);
    if (!timesTouched) applyHours(next);
  };

  const openEdit = (block: RecurringBlock) => {
    const oneWeek = isOneWeekBlock(block);
    setEditingId(block.id);
    setKeptEndsOn(oneWeek ? null : block.ends_on);
    setDays([...block.weekdays].sort());
    setStart(block.start_time.slice(0, 5));
    setEnd(block.end_time.slice(0, 5));
    setTimesTouched(true);
    setEvery(oneWeek ? 0 : block.every_weeks);
    setStartsOn(block.starts_on);
    setNote(block.note ?? '');
    setError(null);
    setClash(null);
    setAdding(true);
  };

  const closeForm = () => {
    setAdding(false);
    setEditingId(null);
    setClash(null);
  };

  const openForm = () => {
    setEditingId(null);
    setKeptEndsOn(null);
    setDays([]);
    setNote('');
    setEvery(1);
    setStartsOn(new Date().toLocaleDateString('en-CA'));
    setTimesTouched(false);
    applyHours(days);
    setError(null);
    setClash(null);
    setAdding(true);
  };

  const everyLabel = (n: number) => (n === 0 ? t('repeatOneWeek') : n === 1 ? t('repeatWeekly') : n === 2 ? t('repeatBiweekly') : t('repeatEveryN', { n }));

  /** allowOverlap: the pro saw the customers booked inside and chose to save anyway. */
  const save = async (allowOverlap = false) => {
    if (days.length === 0) {
      setError(t('repeatPickDay'));
      return;
    }
    if (end <= start) {
      setError(t('repeatEndAfterStart'));
      return;
    }
    const outside = dayOutsideHours(schedule, days, start, end);
    if (outside !== null) {
      const hours = schedule?.[DAY_KEYS[outside]];
      const dayName = weekdayLabel(DAY_KEYS[outside], locale);
      setError(
        hours?.open
          ? t('repeatOutsideHours', { day: dayName, from: formatHm(hours.start, locale), to: formatHm(hours.end, locale) })
          : t('repeatDayClosed', { day: dayName })
      );
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(editingId ? `/api/crm/recurring-blocks/${editingId}` : '/api/crm/recurring-blocks', {
        method: editingId ? 'PATCH' : 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          weekdays: days,
          startTime: start,
          endTime: end,
          everyWeeks: every === 0 ? 1 : every,
          startsOn,
          endsOn: every === 0 ? oneWeekEndsOn(startsOn) : keptEndsOn && keptEndsOn >= startsOn ? keptEndsOn : null,
          note,
          allowOverlap,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 409 && data.code === TIME_OFF_CLASH_CODE) {
        setClash(Array.isArray(data.bookings) ? data.bookings : []);
        return;
      }
      if (!res.ok) throw new Error(data.error || t('saveFailed'));
      closeForm();
      setDays([]);
      setNote('');
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    setError(null);
    const res = await fetch(`/api/crm/recurring-blocks/${id}`, { method: 'DELETE', credentials: 'include' });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error || t('saveFailed'));
      return;
    }
    if (editingId === id) closeForm();
    onChanged();
  };

  const renderForm = () => (
        <div className="space-y-3 rounded-lg border-2 border-black p-3">
          <div>
            <p className="mb-1 text-sm font-medium">{t('repeatDays')}</p>
            <div className="flex flex-wrap gap-2">
              {DAY_KEYS.map((key, index) => {
                const on = days.includes(index);
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleDay(index)}
                    className={`h-9 rounded-lg border-2 border-black px-3 text-sm font-medium cursor-pointer ${on ? 'bg-black text-white' : 'bg-white hover:bg-gray-50'}`}
                  >
                    {weekdayLabel(key, locale).slice(0, 3)}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <FormField label={t('repeatFrom')}>
              <Input
                type="time"
                value={start}
                onChange={(event) => {
                  setTimesTouched(true);
                  edit(setStart)(event.target.value);
                }}
              />
            </FormField>
            <FormField label={t('repeatTo')}>
              <Input
                type="time"
                value={end}
                onChange={(event) => {
                  setTimesTouched(true);
                  edit(setEnd)(event.target.value);
                }}
              />
            </FormField>
            <FormField label={t('repeatEvery')}>
              <Select
                value={String(every)}
                onChange={(event) => edit(setEvery)(Number(event.target.value))}
              >
                {EVERY_OPTIONS.map((n) => (
                  <option key={n} value={n}>
                    {everyLabel(n)}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label={t('repeatStartsOn')}>
              <Input type="date" value={startsOn} onChange={(event) => edit(setStartsOn)(event.target.value)} />
            </FormField>
          </div>
          {every === 0 && startsOn ? (
            <p className="text-xs text-gray-600">{t('repeatOneWeekHint', { from: startsOn, to: oneWeekEndsOn(startsOn) })}</p>
          ) : null}
          <FormField label={t('repeatNote')}>
            <Input value={note} onChange={(event) => setNote(event.target.value)} maxLength={200} />
          </FormField>
          {clash ? (
            <div className="rounded-lg border-2 border-black p-3">
              <p className="mb-2 text-sm font-semibold">{t('clashTitle')}</p>
              <TimeOffClashNotice
                bookings={clash}
                busy={saving}
                onConfirm={() => void save(true)}
                onCancel={() => setClash(null)}
              />
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="primary" disabled={saving} onClick={() => void save()}>
                {saving ? t('saving') : editingId ? t('repeatUpdate') : t('repeatSave')}
              </Button>
              <Button type="button" size="sm" variant="secondary" onClick={closeForm}>
                {t('repeatCancel')}
              </Button>
            </div>
          )}
        </div>
  );

  return (
    <div className="space-y-2 border-t-2 border-gray-200 pt-3">
      <p className="flex items-center gap-2 text-sm font-semibold text-gray-900">
        <Repeat className="h-4 w-4 text-red-500" />
        {t('repeatTitle')}
      </p>
      <p className="text-sm text-gray-600">{t('repeatHelp')}</p>

      {!loaded ? (
        <div className="h-10 animate-pulse rounded-lg bg-gray-100" aria-busy="true" />
      ) : blocks.length === 0 ? (
        <p className="text-sm text-gray-500">{t('repeatEmpty')}</p>
      ) : (
        <ul className="space-y-2">
          {blocks.map((block) => (
            <li key={block.id} className="space-y-2">
              <div
                className={`flex items-center justify-between gap-3 rounded-lg border-2 px-3 py-2 text-sm ${
                  editingId === block.id ? 'border-red-500' : 'border-black'
                }`}
              >
              <div className="min-w-0">
                <p className="font-medium">
                  {block.weekdays.map((day) => weekdayLabel(DAY_KEYS[day], locale)).join(', ')} · {formatHm(block.start_time, locale)}–
                  {formatHm(block.end_time, locale)}
                </p>
                <p className="text-xs text-gray-600">
                  {isOneWeekBlock(block)
                    ? t('repeatOneWeekRange', { from: block.starts_on, to: block.ends_on })
                    : `${everyLabel(block.every_weeks)} · ${t('repeatStartsOn')} ${block.starts_on}${
                        block.ends_on ? ` · ${t('repeatUntil', { date: block.ends_on })}` : ''
                      }`}
                  {block.note ? ` · ${block.note}` : ''}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  onClick={() => (editingId === block.id ? closeForm() : openEdit(block))}
                  aria-expanded={editingId === block.id}
                  className="flex h-9 items-center gap-1 rounded-lg border-2 border-black px-2 text-xs font-medium hover:bg-gray-50 cursor-pointer"
                >
                  <Pencil className="h-4 w-4 text-red-500" />
                  {t('repeatEdit')}
                </button>
                <button
                  type="button"
                  onClick={() => void remove(block.id)}
                  className="flex h-9 items-center gap-1 rounded-lg border-2 border-black px-2 text-xs font-medium hover:bg-gray-50 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4 text-red-500" />
                  {t('repeatRemove')}
                </button>
              </div>
              </div>
              {adding && editingId === block.id ? renderForm() : null}
            </li>
          ))}
        </ul>
      )}

      {adding && !editingId ? (
        renderForm()
      ) : adding ? null : (
        <Button type="button" size="sm" variant="secondary" onClick={openForm} className="inline-flex items-center gap-1">
          <Plus className="h-4 w-4" />
          {t('repeatAdd')}
        </Button>
      )}
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
    </div>
  );
}

async function fetchRecurringBlocks(): Promise<RecurringBlock[]> {
  const res = await fetch('/api/crm/recurring-blocks', { credentials: 'include' });
  const data = await res.json().catch(() => ({}));
  return res.ok && Array.isArray(data.blocks) ? data.blocks : [];
}

/** Loads the pro's repeating busy times. */
export function useRecurringBlocks() {
  const [blocks, setBlocks] = useState<RecurringBlock[]>([]);
  /** False until the first load, so the list does not say "none" before it knows. */
  const [loaded, setLoaded] = useState(false);
  const reload = useCallback(async () => {
    setBlocks(await fetchRecurringBlocks());
  }, []);
  useEffect(() => {
    let cancelled = false;
    void fetchRecurringBlocks().then((rows) => {
      if (!cancelled) {
        setBlocks(rows);
        setLoaded(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return { blocks, reload, loaded };
}
