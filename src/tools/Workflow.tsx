import { useMemo, useState } from 'react';
import {
  DropZone,
  ErrorNote,
  GhostButton,
  PrimaryButton,
  ToolShell,
} from '../components/ui';
import { baseName, downloadBytes, downloadZip, formatBytes } from '../lib/files';
import { ActionIcon } from '../components/icons';
import { showToast } from '../components/Toast';
import {
  PRESET_WORKFLOWS,
  STEP_DEFS,
  loadWorkflows,
  runWorkflow,
  saveWorkflows,
  stepLabel,
} from '../lib/workflow';
import type { StepKind, Workflow, WorkflowStep } from '../lib/workflow';

const inputCls =
  'rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-sm text-neutral-50 outline-none focus:border-emerald-400';

function newStep(kind: StepKind): WorkflowStep {
  const def = STEP_DEFS.find((s) => s.kind === kind)!;
  const params: Record<string, string> = {};
  for (const p of def.params) params[p.key] = p.defaultValue;
  return { kind, params };
}

export function WorkflowTool({ onBack, initialFiles }: { onBack: () => void; initialFiles?: File[] }) {
  const [saved, setSaved] = useState<Workflow[]>(() => loadWorkflows());
  const all = useMemo(() => [...PRESET_WORKFLOWS, ...saved], [saved]);
  const [selectedId, setSelectedId] = useState<string>(PRESET_WORKFLOWS[0].id);
  const selected = all.find((w) => w.id === selectedId) ?? PRESET_WORKFLOWS[0];

  // Builder state
  const [draftName, setDraftName] = useState('');
  const [draftSteps, setDraftSteps] = useState<WorkflowStep[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Run state
  const [files, setFiles] = useState<File[]>(initialFiles ?? []);
  const [password, setPassword] = useState('');
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [progressStep, setProgressStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const needsPassword = selected.steps.some((s) => s.kind === 'protect');

  const persist = (next: Workflow[]) => {
    setSaved(next);
    saveWorkflows(next);
  };

  const startNew = () => {
    setEditingId(null);
    setDraftName('');
    setDraftSteps([]);
  };

  const startEdit = (workflow: Workflow) => {
    setEditingId(workflow.preset ? null : workflow.id);
    setDraftName(workflow.preset ? `${workflow.name} (my copy)` : workflow.name);
    setDraftSteps(workflow.steps.map((s) => ({ kind: s.kind, params: { ...s.params } })));
  };

  const saveDraft = () => {
    if (!draftName.trim() || draftSteps.length === 0) return;
    if (editingId) {
      persist(saved.map((w) =>
        w.id === editingId ? { ...w, name: draftName.trim(), steps: draftSteps } : w,
      ));
      setSelectedId(editingId);
    } else {
      const id = `wf-${Date.now()}`;
      persist([...saved, { id, name: draftName.trim(), steps: draftSteps }]);
      setSelectedId(id);
    }
    setDone(`Workflow "${draftName.trim()}" saved in this browser.`);
    showToast(`Workflow "${draftName.trim()}" saved`);
    startNew();
  };

  const deleteWorkflow = (id: string) => {
    persist(saved.filter((w) => w.id !== id));
    if (selectedId === id) setSelectedId(PRESET_WORKFLOWS[0].id);
  };

  const moveStep = (index: number, dir: -1 | 1) => {
    setDraftSteps((prev) => {
      const next = [...prev];
      const target = index + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const run = async () => {
    if (files.length === 0) return;
    setRunning(true); setError(null); setDone(null); setProgress(null);
    try {
      const inputs = await Promise.all(
        files.map(async (f) => new Uint8Array(await f.arrayBuffer())),
      );
      const outputs = await runWorkflow(selected, inputs, {
        password: needsPassword ? password : undefined,
        onProgress: (i, label) => {
          setProgressStep(i + 1);
          setProgress(`Step ${i + 1} of ${selected.steps.length}: ${label}…`);
        },
      });
      const slug = selected.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      if (outputs.length === 1) {
        downloadBytes(outputs[0], `${baseName(files[0].name)}-${slug}.pdf`);
      } else {
        await downloadZip(
          outputs.map((bytes, i) => ({
            name: `${baseName(files[i].name)}-${slug}.pdf`,
            blob: new Blob([bytes.slice().buffer], { type: 'application/pdf' }),
          })),
          `${slug}-results.zip`,
        );
      }
      setDone(
        `"${selected.name}" finished — ${selected.steps.length} step(s) on ${files.length} file(s). Download started.`,
      );
      showToast(`"${selected.name}" finished — download started`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Workflow failed. A file may be protected.');
    } finally {
      setRunning(false);
      setProgress(null);
    }
  };

  return (
    <ToolShell
      title="Workflow builder"
      description="Chain steps — redact, merge, watermark, compress, protect — save the workflow, then run it on dropped PDFs in one click. Workflows are stored only in this browser; passwords are asked at run time and never saved."
      onBack={onBack}
    >
      <div className="space-y-10">
        {/* Run panel */}
        <section className="rounded-2xl border border-emerald-400/25 bg-white/[0.03] p-5">
          <h2 className="text-lg font-semibold text-neutral-50">Run a workflow</h2>
          <div className="mt-4 flex flex-wrap gap-2">
            {all.map((w) => (
              <button
                key={w.id}
                onClick={() => setSelectedId(w.id)}
                className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                  selectedId === w.id
                    ? 'bg-emerald-500 text-white'
                    : 'border border-white/15 bg-white/[0.04] text-neutral-200 hover:border-white/30'
                }`}
              >
                {w.name}{w.preset ? ' · preset' : ''}
              </button>
            ))}
          </div>
          <ol className="mt-4 flex flex-wrap items-center gap-2 text-sm text-neutral-300">
            {selected.steps.map((step, i) => (
              <li key={i} className="flex items-center gap-2">
                <span className="rounded-lg border border-white/10 bg-white/[0.05] px-3 py-1.5">
                  {i + 1}. {stepLabel(step.kind)}
                </span>
                {i < selected.steps.length - 1 && <span aria-hidden className="text-neutral-500">→</span>}
              </li>
            ))}
          </ol>

          <div className="mt-5">
            <DropZone
              accept="application/pdf"
              multiple
              label="Drop PDF(s) to run this workflow"
              hint="Multiple files are merged if the workflow has a Merge step"
              onFiles={(f) => { setFiles(f); setDone(null); }}
            />
          </div>
          {files.length > 0 && (
            <ul className="mt-3 space-y-1 text-sm text-neutral-300">
              {files.map((f, i) => (
                <li key={i}>{f.name} <span className="text-neutral-500">· {formatBytes(f.size)}</span></li>
              ))}
            </ul>
          )}
          {needsPassword && (
            <label className="mt-4 block max-w-sm">
              <span className="mb-1.5 block text-sm font-medium text-neutral-200">
                Password for the Protect step (never saved)
              </span>
              <input type="password" value={password} autoComplete="new-password"
                onChange={(e) => setPassword(e.target.value)} className={`w-full ${inputCls}`}
                placeholder="Password to set on the output" />
            </label>
          )}
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <PrimaryButton icon="play" onClick={run} disabled={running || files.length === 0 || (needsPassword && !password)}>
              {running ? progress ?? 'Running…' : `Run "${selected.name}"`}
            </PrimaryButton>
            {progress && running && <span className="text-sm text-neutral-400">{progress}</span>}
          </div>
          {running && (
            <div className="kavach-progress-track mt-4 h-1.5 w-full max-w-md rounded-full bg-white/10" role="progressbar"
              aria-valuenow={progressStep} aria-valuemin={0} aria-valuemax={selected.steps.length}>
              <div
                className="kavach-progress-bar h-full rounded-full bg-emerald-400"
                style={{ width: `${selected.steps.length ? (progressStep / selected.steps.length) * 100 : 0}%` }}
              />
            </div>
          )}
          {done && <p className="mt-3 text-sm font-medium text-emerald-400">{done}</p>}
        </section>

        {/* Builder */}
        <section>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-neutral-50">Build your own</h2>
            <div className="flex gap-2">
              <GhostButton icon="copy" onClick={() => startEdit(selected)}>Copy selected into builder</GhostButton>
              <GhostButton icon="plus" onClick={startNew}>Start blank</GhostButton>
            </div>
          </div>

          <div className="mt-4 grid gap-6 lg:grid-cols-[1fr_1.2fr]">
            <div>
              <h3 className="text-sm font-semibold uppercase tracking-wide text-neutral-400">Step library</h3>
              <div className="mt-3 space-y-2">
                {STEP_DEFS.map((def) => (
                  <button
                    key={def.kind}
                    onClick={() => setDraftSteps((prev) => [...prev, newStep(def.kind)])}
                    className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-left transition hover:border-emerald-400/50"
                  >
                    <span>
                      <span className="block text-sm font-medium text-neutral-50">{def.label}</span>
                      <span className="block text-xs text-neutral-400">{def.description}</span>
                    </span>
                    <ActionIcon name="plus" className="h-5 w-5 shrink-0 text-emerald-400" />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold uppercase tracking-wide text-neutral-400">
                {editingId ? 'Editing workflow' : 'New workflow'}
              </h3>
              <input
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder="Workflow name, e.g. College submission"
                className={`mt-3 w-full ${inputCls}`}
              />
              {draftSteps.length === 0 ? (
                <p className="mt-4 rounded-xl border border-dashed border-white/15 px-4 py-6 text-center text-sm text-neutral-400">
                  Add steps from the library — they run top to bottom.
                </p>
              ) : (
                <ol className="mt-4 space-y-2">
                  {draftSteps.map((step, i) => {
                    const def = STEP_DEFS.find((s) => s.kind === step.kind)!;
                    return (
                      <li key={i} className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
                        <div className="flex items-center gap-2">
                          <ActionIcon name="drag" className="h-4 w-4 shrink-0 text-neutral-500" />
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-xs font-bold text-white">
                            {i + 1}
                          </span>
                          <span className="flex-1 text-sm font-medium text-neutral-50">{def.label}</span>
                          <button onClick={() => moveStep(i, -1)} disabled={i === 0}
                            className="rounded p-1.5 text-neutral-300 transition hover:bg-white/10 disabled:opacity-30" aria-label="Move up"><ActionIcon name="arrow-up" className="h-4 w-4" /></button>
                          <button onClick={() => moveStep(i, 1)} disabled={i === draftSteps.length - 1}
                            className="rounded p-1.5 text-neutral-300 transition hover:bg-white/10 disabled:opacity-30" aria-label="Move down"><ActionIcon name="arrow-down" className="h-4 w-4" /></button>
                          <button onClick={() => setDraftSteps((prev) => prev.filter((_, j) => j !== i))}
                            className="rounded p-1.5 text-red-400 transition hover:bg-white/10" aria-label="Remove step"><ActionIcon name="x" className="h-4 w-4" /></button>
                        </div>
                        {def.params.length > 0 && (
                          <div className="mt-3 grid gap-3 sm:grid-cols-2">
                            {def.params.map((param) => (
                              <label key={param.key} className="block">
                                <span className="mb-1 block text-xs font-medium text-neutral-400">{param.label}</span>
                                <input
                                  value={step.params[param.key] ?? ''}
                                  placeholder={param.placeholder}
                                  onChange={(e) =>
                                    setDraftSteps((prev) =>
                                      prev.map((s, j) =>
                                        j === i
                                          ? { ...s, params: { ...s.params, [param.key]: e.target.value } }
                                          : s,
                                      ),
                                    )
                                  }
                                  className={`w-full ${inputCls}`}
                                />
                              </label>
                            ))}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ol>
              )}
              <div className="mt-4">
                <PrimaryButton onClick={saveDraft} disabled={!draftName.trim() || draftSteps.length === 0}>
                  {editingId ? 'Save changes' : 'Save workflow'}
                </PrimaryButton>
              </div>

              {saved.length > 0 && (
                <div className="mt-8">
                  <h3 className="text-sm font-semibold uppercase tracking-wide text-neutral-400">Your saved workflows</h3>
                  <ul className="mt-3 space-y-2">
                    {saved.map((w) => (
                      <li key={w.id} className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
                        <span className="flex-1 text-sm">
                          <span className="font-medium text-neutral-50">{w.name}</span>
                          <span className="block text-xs text-neutral-400">
                            {w.steps.map((s) => stepLabel(s.kind)).join(' → ')}
                          </span>
                        </span>
                        <GhostButton icon="play" onClick={() => { setSelectedId(w.id); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Run</GhostButton>
                        <GhostButton icon="edit" onClick={() => startEdit(w)}>Edit</GhostButton>
                        <GhostButton icon="trash" onClick={() => deleteWorkflow(w.id)}>Delete</GhostButton>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
      <ErrorNote message={error} />
    </ToolShell>
  );
}
