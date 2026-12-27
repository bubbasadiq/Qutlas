'use client';

import { ReactNode, useEffect, useRef, useState } from 'react';
import Icon, { type IconName } from './Icon';

// A button that opens a short list. Closes on a choice, a tap elsewhere, or Escape.
export default function Menu({ label, icon, bare, children }: { label: string; icon: IconName; bare?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => { if (!box.current?.contains(event.target as Node)) setOpen(false); };
    const press = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); box.current?.querySelector('button')?.focus(); } };
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('keydown', press);
    return () => { document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', press); };
  }, [open]);
  return (
    <div className="draw-menu" ref={box}>
      <button type="button" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name={icon} />{!bare && <span>{label}</span>}</button>
      {open && <div className="draw-menu-list" onClick={() => setOpen(false)}>{children}</div>}
    </div>
  );
}
