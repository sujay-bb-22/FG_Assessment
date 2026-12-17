import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, ArrowLeft, Check, Copy, KeyRound, Pencil, Plus, Radio, RefreshCw, Trash2 } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../api/client.js';
import { EmptyState, ErrorPanel, Field, Loading, PageHeading, StatusBadge } from '../components/Ui.jsx';

const unwrap = (promise) => promise.then((response) => response.data.data);
const formatDate = (value) => value ? new Date(value).toLocaleString() : '—';
const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];

export function EndpointsPage() {
  const [page, setPage] = useState(1);
  const queryClient = useQueryClient();
  const result = useQuery({ queryKey: ['endpoints', page], queryFn: () => unwrap(api.get('/endpoints', { params: { page, pageSize: 20 } })) });
  const toggle = useMutation({
    mutationFn: ({ id, enabled }) => unwrap(api.patch(`/endpoints/${id}`, { enabled })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['endpoints'] }),
  });
  const remove = useMutation({
    mutationFn: (id) => api.delete(`/endpoints/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['endpoints'] }),
  });
  const [actionError, setActionError] = useState('');
  const runAction = (action) => action.catch((error) => setActionError(error.message));
  return <>
    <PageHeading title="Endpoints" description="Manage registered upstreams, gateway credentials, and traffic policies." action={<Link className="button button-primary" to="/endpoints/new"><Plus size={16} /> Add endpoint</Link>} />
    {actionError && <div className="form-error" role="alert">{actionError}<button onClick={() => setActionError('')} aria-label="Dismiss">×</button></div>}
    {result.isPending ? <Loading label="Loading endpoints" /> : result.isError ? <ErrorPanel error={result.error} onRetry={() => result.refetch()} /> : result.data.items.length ? <>
      <section className="panel table-panel"><div className="table-scroll"><table><thead><tr><th>Endpoint</th><th>Upstream</th><th>Methods</th><th>Status</th><th>Requests policy</th><th>Updated</th><th /></tr></thead><tbody>
        {result.data.items.map((endpoint) => <tr key={endpoint._id}>
          <td><Link className="table-primary" to={`/endpoints/${endpoint._id}`}>{endpoint.name}</Link><small className="table-sub">{endpoint.description || 'No description'}</small></td>
          <td><code className="url-cell">{endpoint.baseUrl}</code></td>
          <td><span className="method-pills">{endpoint.allowedMethods.map((method) => <span key={method}>{method}</span>)}</span></td>
          <td><StatusBadge value={endpoint.enabled ? 'enabled' : 'disabled'} /></td>
          <td>{endpoint.rateLimit.capacity} tokens<br /><small>refill / {endpoint.rateLimit.refillIntervalMs} ms</small></td>
          <td>{formatDate(endpoint.updatedAt)}</td>
          <td><div className="table-actions"><button className="icon-button" aria-label={endpoint.enabled ? 'Disable endpoint' : 'Enable endpoint'} onClick={() => runAction(toggle.mutateAsync({ id: endpoint._id, enabled: !endpoint.enabled }))}><Activity size={15} /></button><Link className="icon-button" to={`/endpoints/${endpoint._id}/edit`} aria-label="Edit endpoint"><Pencil size={15} /></Link><button className="icon-button danger-icon" aria-label="Delete endpoint" onClick={() => window.confirm(`Delete ${endpoint.name} and its telemetry?`) && runAction(remove.mutateAsync(endpoint._id))}><Trash2 size={15} /></button></div></td>
        </tr>)}
      </tbody></table></div><Pagination page={result.data.page} pages={result.data.pages} onChange={setPage} /></section>
    </> : <EmptyState title="No endpoints registered">Add an upstream API to get a gateway key and begin routing requests.<Link className="button button-primary" to="/endpoints/new"><Plus size={16} /> Create endpoint</Link></EmptyState>}
  </>;
}

function Pagination({ page, pages, onChange }) {
  if (pages <= 1) return null;
  return <div className="pagination"><span>Page {page} of {pages}</span><div><button className="button button-quiet" disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</button><button className="button button-quiet" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next</button></div></div>;
}

export function EndpointFormPage() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const endpointQuery = useQuery({ queryKey: ['endpoint', id], queryFn: () => unwrap(api.get(`/endpoints/${id}`)), enabled: editing });
  const [form, setForm] = useState({ name: '', description: '', baseUrl: '', allowedMethods: ['GET'], enabled: true, capacity: 60, refillIntervalMs: 1000, failureThreshold: 5, openDurationMs: 30000, halfOpenProbes: 1 });
  const [error, setError] = useState('');
  const [issuedKey, setIssuedKey] = useState('');
  const [issuedEndpointId, setIssuedEndpointId] = useState('');
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!endpointQuery.data) return;
    const item = endpointQuery.data;
    setForm({ name: item.name, description: item.description, baseUrl: item.baseUrl, allowedMethods: item.allowedMethods, enabled: item.enabled, capacity: item.rateLimit.capacity, refillIntervalMs: item.rateLimit.refillIntervalMs, failureThreshold: item.circuitBreaker.failureThreshold, openDurationMs: item.circuitBreaker.openDurationMs, halfOpenProbes: item.circuitBreaker.halfOpenProbes });
  }, [endpointQuery.data]);
  const updateField = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.type === 'checkbox' ? event.target.checked : event.target.type === 'number' ? Number(event.target.value) : event.target.value }));
  const toggleMethod = (method) => setForm((current) => ({ ...current, allowedMethods: current.allowedMethods.includes(method) ? current.allowedMethods.filter((item) => item !== method) : [...current.allowedMethods, method] }));
  const submit = async (event) => {
    event.preventDefault(); setError('');
    const payload = {
      name: form.name, description: form.description, baseUrl: form.baseUrl, allowedMethods: form.allowedMethods,
      enabled: form.enabled,
      rateLimit: { capacity: form.capacity, refillIntervalMs: form.refillIntervalMs },
      circuitBreaker: { failureThreshold: form.failureThreshold, openDurationMs: form.openDurationMs, halfOpenProbes: form.halfOpenProbes },
    };
    try {
      if (editing) {
        const { data } = await api.patch(`/endpoints/${id}`, payload);
        queryClient.setQueryData(['endpoint', id], data.data);
        await queryClient.invalidateQueries({ queryKey: ['endpoints'] });
        navigate(`/endpoints/${id}`);
      } else {
        const { data } = await api.post('/endpoints', payload);
        await queryClient.invalidateQueries({ queryKey: ['endpoints'] });
        queryClient.setQueryData(['endpoint', data.data.endpoint._id], data.data.endpoint);
        setIssuedEndpointId(data.data.endpoint._id);
        setIssuedKey(data.data.gatewayKey);
      }
    } catch (err) { setError(err.message); }
  };
  const copyKey = async () => { await navigator.clipboard.writeText(issuedKey); setCopied(true); };
  if (editing && endpointQuery.isPending) return <Loading label="Loading endpoint" />;
  if (editing && endpointQuery.isError) return <ErrorPanel error={endpointQuery.error} onRetry={() => endpointQuery.refetch()} />;
  return <>
    <Link to={editing ? `/endpoints/${id}` : '/endpoints'} className="back-link"><ArrowLeft size={15} /> {editing ? 'Back to endpoint' : 'Back to endpoints'}</Link>
    <PageHeading title={editing ? 'Edit endpoint' : 'Create endpoint'} description={editing ? 'Update upstream configuration and traffic controls.' : 'Register a trusted upstream API. The new gateway key is displayed once.'} />
    <form className="panel endpoint-form" onSubmit={submit}>
      <section className="form-section"><div className="form-section-heading"><span>01</span><div><h2>Service details</h2><p>Identify the upstream FlowGate will route requests to.</p></div></div><div className="form-grid">
        <Field label="Endpoint name" name="name" value={form.name} onChange={updateField} required maxLength={80} placeholder="Payments API" />
        <Field label="Upstream base URL" name="baseUrl" type="url" value={form.baseUrl} onChange={updateField} required placeholder="https://api.example.com/v1" hint="Production upstreams must use HTTPS and resolve to public IPs." />
        <label className="field field-wide"><span>Description <small>Optional</small></span><textarea name="description" value={form.description} onChange={updateField} maxLength={500} rows={3} placeholder="What does this endpoint provide?" /></label>
        <fieldset className="method-field field-wide"><legend>Allowed methods</legend><div className="method-options">{METHODS.map((method) => <label key={method} className={`method-option ${form.allowedMethods.includes(method) ? 'selected' : ''}`}><input type="checkbox" checked={form.allowedMethods.includes(method)} onChange={() => toggleMethod(method)} />{method}</label>)}</div></fieldset>
      </div></section>
      <section className="form-section"><div className="form-section-heading"><span>02</span><div><h2>Rate limiting</h2><p>Process-local token bucket applied per endpoint.</p></div></div><div className="form-grid"><Field label="Bucket capacity" type="number" name="capacity" min="1" max="100000" value={form.capacity} onChange={updateField} required /><Field label="Token refill interval (ms)" type="number" name="refillIntervalMs" min="10" max="86400000" value={form.refillIntervalMs} onChange={updateField} required hint="One token is added per interval, up to capacity." /></div></section>
      <section className="form-section"><div className="form-section-heading"><span>03</span><div><h2>Circuit breaker</h2><p>Temporarily pause traffic after repeated upstream failures.</p></div></div><div className="form-grid"><Field label="Failure threshold" type="number" name="failureThreshold" min="1" max="100" value={form.failureThreshold} onChange={updateField} required /><Field label="Open duration (ms)" type="number" name="openDurationMs" min="1000" max="3600000" value={form.openDurationMs} onChange={updateField} required /><Field label="Half-open probes" type="number" name="halfOpenProbes" min="1" max="20" value={form.halfOpenProbes} onChange={updateField} required /></div></section>
      <label className="toggle-line"><input type="checkbox" name="enabled" checked={form.enabled} onChange={updateField} /><span className="toggle-mark" /><span><b>Endpoint enabled</b><small>Disabled endpoints reject gateway traffic.</small></span></label>
      {error && <div className="form-error" role="alert">{error}</div>}
      <div className="form-actions"><Link className="button button-quiet" to={editing ? `/endpoints/${id}` : '/endpoints'}>Cancel</Link><button className="button button-primary" disabled={!form.allowedMethods.length}>{editing ? 'Save changes' : 'Create endpoint'}<Check size={16} /></button></div>
    </form>
    {issuedKey && <div className="modal-backdrop"><section className="key-modal" role="dialog" aria-modal="true" aria-labelledby="key-title"><div className="key-modal-icon"><KeyRound size={21} /></div><p className="auth-eyebrow">CREDENTIAL CREATED</p><h2 id="key-title">Copy your gateway key</h2><p>This key will not be shown again. Store it securely and send it in the <code>X-FlowGate-Key</code> header.</p><div className="secret-value"><code>{issuedKey}</code><button className="icon-button" onClick={copyKey} aria-label="Copy gateway key">{copied ? <Check size={16} /> : <Copy size={16} />}</button></div><button className="button button-primary full-width" onClick={() => { setIssuedKey(''); navigate(`/endpoints/${issuedEndpointId}`); }}>I have saved it</button></section></div>}
  </>;
}

export function EndpointDetailPage() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const [key, setKey] = useState('');
  const [copied, setCopied] = useState(false);
  const endpoint = useQuery({ queryKey: ['endpoint', id], queryFn: () => unwrap(api.get(`/endpoints/${id}`)) });
  const health = useQuery({ queryKey: ['endpoint-health', id], queryFn: () => unwrap(api.get(`/endpoints/${id}/health`)), refetchInterval: 15000 });
  const analytics = useQuery({ queryKey: ['endpoint-analytics', id], queryFn: () => unwrap(api.get(`/endpoints/${id}/analytics`)) });
  const rotateKey = useMutation({ mutationFn: () => unwrap(api.post(`/endpoints/${id}/rotate-key`)), onSuccess: (result) => { setKey(result.gatewayKey); queryClient.setQueryData(['endpoint', id], result.endpoint); } });
  const copy = async () => { await navigator.clipboard.writeText(key); setCopied(true); };
  if (endpoint.isPending) return <Loading label="Loading endpoint" />;
  if (endpoint.isError) return <ErrorPanel error={endpoint.error} onRetry={() => endpoint.refetch()} />;
  const item = endpoint.data;
  return <>
    <Link to="/endpoints" className="back-link"><ArrowLeft size={15} /> All endpoints</Link>
    <PageHeading title={item.name} description={item.description || 'No endpoint description'} action={<div className="heading-actions"><button className="button button-quiet" onClick={() => window.confirm('Rotate the gateway key? The existing key will stop working immediately.') && rotateKey.mutate()}><RefreshCw size={15} /> Rotate key</button><Link className="button button-primary" to={`/endpoints/${id}/edit`}><Pencil size={15} /> Edit</Link></div>} />
    {rotateKey.isError && <div className="form-error" role="alert">{rotateKey.error.message}</div>}
    {key && <div className="key-notice"><KeyRound size={17} /><div><b>New gateway key</b><code>{key}</code></div><button className="button button-quiet" onClick={copy}>{copied ? <Check size={15} /> : <Copy size={15} />}{copied ? 'Copied' : 'Copy'}</button><button className="icon-button" onClick={() => setKey('')} aria-label="Close">×</button></div>}
    <div className="detail-grid">
      <section className="panel detail-panel"><div className="panel-heading"><div><h2>Configuration</h2><p>Registered upstream and request policies</p></div><StatusBadge value={item.enabled ? 'enabled' : 'disabled'} /></div><dl className="detail-list"><div><dt>Upstream</dt><dd><code>{item.baseUrl}</code></dd></div><div><dt>Allowed methods</dt><dd><span className="method-pills">{item.allowedMethods.map((method) => <span key={method}>{method}</span>)}</span></dd></div><div><dt>Rate limit</dt><dd>{item.rateLimit.capacity} tokens · 1 per {item.rateLimit.refillIntervalMs} ms</dd></div><div><dt>Breaker threshold</dt><dd>{item.circuitBreaker.failureThreshold} consecutive upstream failures</dd></div><div><dt>Breaker open duration</dt><dd>{Math.round(item.circuitBreaker.openDurationMs / 1000)} seconds</dd></div><div><dt>Created</dt><dd>{formatDate(item.createdAt)}</dd></div><div><dt>Last updated</dt><dd>{formatDate(item.updatedAt)}</dd></div></dl></section>
      <section className="panel detail-panel"><div className="panel-heading"><div><h2>Health</h2><p>Recent activity and breaker state</p></div></div>{health.isPending ? <Loading /> : health.isError ? <ErrorPanel error={health.error} onRetry={() => health.refetch()} /> : <><div className="health-hero"><div className={`health-pulse health-${health.data.health}`}><Activity size={20} /></div><div><StatusBadge value={health.data.health} /><small>Last five minutes</small></div><div className="health-breaker"><StatusBadge value={health.data.breaker.state} /><small>Circuit breaker</small></div></div><div className="health-stats"><div><b>{health.data.recent.requests}</b><small>requests</small></div><div><b>{health.data.recent.failures}</b><small>failures</small></div><div><b>{Math.round(health.data.recent.averageLatencyMs || 0)} ms</b><small>avg latency</small></div><div><b>{formatDate(health.data.recent.lastRequestAt)}</b><small>last request</small></div></div></>}</section>
    </div>
    <section className="panel chart-panel endpoint-chart-panel"><div className="panel-heading"><div><h2>Endpoint traffic</h2><p>Persisted request metrics · last seven days · UTC minute buckets</p></div></div>{analytics.isPending ? <Loading label="Loading endpoint analytics" /> : analytics.isError ? <ErrorPanel error={analytics.error} onRetry={() => analytics.refetch()} /> : analytics.data.timeSeries.length ? <><div className="detail-metric-strip"><div><b>{analytics.data.summary.requestCount.toLocaleString()}</b><small>requests</small></div><div><b>{Math.round(analytics.data.summary.averageDurationMs)} ms</b><small>average duration</small></div><div><b>{analytics.data.summary.requestCount ? `${((analytics.data.summary.successCount / analytics.data.summary.requestCount) * 100).toFixed(1)}%` : '0%'}</b><small>success rate</small></div></div><div className="detail-analytics-grid"><div className="chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={analytics.data.timeSeries}><CartesianGrid stroke="#253149" strokeDasharray="3 5" vertical={false} /><XAxis dataKey="bucketStart" tickFormatter={(value) => new Date(value).toLocaleDateString([], { month: 'short', day: 'numeric' })} tick={{ fill: '#7888a2', fontSize: 10 }} axisLine={false} tickLine={false} minTickGap={25} /><YAxis tick={{ fill: '#7888a2', fontSize: 10 }} axisLine={false} tickLine={false} allowDecimals={false} /><Tooltip labelFormatter={(value) => new Date(value).toLocaleString()} contentStyle={{ background: '#111a2a', border: '1px solid #293750', borderRadius: 10, color: '#e9eff9' }} /><Line type="monotone" dataKey="requests" name="Requests" stroke="#80aaff" dot={false} /></LineChart></ResponsiveContainer></div><div className="chart status-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={analytics.data.statusDistribution} margin={{ top: 8, right: 10, left: -20, bottom: 0 }}><CartesianGrid stroke="#253149" strokeDasharray="3 5" vertical={false} /><XAxis dataKey="statusCode" tick={{ fill: '#7888a2', fontSize: 10 }} axisLine={false} tickLine={false} /><YAxis tick={{ fill: '#7888a2', fontSize: 10 }} axisLine={false} tickLine={false} allowDecimals={false} /><Tooltip contentStyle={{ background: '#111a2a', border: '1px solid #293750', borderRadius: 10, color: '#e9eff9' }} /><Bar dataKey="count" name="Responses" fill="#62c9a1" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div></div></> : <EmptyState title="No endpoint requests yet">Send gateway traffic to build endpoint-specific latency and status charts.</EmptyState>}</section>
    <section className="panel"><div className="panel-heading"><div><h2>Explore endpoint data</h2><p>Inspect traffic captured by FlowGate.</p></div></div><div className="quick-links"><Link to="/logs">View request logs <ArrowLeft size={15} /></Link><Link to="/analytics">Open analytics <ArrowLeft size={15} /></Link></div></section>
  </>;
}
