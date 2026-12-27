'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { pictureArt } from '../lib/draw/art';
import { fromQuery } from '../lib/draw/link';
import { draw, findModel } from '../lib/draw/models';
import { whenWas } from '../lib/draw/review';
import { all, drop, file, keep, restore, type Saved } from '../lib/draw/shelf';
import { bringBack, closeAccount, liveUrl, putOnline, removeOnline, signOut, specOf, type Account, type Listed } from './account';
import { Field } from '../request/parts';
import Dialog from './Dialog';
import Menu from './Menu';
import Picture from './Picture';
import SignIn from './SignIn';

const box = { x: 0, y: 0, w: 100, h: 80 };
type Entry = { here?: Saved; online?: Listed; at: number; link: string };
export default function Yours({ account, onOnline, onOpen, onCopy, onFile, onSave }: { account: Account | null; onOnline: (one: Listed) => void; onOpen: (one: Saved) => void; onCopy: (one: Saved) => void; onFile: (file: File) => void; onSave: (one: Saved) => void }) {
  const [here, setHere] = useState<Saved[]>(all);
  const [more, setMore] = useState(false);
  const [gone, setGone] = useState<{ here?: Saved; room?: string } | null>(null);
  const [asking, setAsking] = useState<'' | 'in' | 'close'>('');
  const [said, setSaid] = useState('');
  const [moving, setMoving] = useState<Saved | null>(null);
  const [asked, setFolder] = useState('');
  const folders = useMemo(() => [...new Set(here.flatMap((one) => one.folder ?? []))].sort((a, b) => a.localeCompare(b)), [here]);
  const folder = folders.includes(asked) ? asked : '';
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { const look = () => setHere(all()); look(); window.addEventListener('focus', look); window.addEventListener('storage', look); return () => { window.removeEventListener('focus', look); window.removeEventListener('storage', look); }; }, [account]);
  // One list: what this device has, and what the account has.
  const every = useMemo(() => {
    const online = account?.drawings ?? [];
    const mine = online.map((one): Entry => { const same = here.find((entry) => entry.live?.room === one.room); const newer = same && (same.live!.base || same.at >= one.at || !one.link); return { here: same, online: one, at: Math.max(one.at, newer ? same.at : 0), link: newer ? same.link : one.link ?? '' }; });
    return [...mine, ...here.filter((one) => !online.some((other) => other.room === one.live?.room)).map((one): Entry => ({ here: one, at: one.at, link: one.link }))].sort((a, b) => b.at - a.at);
  }, [account, here]);
  const list = useMemo(() => (folder ? every.filter((one) => one.here?.folder === folder) : every), [every, folder]);
  const cards = useMemo(() => list.slice(0, more ? undefined : 5).flatMap((one) => {
    try {
      const spec = one.link ? fromQuery(new URLSearchParams(one.link)) : null;
      const model = spec && findModel(spec.model);
      if (!model) return one.online ? [{ one, name: one.online.title || 'Drawing', art: [] }] : [];
      return [{ one, name: spec.name || model.name, art: pictureArt(draw(model, spec.sizes, 1, spec.holes, spec.edits), { x: 4, y: 4, w: 92, h: 72 }, 0.3) }];
    } catch { return []; }
  }), [list, more]);
  const asSaved = (one: Entry): Saved => one.here ?? { id: one.online!.room.slice(0, 10), link: one.link, at: one.at };
  const act = async (work: () => Promise<unknown>) => { setSaid(''); try { await work(); } catch (error) { setSaid((error as Error).message); } setHere(all()); };
  const remove = (one: Entry) => act(async () => { if (one.online) await removeOnline(one.online.room); if (one.here) drop(one.here.id); setGone({ here: one.here, room: one.online?.mine ? one.online.room : undefined }); });
  const loose = account ? here.filter((one) => !one.live && !one.can) : [];
  const saveAll = () => act(async () => { for (const one of loose) { const spec = specOf(one.link); if (!spec) continue; const { room } = await putOnline({ ...spec, id: one.id }, one.link); keep(one.id, one.link, undefined, { room }); setHere(all()); } });

  const tools = <span className="draw-yours-acts">
    <input ref={input} type="file" hidden accept=".qutlas,.stl,.step,.stp,.dxf,.svg,application/json" onChange={(event) => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ''; if (file) onFile(file); }} /><button type="button" className="text-button" onClick={() => input.current?.click()}>Open a file</button>
    {liveUrl && (account ? <Menu label={account.name || account.email} icon="person"><p>{account.email}</p><button type="button" onClick={() => void act(signOut)}>Sign out</button><button type="button" className="is-bad" onClick={() => setAsking('close')}>Delete account</button></Menu> : <button type="button" className="text-button" onClick={() => setAsking('in')}>Sign in</button>)}
  </span>;
  const windows = <>
    {asking === 'in' && <Dialog title="Sign in" onClose={() => setAsking('')}><SignIn onDone={() => setAsking('')} /></Dialog>}
    {asking === 'close' && account && <Dialog title="Delete your account" onClose={() => setAsking('')}><p>Every drawing you own online goes too, for everyone on it. This cannot be undone.</p><div className="draw-dialog-acts"><button type="button" className="primary-button is-bad" onClick={() => { setAsking(''); void act(closeAccount); }}>Delete it all</button><button type="button" className="secondary-button" onClick={() => setAsking('')}>Keep it</button></div></Dialog>}
    {moving && <Dialog title="Put in a folder" onClose={() => setMoving(null)}><form className="draw-dialog-form" onSubmit={(event) => { event.preventDefault(); file(moving.id, String(new FormData(event.currentTarget).get('folder') ?? '')); setHere(all()); setMoving(null); }}><Field label="Folder"><input name="folder" maxLength={40} defaultValue={moving.folder ?? ''} list="draw-folders" data-first /></Field><datalist id="draw-folders">{folders.map((one) => <option key={one} value={one} />)}</datalist><button type="submit" className="primary-button">Put it there</button></form></Dialog>}
  </>;
  if (!cards.length && !gone) return <div className="draw-open">{tools}{windows}</div>;
  return (
    <section className="draw-yours">
      <header><h2>Your drawings</h2>{tools}</header>
      {folders.length > 0 && <div className="draw-switch draw-folders" role="group" aria-label="Folders">{['', ...folders].map((one) => <button key={one} type="button" aria-pressed={folder === one} onClick={() => setFolder(one)}>{one || 'All'}</button>)}</div>}
      <ul className="draw-starts">
        {cards.map(({ one, name, art }) => (
          <li key={one.online?.room ?? one.here!.id}>
            <button type="button" onClick={() => (one.online ? onOnline(one.online) : onOpen(one.here!))}><span><Picture art={art} box={box} /></span><strong>{name}</strong><small>{one.here?.sent ?? (one.online && !one.online.mine ? 'Shared with you' : whenWas(one.at))}</small></button>
            <Menu label={`More about ${name}`} icon="more" bare>{one.link && <><button type="button" onClick={() => { onCopy(asSaved(one)); }}>Make a copy</button><button type="button" onClick={() => onSave(asSaved(one))}>Save as a file</button></>}{one.here && <button type="button" onClick={() => setMoving(one.here!)}>Put in a folder</button>}<button type="button" className="is-bad" onClick={() => void remove(one)}>{one.online && !one.online.mine ? 'Leave' : 'Delete'}</button></Menu>
          </li>
        ))}
      </ul>
      <p role="status">{said && <span className="ask-error">{said} </span>}{gone && <>{gone.room || !gone.here?.live ? 'Deleted. ' : 'Gone from your list. '}{(gone.room || (gone.here && !gone.here.live)) && <button type="button" className="text-button" onClick={() => { const back = gone; setGone(null); void act(async () => { if (back.room) await bringBack(back.room); if (back.here) restore(back.here); }); }}>Bring it back</button>}</>}{list.length > 5 && <button type="button" className="text-button" onClick={() => setMore(!more)}>{more ? 'Show fewer' : `See all ${list.length}`}</button>}{loose.length > 0 && <button type="button" className="text-button" onClick={() => void saveAll()}>{loose.length === 1 ? 'Save 1 to your account' : `Save ${loose.length} to your account`}</button>}</p>
      {windows}
    </section>
  );
}
