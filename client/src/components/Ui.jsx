import { AlertCircle, LoaderCircle, Plus } from 'lucide-react';

export function PageHeading({ title, description, action }) {
  return <div className="page-heading"><div><h1>{title}</h1>{description && <p>{description}</p>}</div>{action}</div>;
}

export function Loading({ label = 'Loading' }) {
  return <div className="state-panel" role="status"><LoaderCircle className="spin" size={20} />{label}…</div>;
}

export function ErrorPanel({ error, onRetry }) {
  return <div className="state-panel state-error" role="alert"><AlertCircle size={20} /><span>{error?.message || 'Something went wrong.'}</span>{onRetry && <button className="button button-quiet" onClick={onRetry}>Retry</button>}</div>;
}

export function EmptyState({ title, children, action }) {
  return <div className="empty-state"><div className="empty-icon"><Plus size={20} /></div><h3>{title}</h3><p>{children}</p>{action}</div>;
}

export function MetricCard({ label, value, hint, icon: Icon }) {
  return <article className="metric-card"><div className="metric-card-top"><span>{label}</span><span className="metric-icon"><Icon size={18} /></span></div><strong>{value}</strong><small>{hint}</small></article>;
}

export function StatusBadge({ value }) {
  const normalized = String(value || 'unknown').toLowerCase().replaceAll('_', '-');
  return <span className={`badge badge-${normalized}`}>{String(value || 'unknown').replaceAll('_', ' ')}</span>;
}

export function Field({ label, hint, ...props }) {
  return <label className="field"><span>{label}</span><input {...props} />{hint && <small>{hint}</small>}</label>;
}
