import { useQuery } from '@tanstack/react-query';
import { Activity, ArrowRight, Clock3, Radio, ShieldAlert, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../api/client.js';
import { EmptyState, ErrorPanel, Loading, MetricCard, PageHeading, StatusBadge } from '../components/Ui.jsx';

const getData = (path, params) => api.get(path, { params }).then((response) => response.data.data);
const number = (value) => new Intl.NumberFormat().format(value || 0);
const percent = (value) => `${((value || 0) * 100).toFixed(1)}%`;
const shortTime = (value) => new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

export default function OverviewPage() {
  const overview = useQuery({ queryKey: ['overview', '24h'], queryFn: () => getData('/analytics/overview') });
  const recent = useQuery({ queryKey: ['logs', 'recent'], queryFn: () => getData('/logs', { page: 1, pageSize: 8 }) });
  if (overview.isPending) return <Loading label="Loading traffic overview" />;
  if (overview.isError) return <><PageHeading title="Overview" description="Live traffic and gateway health." /><ErrorPanel error={overview.error} onRetry={() => overview.refetch()} /></>;
  const { metrics, volume = [], endpointUsage = [], breakerDistribution = {} } = overview.data;
  const activeBreakers = (breakerDistribution.OPEN || 0) + (breakerDistribution['HALF_OPEN'] || 0);
  return <>
    <PageHeading title="Overview" description="A real-time view of your API traffic and gateway health." action={<Link className="button button-primary" to="/endpoints/new"><Radio size={16} /> Add endpoint</Link>} />
    <div className="metric-grid">
      <MetricCard label="Requests · 24h" value={number(metrics.totalRequests)} hint={`${number(metrics.successfulRequests)} successful`} icon={Activity} />
      <MetricCard label="Success rate" value={percent(metrics.successRate)} hint={`${number(metrics.failedRequests)} failed requests`} icon={ShieldCheck} />
      <MetricCard label="Average latency" value={`${Math.round(metrics.averageLatencyMs || 0)} ms`} hint="Across logged requests" icon={Clock3} />
      <MetricCard label="Endpoints" value={`${metrics.enabledEndpointCount} / ${metrics.endpointCount}`} hint="Enabled / registered" icon={Radio} />
    </div>
    <section className="panel chart-panel"><div className="panel-heading"><div><h2>Request volume</h2><p>UTC minute buckets · last 24 hours</p></div><Link to="/analytics" className="text-link">View analytics <ArrowRight size={14} /></Link></div>
      {volume.length ? <div className="chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={volume} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}><CartesianGrid stroke="#253149" strokeDasharray="3 5" vertical={false} /><XAxis dataKey="bucketStart" tickFormatter={shortTime} tick={{ fill: '#7888a2', fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={35} /><YAxis tick={{ fill: '#7888a2', fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} /><Tooltip labelFormatter={(value) => new Date(value).toLocaleString()} contentStyle={{ background: '#111a2a', border: '1px solid #293750', borderRadius: 10, color: '#e9eff9' }} /><Line type="monotone" dataKey="requests" name="Requests" stroke="#80aaff" strokeWidth={2.5} dot={false} activeDot={{ r: 4 }} /></LineChart></ResponsiveContainer></div> : <EmptyState title="No request activity yet">Send a request through one of your registered endpoints to populate this chart.</EmptyState>}
    </section>
    <div className="overview-columns">
      <section className="panel"><div className="panel-heading"><div><h2>Recent requests</h2><p>Latest gateway activity</p></div><Link to="/logs" className="text-link">All logs <ArrowRight size={14} /></Link></div>
        {recent.isError ? <ErrorPanel error={recent.error} onRetry={() => recent.refetch()} /> : recent.isPending ? <Loading /> : recent.data.items.length ? <div className="table-scroll"><table><thead><tr><th>Endpoint path</th><th>Status</th><th>Latency</th><th>Outcome</th></tr></thead><tbody>{recent.data.items.slice(0, 6).map((entry) => <tr key={entry._id}><td><code>{entry.method} {entry.relativePath}</code></td><td>{entry.statusCode || '—'}</td><td>{entry.durationMs} ms</td><td><StatusBadge value={entry.outcome} /></td></tr>)}</tbody></table></div> : <EmptyState title="No requests recorded">Your gateway activity will appear here.</EmptyState>}
      </section>
      <section className="panel"><div className="panel-heading"><div><h2>Endpoint usage</h2><p>Traffic by registered service</p></div><Link to="/endpoints" className="text-link">Manage <ArrowRight size={14} /></Link></div>
        {endpointUsage.length ? <div className="usage-list">{endpointUsage.slice(0, 5).map((item) => <Link className="usage-row" to={`/endpoints/${item.endpointId}`} key={item.endpointId}><span className="usage-symbol"><Radio size={16} /></span><span className="usage-name"><b>{item.endpointName}</b><small>{number(item.requests)} requests</small></span><span className="usage-rate">{item.requests ? percent(item.successes / item.requests) : '—'}</span></Link>)}</div> : <EmptyState title="No endpoint usage">Register an endpoint to begin tracking requests.</EmptyState>}
        <div className="breaker-summary"><span className="breaker-symbol"><ShieldAlert size={16} /></span><span>Open or probing breakers</span><b className={activeBreakers ? 'text-warn' : 'text-good'}>{activeBreakers}</b></div>
      </section>
    </div>
  </>;
}
