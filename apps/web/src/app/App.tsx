import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { ArrowUpRight, Check, LockKeyhole, LogOut, ShieldCheck, Files, Code2, Link2, Bell, ChartNoAxesColumn, FileQuestion } from 'lucide-react';
import { loginSchema, registerSchema } from '@snapshare/contracts';
import { Button } from '../components/ui/button';
import { Brand } from '../components/ui/brand';
import { LoadingState } from '../components/ui/feedback';
import { api } from '../lib/api';
import { useSession } from '../features/auth/use-session';
import { Workspace } from '../features/workspace/Workspace';
import { ShareManager } from '../features/shares/ShareManager';
import { Notifications } from '../features/shares/Notifications';
import { Analytics } from '../features/analytics/Analytics';
import { PublicShare } from '../features/shares/PublicShare';

function Status({ error, retry }: { error?: boolean; retry?: () => void }) {
  return <main className="status" id="main-content"><Brand /><div className="status-card">{error ? <><ShieldCheck size={32} aria-hidden="true" /><h1>Let’s reconnect.</h1><p role="alert" className="muted">We could not connect to your workspace. Check your connection and try again.</p><Button variant="outline" onClick={retry}>Try again</Button></> : <LoadingState>Opening your workspace...</LoadingState>}</div></main>;
}
function RoutePresentation() {
  const { pathname } = useLocation();
  useEffect(() => {
    const title = pathname === '/signin' ? 'Sign in' : pathname === '/signup' ? 'Create an account' : pathname === '/dashboard' ? 'Your workspace' : pathname.startsWith('/s/') ? 'Private share' : 'Page not found';
    document.title = `${title} - SnapShare`;
    document.getElementById('main-content')?.focus({ preventScroll: true });
  }, [pathname]);
  return null;
}
function NotFound() {
  return <main className="status" id="main-content" tabIndex={-1}><Brand /><div className="status-card"><FileQuestion size={36} aria-hidden="true" /><h1>This page slipped away.</h1><p className="muted">Page not found. Check the address, or head back to your workspace.</p><Button asChild><Link to="/">Return to your workspace</Link></Button></div></main>;
}
function AuthPage({ signup = false }: { signup?: boolean }) {
  const session = useSession();
  const navigate = useNavigate();
  const cache = useQueryClient();
  const [validation, setValidation] = useState('');
  const mutation = useMutation({ mutationFn: (body: unknown) => api(signup ? '/auth/register' : '/auth/login', body), onSuccess: result => { cache.setQueryData(['session'], result?.user); navigate('/dashboard', { replace: true }); } });
  if (session.isPending) return <Status />;
  if (session.isError) return <Status error retry={() => void session.refetch()} />;
  if (session.data) return <Navigate to="/dashboard" replace />;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setValidation('');
    const data = Object.fromEntries(new FormData(event.currentTarget));
    const parsed = (signup ? registerSchema : loginSchema).safeParse(data);
    if (!parsed.success) { setValidation(parsed.error.issues[0]?.message ?? 'Check your details'); return; }
    mutation.mutate(parsed.data);
  }
  return <div className="auth-layout">
    <aside className="auth-story"><Brand /><div className="story-copy"><span className="eyebrow">A LITTLE LESS PERMANENT.</span><h2>Share a moment.<br />Keep control.</h2><p>A dedicated home for temporary files and code. Your secure workspace starts here.</p><div className="story-card"><ShieldCheck size={28}/><div><strong>Built with privacy in mind</strong><p>Password-protected account access and private sessions.</p></div></div></div><span className="story-footer">SMALL MOMENTS. THOUGHTFULLY SHARED.</span></aside>
    <main className="auth-main" id="main-content" tabIndex={-1}><div className="mobile-brand"><Brand /></div><div className="auth-box"><span className="pill"><LockKeyhole size={14}/> YOUR PRIVATE WORKSPACE</span><h1>{signup ? 'Make yourself at home.' : 'Welcome back.'}</h1><p className="muted">{signup ? 'Create an account to get your workspace ready.' : 'Sign in to pick up where you left off.'}</p>
    <form onSubmit={submit} className="auth-form" aria-busy={mutation.isPending} aria-describedby={validation || mutation.error ? 'auth-error' : undefined}>
      {signup && <label>Full name<input name="name" autoComplete="name" minLength={2} maxLength={80} required placeholder="Alex Morgan" /></label>}
      <label>Email address<input name="email" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} maxLength={254} required placeholder="you@example.com" /></label>
      <label>Password<input name="password" type="password" autoComplete={signup ? 'new-password' : 'current-password'} minLength={signup ? 12 : 1} maxLength={128} required aria-describedby={signup ? 'password-help' : undefined} placeholder={signup ? 'At least 12 characters' : 'Enter your password'} /></label>
      {signup && <p id="password-help" className="hint">Use at least 12 characters. A long, unique passphrase works well.</p>}
      {(validation || mutation.error) && <p id="auth-error" role="alert" className="error">{validation || mutation.error?.message}</p>}
      <Button type="submit" disabled={mutation.isPending}>{mutation.isPending ? 'Please wait...' : signup ? 'Create account' : 'Sign in'}<ArrowUpRight size={17}/></Button>
    </form><p className="switch">{signup ? 'Already have an account?' : 'New to SnapShare?'} <Link to={signup ? '/signin' : '/signup'}>{signup ? 'Sign in' : 'Create an account'}</Link></p><div className="auth-note"><ShieldCheck size={16}/><span>Your account keeps your workspace private.</span></div></div><footer className="auth-footer">Small moments. Thoughtfully shared.</footer></main>
  </div>;
}
function Dashboard() {
  const session = useSession(); const cache = useQueryClient(); const navigate = useNavigate();
  const logout = useMutation({ mutationFn: () => api('/auth/logout', {}), onSuccess: () => { cache.clear(); navigate('/signin', { replace: true }); } });
  if (session.isPending) return <Status />;
  if (session.isError) return <Status error retry={() => void session.refetch()} />;
  if (!session.data) return <Navigate to="/signin" replace />;
  return <div className="dashboard"><header className="topbar"><Brand /><div className="account"><span className="account-email">{session.data.email}</span><Button variant="outline" size="sm" disabled={logout.isPending} onClick={() => logout.mutate()}><LogOut size={15}/>{logout.isPending ? 'Signing out...' : 'Sign out'}</Button></div></header><main className="workspace" id="main-content" tabIndex={-1}><div className="workspace-label"><span className="dot"/> YOUR WORKSPACE</div><div className="welcome"><div><h1>Hello, {session.data.name.split(' ')[0]}.</h1><p className="muted">A private space for your files and code.</p></div><span className="pill"><Check size={14}/> ACCOUNT READY</span></div>{logout.error && <p className="error" role="alert">{logout.error.message}</p>}
  <nav className="workspace-nav" aria-label="Workspace sections"><a href="#files"><Files size={18} aria-hidden="true" />Files</a><a href="#snippets"><Code2 size={18} aria-hidden="true" />Snippets</a><a href="#shares"><Link2 size={18} aria-hidden="true" />My shares</a><a href="#notifications"><Bell size={18} aria-hidden="true" />Notifications</a><a href="#analytics"><ChartNoAxesColumn size={18} aria-hidden="true" />Analytics</a></nav><div className="workspace-intro"><div><strong>One link. One claim. You stay in control.</strong><span>Create a file or snippet, then protect it with a private share link.</span></div><div className="intro-mark"><ShieldCheck size={22} aria-hidden="true" />24 hours. Password protected.</div></div><Workspace ownerId={session.data.id} /><ShareManager ownerId={session.data.id} /><Notifications ownerId={session.data.id} /><Analytics ownerId={session.data.id} /><div className="foundation-note"><ShieldCheck size={20}/><p><strong>A space of your own.</strong> Your workspace is private and protected by your account.</p></div></main><footer className="dashboard-footer">SnapShare <span>Small moments. Thoughtfully shared.</span></footer></div>;
}
export function App() { return <><a className="skip-link" href="#main-content">Skip to main content</a><RoutePresentation /><Routes><Route path="/" element={<Navigate to="/dashboard" replace/>}/><Route path="/signin" element={<AuthPage key="signin"/>}/><Route path="/signup" element={<AuthPage key="signup" signup/>}/><Route path="/dashboard" element={<Dashboard/>}/><Route path="/s/:token" element={<PublicShare/>}/><Route path="*" element={<NotFound/>}/></Routes></>; }
