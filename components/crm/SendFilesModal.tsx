'use client';

import { useEffect, useMemo, useState } from 'react';
import { FileText, Image as ImageIcon, Loader2, Save, Send, Trash2, X } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { PickerSelect } from '@/components/ui/PickerSelect';
import { FileDropZone } from '@/components/ui/FileDropZone';
import { uploadWithProgress } from '@/lib/upload/uploadWithProgress';
import {
  ATTACH_LIMIT_BYTES,
  BUILT_IN_TEMPLATES,
  deliveryMode,
  fillTemplate,
  formatFileSize,
  LINK_DAYS,
  MAX_FILES,
  type EmailTemplate,
  type TemplateValues,
} from '@/lib/email/send-files';

export interface SendFilesClient {
  id: string;
  name: string;
  firstName?: string | null;
  email?: string | null;
  address?: string | null;
  project?: string | null;
}

/**
 * Send files by email: an HOA drawing, plans, a permit, photos. Pick a template (or write the
 * message), add new files or ones already in the client's Documents, and send. New files are kept
 * in the client's Documents. Small sends go as attachments, big ones as download links.
 */
export function SendFilesModal({
  open,
  onClose,
  client,
  businessName,
  documents,
  onSent,
}: {
  open: boolean;
  onClose: () => void;
  client: SendFilesClient;
  businessName?: string | null;
  /** Files already in the client's Documents (for this property). */
  documents: Array<{ id: string; title: string; kind?: string }>;
  onSent?: (result: { sentTo: string; count: number }) => void;
}) {
  /** The sender's name comes with the templates when the parent does not pass it. */
  const [loadedBusiness, setLoadedBusiness] = useState<string | null>(null);
  const business = businessName || loadedBusiness;
  const values: TemplateValues = useMemo(
    () => ({ client: client.name, firstName: client.firstName, address: client.address, project: client.project, business }),
    [client, business]
  );
  /** The user typed in Subject or Message: a late template load must not overwrite it. */
  const [edited, setEdited] = useState(false);
  const [templates, setTemplates] = useState<EmailTemplate[]>(BUILT_IN_TEMPLATES);
  const [canSave, setCanSave] = useState(true);
  const [templateId, setTemplateId] = useState(BUILT_IN_TEMPLATES[0].id);
  const [to, setTo] = useState(client.email ?? '');
  const [subject, setSubject] = useState(() => fillTemplate(BUILT_IN_TEMPLATES[0].subject, values));
  const [message, setMessage] = useState(() => fillTemplate(BUILT_IN_TEMPLATES[0].body, values));
  const [files, setFiles] = useState<File[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [naming, setNaming] = useState<string | null>(null);
  const [savingTemplate, setSavingTemplate] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    fetch('/api/crm/email-templates', { credentials: 'include' })
      .then((res) => res.json())
      .then((data: { templates?: EmailTemplate[]; canSave?: boolean; businessName?: string | null }) => {
        if (cancelled) return;
        if (data.templates?.length) setTemplates(data.templates);
        setCanSave(data.canSave !== false);
        if (data.businessName) setLoadedBusiness(data.businessName);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [open]);

  const chooseTemplate = (id: string) => {
    const template = templates.find((item) => item.id === id);
    setTemplateId(id);
    if (!template) return;
    setSubject(fillTemplate(template.subject, values));
    setMessage(fillTemplate(template.body, values));
    setEdited(false);
  };

  // The sender's name arrived after the first fill: fill the untouched template again with it.
  useEffect(() => {
    if (!loadedBusiness || edited) return;
    const template = templates.find((item) => item.id === templateId);
    if (!template) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- refill once the sender's name loads
    setSubject(fillTemplate(template.subject, values));
    setMessage(fillTemplate(template.body, values));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the name arrives
  }, [loadedBusiness]);

  const addFiles = (incoming: File[]) => {
    setError(null);
    setFiles((current) => {
      const next = [...current];
      for (const file of incoming) {
        if (!next.some((item) => item.name === file.name && item.size === file.size)) next.push(file);
      }
      return next.slice(0, MAX_FILES);
    });
  };

  const total = files.length + picked.length;
  const newBytes = files.reduce((sum, file) => sum + file.size, 0);
  // Existing documents' sizes are not known here: the server decides; this note is for new files.
  const mode = deliveryMode([newBytes]);

  const saveTemplate = async () => {
    const name = naming?.trim();
    if (!name) return;
    setSavingTemplate(true);
    setError(null);
    try {
      const res = await fetch('/api/crm/email-templates', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        // Saved with the client's details put back as placeholders, so it works for anyone.
        body: JSON.stringify({ name, subject: toPlaceholders(subject, values), body: toPlaceholders(message, values) }),
      });
      const data = (await res.json().catch(() => ({}))) as { template?: EmailTemplate; error?: string };
      if (!res.ok || !data.template) throw new Error(data.error || 'Could not save the template');
      setTemplates((current) => [...current, data.template!]);
      setTemplateId(data.template.id);
      setNaming(null);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save the template');
    } finally {
      setSavingTemplate(false);
    }
  };

  const deleteTemplate = async (id: string) => {
    const res = await fetch(`/api/crm/email-templates?id=${encodeURIComponent(id)}`, { method: 'DELETE', credentials: 'include' });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setError(data.error || 'Could not delete the template');
      return;
    }
    setTemplates((current) => current.filter((item) => item.id !== id));
    chooseTemplate(BUILT_IN_TEMPLATES[0].id);
  };

  const send = async () => {
    setError(null);
    if (!to.trim()) return setError('Type the email to send to.');
    if (!subject.trim()) return setError('Add a subject.');
    if (total === 0) return setError('Add at least one file.');
    setSending(true);
    try {
      const form = new FormData();
      form.append('customerId', client.id);
      form.append('to', to.trim());
      form.append('subject', subject.trim());
      form.append('message', message.trim());
      files.forEach((file) => form.append('file', file));
      picked.forEach((id) => form.append('documentId', id));
      const res = await uploadWithProgress('/api/crm/send-files', { method: 'POST', credentials: 'include', body: form });
      const data = (await res.json().catch(() => ({}))) as { sentTo?: string; count?: number; error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not send the email');
      setSent(data.sentTo ?? to.trim());
      onSent?.({ sentTo: data.sentTo ?? to.trim(), count: data.count ?? total });
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : 'Could not send the email');
    } finally {
      setSending(false);
    }
  };

  const selected = templates.find((item) => item.id === templateId);

  return (
    <Modal isOpen={open} onClose={onClose} title="Send files" maxWidth="2xl" preventCloseOnOverlayClick contentClassName="p-3 md:p-4">
      {sent ? (
        <div className="space-y-4 py-4 text-center">
          <p className="text-lg font-semibold text-gray-900">Sent to {sent}</p>
          <p className="text-sm text-gray-600">It is on {client.name}’s timeline, and you will see there when it is delivered.</p>
          <Button onClick={onClose}>Done</Button>
        </div>
      ) : (
        <div className="space-y-4">
          {error ? <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}

          <FormField label="Template">
            <PickerSelect
              value={templateId}
              onChange={chooseTemplate}
              options={templates.map((item) => ({ value: item.id, label: item.name, detail: item.builtIn ? 'Built in' : 'Yours' }))}
            />
          </FormField>
          {selected && !selected.builtIn ? (
            <button type="button" onClick={() => void deleteTemplate(selected.id)} className="-mt-2 inline-flex items-center gap-1 text-xs text-gray-600 underline">
              <Trash2 className="h-3 w-3" aria-hidden /> Delete this template
            </button>
          ) : null}

          <FormField label="To" tip="The client’s email, or someone else’s for them, like their HOA.">
            <Input type="email" value={to} onChange={(event) => setTo(event.target.value)} placeholder="name@example.com" />
          </FormField>
          <FormField label="Subject">
            <Input value={subject} onChange={(event) => { setSubject(event.target.value); setEdited(true); }} />
          </FormField>
          <FormField label="Message">
            <textarea
              value={message}
              onChange={(event) => { setMessage(event.target.value); setEdited(true); }}
              rows={7}
              className="w-full rounded-lg border-2 border-black bg-white p-2 text-black placeholder:text-gray-500 focus:outline-none"
            />
          </FormField>

          <div className="space-y-2">
            <p className="text-sm font-medium text-gray-900">Files</p>
            <FileDropZone
              onFiles={addFiles}
              multiple
              accept="application/pdf,image/jpeg,image/png,image/webp"
              maxSizeMb={20}
              compact
              label="Drop drawings, plans or photos here, or browse"
              hint={`PDF, JPG, PNG or WebP · up to 20 MB each · up to ${MAX_FILES} files`}
            />
            {files.length ? (
              <ul className="space-y-1">
                {files.map((file) => (
                  <li key={`${file.name}-${file.size}`} className="flex items-center gap-2 rounded-lg border border-gray-200 px-2 py-1.5 text-sm">
                    {file.type.startsWith('image/') ? <ImageIcon className="h-4 w-4 shrink-0 text-red-600" aria-hidden /> : <FileText className="h-4 w-4 shrink-0 text-red-600" aria-hidden />}
                    <span className="min-w-0 flex-1 truncate">{file.name}</span>
                    <span className="shrink-0 text-xs text-gray-500">{formatFileSize(file.size)}</span>
                    <button
                      type="button"
                      onClick={() => setFiles((current) => current.filter((item) => item !== file))}
                      aria-label={`Remove ${file.name}`}
                      className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md hover:bg-gray-100"
                    >
                      <X className="h-4 w-4" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            {documents.length ? (
              <div className="rounded-lg border border-gray-200 p-2">
                <p className="mb-1 text-xs font-medium text-gray-700">Or pick from {client.name}’s Documents</p>
                <ul className="max-h-40 space-y-1 overflow-y-auto">
                  {documents.map((doc) => (
                    <li key={doc.id}>
                      <label className="flex cursor-pointer items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={picked.includes(doc.id)}
                          onChange={(event) =>
                            setPicked((current) => (event.target.checked ? [...current, doc.id] : current.filter((id) => id !== doc.id)))
                          }
                          className="h-4 w-4 accent-black"
                        />
                        <span className="min-w-0 flex-1 truncate">{doc.title}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {files.length ? (
              <p className="text-xs text-gray-500">
                {mode === 'attach'
                  ? `Small enough to attach (up to ${Math.round(ATTACH_LIMIT_BYTES / (1024 * 1024))} MB in total).`
                  : `Over ${Math.round(ATTACH_LIMIT_BYTES / (1024 * 1024))} MB in total: the email gets download links that work for ${LINK_DAYS} days.`}{' '}
                New files are also saved in the client’s Documents.
              </p>
            ) : null}
          </div>

          {naming !== null ? (
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <FormField label="Template name">
                  <Input value={naming} onChange={(event) => setNaming(event.target.value)} placeholder="e.g. Pool permit" autoFocus />
                </FormField>
              </div>
              <Button type="button" variant="outline" onClick={() => setNaming(null)}>Cancel</Button>
              <Button type="button" onClick={() => void saveTemplate()} disabled={savingTemplate || !naming.trim()}>
                {savingTemplate ? 'Saving…' : 'Save'}
              </Button>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-200 pt-3">
            {canSave && naming === null ? (
              <button type="button" onClick={() => setNaming('')} className="inline-flex cursor-pointer items-center gap-1 text-sm font-medium text-gray-700 underline">
                <Save className="h-4 w-4" aria-hidden /> Save as template
              </button>
            ) : (
              <span />
            )}
            <Button type="button" onClick={() => void send()} disabled={sending}>
              {sending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" aria-hidden /> : <Send className="mr-1 h-4 w-4" aria-hidden />}
              {sending ? 'Sending…' : `Send${total ? ` ${total} ${total === 1 ? 'file' : 'files'}` : ''}`}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

/** Put the client's details back as placeholders, so a saved template works for every client. */
function toPlaceholders(text: string, values: TemplateValues): string {
  const pairs: Array<[string | null | undefined, string]> = [
    [values.client, '{client}'],
    [values.address, '{address}'],
    [values.project, '{project}'],
    [values.business, '{business}'],
    [values.firstName || values.client?.split(' ')[0], '{first_name}'],
  ];
  let result = text;
  for (const [value, placeholder] of pairs) {
    const clean = value?.trim();
    if (clean && clean.length > 1) result = result.split(clean).join(placeholder);
  }
  return result;
}
