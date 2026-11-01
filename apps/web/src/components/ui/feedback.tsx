import type { ReactNode } from 'react';
import { Inbox, Info, LoaderCircle, ShieldAlert, type LucideIcon } from 'lucide-react';

export function LoadingState({ children }: { children: ReactNode }) {
  return <div className="loading-state" role="status"><LoaderCircle size={20} className="loading-icon" aria-hidden="true" /><span>{children}</span></div>;
}
export function EmptyState({ title, children, icon: Icon = Inbox }: { title: string; children: ReactNode; icon?: LucideIcon }) {
  return <div className="empty-state"><span className="empty-icon" aria-hidden="true"><Icon size={23} /></span><div><p className="empty-title">{title}</p><p>{children}</p></div></div>;
}
export function Notice({ children, variant = 'info' }: { children: ReactNode; variant?: 'info' | 'warning' }) {
  const Icon = variant === 'warning' ? ShieldAlert : Info;
  return <div className={`notice notice-${variant}`}><Icon size={19} aria-hidden="true" /><div>{children}</div></div>;
}
export function SectionHeading({ id, eyebrow, title, icon: Icon }: { id: string; eyebrow: string; title: string; icon: LucideIcon }) {
  return <div className="section-title"><span className="section-icon" aria-hidden="true"><Icon size={22} /></span><div><span className="eyebrow">{eyebrow}</span><h2 id={id}>{title}</h2></div></div>;
}
