import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createShareSchema, type ShareView, type UploadView, type SnippetView } from '@snapshare/contracts';
import { resourceApi } from '../../lib/resource-api';
import { Button } from '../../components/ui/button';
import { ShareDetails } from './ShareDetails';
import { Link2, Clock3, LockKeyhole, UserRoundCheck } from 'lucide-react';
import { EmptyState, LoadingState, Notice, SectionHeading } from '../../components/ui/feedback';
type SharePage = { shares: ShareView[]; nextCursor: string | null };
export function ShareManager({ ownerId }: { ownerId: string }) {
  const [state, setState] = useState('');
  const cache = useQueryClient(); const [before, setBefore] = useState<string>();
  const uploads = useQuery({ queryKey: ['uploads', ownerId], queryFn: () => resourceApi<{ uploads: UploadView[] }>('/uploads') });
  const snippets = useQuery({ queryKey: ['snippets', ownerId], queryFn: () => resourceApi<{ snippets: SnippetView[] }>('/snippets') });
  const shares = useQuery({ queryKey: ['shares', ownerId, before, state], queryFn: () => resourceApi<SharePage>(`/me/shares?${new URLSearchParams({ ...(before ? { before } : {}), ...(state ? { state } : {}) })}`) });
  const [detailId, setDetailId] = useState<string>();
  const [source, setSource] = useState(''); const [password, setPassword] = useState(''); const [busy, setBusy] = useState(false);
  const [error, setError] = useState(''); const [url, setUrl] = useState(''); const [message, setMessage] = useState('');
  const createdLink = useRef<HTMLInputElement>(null);
  useEffect(() => { if (url) createdLink.current?.focus(); }, [url]);
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(''); setMessage(''); setUrl('');
    try {
      const [sourceType, sourceId] = source.split(':'); const parsed = createShareSchema.safeParse({ sourceType, sourceId, password });
      if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? 'Choose an item and enter a password');
      const result = await resourceApi<{ share: { url: string } }>('/shares', parsed.data);
      setUrl(result.share.url); setPassword(''); setBefore(undefined); await cache.invalidateQueries({ queryKey: ['shares', ownerId] });
    } catch (error) { setError(error instanceof Error ? error.message : 'Share creation failed'); }
    finally { setBusy(false); }
  }
  async function revoke(id: string) {
    setBusy(true); setError(''); setMessage('');
    try { await resourceApi(`/me/shares/${id}`, {}, 'DELETE'); await cache.invalidateQueries({ queryKey: ['shares', ownerId] }); setMessage('Share revoked. New transfers are blocked.'); }
    catch (error) { setError(error instanceof Error ? error.message : 'Revocation failed'); }
    finally { setBusy(false); }
  }
  return <section id="shares" className="asset-panel share-panel" aria-labelledby="shares-heading"><SectionHeading id="shares-heading" eyebrow="ONE MOMENT. ONE CLAIM." title="Create a secure share" icon={Link2} /><p className="muted">Choose a private item and give it a password. You’ll get a link to send.</p><ul className="policy-list" aria-label="Share protection"><li><Clock3 size={16} aria-hidden="true" />Expires in 24 hours</li><li><UserRoundCheck size={16} aria-hidden="true" />One claim</li><li><LockKeyhole size={16} aria-hidden="true" />Password required</li></ul><Notice variant="warning">A failed download still consumes the claim. Ask your recipient to download when they’re ready.</Notice>
    <form className="snippet-form" aria-busy={busy} onSubmit={event => void submit(event)}>
      <label htmlFor="share-source">Item to share</label><select aria-describedby="share-source-help" id="share-source" value={source} required onChange={event => setSource(event.target.value)}><option value="">Choose a private item</option>{uploads.data?.uploads.filter(u => u.status === 'quarantined' && u.scanStatus === 'clean' && u.cleanupStatus !== 'deleting').map(u => <option key={u.id} value={`upload:${u.id}`}>File: {u.filename}</option>)}{snippets.data?.snippets.map(s => <option key={s.id} value={`snippet:${s.id}`}>Snippet: {s.title}</option>)}</select>
      <p id="share-source-help" className="hint">Files awaiting a trusted malware scan cannot be shared. Save a snippet to create a share right away.</p>
      {(uploads.isError || snippets.isError) && <p role="alert" className="error">Could not load your items. <Button size="sm" variant="outline" type="button" onClick={() => { void uploads.refetch(); void snippets.refetch(); }}>Retry</Button></p>}
      <label>Share password<input aria-describedby="share-password-help" placeholder="At least 12 characters" type="password" required minLength={12} maxLength={128} autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)}/></label><p id="share-password-help" className="hint">At least 12 characters. Send the password separately from the link. In-app claim notifications are enabled.</p>
      <Button disabled={busy || uploads.isPending || snippets.isPending} type="submit">{busy ? 'Please wait...' : 'Create share'}</Button>
    </form>
    {url && <div className="created-share"><label>New share link<input ref={createdLink} readOnly value={url} onFocus={event => event.currentTarget.select()}/></label><p>Save this link now. It cannot be recovered after leaving this page.</p><Button variant="outline" onClick={() => { void navigator.clipboard.writeText(url).then(() => setMessage('Share link copied.'), () => setError('Copy failed. Select and copy the link above.')); }}>Copy share link</Button></div>}
    {error && <p role="alert" className="error">{error}</p>}<p role="status">{message}</p>
    <div className="panel-heading"><h3>My shares</h3><label>Filter shares<select aria-label="Filter shares" value={state} onChange={event => { setState(event.target.value); setBefore(undefined); setDetailId(undefined); }}><option value="">All states</option><option value="active">Active</option><option value="claimed">Claimed</option><option value="expired">Expired</option><option value="revoked">Revoked</option></select></label></div>{shares.isPending && <LoadingState>Loading shares...</LoadingState>}{shares.error && <p role="alert" className="error">{shares.error.message} <Button variant="outline" size="sm" onClick={() => void shares.refetch()}>Retry</Button></p>}{shares.data?.shares.length === 0 && <EmptyState title={state ? `No ${state} shares.` : before ? "No older shares." : "No shares yet."} icon={Link2}>{state ? <>Try another state, or <a href="#shares" onClick={() => { setState(''); setBefore(undefined); }}>show all shares</a>.</> : "Create your first link above. You’ll find its status and claim count here."}</EmptyState>}
    <ul className="asset-list">{shares.data?.shares.map(share => <li key={share.id}><div><strong>{share.title}</strong><small>{share.status} · {share.downloadCount} / {share.maxDownloads} claims | Cleanup {share.cleanupStatus === 'complete' ? 'complete' : 'pending'} · Expires {new Date(share.expiresAt).toLocaleString()}</small></div><Button size="sm" variant="outline" aria-label={`Details ${share.title}`} onClick={() => setDetailId(share.id)}>Details</Button>{share.status !== 'revoked' && <Button size="sm" variant="danger" aria-label={`Revoke ${share.title}`} disabled={busy} onClick={() => void revoke(share.id)}>Revoke</Button>}</li>)}</ul>
    {detailId && <ShareDetails id={detailId} ownerId={ownerId} close={() => setDetailId(undefined)}/>}
    <div className="upload-actions">{before && <Button size="sm" variant="outline" onClick={() => setBefore(undefined)}>Newest shares</Button>}{shares.data?.nextCursor && <Button size="sm" variant="outline" onClick={() => setBefore(shares.data!.nextCursor!)}>Older shares</Button>}</div>
  </section>;
}
