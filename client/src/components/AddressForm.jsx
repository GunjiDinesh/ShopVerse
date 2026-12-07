import { useState } from 'react';
import { api } from '../api';
import { Alert, Field } from './ui';
const blank = { full_name: '', phone: '', line1: '', line2: '', city: '', state: '', pincode: '', is_default: false };
export default function AddressForm({ initial, onSaved, onCancel }) {
  const [f, setF] = useState(initial ? { ...blank, ...initial, is_default: !!initial.is_default } : blank); const [fe, setFe] = useState({}); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    const v = {};
    if (f.full_name.trim().length < 2) v.full_name = 'Required'; if (!/^[+]?\d{10,13}$/.test(f.phone.replace(/[\s-]/g, ''))) v.phone = 'Enter a valid phone number';
    if (!f.line1.trim()) v.line1 = 'Required'; if (!f.city.trim()) v.city = 'Required'; if (!f.state.trim()) v.state = 'Required'; if (!/^\d{6}$/.test(f.pincode)) v.pincode = '6-digit PIN code';
    setFe(v); if (Object.keys(v).length) return;
    setBusy(true);
    try { const r = initial?.id ? await api(`/auth/addresses/${initial.id}`, { method: 'PUT', body: f }) : await api('/auth/addresses', { method: 'POST', body: f }); onSaved(r.address); }
    catch (er) { setErr(er.message); } finally { setBusy(false); }
  };
  const I = (k, label, extra = {}) => <Field label={label} error={fe[k]}><input className="input" value={f[k]} onChange={set(k)} {...extra} /></Field>;
  return (
    <form onSubmit={submit} noValidate><Alert>{err}</Alert>
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: '0 14px' }}>{I('full_name', 'Full name')}{I('phone', 'Phone', { type: 'tel', inputMode: 'tel' })}</div>
      {I('line1', 'Address line 1')}{I('line2', 'Address line 2 (optional)')}
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: '0 14px' }}>{I('city', 'City')}{I('state', 'State')}{I('pincode', 'PIN code', { inputMode: 'numeric', maxLength: 6 })}</div>
      <label className="chk row mb"><input type="checkbox" checked={f.is_default} onChange={set('is_default')} /> Make this my default address</label>
      <div className="row"><button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save address'}</button>{onCancel && <button type="button" className="btn sec" onClick={onCancel}>Cancel</button>}</div>
    </form>
  );
}
