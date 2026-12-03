'use client';

import { useCallback, useEffect, useState } from 'react';
import { Check, Loader2, Lock, Phone } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';

interface PhoneAccess {
  set: boolean;
  enabled: boolean;
  locked: boolean;
  lockedUntil: string | null;
  hubNumber: string | null;
  accountPhone: string | null;
  calls: { at: string; status: string; from: string }[];
}

const STATUS: Record<string, string> = {
  verified: 'Passed the PIN',
  ended: 'Talked with ProBot',
  failed: 'PIN did not pass',
  abandoned: 'Hung up at the PIN',
  transferred: 'Sent to a person',
  verifying: 'At the PIN',
  choosing: 'Picking an account',
  ringing: 'Ringing',
};

/**
 * ProBot settings › Phone access: call ProBot from the phone on your account and type a 6-digit Phone PIN
 * to talk about your business. Caller ID alone never opens the account.
 */
export function PhoneAccessCard() {
  const [access, setAccess] = useState<PhoneAccess | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pin, setPin] = useState('');
  const [confirm, setConfirm] = useState('');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/crm/probot/phone-access', { credentials: 'include' });
      const body = (await res.json().catch(() => ({}))) as PhoneAccess & { error?: string };
      if (!res.ok) throw new Error(body.error || 'Could not load phone access');
      setAccess(body);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load phone access');
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads once from the server
    void load();
  }, [load]);

  const savePin = async () => {
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const res = await fetch('/api/crm/probot/phone-access', {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin, confirm }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(body.error || 'Could not save the PIN');
      setPin('');
      setConfirm('');
      setEditing(false);
      setNote('PIN saved. We emailed you a security notice.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the PIN');
    } finally {
      setBusy(false);
    }
  };

  const setEnabled = async (enabled: boolean) => {
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const res = await fetch('/api/crm/probot/phone-access', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(body.error || 'Could not save');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save');
    } finally {
      setBusy(false);
    }
  };

  const digitsOnly = (value: string) => value.replace(/\D/g, '').slice(0, 6);
  const showForm = !access?.set || editing;

  return (
    <section className="space-y-3 rounded-lg border-2 border-black bg-white p-4">
      <div className="flex items-center gap-2">
        <Phone className="h-5 w-5 text-red-600" aria-hidden />
        <h2 className="text-base font-semibold text-gray-900">Phone access</h2>
      </div>
      <p className="text-sm text-gray-600">
        Call ProBot{access?.hubNumber ? <> at <strong>{access.hubNumber}</strong></> : null} from the phone on your account
        {access?.accountPhone ? <> (<strong>{access.accountPhone}</strong>)</> : null}, type your Phone PIN on the keypad, and talk about
        your business. For your security, ProBot never saves or sends anything during a call: it prepares it and you confirm in the Hub.
      </p>
      {!access && !error ? (
        <p className="flex items-center gap-2 text-sm text-gray-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </p>
      ) : null}

      {access?.set ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className={`inline-flex items-center gap-1 rounded-md border-2 px-2 py-0.5 text-xs font-semibold ${access.enabled && !access.locked ? 'border-black bg-black text-white' : 'border-gray-400 text-gray-700'}`}>
            {access.locked ? <Lock className="h-3.5 w-3.5" aria-hidden /> : <Check className="h-3.5 w-3.5" aria-hidden />}
            {access.locked ? 'Locked after wrong PINs' : access.enabled ? 'On' : 'Off'}
          </span>
          {access.locked && access.lockedUntil ? (
            <span className="text-xs text-gray-600">until {new Date(access.lockedUntil).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>
          ) : null}
          <div className="ml-auto flex flex-wrap gap-2">
            {!editing ? (
              <Button variant="outline" size="sm" onClick={() => setEditing(true)} disabled={busy}>Change PIN</Button>
            ) : null}
            <Button variant="outline" size="sm" onClick={() => void setEnabled(!access.enabled || access.locked)} disabled={busy}>
              {access.enabled && !access.locked ? 'Turn off' : 'Turn on'}
            </Button>
          </div>
        </div>
      ) : null}

      {access && showForm ? (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label={access.set ? 'New Phone PIN (6 digits)' : 'Phone PIN (6 digits)'}>
              <Input type="password" inputMode="numeric" autoComplete="new-password" value={pin} onChange={(e) => setPin(digitsOnly(e.target.value))} placeholder="••••••" />
            </FormField>
            <FormField label="Type it again">
              <Input type="password" inputMode="numeric" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(digitsOnly(e.target.value))} placeholder="••••••" />
            </FormField>
          </div>
          <p className="text-xs text-gray-500">Not your bank PIN, not your birthday, not 123456. Never share it: Hub staff will never ask for it.</p>
          <div className="flex justify-end gap-2">
            {access.set ? (
              <Button variant="outline" size="sm" onClick={() => { setEditing(false); setPin(''); setConfirm(''); }} disabled={busy}>Cancel</Button>
            ) : null}
            <Button size="sm" onClick={() => void savePin()} disabled={busy || pin.length !== 6 || confirm.length !== 6}>
              {busy ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
              {access.set ? 'Save new PIN' : 'Turn on phone access'}
            </Button>
          </div>
        </div>
      ) : null}

      {access?.calls.length ? (
        <div>
          <p className="mb-1 text-xs font-semibold text-gray-700">Recent calls</p>
          <ul className="divide-y divide-gray-200 text-sm">
            {access.calls.map((call) => (
              <li key={call.at} className="flex items-center justify-between gap-2 py-1.5">
                <span className="text-gray-700">{new Date(call.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} · {call.from}</span>
                <span className={call.status === 'failed' ? 'font-semibold text-red-700' : 'text-gray-600'}>{STATUS[call.status] ?? call.status}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {note ? <p className="text-sm text-gray-700">{note}</p> : null}
      {error ? <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
    </section>
  );
}
