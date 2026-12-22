import { useEffect, useRef, useState } from 'react';
import { ShieldIcon } from './ui';

/**
 * Drag-anywhere overlay. Dragging files over the window shows a
 * full-page "Drop files to attach" layer so the drop target is never
 * missed. Dropping dispatches `kavach:drop-files`; the home drop zone
 * or the current tool's primary upload area claims the files (setting
 * `detail.handled`), and routing/validation happens there.
 *
 * Flicker-proofing: dragenter/dragleave are counted, since they fire
 * for every child element. Esc hides the overlay and ignores the drop.
 */
export function DragOverlay({
  contextLabel,
  onDropFiles,
}: {
  /** e.g. "We'll show the tools that fit" or "Attach to AI Redaction". */
  contextLabel: string;
  onDropFiles: (files: File[]) => void;
}) {
  const [visible, setVisible] = useState(false);
  const counter = useRef(0);
  const cancelled = useRef(false);
  const onDropRef = useRef(onDropFiles);
  onDropRef.current = onDropFiles;

  useEffect(() => {
    const hasFiles = (e: DragEvent) =>
      Array.from(e.dataTransfer?.types ?? []).includes('Files');

    const reset = () => {
      counter.current = 0;
      cancelled.current = false;
      setVisible(false);
    };

    const onDragEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      counter.current += 1;
      if (!cancelled.current) setVisible(true);
    };
    const onDragOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    };
    const onDragLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      counter.current = Math.max(0, counter.current - 1);
      if (counter.current === 0) reset();
    };
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      const wasCancelled = cancelled.current;
      const files = Array.from(e.dataTransfer?.files ?? []);
      reset();
      if (!wasCancelled && files.length > 0) onDropRef.current(files);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && counter.current > 0) {
        cancelled.current = true;
        setVisible(false);
      }
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    window.addEventListener('dragend', reset);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
      window.removeEventListener('dragend', reset);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  if (!visible) return null;
  return (
    <div
      aria-hidden
      className="kavach-drag-overlay pointer-events-none fixed inset-0 z-[85] grid place-items-center bg-[#05070d]/72 p-5 backdrop-blur-sm sm:p-8"
    >
      <div className="grid h-full w-full place-items-center rounded-[28px] border-2 border-dashed border-emerald-400/70 bg-emerald-400/[0.05]">
        <div className="px-6 text-center">
          <span className="logo-tile mx-auto grid h-20 w-20 place-items-center rounded-[24px]">
            <ShieldIcon className="h-10 w-10" />
          </span>
          <p className="font-display mt-7 text-[2.15rem] font-[580] leading-tight tracking-[-0.01em] text-neutral-50 sm:text-[2.6rem]">
            Drop files to attach
          </p>
          <p className="mt-3 text-base font-medium text-neutral-400">
            {contextLabel}
          </p>
          <p className="mt-6 font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-neutral-500">
            Files stay on this device · Esc to cancel
          </p>
        </div>
      </div>
    </div>
  );
}
