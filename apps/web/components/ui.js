'use client';

import { createContext, useContext, useState, useCallback } from 'react';

const ToastCtx = createContext(null);

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const show = useCallback((msg, isErr = false) => {
    setToast({ msg, isErr });
    setTimeout(() => setToast(null), 3600);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {toast && <div className={`toast ${toast.isErr ? 'err' : ''}`}>{toast.msg}</div>}
    </ToastCtx.Provider>
  );
}

export function useToast() {
  return useContext(ToastCtx);
}

export function Modal({ title, onClose, children, footer, wide }) {
  return (
    <div className="modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`modal ${wide ? 'wide' : ''}`}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="close-x" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function PageHead({ title, subtitle, actions }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {actions && <div className="spacer">{actions}</div>}
    </div>
  );
}

const BADGE_COLORS = {
  active: 'b-green', owned: 'b-green', paid: 'b-green', done: 'b-green', approved: 'b-green', verified: 'b-green', closed: 'b-grey', receive: 'b-green',
  planned: 'b-blue', pending: 'b-amber', low: 'b-red', high: 'b-red', rejected: 'b-red', suspended: 'b-red', expired: 'b-red', overdue: 'b-red',
  medium: 'b-amber', leased: 'b-violet', borga: 'b-violet', partial: 'b-amber', trial: 'b-blue', dadon: 'b-violet',
};

export function Badge({ status, children }) {
  if (!status) return null;
  return <span className={`badge ${BADGE_COLORS[status] || 'b-grey'}`}>{children || status}</span>;
}

export function Empty({ text }) {
  return <div className="empty">{text}</div>;
}

// Honest loading state: shown until the data actually arrives.
export function Loading({ text }) {
  return (
    <div className="loading-box" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      <span>{text || '...'}</span>
    </div>
  );
}

export function Field({ label, children, hint }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

export function Stat({ label, value, sub, tone }) {
  return (
    <div className={`stat ${tone || ''}`}>
      <span>{label}</span>
      <b>{value}</b>
      {sub && <small>{sub}</small>}
    </div>
  );
}

export function Table({ cols, rows, empty, render }) {
  if (!rows || !rows.length) return <Empty text={empty || 'No data yet'} />;
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>{cols.map((c) => <th key={c.key || c}>{c.label || c}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.id ?? i}>
              {cols.map((c) => <td key={c.key || c}>{render ? render(r, c.key || c) : r[c.key || c]}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
