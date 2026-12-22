'use client';

import { DragEvent, ReactNode, useEffect, useState } from 'react';
import { acceptAttribute, checkFiles } from '../lib/files';
import { clearPendingFiles, readPendingFiles } from '../lib/pending-files';

// Files picked on the homepage arrive already attached to whichever page they lead to.
export function useFiles() {
  const [start] = useState(() => checkFiles(readPendingFiles(), 0));
  const [files, setFiles] = useState<File[]>(start.accepted);
  const [problem, setProblem] = useState(start.rejected.join(' '));
  useEffect(() => { clearPendingFiles(); }, []);
  const add = (incoming: FileList | File[]) => {
    const { accepted, rejected } = checkFiles(incoming, files.length);
    if (accepted.length) setFiles([...files, ...accepted]);
    setProblem(rejected.join(' '));
  };
  const remove = (index: number) => setFiles(files.filter((_, position) => position !== index));
  return { files, problem, add, remove };
}

export function FilePicker({ label, picker }: { label: string; picker: ReturnType<typeof useFiles> }) {
  const [over, setOver] = useState(false);
  return (
    <div className="ask-files">
      <label className={over ? 'file-drop is-over' : 'file-drop'}
        onDragOver={(event) => { event.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(event: DragEvent) => { event.preventDefault(); setOver(false); picker.add(event.dataTransfer.files); }}>
        <input type="file" multiple accept={acceptAttribute} onChange={(event) => { if (event.currentTarget.files) picker.add(event.currentTarget.files); event.currentTarget.value = ''; }} />
        <PaperIcon />
        {label}
      </label>
      {picker.files.length > 0 && (
        <ul className="file-names">
          {picker.files.map((file, index) => (
            <li key={`${file.name}-${index}`}><span>{file.name}</span><button type="button" onClick={() => picker.remove(index)} aria-label={`Remove ${file.name}`}>Remove</button></li>
          ))}
        </ul>
      )}
      {picker.problem && <p className="ask-error" role="alert">{picker.problem}</p>}
    </div>
  );
}

export function PaperIcon() {
  return <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 11.5 12 19.4a5 5 0 0 1-7.1-7.1l8.3-8.2a3.4 3.4 0 0 1 4.8 4.8l-8.3 8.2a1.7 1.7 0 0 1-2.4-2.4l7.5-7.4" /></svg>;
}

// One question with a few answers, shown as large buttons.
export function Choices<T extends string>({ label, options, value, onChange }: { label: string; options: readonly T[]; value: T | ''; onChange: (value: T) => void }) {
  return (
    <fieldset className="ask-choices">
      <legend>{label}</legend>
      <div>{options.map((option) => <button key={option} type="button" aria-pressed={value === option} onClick={() => onChange(option)}>{option}</button>)}</div>
    </fieldset>
  );
}

export function Field({ label, unit, optional, children }: { label: string; unit?: string; optional?: boolean; children: ReactNode }) {
  return (
    <label className="ask-field">
      <span>{label}{optional && <i>, optional</i>}</span>
      <span className="ask-control">{children}{unit && <b>{unit}</b>}</span>
    </label>
  );
}

// Typed sizes stay as text until they are sent, so people can clear and retype them.
export const size = (value: string) => { const number = Number(value); return value.trim() && Number.isFinite(number) && number > 0 ? number : 0; };
