import { useState } from 'react';
import {
  DropZone,
  ErrorNote,
  GhostButton,
  PrimaryButton,
  ToolShell,
} from '../components/ui';
import {
  baseName,
  canvasToBlob,
  downloadBlob,
  downloadZip,
  formatBytes,
  loadImage,
} from '../lib/files';

interface Item {
  file: File;
  preview: string;
}

export function RotateImageTool({ onBack, initialFiles }: { onBack: () => void; initialFiles?: File[] }) {
  const [items, setItems] = useState<Item[]>(() =>
    (initialFiles ?? []).map((f) => ({ file: f, preview: URL.createObjectURL(f) })),
  );
  const [angle, setAngle] = useState<0 | 90 | 180 | 270>(90);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const add = (files: File[]) => {
    setItems((prev) => [
      ...prev,
      ...files.map((f) => ({ file: f, preview: URL.createObjectURL(f) })),
    ]);
    setDone(null);
  };

  const apply = async () => {
    if (items.length === 0) return;
    setBusy(true); setError(null); setDone(null);
    try {
      const outputs: { name: string; blob: Blob }[] = [];
      for (const item of items) {
        const img = await loadImage(item.file);
        const swap = angle === 90 || angle === 270;
        const canvas = document.createElement('canvas');
        canvas.width = swap ? img.naturalHeight : img.naturalWidth;
        canvas.height = swap ? img.naturalWidth : img.naturalHeight;
        const ctx = canvas.getContext('2d')!;
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate((angle * Math.PI) / 180);
        ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
        ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
        const type = item.file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        const ext = type === 'image/png' ? 'png' : 'jpg';
        const blob = await canvasToBlob(canvas, type, 0.92);
        outputs.push({ name: `${baseName(item.file.name)}-rotated.${ext}`, blob });
      }
      if (outputs.length === 1) downloadBlob(outputs[0].blob, outputs[0].name);
      else await downloadZip(outputs, 'rotated-images.zip');
      setDone(`Rotated ${outputs.length} image(s). Download started.`);
    } catch {
      setError('Could not process one of those images.');
    } finally { setBusy(false); }
  };

  const chip = (active: boolean) =>
    `rounded-xl px-4 py-2 text-sm font-medium transition ${
      active ? 'bg-emerald-500 text-white' : 'border border-white/15 bg-white/[0.04] text-neutral-200 hover:border-white/30'
    }`;

  return (
    <ToolShell
      title="Rotate & flip image"
      description="Rotate images in 90° steps and flip them horizontally or vertically. Batch mode: drop many images and the same transform applies to all of them, downloaded as a ZIP."
      onBack={onBack}
    >
      <div className="space-y-5">
        <DropZone accept="image/*" multiple label="Drop images to rotate" hint="Batch supported — same rotation for all" onFiles={add} />
        {items.length > 0 && (
          <>
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex gap-2">
                {([0, 90, 180, 270] as const).map((a) => (
                  <button key={a} className={chip(angle === a)} onClick={() => setAngle(a)}>{a}°</button>
                ))}
              </div>
              <button className={chip(flipH)} onClick={() => setFlipH((v) => !v)}>Flip horizontal</button>
              <button className={chip(flipV)} onClick={() => setFlipV((v) => !v)}>Flip vertical</button>
              <GhostButton onClick={() => setItems([])}>Clear all</GhostButton>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {items.map((item, i) => (
                <div key={`${item.file.name}-${i}`} className="rounded-xl border border-white/10 bg-white/[0.04] p-2">
                  <div className="flex h-32 items-center justify-center overflow-hidden">
                    <img
                      src={item.preview}
                      alt={item.file.name}
                      className="max-h-full max-w-full rounded object-contain transition-transform"
                      style={{
                        transform: `rotate(${angle}deg) scaleX(${flipH ? -1 : 1}) scaleY(${flipV ? -1 : 1})`,
                      }}
                    />
                  </div>
                  <p className="mt-2 truncate text-xs text-neutral-400">
                    {item.file.name} · {formatBytes(item.file.size)}
                  </p>
                </div>
              ))}
            </div>
            <PrimaryButton icon="download" onClick={apply} disabled={busy}>
              {busy ? 'Working…' : `Rotate ${items.length} image(s) & download`}
            </PrimaryButton>
            {done && <p className="text-sm font-medium text-emerald-400">{done}</p>}
          </>
        )}
      </div>
      <ErrorNote message={error} />
    </ToolShell>
  );
}
