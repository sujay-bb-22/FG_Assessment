import { Activity, ShieldCheck } from 'lucide-react';

export default function App() {
  return (
    <main className="shell">
      <div className="brand-mark"><Activity size={22} /></div>
      <p className="eyebrow">API TRAFFIC MANAGEMENT</p>
      <h1>FlowGate</h1>
      <p className="intro">Your gateway foundation is running. Connect an administrator account and registered upstreams to start routing traffic.</p>
      <div className="status"><ShieldCheck size={18} /><span>Foundation initialized</span></div>
    </main>
  );
}
