import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Prism from 'prismjs';
import { FileUp, Code2, UploadCloud, FolderLock } from 'lucide-react';
import { EmptyState, LoadingState, Notice, SectionHeading } from '../../components/ui/feedback';
import 'prismjs/components/prism-typescript';
import 'prismjs/components/prism-json';
import 'prismjs/components/prism-python';
import 'prismjs/themes/prism-tomorrow.css';
import { languages, snippetInputSchema, uploadInputSchema, MAX_FILE_SIZE, type UploadView, type SnippetView } from '@snapshare/contracts';
import { Button } from '../../components/ui/button';
import { sha256 } from '@noble/hashes/sha2.js';
import { resourceApi as workspaceApi } from '../../lib/resource-api';
function tokens(nodes: (string | Prism.Token)[]): ReactNode {
  return nodes.map((node, i) => typeof node === 'string' ? node : <span key={i} className={`token ${node.type}`}>{typeof node.content === 'string' ? node.content : tokens(Array.isArray(node.content) ? node.content : [node.content])}</span>);
}
function Preview({ text, language }: { text: string; language: string }) {
  if (!text) return null;
  // Token strings become React text nodes. Never insert user-controlled HTML.
  return <pre className="code-preview" tabIndex={0} aria-label="Snippet preview"><code>{tokens(Prism.tokenize(text, Prism.languages[language] ?? Prism.languages.plain!))}</code></pre>;
}
const sizeLabel = (size: number) => `${(size / 1024 / 1024).toFixed(1)} MiB`;
export function Workspace({ ownerId }: { ownerId: string }) {
  const cache = useQueryClient(); const [fileLimit, setFileLimit] = useState(10); const [snippetLimit, setSnippetLimit] = useState(10);
  const uploads = useQuery({ queryKey: ['uploads', ownerId], queryFn: () => workspaceApi<{ uploads: UploadView[] }>('/uploads') });
  const snippets = useQuery({ queryKey: ['snippets', ownerId], queryFn: () => workspaceApi<{ snippets: SnippetView[] }>('/snippets') });
  const [file, setFile] = useState<File>(); const [selected, setSelected] = useState<UploadView>();
  const [busy, setBusy] = useState(false); const [progress, setProgress] = useState(0); const [message, setMessage] = useState(''); const [error, setError] = useState('');
  const [text, setText] = useState(''); const [title, setTitle] = useState(''); const [language, setLanguage] = useState<(typeof languages)[number]>('javascript');
  const [saving, setSaving] = useState(false); const [snippetError, setSnippetError] = useState(''); const [saved, setSaved] = useState('');
  const paused = useRef(false); const xhr = useRef<XMLHttpRequest | null>(null);
  useEffect(() => () => { paused.current = true; xhr.current?.abort(); }, []);
  const refresh = () => cache.invalidateQueries({ queryKey: ['uploads', ownerId] });
  async function upload() {
    if (!file) { setError('Select a file first.'); return; }
    setBusy(true); setError(''); setMessage('Checking file identity…'); paused.current = false;
    try {
      if (file.size < 1 || file.size > MAX_FILE_SIZE) throw new Error('Choose a file between 1 byte and 256 MiB.');
      const hash = sha256.create();
      for (let offset = 0; offset < file.size; offset += 2097152) {
        if (paused.current) throw new Error('Paused. Select Resume upload to continue.');
        hash.update(new Uint8Array(await file.slice(offset, offset + 2097152).arrayBuffer()));
        setMessage(`Checking file identity: ${Math.min(100, Math.round((offset + 2097152) / file.size * 100))}%`);
      }
      const fingerprint = Array.from(hash.digest()).map(b => b.toString(16).padStart(2, '0')).join('');
      if (paused.current) throw new Error('Paused. Select Resume upload to continue.');
      let upload = selected;
      if (!upload) {
        const parsed = uploadInputSchema.safeParse({ filename: file.name, size: file.size, mimeType: file.type || 'application/octet-stream', fingerprint });
        if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? 'Check file size and type');
        const input = parsed.data;
        upload = (await workspaceApi<{ upload: UploadView }>('/uploads/initiate', input)).upload;
        setSelected(upload); await refresh();
      }
      if (upload.size !== file.size || upload.fingerprint !== fingerprint) throw new Error('This is a different file. Reselect the original file to resume.');
      upload = (await workspaceApi<{ upload: UploadView }>(`/uploads/${upload.id}`)).upload;
      if (upload.status === 'quarantined' || upload.status === 'completing') {
        await workspaceApi(`/uploads/${upload.id}/complete`, {});
      } else {
        let done = 0; const partCount = Math.ceil(file.size / upload.partSize);
        for (let partNumber = 1; partNumber <= partCount; partNumber++) {
          if (paused.current) throw new Error('Paused. Select Resume upload to continue.');
          const start = (partNumber - 1) * upload.partSize; const blob = file.slice(start, start + upload.partSize);
          if (!upload.parts.some(p => p.partNumber === partNumber && p.size === blob.size)) {
            setMessage(`Uploading part ${partNumber} of ${partCount}…`);
            const { url } = await workspaceApi<{ url: string }>(`/uploads/${upload.id}/parts`, { partNumber });
            if (paused.current) throw new Error('Paused. Select Resume upload to continue.');
            const completed = done;
            await new Promise<void>((resolve, reject) => {
              const request = new XMLHttpRequest(); xhr.current = request; request.open('PUT', url); request.timeout = 120000;
              request.upload.onprogress = event => setProgress(Math.round((completed + event.loaded) / file.size * 100));
              request.onload = () => request.status >= 200 && request.status < 300 ? resolve() : reject(new Error('Part upload failed. Resume to retry.'));
              request.onerror = request.ontimeout = () => reject(new Error('Network interrupted. Resume when connected.'));
              request.onabort = () => reject(new Error('Paused. Select Resume upload to continue.'));
              request.send(blob);
            });
          }
          done += blob.size; setProgress(Math.round(done / file.size * 100));
        }
        if (paused.current) throw new Error('Paused. Select Resume upload to continue.');
        setMessage('Verifying completed file…'); await workspaceApi(`/uploads/${upload.id}/complete`, {});
      }
      setMessage('Uploaded privately. Awaiting malware scanning; sharing is unavailable.'); setSelected(undefined); setFile(undefined); setProgress(100); await refresh();
    } catch (error) { setError(error instanceof Error ? error.message : 'Upload failed'); setMessage(''); await refresh(); }
    finally { setBusy(false); xhr.current = null; }
  }
  async function abort(upload: UploadView) {
    setBusy(true); setError('');
    try { await workspaceApi(`/uploads/${upload.id}`, {}, 'DELETE'); if (selected?.id === upload.id) { setSelected(undefined); setProgress(0); } await refresh(); setMessage('Upload aborted. Reserved quota released.'); }
    catch (error) { setError(error instanceof Error ? error.message : 'Abort failed'); }
    finally { setBusy(false); }
  }
  async function saveSnippet(event: FormEvent) {
    event.preventDefault(); setSaving(true); setSnippetError(''); setSaved('');
    try { const parsed = snippetInputSchema.safeParse({ title, language, text }); if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? 'Check snippet details'); const input = parsed.data; await workspaceApi('/snippets', input); await cache.invalidateQueries({ queryKey: ['snippets', ownerId] }); setSaved('Snippet saved privately.'); }
    catch (error) { setSnippetError(error instanceof Error ? error.message : 'Save failed'); }
    finally { setSaving(false); }
  }
  return <div className="workspace-tools">
    <section id="files" className="asset-panel" aria-labelledby="upload-heading"><SectionHeading id="upload-heading" eyebrow="PRIVATE FILES" title="Upload a file" icon={FileUp} /><p className="muted">PDF, PNG, JPEG, plain text or ZIP · Up to 256 MiB. Workspace limit: 1 GiB and 100 files/snippets.</p><Notice>Files stay private while awaiting a trusted malware scan. You can share snippets right away.</Notice>
      <div className="dropzone" onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); if (!busy) { setFile(event.dataTransfer.files[0]); setError(''); } }}>
        <UploadCloud size={28} aria-hidden="true" /><label htmlFor="upload-file">{selected ? `Reselect the original file: ${selected.filename}` : 'Drop a file here or choose a file'}</label>
        <input id="upload-file" type="file" disabled={busy} accept=".pdf,.png,.jpg,.jpeg,.txt,.zip" onChange={event => { setFile(event.target.files?.[0]); setError(''); }}/>
        {file && <p>{file.name} · {sizeLabel(file.size)}</p>}
      </div>
      <div className="upload-actions"><Button disabled={busy || !file} onClick={() => void upload()}>{selected ? 'Resume upload' : 'Upload file'}</Button>{busy && <Button variant="outline" onClick={() => { paused.current = true; xhr.current?.abort(); }}>Pause upload</Button>}{selected && !busy && <Button variant="outline" onClick={() => { setSelected(undefined); setProgress(0); }}>Start another file</Button>}</div>
      {(busy || progress > 0) && <progress max={100} value={progress} aria-label="Upload progress"/>}<p role="status">{message || (busy ? `${progress}% uploaded` : '')}</p>{error && <p role="alert" className="error">{error}</p>}
      <h3>Your files</h3>{uploads.isPending && <LoadingState>Loading files...</LoadingState>}{uploads.error && <p role="alert" className="error">{uploads.error.message} <Button size="sm" variant="outline" onClick={() => void uploads.refetch()}>Retry</Button></p>}{uploads.data?.uploads.length === 0 && <EmptyState title="Your files, kept private." icon={FolderLock}>Your first private upload will appear here.</EmptyState>}
      <ul className="asset-list">{uploads.data?.uploads.slice(0, fileLimit).map(upload => <li key={upload.id}><div><strong>{upload.filename}</strong><small>{sizeLabel(upload.size)} · {upload.cleanupStatus === 'deleting' ? (upload.cleanupFailed ? 'Cleanup retry pending' : 'Cleaning up') : upload.status === 'quarantined' ? (upload.scanStatus === 'clean' ? 'Ready to share' : upload.scanStatus === 'rejected' ? 'Scan rejected' : 'Awaiting scan') : upload.status} · {upload.status === 'quarantined' ? 'Private' : `Session expires ${new Date(upload.expiresAt).toLocaleString()}`}</small></div><div className="upload-actions">{upload.cleanupStatus !== 'deleting' && ['uploading', 'completing'].includes(upload.status) && <Button size="sm" variant="outline" disabled={busy} onClick={() => { setSelected(upload); setFile(undefined); setMessage('Choose the original file, then resume.'); setProgress(0); }}>Resume {upload.filename}</Button>}{upload.cleanupStatus !== 'deleting' && ['uploading', 'aborting'].includes(upload.status) && <Button size="sm" variant="danger" disabled={busy} onClick={() => void abort(upload)}>Abort {upload.filename}</Button>}</div></li>)}</ul>{(uploads.data?.uploads.length ?? 0) > fileLimit && <Button variant="outline" size="sm" onClick={() => setFileLimit(value => value + 10)}>Show more files</Button>}
    </section>
    <section id="snippets" className="asset-panel" aria-labelledby="snippet-heading"><SectionHeading id="snippet-heading" eyebrow="A HOME FOR YOUR CODE" title="Create a snippet" icon={Code2} /><p className="muted">Save a piece of code. Share it when you’re ready.</p>
      <form className="snippet-form" aria-busy={saving} onSubmit={event => void saveSnippet(event)}><label>Snippet title<input placeholder="e.g. API request example" required maxLength={120} value={title} onChange={event => setTitle(event.target.value)}/></label><label>Language<select aria-label="Language" value={language} onChange={event => setLanguage(event.target.value as typeof language)}>{languages.map(value => <option key={value} value={value}>{value}</option>)}</select></label><label>Code<textarea aria-describedby="snippet-help" placeholder="Paste or write your code here..." required maxLength={32768} spellCheck={false} value={text} onChange={event => setText(event.target.value)}/></label><p id="snippet-help" className="hint">{new TextEncoder().encode(text).length} / 32768 bytes. Text is displayed safely and never executed.</p><Preview text={text} language={language}/><Button disabled={saving} type="submit">{saving ? 'Saving…' : 'Save snippet'}</Button>{snippetError && <p role="alert" className="error">{snippetError}</p>}<p role="status">{saved}</p></form>
      <h3>Your snippets</h3>{snippets.isPending && <LoadingState>Loading snippets...</LoadingState>}{snippets.error && <p role="alert" className="error">{snippets.error.message} <Button size="sm" variant="outline" onClick={() => void snippets.refetch()}>Retry</Button></p>}{snippets.data?.snippets.length === 0 && <EmptyState title="No snippets yet." icon={Code2}>Give your code a title and save it above. Your snippets will appear here.</EmptyState>}{snippets.data?.snippets.slice(0, snippetLimit).map(snippet => <details className="saved-snippet" key={snippet.id}><summary>{snippet.title} · {snippet.language}</summary><Preview text={snippet.text} language={snippet.language}/><Button size="sm" variant="outline" onClick={() => { void navigator.clipboard.writeText(snippet.text).then(() => setSaved('Snippet copied.'), () => setSnippetError('Copy failed. Select text in the preview to copy.')); }}>Copy snippet</Button></details>)}
    {(snippets.data?.snippets.length ?? 0) > snippetLimit && <Button variant="outline" size="sm" onClick={() => setSnippetLimit(value => value + 10)}>Show more snippets</Button>}</section>
  </div>;
}
