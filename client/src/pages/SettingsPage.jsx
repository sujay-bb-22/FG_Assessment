import { useAuth } from '../auth/AuthContext.jsx';
import { PageHeading } from '../components/Ui.jsx';

export default function SettingsPage() {
  const { user } = useAuth();
  return <>
    <PageHeading title="Account settings" description="Administrator identity and session information." />
    <section className="panel settings-panel"><div className="settings-avatar">{user?.email?.[0]?.toUpperCase()}</div><div><span className="eyebrow-inline">SIGNED IN AS</span><h2>{user?.email}</h2><p>Your access token is held in memory for this browser session and is cleared when you log out or close the tab.</p></div><dl className="detail-list"><div><dt>Account created</dt><dd>{user?.createdAt ? new Date(user.createdAt).toLocaleString() : '—'}</dd></div><div><dt>Account ID</dt><dd><code>{user?.id || user?._id}</code></dd></div></dl></section>
  </>;
}
