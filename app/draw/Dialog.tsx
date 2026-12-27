'use client';

import { ReactNode, useEffect, useRef } from 'react';

// One kind of window for everything that needs a moment's attention.
export default function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => { const one = box.current; if (one && !one.open) { one.showModal(); one.querySelector<HTMLElement>('[data-first], input[type="email"]')?.focus(); } return () => one?.close(); }, []);
  return (
    <dialog ref={box} className="draw-dialog" aria-label={title} onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => { if (event.target === box.current) onClose(); }}>
      <div><header><h2>{title}</h2><button type="button" className="text-button" onClick={onClose}>Close</button></header>{children}</div>
    </dialog>
  );
}
