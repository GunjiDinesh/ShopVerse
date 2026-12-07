import { useState } from 'react';
import { api } from '../../api';
import { useAuth } from '../../context/Auth';
import { useToast } from '../../context/Toast';
import { Alert, Field } from '../../components/ui';
export default function Profile() {
  const { user, setUser } = useAuth(); const toast = useToast();
  const [f, setF] = useState({ name: user.name, phone: user.phone || '' }); const [err, setErr] = useState('');
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' }); const [perr, setPerr] = useState('');
  const save = async (e) => { e.preventDefault(); setErr(''); try { const r = await api('/auth/profile', { method: 'PUT', body: { ...f, avatar: user.avatar } }); setUser(r.user); toast('Profile updated'); } catch (er) { setErr(er.message); } };
  const upload = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    if (file.size > 2 * 1024 * 1024) return toast('Image must be 2 MB or smaller', 'error');
    try { const fd = new FormData(); fd.append('image', file); const u = await api('/uploads', { method: 'POST', form: fd }); const r = await api('/auth/profile', { method: 'PUT', body: { name: user.name, phone: user.phone || '', avatar: u.url } }); setUser(r.user); toast('Profile picture updated'); }
    catch (er) { toast(er.message, 'error'); }
  };
  const chPw = async (e) => { e.preventDefault(); setPerr(''); try { await api('/auth/password', { method: 'PUT', body: pw }); toast('Password changed'); setPw({ currentPassword: '', newPassword: '' }); } catch (er) { setPerr(er.message); } };
  return (
    <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', alignItems: 'start' }}>
      <div className="card"><h2>Personal information</h2>
        <div className="row mb">{user.avatar ? <img className="avatar" style={{ width: 64, height: 64 }} src={user.avatar} alt="Profile" /> : <span className="avatar" style={{ width: 64, height: 64, fontSize: '1.4rem' }}>{user.name[0]}</span>}
          <label className="btn sec sm">Change photo<input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={upload} /></label></div>
        <Alert>{err}</Alert>
        <form onSubmit={save}><Field label="Name"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required minLength={2} /></Field>
          <Field label="Email"><input className="input" value={user.email} disabled /></Field><Field label="Phone"><input className="input" type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field><button className="btn">Save changes</button></form></div>
      <div className="card"><h2>Change password</h2><Alert>{perr}</Alert>
        <form onSubmit={chPw}><Field label="Current password"><input className="input" type="password" autoComplete="current-password" required value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} /></Field>
          <Field label="New password" hint="8+ characters with upper-case, lower-case and a number"><input className="input" type="password" autoComplete="new-password" required value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} /></Field><button className="btn">Update password</button></form></div>
    </div>
  );
}
