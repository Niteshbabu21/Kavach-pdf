import { useEffect, useState } from 'react';
import {
  DropZone,
  ErrorNote,
  GhostButton,
  PrimaryButton,
  ToolShell,
  useLoadedPdf,
} from '../components/ui';
import { baseName, downloadBytes, formatBytes } from '../lib/files';
import { readMetadata, writeMetadata } from '../lib/ops';
import type { PdfMetadata } from '../lib/ops';
import { isEncryptedPdf, protectPdf, unlockPdf } from '../lib/security';
import { ActionIcon } from '../components/icons';

const inputCls =
  'w-full rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-neutral-50 outline-none focus:border-emerald-400';

export function MetadataTool({ onBack, initialFile }: { onBack: () => void; initialFile?: File | null }) {
  const [file, setFile] = useState<File | null>(initialFile ?? null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [meta, setMeta] = useState<PdfMetadata | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setMeta(null); setBytes(null); setDone(null); setError(null);
    if (!file) return;
    (async () => {
      try {
        const data = new Uint8Array(await file.arrayBuffer());
        const read = await readMetadata(data);
        if (!cancelled) { setBytes(data); setMeta(read); }
      } catch {
        if (!cancelled) setError('Could not read that PDF. It may be corrupted or password-protected.');
      }
    })();
    return () => { cancelled = true; };
  }, [file]);

  const save = async (clean: boolean) => {
    if (!file || !bytes || !meta) return;
    setBusy(true); setError(null); setDone(null);
    try {
      const out = await writeMetadata(bytes, clean
        ? { title: '', author: '', subject: '', keywords: '', creator: 'Kavach PDF', producer: 'Kavach PDF' }
        : {
            title: meta.title,
            author: meta.author,
            subject: meta.subject,
            keywords: meta.keywords,
            creator: meta.creator,
            producer: meta.producer,
          });
      downloadBytes(out, `${baseName(file.name)}-metadata.pdf`);
      setDone(clean ? 'Metadata cleaned. Download started.' : 'Metadata saved. Download started.');
    } catch {
      setError('Could not save metadata. The file may be protected.');
    } finally { setBusy(false); }
  };

  const field = (label: string, key: keyof PdfMetadata, hint?: string) => (
    <label className="block" key={key}>
      <span className="mb-1.5 block text-sm font-medium text-neutral-200">{label}</span>
      <input
        value={String(meta?.[key] ?? '')}
        onChange={(e) => meta && setMeta({ ...meta, [key]: e.target.value })}
        className={inputCls}
        placeholder={hint}
      />
    </label>
  );

  return (
    <ToolShell
      title="Metadata editor"
      description="View and edit a PDF's title, author, subject, keywords, creator and producer — or strip them all before sharing. Everything happens on your device."
      onBack={onBack}
    >
      {!file ? (
        <DropZone accept="application/pdf" label="Drop a PDF" onFiles={(f) => setFile(f[0])} />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="font-medium text-neutral-50">{file.name}</span>
            <span className="text-neutral-400">{formatBytes(file.size)}</span>
            <GhostButton onClick={() => setFile(null)}>Choose another</GhostButton>
          </div>
          {meta && (
            <>
              <div className="grid gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-5 py-4 text-sm sm:grid-cols-3">
                <p><span className="text-neutral-400">Pages</span><br /><span className="font-medium text-neutral-50">{meta.pageCount}</span></p>
                <p><span className="text-neutral-400">File size</span><br /><span className="font-medium text-neutral-50">{formatBytes(meta.fileSize)}</span></p>
                <p><span className="text-neutral-400">PDF version</span><br /><span className="font-medium text-neutral-50">{meta.pdfVersion}</span></p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {field('Title', 'title')}
                {field('Author', 'author')}
                {field('Subject', 'subject')}
                {field('Keywords (comma separated)', 'keywords', 'invoice, 2026, final')}
                {field('Creator', 'creator')}
                {field('Producer', 'producer')}
              </div>
              <div className="flex flex-wrap gap-3">
                <PrimaryButton icon="download" onClick={() => save(false)} disabled={busy}>
                  {busy ? 'Working…' : 'Save metadata & download'}
                </PrimaryButton>
                <GhostButton icon="trash" onClick={() => save(true)} disabled={busy}>
                  Clean all metadata
                </GhostButton>
              </div>
              {done && <p className="text-sm font-medium text-emerald-400">{done}</p>}
            </>
          )}
        </div>
      )}
      <ErrorNote message={error} />
    </ToolShell>
  );
}

export function ProtectTool({ onBack, initialFile }: { onBack: () => void; initialFile?: File | null }) {
  const [file, setFile] = useState<File | null>(initialFile ?? null);
  const { loaded, error: loadError } = useLoadedPdf(file);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const apply = async () => {
    if (!loaded) return;
    if (password.length < 4) { setError('Use a password of at least 4 characters.'); return; }
    if (password !== confirm) { setError('Passwords do not match.'); return; }
    setBusy(true); setError(null); setDone(null);
    try {
      const bytes = await protectPdf(loaded.bytes, password);
      downloadBytes(bytes, `${baseName(loaded.file.name)}-protected.pdf`);
      setDone('Protected with AES-256 encryption. Keep the password safe — it cannot be recovered.');
    } catch {
      setError('Could not protect this PDF. It may already be encrypted.');
    } finally { setBusy(false); }
  };

  return (
    <ToolShell
      title="Protect PDF with a password"
      description="Real AES-256 encryption, applied entirely in your browser. Anyone opening the file will need the password. There is no recovery if you forget it."
      onBack={onBack}
    >
      {!file ? (
        <DropZone accept="application/pdf" label="Drop a PDF to protect" onFiles={(f) => setFile(f[0])} />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="font-medium text-neutral-50">{file.name}</span>
            <span className="text-neutral-400">{formatBytes(file.size)}{loaded ? ` · ${loaded.pageCount} pages` : ''}</span>
            <GhostButton onClick={() => { setFile(null); setDone(null); }}>Choose another</GhostButton>
          </div>
          <div className="grid max-w-xl gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-neutral-200">Password</span>
              <input type={show ? 'text' : 'password'} value={password} autoComplete="new-password"
                onChange={(e) => setPassword(e.target.value)} className={inputCls} placeholder="Enter password" />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-neutral-200">Confirm password</span>
              <input type={show ? 'text' : 'password'} value={confirm} autoComplete="new-password"
                onChange={(e) => setConfirm(e.target.value)} className={inputCls} placeholder="Repeat password" />
            </label>
          </div>
          <button type="button" onClick={() => setShow((v) => !v)}
            className="inline-flex items-center gap-2 text-sm text-neutral-300 transition hover:text-neutral-50"
            aria-pressed={show}>
            <ActionIcon name={show ? 'eye-off' : 'eye'} className="h-4.5 w-4.5" />
            {show ? 'Hide password' : 'Show password'}
          </button>
          <PrimaryButton icon="lock" onClick={apply} disabled={busy || !loaded || !password}>
            {busy ? 'Encrypting…' : 'Protect & download'}
          </PrimaryButton>
          {done && <p className="text-sm font-medium text-emerald-400">{done}</p>}
        </div>
      )}
      <ErrorNote message={error ?? loadError} />
    </ToolShell>
  );
}

export function UnlockTool({ onBack, initialFile }: { onBack: () => void; initialFile?: File | null }) {
  const [file, setFile] = useState<File | null>(initialFile ?? null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [encrypted, setEncrypted] = useState<boolean | null>(null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setBytes(null); setEncrypted(null); setDone(null); setError(null);
    if (!file) return;
    (async () => {
      try {
        const data = new Uint8Array(await file.arrayBuffer());
        const enc = await isEncryptedPdf(data);
        if (!cancelled) { setBytes(data); setEncrypted(enc); }
      } catch {
        if (!cancelled) setError('Could not read that PDF.');
      }
    })();
    return () => { cancelled = true; };
  }, [file]);

  const apply = async () => {
    if (!file || !bytes) return;
    setBusy(true); setError(null); setDone(null);
    try {
      const out = await unlockPdf(bytes, password);
      downloadBytes(out, `${baseName(file.name)}-unlocked.pdf`);
      setDone('Unlocked copy downloaded — it opens without a password now.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not unlock this PDF.');
    } finally { setBusy(false); }
  };

  return (
    <ToolShell
      title="Unlock PDF"
      description="Remove password protection from a PDF you own, using the password you already know. This does not crack passwords — without the correct password it cannot open the file."
      onBack={onBack}
    >
      {!file ? (
        <DropZone accept="application/pdf" label="Drop a password-protected PDF" onFiles={(f) => setFile(f[0])} />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="font-medium text-neutral-50">{file.name}</span>
            <span className="text-neutral-400">{formatBytes(file.size)}</span>
            <GhostButton onClick={() => setFile(null)}>Choose another</GhostButton>
          </div>
          {encrypted === false && (
            <div className="rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-sm text-amber-200">
              This PDF is not password-protected — it already opens without a password.
            </div>
          )}
          {encrypted && (
            <>
              <label className="block max-w-sm">
                <span className="mb-1.5 block text-sm font-medium text-neutral-200">PDF password</span>
                <input type="password" value={password} autoComplete="current-password"
                  onChange={(e) => setPassword(e.target.value)} className={inputCls}
                  placeholder="Password for this PDF"
                  onKeyDown={(e) => e.key === 'Enter' && apply()} />
              </label>
              <PrimaryButton icon="unlock" onClick={apply} disabled={busy || !password}>
                {busy ? 'Unlocking…' : 'Unlock & download'}
              </PrimaryButton>
            </>
          )}
          {done && <p className="text-sm font-medium text-emerald-400">{done}</p>}
        </div>
      )}
      <ErrorNote message={error} />
    </ToolShell>
  );
}
