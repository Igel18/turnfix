import React, { useEffect, useRef, useState } from 'react';
import type { StatusOption } from '../statusColorUtils';

interface Metadata {
  statusId: number | null;
  exerciseLevel: string | null;
  notes: string | null;
  version: number;
  showExerciseLevel: boolean;
}

interface Attachment {
  id: number;
  name: string;
  size: number;
  createdAt: string;
}

export interface ApparatusMetadataLabels {
  open: string;
  title: string;
  status: string;
  noStatus: string;
  exerciseLevel: string;
  notes: string;
  save: string;
  saving: string;
  close: string;
  loading: string;
  loadError: string;
  saveError: string;
  conflict: string;
  discard: string;
  attachments: string;
  upload: string;
  deleteAttachment: string;
  deleteConfirm: string;
  attachmentError: string;
  uploadTooLarge: string;
  saveFirst: string;
  deletionPending: string;
}

export interface ApparatusMetadataEditorProps {
  evaluationId: number;
  disciplineId: number;
  apiBaseUrl: string;
  statuses: StatusOption[];
  labels: ApparatusMetadataLabels;
  manageAttachments?: boolean;
}

function isMetadata(value: unknown): value is Metadata {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return (row.statusId === null || typeof row.statusId === 'number') &&
    (row.exerciseLevel === null || typeof row.exerciseLevel === 'string') &&
    (row.notes === null || typeof row.notes === 'string') &&
    typeof row.version === 'number' && typeof row.showExerciseLevel === 'boolean';
}

function isAttachment(value: unknown): value is Attachment {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return typeof row.id === 'number' && typeof row.name === 'string' &&
    typeof row.size === 'number' && typeof row.createdAt === 'string';
}

export function ApparatusMetadataEditor({ evaluationId, disciplineId, apiBaseUrl, statuses, labels, manageAttachments = false }: ApparatusMetadataEditorProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = React.useId();
  const [open, setOpen] = useState(false);
  const [metadata, setMetadata] = useState<Metadata | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [attachmentError, setAttachmentError] = useState('');
  const [attachmentNotice, setAttachmentNotice] = useState('');
  const [loadingAttachments, setLoadingAttachments] = useState(false);
  const url = `${apiBaseUrl}/apparatus-metadata/${evaluationId}/${disciplineId}`;
  const attachmentsUrl = `${apiBaseUrl}/apparatus-attachments/${evaluationId}/${disciplineId}`;

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  useEffect(() => {
    if (!open) return;
    dialog.current?.showModal();
    const controller = new AbortController();
    setMetadata(null);
    setError('');
    setAttachmentError('');
    setAttachmentNotice('');
    setAttachments([]);
    setBusy(true);
    fetch(url, { signal: controller.signal, cache: 'no-store' })
      .then(async response => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data: unknown = await response.json();
        if (!isMetadata(data)) throw new Error('Invalid metadata response');
        setMetadata(data);
        setDirty(false);
      })
      .catch(error => {
        if (!controller.signal.aborted) {
          console.error('Failed to load apparatus metadata:', error);
          setError(labels.loadError);
        }
      })
      .finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [open, url, labels.loadError]);

  const loadAttachments = async (signal?: AbortSignal) => {
    const response = await fetch(attachmentsUrl, { signal, cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data: unknown = await response.json();
    if (!Array.isArray(data) || !data.every(isAttachment)) throw new Error('Invalid attachment response');
    setAttachments(data);
  };

  useEffect(() => {
    if (!open || !manageAttachments) return;
    const controller = new AbortController();
    setLoadingAttachments(true);
    loadAttachments(controller.signal).catch(error => {
      if (!controller.signal.aborted) {
        console.error('Failed to load attachments:', error);
        setAttachmentError(labels.attachmentError);
      }
    }).finally(() => { if (!controller.signal.aborted) setLoadingAttachments(false); });
    return () => controller.abort();
  }, [open, manageAttachments, attachmentsUrl, labels.attachmentError]);

  const close = () => {
    if (busy || (dirty && !window.confirm(labels.discard))) return;
    dialog.current?.close();
    setOpen(false);
  };

  const save = async () => {
    if (!metadata || !dirty || busy) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch(url, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          version: metadata.version,
          statusId: metadata.statusId,
          notes: metadata.notes,
          ...(metadata.showExerciseLevel ? { exerciseLevel: metadata.exerciseLevel } : {}),
        }),
      });
      if (response.status === 409) {
        setError(labels.conflict);
        return;
      }
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data: unknown = await response.json();
      if (!isMetadata(data)) throw new Error('Invalid metadata response');
      setMetadata(data);
      setDirty(false);
    } catch (error) {
      console.error('Failed to save apparatus metadata:', error);
      setError(labels.saveError);
    } finally {
      setBusy(false);
    }
  };

  const uploadFile = async (file: File) => {
    if (busy || dirty || loadingAttachments) return;
    if (file.size > 50 * 1024 * 1024) {
      setAttachmentError(labels.uploadTooLarge);
      return;
    }
    setBusy(true);
    setAttachmentError('');
    setAttachmentNotice('');
    try {
      const body = new FormData();
      body.append('file', file);
      const response = await fetch(attachmentsUrl, { method: 'POST', body });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      await loadAttachments();
      const metadataResponse = await fetch(url, { cache: 'no-store' });
      if (!metadataResponse.ok) throw new Error(`HTTP ${metadataResponse.status}`);
      const data: unknown = await metadataResponse.json();
      if (!isMetadata(data)) throw new Error('Invalid metadata response');
      setMetadata(data);
    } catch (error) {
      console.error('Failed to upload attachment:', error);
      setAttachmentError(labels.attachmentError);
    } finally {
      setBusy(false);
    }
  };

  const deleteAttachment = async (id: number) => {
    if (busy || dirty || !window.confirm(labels.deleteConfirm)) return;
    setBusy(true);
    setAttachmentError('');
    setAttachmentNotice('');
    try {
      const response = await fetch(`${attachmentsUrl}/${id}`, { method: 'DELETE' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      if (response.status === 202) setAttachmentNotice(labels.deletionPending);
      await loadAttachments();
    } catch (error) {
      console.error('Failed to delete attachment:', error);
      setAttachmentError(labels.attachmentError);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="min-h-[44px] rounded border border-blue-300 px-3 py-1 text-sm text-blue-800 hover:bg-blue-50">
        {labels.open}
      </button>
      {open && (
        <dialog ref={dialog} aria-labelledby={titleId} onCancel={event => { event.preventDefault(); close(); }} className="w-full max-w-lg rounded-xl p-0 shadow-xl backdrop:bg-black/50">
          <div className="max-h-[90vh] overflow-y-auto p-5">
            <h2 id={titleId} className="mb-4 text-lg font-bold">{labels.title}</h2>
            {busy && !metadata && <p>{labels.loading}</p>}
            {error && <p role="alert" className="mb-3 text-sm text-red-700">{error}</p>}
            {metadata && (
              <div className="space-y-3">
                <label className="block text-sm font-medium">
                  {labels.status}
                  <select value={metadata.statusId ?? ''} disabled={busy} onChange={event => {
                    setMetadata({ ...metadata, statusId: event.target.value ? Number(event.target.value) : null });
                    setDirty(true);
                  }} className="mt-1 block w-full rounded border border-gray-300 p-2">
                    <option value="">{labels.noStatus}</option>
                    {statuses.map(status => <option key={status.id} value={status.id}>{status.name}</option>)}
                  </select>
                </label>
                {metadata.showExerciseLevel && (
                  <label className="block text-sm font-medium">
                    {labels.exerciseLevel}
                    <input type="text" maxLength={100} value={metadata.exerciseLevel ?? ''} disabled={busy}
                      onChange={event => { setMetadata({ ...metadata, exerciseLevel: event.target.value }); setDirty(true); }}
                      className="mt-1 block w-full rounded border border-gray-300 p-2" />
                  </label>
                )}
                {manageAttachments && metadata && (
                  <section className="mt-4 border-t pt-3">
                    <h3 className="text-sm font-semibold">{labels.attachments}</h3>
                    {attachmentError && <p role="alert" className="mt-1 text-sm text-red-700">{attachmentError}</p>}
                    {attachmentNotice && <p role="status" className="mt-1 text-sm text-amber-700">{attachmentNotice}</p>}
                    {dirty && <p className="mt-1 text-xs text-gray-600">{labels.saveFirst}</p>}
                    <ul className="mt-2 space-y-2">
                      {attachments.map(file => (
                        <li key={file.id} className="flex items-center justify-between gap-2 text-sm">
                          <a className="break-all text-blue-700 underline" href={`${attachmentsUrl}/${file.id}`} download>{file.name}</a>
                          <button type="button" disabled={busy || dirty || loadingAttachments} onClick={() => deleteAttachment(file.id)}
                            className="min-h-[44px] shrink-0 rounded border px-2 text-red-700 disabled:opacity-50">
                            {labels.deleteAttachment}
                          </button>
                        </li>
                      ))}
                    </ul>
                    <label className="mt-3 block text-sm font-medium">
                      {labels.upload}
                      <input type="file" disabled={busy || dirty || loadingAttachments} onChange={event => {
                        const file = event.target.files?.[0];
                        event.target.value = '';
                        if (file) void uploadFile(file);
                      }} className="mt-1 block w-full text-sm" />
                    </label>
                  </section>
                )}
                <label className="block text-sm font-medium">
                  {labels.notes}
                  <textarea maxLength={100000} rows={4} value={metadata.notes ?? ''} disabled={busy}
                    onChange={event => { setMetadata({ ...metadata, notes: event.target.value }); setDirty(true); }}
                    className="mt-1 block w-full rounded border border-gray-300 p-2" />
                </label>
              </div>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" disabled={busy} onClick={close} className="min-h-[44px] rounded border px-3 disabled:opacity-50">{labels.close}</button>
              <button type="button" disabled={busy || !dirty} onClick={save} className="min-h-[44px] rounded bg-blue-700 px-3 text-white disabled:opacity-50">
                {busy && metadata ? labels.saving : labels.save}
              </button>
            </div>
          </div>
        </dialog>
      )}
    </>
  );
}
