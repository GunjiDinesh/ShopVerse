import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../context/Auth';
import { useToast } from '../context/Toast';
import { Alert, Field } from '../components/ui';

const Shell = ({ title, children, foot }) => <div style={{ maxWidth: 420, margin: '24px auto' }}><div className="card"><h1>{title}</h1>{children}</div><p className="small muted" style={{ padding: 12, textAlign: "center" }}>{foot}</p></div>;
const pwRule = (p) => (p.length >= 8 && /[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p) ? '' : 'Use 8+ characters with upper-case, lower-case and a number');

export function Login() {
  const { login } = useAuth(); const nav = useNavigate(); const loc = useLocation(); const toast = useToast();
  const [f, setF] = useState({ email: '', password: '' }); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try { const u = await login(f.email, f.password); toast(`Welcome back, ${u.name.split(' ')[0]}!`); nav(loc.state?.from || (u.role === 'admin' ? '/admin' : '/'), { replace: true }); }
    catch (er) { setErr(er.message); } finally { setBusy(false); }
  };
  return (
    <Shell title="Log in" foot={<>New here? <Link to="/register" style={{ color: 'var(--p)' }}>Create an account</Link></>}>
      <Alert>{err}</Alert>
      <form onSubmit={submit} noValidate>
        <Field label="Email"><input className="input" type="email" autoComplete="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Password"><input className="input" type="password" autoComplete="current-password" required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
        <button className="btn block" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
      </form>
      <p className="small"><Link to="/forgot-password" style={{ color: 'var(--p)' }}>Forgot password?</Link></p>
      <div className="alert info small" style={{ marginBottom: 0 }}><b>Demo accounts</b><br />Customer: customer@demo.com / Customer@123<br />Admin: admin@demo.com / Admin@123
        <div className="row mt wrap"><button type="button" className="btn sec sm" onClick={() => setF({ email: 'customer@demo.com', password: 'Customer@123' })}>Fill customer</button><button type="button" className="btn sec sm" onClick={() => setF({ email: 'admin@demo.com', password: 'Admin@123' })}>Fill admin</button></div></div>
    </Shell>
  );
}
export function Register() {
  const { register } = useAuth(); const nav = useNavigate(); const toast = useToast();
  const [f, setF] = useState({ name: '', email: '', password: '', confirm: '' }); const [err, setErr] = useState(''); const [fe, setFe] = useState({}); const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    const v = {}; if (f.name.trim().length < 2) v.name = 'Enter your name'; if (!/^\S+@\S+\.\S{2,}$/.test(f.email)) v.email = 'Enter a valid email'; v.password = pwRule(f.password); if (f.confirm !== f.password) v.confirm = 'Passwords do not match';
    Object.keys(v).forEach((k) => !v[k] && delete v[k]); setFe(v); if (Object.keys(v).length) return;
    setBusy(true);
    try { await register(f.name, f.email, f.password); toast('Account created. Welcome to ShopVerse!'); nav('/'); } catch (er) { setErr(er.message); } finally { setBusy(false); }
  };
  const inp = (k, type = 'text', ac) => <input className="input" type={type} autoComplete={ac} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />;
  return (
    <Shell title="Create account" foot={<>Already registered? <Link to="/login" style={{ color: 'var(--p)' }}>Log in</Link></>}>
      <Alert>{err}</Alert>
      <form onSubmit={submit} noValidate>
        <Field label="Full name" error={fe.name}>{inp('name', 'text', 'name')}</Field>
        <Field label="Email" error={fe.email}>{inp('email', 'email', 'email')}</Field>
        <Field label="Password" error={fe.password} hint="8+ characters with upper-case, lower-case and a number">{inp('password', 'password', 'new-password')}</Field>
        <Field label="Confirm password" error={fe.confirm}>{inp('confirm', 'password', 'new-password')}</Field>
        <button className="btn block" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
      </form>
    </Shell>
  );
}
export function Forgot() {
  const [email, setEmail] = useState(''); const [res, setRes] = useState(null); const [err, setErr] = useState('');
  const submit = async (e) => { e.preventDefault(); setErr(''); try { setRes(await api('/auth/forgot-password', { method: 'POST', body: { email } })); } catch (er) { setErr(er.message); } };
  return (
    <Shell title="Forgot password" foot={<Link to="/login" style={{ color: 'var(--p)' }}>Back to login</Link>}>
      <Alert>{err}</Alert>
      {res ? <><Alert type="ok">{res.message}</Alert>{res.devResetLink && <div className="alert info small">{res.note}<br /><Link to={res.devResetLink.replace(/^https?:\/\/[^/]+/, '')} style={{ color: 'var(--p)', wordBreak: 'break-all' }}>Open reset link</Link></div>}</> :
        <form onSubmit={submit}><Field label="Email"><input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field><button className="btn block">Send reset link</button></form>}
    </Shell>
  );
}
export function Reset() {
  const { token } = useParams(); const nav = useNavigate(); const toast = useToast();
  const [pw, setPw] = useState(''); const [err, setErr] = useState('');
  const submit = async (e) => { e.preventDefault(); setErr(''); const r = pwRule(pw); if (r) return setErr(r); try { await api('/auth/reset-password', { method: 'POST', body: { token, password: pw } }); toast('Password reset. Please log in.'); nav('/login'); } catch (er) { setErr(er.message); } };
  return (
    <Shell title="Set a new password" foot={<Link to="/login" style={{ color: 'var(--p)' }}>Back to login</Link>}>
      <Alert>{err}</Alert>
      <form onSubmit={submit}><Field label="New password"><input className="input" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field><button className="btn block">Reset password</button></form>
    </Shell>
  );
}
