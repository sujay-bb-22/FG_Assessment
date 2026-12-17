import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Activity, BarChart3, ChevronDown, Gauge, HeartPulse, KeyRound, Layers3, ListChecks, LogOut, Route, Settings2, Shield } from 'lucide-react';
import { useAuth } from '../auth/AuthContext.jsx';

const navigation = [
  { to: '/', label: 'Overview', icon: Gauge },
  { to: '/endpoints', label: 'Endpoints', icon: Route },
  { to: '/logs', label: 'Request logs', icon: ListChecks },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/health', label: 'Health', icon: HeartPulse },
];

export default function DashboardLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const onLogout = () => { logout(); navigate('/login', { replace: true }); };
  return <div className="app-frame">
    <aside className="sidebar">
      <NavLink to="/" className="app-brand"><span className="brand-symbol"><Activity size={18} /></span><span>flowgate</span><span className="brand-beta">MVP</span></NavLink>
      <div className="workspace-label">WORKSPACE</div>
      <nav className="main-nav">{navigation.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><Icon size={17} /><span>{label}</span></NavLink>)}</nav>
      <div className="sidebar-bottom"><div className="security-note"><Shield size={16} /><div><b>Protected gateway</b><span>Single instance · local policies</span></div></div><NavLink to="/settings" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><Settings2 size={17} /><span>Account settings</span></NavLink></div>
    </aside>
    <div className="main-column">
      <header className="topbar"><div className="topbar-section"><span className="topbar-dot" />API traffic control</div><button className="account-button" onClick={onLogout} title="Log out"><span className="avatar">{user?.email?.[0]?.toUpperCase() || 'A'}</span><span className="account-email">{user?.email}</span><ChevronDown size={15} /><LogOut size={15} /></button></header>
      <main className="content"><Outlet /></main>
      <footer className="app-footer"><span>FlowGate</span><span><KeyRound size={13} /> Gateway keys are shown once</span></footer>
    </div>
  </div>;
}
