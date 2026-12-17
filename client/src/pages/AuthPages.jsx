import { useState } from 'react';
import { Activity, ArrowRight, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';

function AuthFrame({ title, description, children, footer }) {
  return <main className="auth-screen"><div className="auth-orbit orbit-one" /><div className="auth-orbit orbit-two" /><section className="auth-card"><Link to="/login" className="app-brand auth-brand"><span className="brand-symbol"><Activity size={18} /></span><span>flowgate</span></Link><p className="auth-eyebrow">API TRAFFIC MANAGEMENT</p><h1>{title}</h1><p className="auth-description">{description}</p>{children}<div className="auth-footer"><ShieldCheck size={15} />Protected workspace access</div></section><div className="auth-bottom">Gateway control · observability · resilience</div></main>;
}

function AuthForm({ register = false }) {
  const auth = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (auth.isAuthenticated) return <Navigate to="/" replace />;
  const submit = async (event) => {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const credentials = { email, password };
      if (register) await auth.register(credentials); else await auth.login(credentials);
      navigate(location.state?.from || '/', { replace: true });
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  return <AuthFrame title={register ? 'Create your account' : 'Welcome back'} description={register ? 'Create an administrator account to configure your API gateway.' : 'Sign in to manage endpoints, policies, and traffic.'}>
    <form className="auth-form" onSubmit={submit}>
      <label className="field"><span>Email address</span><input type="email" autoComplete="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@company.com" /></label>
      <label className="field"><span>Password</span><span className="password-wrap"><input type={showPassword ? 'text' : 'password'} autoComplete={register ? 'new-password' : 'current-password'} required minLength={register ? 12 : 1} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} placeholder={register ? 'At least 12 characters' : 'Your password'} /><button type="button" className="password-toggle" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((value) => !value)}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></span>{register && <small>Use 12 or more characters.</small>}</label>
      {error && <div className="form-error" role="alert">{error}</div>}
      <button className="button button-primary auth-submit" disabled={busy}>{busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}<ArrowRight size={16} /></button>
    </form>
    <p className="auth-switch">{register ? 'Already have an account?' : 'New to FlowGate?'} <Link to={register ? '/login' : '/register'}>{register ? 'Sign in' : 'Create an account'}</Link></p>
  </AuthFrame>;
}

export function LoginPage() { return <AuthForm />; }
export function RegisterPage() { return <AuthForm register />; }
