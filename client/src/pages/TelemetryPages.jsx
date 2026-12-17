import { useState } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { Activity, ArrowDownWideNarrow, CalendarDays, ChartNoAxesCombined, ChevronLeft, ChevronRight, Clock3, Radio, ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../api/client.js';
import { EmptyState, ErrorPanel, Loading, PageHeading, StatusBadge } from '../components/Ui.jsx';

const unwrap = (promise) => promise.then((response) => response.data.data);
const shortDate = (value) => new Date(value).toLocaleDateString([], { month: 'short', day: 'numeric' });
const shortTime = (value) => new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const rangeStart = (days) => new Date(Date.now() - days * 86400000).toISOString();
const formatDateTime = (value) => value ? new Date(value).toLocaleString() : '—';

export function LogsPage() {
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({ search: '', endpointId: '', method: '', outcome: '', statusCode: '', from: '', to: '' });
  const [activeFilters, setActiveFilters] = useState({});
  const [selected, setSelected] = useState(null);
  const [detailError, setDetailError] = useState('');
  const params = { page, pageSize: 50, ...activeFilters };
  const logs = useQuery({ queryKey: ['logs', params], queryFn: () => unwrap(api.get('/logs', { params })) });
  const endpoints = useQuery({ queryKey: ['endpoints', 'log-filter'], queryFn: () => unwrap(api.get('/endpoints', { params: { page: 1, pageSize: 100 } })) });
  const apply = (event) => {
    event.preventDefault(); setPage(1);
    const next = Object.fromEntries(Object.entries(filters).filter(([, value]) => value));
    if (next.from) next.from = new Date(next.from).toISOString();
    if (next.to) next.to = new Date(next.to).toISOString();
    setActiveFilters(next);
  };
  const openDetail = async (id) => {
    setDetailError('');
    try { setSelected(await unwrap(api.get(`/logs/${id}`))); } catch (error) { setDetailError(error.message); }
  };
  const update = (event) => setFilters((current) => ({ ...current, [event.target.name]: event.target.value }));
  return <>
    <PageHeading title="Request logs" description="Inspect sanitized metadata captured by the gateway." />
    <form className="filter-bar panel" onSubmit={apply}>
      <label className="compact-field"><span>Path search</span><input name="search" value={filters.search} onChange={update} placeholder="/orders" /></label>
      <label className="compact-field"><span>Endpoint</span><select name="endpointId" value={filters.endpointId} onChange={update}><option value="">All endpoints</option>{(endpoints.data?.items || []).map((endpoint) => <option key={endpoint._id} value={endpoint._id}>{endpoint.name}</option>)}</select></label>
      <label className="compact-field"><span>Outcome</span><select name="outcome" value={filters.outcome} onChange={update}><option value="">All outcomes</option>{['success', 'upstream_error', 'timeout', 'rate_limited', 'circuit_open', 'gateway_error'].map((outcome) => <option key={outcome} value={outcome}>{outcome.replaceAll('_', ' ')}</option>)}</select></label>
      <label className="compact-field"><span>Method</span><select name="method" value={filters.method} onChange={update}><option value="">Any</option>{['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((method) => <option key={method}>{method}</option>)}</select></label>
      <label className="compact-field"><span>Status code</span><input type="number" min="100" max="599" name="statusCode" value={filters.statusCode} onChange={update} placeholder="Any" /></label>
      <label className="compact-field"><span>From</span><input type="datetime-local" name="from" value={filters.from} onChange={update} /></label>
      <label className="compact-field"><span>To</span><input type="datetime-local" name="to" value={filters.to} onChange={update} /></label>
      <button className="button button-primary filter-submit">Apply filters</button>
    </form>
    {logs.isPending ? <Loading label="Loading request logs" /> : logs.isError ? <ErrorPanel error={logs.error} onRetry={() => logs.refetch()} /> : logs.data.items.length ? <section className="panel table-panel"><div className="table-scroll"><table><thead><tr><th>Time</th><th>Method / path</th><th>Endpoint</th><th>Status</th><th>Latency</th><th>Outcome</th><th /></tr></thead><tbody>{logs.data.items.map((entry) => <tr key={entry._id}><td>{formatDateTime(entry.timestamp)}</td><td><code>{entry.method} {entry.relativePath}</code></td><td><Link to={`/endpoints/${entry.endpointId}`}>{endpoints.data?.items.find((endpoint) => endpoint._id === entry.endpointId)?.name || 'Endpoint'}</Link></td><td>{entry.statusCode || '—'}</td><td>{entry.durationMs} ms</td><td><StatusBadge value={entry.outcome} /></td><td><button className="button button-quiet button-small" onClick={() => openDetail(entry._id)}>Details</button></td></tr>)}</tbody></table></div><div className="pagination"><span>{logs.data.total} records · page {logs.data.page} of {Math.max(1, logs.data.pages)}</span><div><button className="button button-quiet" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}><ChevronLeft size={15} /> Previous</button><button className="button button-quiet" disabled={page >= logs.data.pages} onClick={() => setPage((value) => value + 1)}>Next <ChevronRight size={15} /></button></div></div></section> : <EmptyState title="No matching requests">Requests appear here after traffic flows through a configured endpoint. You can adjust filters or send a gateway request.</EmptyState>}
    {detailError && <div className="form-error" role="alert">{detailError}<button onClick={() => setDetailError('')} aria-label="Dismiss">×</button></div>}
    {selected && <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setSelected(null)}><section className="key-modal request-modal" role="dialog" aria-modal="true" aria-labelledby="request-title"><p className="auth-eyebrow">REQUEST INSPECTION</p><h2 id="request-title">{selected.method} {selected.relativePath}</h2><p>Sanitized request metadata only. Payloads and credentials are never stored.</p><dl className="detail-list"><div><dt>Request ID</dt><dd><code>{selected.requestId}</code></dd></div><div><dt>Status</dt><dd>{selected.statusCode || '—'} · <StatusBadge value={selected.outcome} /></dd></div><div><dt>Duration</dt><dd>{selected.durationMs} ms</dd></div><div><dt>Error code</dt><dd>{selected.errorCode || '—'}</dd></div><div><dt>Timestamp</dt><dd>{formatDateTime(selected.timestamp)}</dd></div></dl><button className="button button-quiet full-width" onClick={() => setSelected(null)}>Close</button></section></div>}
  </>;
}

export function AnalyticsPage() {
  const [days, setDays] = useState(7);
  const from = rangeStart(days);
  const analytics = useQuery({ queryKey: ['analytics', days], queryFn: () => unwrap(api.get('/analytics/overview', { params: { from, to: new Date().toISOString() } })) });
  const data = analytics.data;
  return <>
    <PageHeading title="Analytics" description="Traffic and latency aggregated from persisted gateway observations." action={<label className="range-select"><CalendarDays size={16} /><select aria-label="Analytics time range" value={days} onChange={(event) => setDays(Number(event.target.value))}><option value={1}>Last 24 hours</option><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option></select></label>} />
    {analytics.isPending ? <Loading label="Loading analytics" /> : analytics.isError ? <ErrorPanel error={analytics.error} onRetry={() => analytics.refetch()} /> : <>
      <div className="metric-grid analytics-metrics"><article className="metric-card"><div className="metric-card-top"><span>Requests</span><Activity size={17} /></div><strong>{data.metrics.totalRequests.toLocaleString()}</strong><small>Selected time range</small></article><article className="metric-card"><div className="metric-card-top"><span>Success rate</span><ShieldAlert size={17} /></div><strong>{(data.metrics.successRate * 100).toFixed(1)}%</strong><small>{data.metrics.failedRequests.toLocaleString()} unsuccessful</small></article><article className="metric-card"><div className="metric-card-top"><span>Average latency</span><Clock3 size={17} /></div><strong>{Math.round(data.metrics.averageLatencyMs)} ms</strong><small>Observed gateway duration</small></article><article className="metric-card"><div className="metric-card-top"><span>Services</span><Radio size={17} /></div><strong>{data.metrics.enabledEndpointCount} / {data.metrics.endpointCount}</strong><small>Enabled / registered</small></article></div>
      <div className="analytics-grid"><section className="panel chart-panel"><div className="panel-heading"><div><h2>Requests over time</h2><p>UTC minute buckets</p></div></div>{data.volume.length ? <div className="chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={data.volume}><CartesianGrid stroke="#253149" strokeDasharray="3 5" vertical={false} /><XAxis dataKey="bucketStart" tickFormatter={days === 1 ? shortTime : shortDate} tick={{ fill: '#7888a2', fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={35} /><YAxis tick={{ fill: '#7888a2', fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} /><Tooltip labelFormatter={(value) => new Date(value).toLocaleString()} contentStyle={{ background: '#111a2a', border: '1px solid #293750', borderRadius: 10, color: '#e9eff9' }} /><Legend /><Line type="monotone" dataKey="successes" name="Successful" stroke="#5ad3a2" dot={false} /><Line type="monotone" dataKey="errors" name="Unsuccessful" stroke="#ff7888" dot={false} /></LineChart></ResponsiveContainer></div> : <EmptyState title="No data for this range">Gateway observations will populate the chart.</EmptyState>}</section>
        <section className="panel chart-panel"><div className="panel-heading"><div><h2>Endpoint comparison</h2><p>Requests · selected range</p></div></div>{data.endpointUsage.length ? <div className="chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.endpointUsage} layout="vertical" margin={{ left: 5, right: 12 }}><CartesianGrid stroke="#253149" strokeDasharray="3 5" horizontal={false} /><XAxis type="number" tick={{ fill: '#7888a2', fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} /><YAxis type="category" dataKey="endpointName" width={110} tick={{ fill: '#aab6c9', fontSize: 11 }} axisLine={false} tickLine={false} /><Tooltip contentStyle={{ background: '#111a2a', border: '1px solid #293750', borderRadius: 10, color: '#e9eff9' }} /><Bar dataKey="requests" name="Requests" fill="#80aaff" radius={[0, 5, 5, 0]} /></BarChart></ResponsiveContainer></div> : <EmptyState title="No endpoints used">No endpoint request data is recorded in this range.</EmptyState>}</section></div>
    </>}
  </>;
}

export function HealthPage() {
  const endpoints = useQuery({ queryKey: ['endpoints', 'health'], queryFn: () => unwrap(api.get('/endpoints', { params: { page: 1, pageSize: 100 } })), refetchInterval: 30000 });
  const items = endpoints.data?.items || [];
  const healthQueries = useQueries({ queries: items.map((endpoint) => ({ queryKey: ['endpoint-health', endpoint._id], queryFn: () => unwrap(api.get(`/endpoints/${endpoint._id}/health`)), refetchInterval: 15000 })) });
  return <>
    <PageHeading title="Health & resilience" description="Endpoint health and process-local circuit-breaker state." />
    <div className="notice notice-info"><ShieldAlert size={17} /><span>Rate-limit and circuit-breaker state lives in this API process. It resets on restart and is not shared across instances.</span></div>
    {endpoints.isPending ? <Loading label="Loading endpoints" /> : endpoints.isError ? <ErrorPanel error={endpoints.error} onRetry={() => endpoints.refetch()} /> : items.length ? <div className="health-list">{items.map((endpoint, index) => { const health = healthQueries[index]; return <article className="panel health-row" key={endpoint._id}><div className="health-row-icon"><Radio size={18} /></div><div className="health-row-main"><Link to={`/endpoints/${endpoint._id}`}><b>{endpoint.name}</b></Link><small>{endpoint.baseUrl}</small></div><div className="health-row-state"><span>Service</span>{health.isPending ? <span className="muted">Checking…</span> : health.isError ? <span className="text-danger">Unavailable</span> : <StatusBadge value={health.data.health} />}</div><div className="health-row-state"><span>Circuit breaker</span>{health.isPending || health.isError ? <span className="muted">—</span> : <StatusBadge value={health.data.breaker.state} />}</div><div className="health-row-state"><span>Recent requests</span><b>{health.data?.recent.requests ?? '—'}</b></div></article>; })}</div> : <EmptyState title="No endpoint health to show">Create an endpoint to begin monitoring its recent gateway activity.</EmptyState>}
  </>;
}
