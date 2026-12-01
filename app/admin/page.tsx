'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ENQUIRY_STATUSES, type EnquiryStatus } from '../lib/enquiry-review';
import { getSupabaseBrowserClient } from '../lib/supabase-browser';
import styles from './admin.module.css';
import QuoteDrafts from './QuoteDrafts';

type Enquiry = {
  id: string;
  reference: string;
  status: EnquiryStatus;
  material: string;
  start_mode: string;
  need_type: string;
  item_name: string | null;
  description: string;
  specifications: Record<string, string>;
  quantity: number;
  quantity_unit: string | null;
  customer_name: string;
  company: string | null;
  email: string;
  phone: string;
  location: string;
  delivery_preference: string | null;
  contact_method: string | null;
  instructions: string | null;
  files: { originalName: string }[];
  uploads_completed: boolean;
  created_at: string;
};

async function staffRequest(token: string, path: string, init: RequestInit = {}) {
  const response = await fetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  const result: unknown = await response.json();
  if (!response.ok) {
    const message = typeof result === 'object' && result !== null && 'error' in result && typeof result.error === 'string'
      ? result.error : 'The staff request failed.';
    throw new Error(message);
  }
  return result;
}

export default function AdminPage() {
  const [token, setToken] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [page, setPage] = useState(0);
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [download, setDownload] = useState<{ key: string; url: string } | null>(null);
  const [section, setSection] = useState<'enquiries' | 'pricing'>('enquiries');

  useEffect(() => {
    const client = getSupabaseBrowserClient();
    if (!client) {
      setError('Staff sign-in is not configured.');
      return;
    }
    void client.auth.getSession().then(({ data, error: sessionError }) => {
      if (sessionError) setError(sessionError.message);
      else setToken(data.session?.access_token ?? '');
    });
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => setToken(session?.access_token ?? ''));
    return () => subscription.unsubscribe();
  }, []);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const result = await staffRequest(token, `/api/admin/enquiry-review?page=${page}`);
      if (typeof result !== 'object' || result === null || !('enquiries' in result) || !Array.isArray(result.enquiries) ||
          !('hasMore' in result) || typeof result.hasMore !== 'boolean') throw new Error('Invalid enquiry response.');
      setEnquiries(result.enquiries as Enquiry[]);
      setHasMore(result.hasMore);
    } catch (loadError) {
      setEnquiries([]);
      setHasMore(false);
      setError(loadError instanceof Error ? loadError.message : 'Could not load enquiries.');
    } finally {
      setLoading(false);
    }
  }, [page, token]);

  useEffect(() => {
    if (token && section === 'enquiries') void load();
    else {
      setEnquiries([]);
      setDownload(null);
    }
  }, [token, load, section]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const client = getSupabaseBrowserClient();
    if (!client || busy) return;
    setBusy(true);
    setError('');
    const { error: signInError } = await client.auth.signInWithPassword({ email, password });
    if (signInError) setError(signInError.message);
    else setPassword('');
    setBusy(false);
  }

  async function signOut() {
    const client = getSupabaseBrowserClient();
    if (!client) return;
    const { error: signOutError } = await client.auth.signOut();
    if (signOutError) setError(signOutError.message);
    else { setToken(''); setPage(0); setNotice(''); }
  }

  async function changeStatus(id: string, status: EnquiryStatus) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await staffRequest(token, '/api/admin/enquiry-review', { method: 'PATCH', body: JSON.stringify({ id, status }) });
      setEnquiries((current) => current.map((item) => item.id === id ? { ...item, status } : item));
      setNotice('Status updated. Quotes and customer contact are handled outside this page.');
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Could not update status.');
    } finally {
      setBusy(false);
    }
  }

  async function prepareDownload(id: string, index: number) {
    setBusy(true);
    setError('');
    setDownload(null);
    try {
      const result = await staffRequest(token, `/api/admin/enquiry-files?id=${encodeURIComponent(id)}&index=${index}`);
      if (typeof result !== 'object' || result === null || !('url' in result) || typeof result.url !== 'string') {
        throw new Error('Invalid file download response.');
      }
      setDownload({ key: `${id}:${index}`, url: result.url });
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : 'Could not prepare download.');
    } finally {
      setBusy(false);
    }
  }

  if (!token) return <main className={styles.adminPage}><section className={styles.signIn}>
    <h1>Staff sign in</h1>
    <p>Access is limited to authorised enquiry staff.</p>
    <form onSubmit={signIn}><label>Email<input type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /></label><label>Password<input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></label>{error && <p className={styles.error} role="alert">{error}</p>}<button className="primary-button" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button></form>
  </section></main>;

  return <main className={styles.adminPage}>
    <header className={styles.topbar}><div><h1>Staff workspace</h1><p>Review enquiries or prepare quotation rules.</p></div><button type="button" className={styles.button} onClick={() => void signOut()}>Sign out</button></header>
    <nav className={styles.toolbar} aria-label="Staff sections"><button type="button" className={styles.button} aria-pressed={section === 'enquiries'} onClick={() => { setSection('enquiries'); setError(''); }}>Enquiries</button><button type="button" className={styles.button} aria-pressed={section === 'pricing'} onClick={() => { setSection('pricing'); setError(''); }}>Quote rule drafts</button></nav>
    {section === 'pricing' ? <QuoteDrafts token={token} /> : <>
    {error && <p className={styles.error} role="alert">{error}</p>}
    {notice && <p className={styles.notice} role="status">{notice}</p>}
    <div className={styles.toolbar}><button className={styles.button} type="button" onClick={() => void load()} disabled={loading}>Refresh</button><span>Page {page + 1}</span><button className={styles.button} type="button" disabled={page === 0 || loading} onClick={() => { setDownload(null); setPage((current) => current - 1); }}>Previous</button><button className={styles.button} type="button" disabled={!hasMore || loading} onClick={() => { setDownload(null); setPage((current) => current + 1); }}>Next</button></div>
    {loading ? <p role="status">Loading enquiries…</p> : !error && enquiries.length === 0 ? <p>No enquiries on this page.</p> : null}
    <div className={styles.records}>{!loading && enquiries.map((item) => <article className={styles.record} key={item.id}>
      <header><div><h2>{item.reference}</h2><p>{new Date(item.created_at).toLocaleString()} · {item.material} · {item.need_type.replace(/_/g, ' ')}</p></div><label>Status<select value={item.status} disabled={busy} onChange={(event) => void changeStatus(item.id, event.target.value as EnquiryStatus)}>{ENQUIRY_STATUSES.map((status) => <option value={status} key={status}>{status.replace(/_/g, ' ')}</option>)}</select></label></header>
      <dl>
        <div><dt>Customer</dt><dd>{item.customer_name}{item.company ? ` · ${item.company}` : ''}</dd></div>
        <div><dt>Contact</dt><dd>{item.email} · {item.phone}{item.contact_method ? ` · prefers ${item.contact_method}` : ''}</dd></div>
        <div><dt>Location and delivery</dt><dd>{item.location}{item.delivery_preference ? ` · ${item.delivery_preference}` : ''}</dd></div>
        <div><dt>Item and quantity</dt><dd>{item.item_name || 'Not specified'} · {item.quantity} {item.quantity_unit}</dd></div>
        <div><dt>Description</dt><dd>{item.description}</dd></div>
        <div><dt>Specifications</dt><dd>{Object.entries(item.specifications ?? {}).map(([key, value]) => `${key}: ${value}`).join('; ') || 'Not specified'}</dd></div>
        <div><dt>Additional instructions</dt><dd>{item.instructions || 'None'}</dd></div>
      </dl>
      <div className={styles.files}><strong>Files</strong>{!item.uploads_completed ? <p>Upload incomplete: contact the customer before reviewing files.</p> : !item.files?.length ? <p>No files attached.</p> : item.files.map((file, index) => <div key={index}><span>{file.originalName}</span> <button className={styles.button} type="button" disabled={busy} onClick={() => void prepareDownload(item.id, index)}>Prepare download</button>{download?.key === `${item.id}:${index}` && <> <a href={download.url} target="_blank" rel="noreferrer">Download file</a> <small>Link expires in 5 minutes.</small></>}</div>)}</div>
    </article>)}</div>
    </>}
  </main>;
}
