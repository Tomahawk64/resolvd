import { createContext, useCallback, useContext, useEffect, useState } from 'react';

export const token = {
  get: () => localStorage.getItem('ll_token'),
  set: (t) => (t ? localStorage.setItem('ll_token', t) : localStorage.removeItem('ll_token')),
};

export async function api(path, { method = 'GET', body, raw } = {}) {
  const headers = {};
  if (token.get()) headers.Authorization = `Bearer ${token.get()}`;
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(`/api${path}`, { method, headers, body: body && JSON.stringify(body) });
  if (res.status === 401 && token.get() && !path.startsWith('/auth/login')) { token.set(null); location.assign('/login'); }
  if (raw && res.ok) return res.blob();
  const data = res.status === 204 ? null : await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.message || `Request failed (${res.status})`);
  return data;
}

export const Session = createContext(null);
export const useSession = () => useContext(Session);

// Load data, and reload when `key` changes. Stale responses are ignored.
export function useLoad(path, tick = 0) {
  const [state, setState] = useState({ data: null, error: '' });
  const [n, setN] = useState(0);
  useEffect(() => {
    let live = true;
    api(path).then((data) => live && setState({ data, error: '' }), (e) => live && setState((s) => ({ ...s, error: e.message })));
    return () => { live = false; };
  }, [path, tick, n]);
  return { ...state, reload: useCallback(() => setN((x) => x + 1), []) };
}

export function applyBrand(color) {
  const c = /^#[0-9a-f]{6}$/i.test(color) ? color : '#4f46e5';
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  document.documentElement.style.setProperty('--brand', c);
  // Pick whichever text colour contrasts better with the customer's brand colour.
  document.documentElement.style.setProperty('--on-brand', (1.05 / (lum + 0.05)) >= ((lum + 0.05) / 0.0587) ? '#fff' : '#0f172a');
}

export const money = (v, currency) => (v === undefined || v === '' || v === null ? '' : new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', { style: 'currency', currency, maximumFractionDigits: 0 }).format(v));
export const fmtValue = (f, v, currency) => (v === undefined ? '' : f.type === 'currency' ? money(v, currency) : String(v));
export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '');
export const fmtTime = (d) => (d ? new Date(d).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '');
export const roleName = (role, ws) => ({ owner: 'Super Admin', admin: 'Admin', platform: 'Platform Admin', generator: ws?.roles?.generator || 'Opener', closer: ws?.roles?.closer || 'Closer' }[role] || role);
export const moneyShort = (v, currency = 'USD') => (v === undefined || v === null || v === '' ? '' : new Intl.NumberFormat('en-US', { style: 'currency', currency, notation: Math.abs(v) >= 10000 ? 'compact' : 'standard', maximumFractionDigits: Math.abs(v) >= 10000 ? 1 : 0 }).format(v));
export const plural = (w) => (/[^aeiou]y$/i.test(w) ? `${w.slice(0, -1)}ies` : /(s|x|ch|sh)$/i.test(w) ? `${w}es` : `${w}s`);

// Wraps a form submit: disables the button and shows the server's message.
export function useSubmit(fn) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (e) => {
    e?.preventDefault?.();
    setBusy(true); setError('');
    try { await fn(); } catch (err) { setError(err.message); }
    setBusy(false);
  };
  return { busy, error, run };
}

export const Err = ({ children }) => (children ? <div className="error" role="alert">{children}</div> : null);
export const Field = ({ label, children }) => <label className="f">{label}{children}</label>;
export function Modal({ title, subtitle, onClose, children, drawer }) {
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && onClose();
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [onClose]);
  return (
    <div className={`overlay ${drawer ? '' : 'center'}`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={drawer ? 'drawer' : 'modal'} role="dialog" aria-modal="true" aria-label={title}>
        {drawer ? (
          <>
            <div className="dhead"><div style={{ minWidth: 0 }}><h2 style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{title}</h2>{subtitle && <div className="small muted">{subtitle}</div>}</div><button className="icon-btn" aria-label="Close" onClick={onClose}>✕</button></div>
            <div className="dbody">{children}</div>
          </>
        ) : (
          <>
            <div className="row between" style={{ marginBottom: 16, flexWrap: 'nowrap' }}><h2>{title}</h2><button className="icon-btn" aria-label="Close" onClick={onClose}>✕</button></div>
            {children}
          </>
        )}
      </div>
    </div>
  );
}
