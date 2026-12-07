import { Star, Inbox, X } from 'lucide-react';
import { useEffect } from 'react';
export const Stars = ({ value = 0, size = 14 }) => (
  <span className="stars" aria-label={`${value} out of 5`}>
    {[1, 2, 3, 4, 5].map((i) => <Star key={i} size={size} className={value >= i - 0.25 ? '' : 'e'} />)}
  </span>
);
export const Spinner = () => <div className="center"><span className="spin" role="status" aria-label="Loading" /></div>;
export const Empty = ({ icon: Icon = Inbox, title, children }) => (
  <div className="empty"><Icon size={44} /><h3>{title}</h3><div>{children}</div></div>
);
export const GridSkeleton = ({ n = 8 }) => (
  <div className="grid">{Array.from({ length: n }, (_, i) => <div key={i}><div className="skel" style={{ aspectRatio: '1' }} /><div className="skel mt" style={{ height: 14 }} /><div className="skel" style={{ height: 14, width: '60%', marginTop: 8 }} /></div>)}</div>
);
export function Modal({ title, onClose, children }) {
  useEffect(() => { const h = (e) => e.key === 'Escape' && onClose(); document.addEventListener('keydown', h); return () => document.removeEventListener('keydown', h); }, [onClose]);
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="row between mb"><h2 style={{ margin: 0 }}>{title}</h2><button className="iconbtn" onClick={onClose} aria-label="Close"><X /></button></div>
        {children}
      </div>
    </div>
  );
}
export const Field = ({ label, error, children, hint }) => (
  <div className="field"><label>{label}</label>{children}{hint && <span className="muted small">{hint}</span>}{error && <span className="err">{error}</span>}</div>
);
const MAP = { Pending: 'warn', Confirmed: '', Processing: '', Shipped: '', 'Out for Delivery': '', Delivered: 'ok', Cancelled: 'bad', Returned: 'grey', Paid: 'ok', Failed: 'bad', 'Refunded (simulated)': 'grey' };
export const StatusBadge = ({ s }) => <span className={`badge ${MAP[s] ?? ''}`}>{s}</span>;
export const Alert = ({ type = 'error', children }) => children ? <div className={`alert ${type}`} role="alert">{children}</div> : null;
