import { useState } from 'react';
import { ArrowDown, ArrowUp, Trash2, Shield, Crown, Headphones } from 'lucide-react';
import { api, token, useLoad, useSession, useSubmit, roleName, money, moneyShort, fmtDate, fmtTime, Err, Field, Modal } from '../lib';
import { PlanCards } from './Public';

const roleIcon = (r) => (r === 'owner' ? <Crown size={13} /> : r === 'admin' ? <Shield size={13} /> : <Headphones size={13} />);

/* ---------------------------------------------------------------- Team */
export function Team({ say }) {
  const { me } = useSession();
  const ws = me.workspace, plan = me.plan;
  const { data, error, reload } = useLoad('/team');
  const [edit, setEdit] = useState(null);
  const roles = me.user.role === 'owner' ? ['generator', 'closer', 'admin'] : ['generator', 'closer'];
  const admins = data?.filter((u) => u.role === 'admin' && u.active).length || 0;
  const agents = data?.filter((u) => ['generator', 'closer'].includes(u.role) && u.active).length || 0;
  return (
    <>
      <div className="head">
        <div><h1>Team</h1><p className="muted">{admins} / {plan.admins} admins · {agents} / {plan.agents} agents in use on {plan.name}</p></div>
        <button className="btn grad" onClick={() => setEdit({ role: 'generator', name: '', email: '', password: '' })}>Add member</button>
      </div>
      <Err>{error}</Err>
      <div className="card pad0 table-wrap">
        <table>
          <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Last sign in</th><th /></tr></thead>
          <tbody>{data?.map((u) => (
            <tr key={u._id}>
              <td><b>{u.name}</b></td><td className="muted">{u.email}</td>
              <td><span className="pill">{roleIcon(u.role)}{roleName(u.role, ws)}</span></td>
              <td><span className={`pill ${u.active ? 'ok' : 'bad'}`}>{u.active ? 'Active' : 'Deactivated'}</span></td>
              <td className="muted small">{fmtTime(u.lastLogin) || 'Never'}</td>
              <td style={{ textAlign: 'right' }}>{u.role !== 'owner' && u._id !== me.user._id && !(me.user.role === 'admin' && u.role === 'admin') && <button className="btn ghost sm" onClick={() => setEdit({ ...u, password: '' })}>Edit</button>}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      {edit && <Member initial={edit} roles={roles} ws={ws} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); say('Saved'); reload(); }} />}
    </>
  );
}
function Member({ initial, roles, ws, onClose, onSaved }) {
  const [f, setF] = useState(initial);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const isNew = !initial._id;
  const { busy, error, run } = useSubmit(async () => {
    const body = { name: f.name, role: f.role, ...(f.password && { password: f.password }), ...(isNew ? { email: f.email } : { active: f.active }) };
    await api(isNew ? '/team' : `/team/${initial._id}`, { method: isNew ? 'POST' : 'PUT', body });
    onSaved();
  });
  return (
    <Modal title={isNew ? 'Add team member' : `Edit ${initial.name}`} onClose={onClose}>
      <form onSubmit={run}>
        <Err>{error}</Err>
        <Field label="Name"><input required value={f.name} onChange={set('name')} /></Field>
        {isNew && <Field label="Email"><input type="email" required value={f.email} onChange={set('email')} autoComplete="off" /></Field>}
        <Field label="Role"><select value={f.role} onChange={set('role')}>{roles.map((r) => <option key={r} value={r}>{roleName(r, ws)}</option>)}</select></Field>
        <Field label={isNew ? 'Temporary password' : 'Reset password (leave blank to keep)'}><input type="password" required={isNew} minLength={8} value={f.password} onChange={set('password')} autoComplete="new-password" /></Field>
        {!isNew && <label className="check" style={{ marginBottom: 16 }}><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />Account is active</label>}
        <button className="btn grad" disabled={busy}>Save</button>
      </form>
    </Modal>
  );
}

/* ---------------------------------------------------------------- Settings */
const move = (list, i, d) => { const n = [...list]; [n[i], n[i + d]] = [n[i + d], n[i]]; return n; };
function RowTools({ list, i, onChange }) {
  return <>
    <button type="button" className="icon-btn" aria-label="Move up" disabled={!i} onClick={() => onChange(move(list, i, -1))}><ArrowUp size={15} /></button>
    <button type="button" className="icon-btn" aria-label="Move down" disabled={i === list.length - 1} onClick={() => onChange(move(list, i, 1))}><ArrowDown size={15} /></button>
    <button type="button" className="icon-btn" aria-label="Remove" onClick={() => onChange(list.filter((_, j) => j !== i))}><Trash2 size={15} /></button>
  </>;
}

export function Settings({ say }) {
  const { me, setMe } = useSession();
  const ws = me.workspace;
  const [tab, setTab] = useState('brand');
  const [f, setF] = useState(() => ({ name: ws.name, color: ws.brand.color, logo: ws.brand.logo, leadNoun: ws.leadNoun, roles: ws.roles, currency: ws.currency, timezone: ws.timezone, leadPrefix: ws.leadPrefix, sources: ws.sources.join('\n'), autoAssign: ws.autoAssign, formEnabled: ws.formEnabled, valueField: ws.valueField, stages: ws.stages, fields: ws.fields }));
  const [pw, setPw] = useState({ current: '', next: '' });
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const on = (k) => (e) => set(k, e.target.value);
  const KEYS = { brand: ['name', 'color', 'logo', 'leadNoun', 'roles', 'currency', 'timezone', 'leadPrefix'], pipeline: ['stages', 'autoAssign'], fields: ['fields', 'sources', 'valueField'], form: ['formEnabled'] };
  const { busy, error, run } = useSubmit(async () => {
    if (tab === 'account') { token.set((await api('/auth/password', { method: 'PUT', body: pw })).token); setPw({ current: '', next: '' }); say('Password changed'); return; }
    const body = Object.fromEntries(KEYS[tab].map((k) => [k, k === 'sources' ? f.sources.split('\n') : f[k]]));
    const next = await api('/workspace', { method: 'PUT', body });
    setMe(next);
    setF((x) => ({ ...x, stages: next.workspace.stages, fields: next.workspace.fields, sources: next.workspace.sources.join('\n'), valueField: next.workspace.valueField }));
    say('Saved');
  });
  const edit = (k, i, patch) => set(k, f[k].map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const logo = (e) => { const file = e.target.files[0]; if (!file) return; if (file.size > 140_000) return say('Choose a logo under 140 KB'); const r = new FileReader(); r.onload = () => set('logo', r.result); r.readAsDataURL(file); };
  const isManager = ['owner', 'admin'].includes(me.user.role);
  const tabs = isManager ? [['brand', 'Business & brand'], ['pipeline', 'Pipeline'], ['fields', 'Fields & sources'], ['form', 'Web form'], ['account', 'My password']] : [['account', 'My password']];
  const current = isManager ? tab : 'account';
  if (current !== tab) setTab(current);
  const formUrl = `${location.origin}/f/${ws.formKey}`;
  const valueFields = f.fields.filter((x) => x.type === 'currency' || x.type === 'number');
  return (
    <>
      <div className="head"><div><h1>Settings</h1><p className="muted">Shape Resolvd around how your floor works.</p></div></div>
      <div className="tabs">{tabs.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>
      <form className="card" onSubmit={run} style={{ maxWidth: 880 }}>
        <Err>{error}</Err>
        {current === 'brand' && <div className="grid g2">
          <Field label="Company name"><input required value={f.name} onChange={on('name')} /></Field>
          <Field label="What you call a lead"><input value={f.leadNoun} onChange={on('leadNoun')} /></Field>
          <Field label="Capture role (opener)"><input value={f.roles.generator} onChange={(e) => set('roles', { ...f.roles, generator: e.target.value })} /></Field>
          <Field label="Closing role"><input value={f.roles.closer} onChange={(e) => set('roles', { ...f.roles, closer: e.target.value })} /></Field>
          <Field label="Brand colour"><br /><input type="color" value={f.color} onChange={on('color')} /></Field>
          <Field label="Logo (PNG, JPG or WebP)"><input type="file" accept="image/png,image/jpeg,image/webp" onChange={logo} />{f.logo && <span className="row" style={{ marginTop: 6 }}><img src={f.logo} alt="Logo" style={{ height: 32 }} /><button type="button" className="btn ghost sm" onClick={() => set('logo', '')}>Remove</button></span>}</Field>
          <Field label="Currency"><select value={f.currency} onChange={on('currency')}>{['USD', 'CAD', 'GBP', 'EUR', 'AUD', 'INR', 'AED', 'SGD'].map((c) => <option key={c}>{c}</option>)}</select></Field>
          <Field label="Time zone"><input value={f.timezone} onChange={on('timezone')} /></Field>
          <Field label="Lead ID prefix"><input value={f.leadPrefix} maxLength={5} onChange={on('leadPrefix')} /></Field>
        </div>}
        {current === 'pipeline' && <>
          <p className="muted">Stages run left to right on the board. Mark which ones count as won or lost.</p>
          {f.stages.map((s, i) => (
            <div className="row nowrap" key={i} style={{ marginBottom: 8 }}>
              <input type="color" aria-label="Stage colour" value={s.color} onChange={(e) => edit('stages', i, { color: e.target.value })} />
              <input aria-label="Stage name" required value={s.label} onChange={(e) => edit('stages', i, { label: e.target.value })} />
              <select aria-label="Outcome" style={{ width: 120 }} value={s.type} onChange={(e) => edit('stages', i, { type: e.target.value })}><option value="open">Open</option><option value="won">Won</option><option value="lost">Lost</option></select>
              <RowTools list={f.stages} i={i} onChange={(v) => set('stages', v)} />
            </div>
          ))}
          <button type="button" className="btn ghost sm" onClick={() => set('stages', [...f.stages, { label: '', color: '#64748b', type: 'open' }])}>Add stage</button>
          <label className="check" style={{ margin: '20px 0 0' }}><input type="checkbox" checked={f.autoAssign} onChange={(e) => set('autoAssign', e.target.checked)} />Auto-assign new leads to {ws.roles.closer} members in rotation</label>
        </>}
        {current === 'fields' && <>
          <p className="muted">Name, phone and email are always captured. Add whatever else your program needs.</p>
          {f.fields.map((x, i) => (
            <div key={i} style={{ borderBottom: '1px solid var(--line)', paddingBottom: 12, marginBottom: 12 }}>
              <div className="row nowrap">
                <input aria-label="Field name" required value={x.label} onChange={(e) => edit('fields', i, { label: e.target.value })} />
                <select aria-label="Field type" style={{ width: 140 }} value={x.type} onChange={(e) => edit('fields', i, { type: e.target.value })}>{['text', 'textarea', 'number', 'currency', 'date', 'select'].map((t) => <option key={t} value={t}>{t === 'textarea' ? 'long text' : t === 'select' ? 'choice' : t}</option>)}</select>
                <RowTools list={f.fields} i={i} onChange={(v) => set('fields', v)} />
              </div>
              {x.type === 'select' && <input aria-label="Choices" placeholder="Choices, separated by commas" style={{ marginTop: 6 }} value={x.options.join(',')} onChange={(e) => edit('fields', i, { options: e.target.value.split(',') })} />}
              <div className="row small" style={{ marginTop: 7 }}>
                <label className="check"><input type="checkbox" checked={!!x.required} onChange={(e) => edit('fields', i, { required: e.target.checked })} />Required</label>
                <label className="check"><input type="checkbox" checked={!!x.showInTable} onChange={(e) => edit('fields', i, { showInTable: e.target.checked })} />Show in list</label>
              </div>
            </div>
          ))}
          <button type="button" className="btn ghost sm" onClick={() => set('fields', [...f.fields, { label: '', type: 'text', options: [] }])}>Add field</button>
          <div className="grid g2" style={{ marginTop: 20 }}>
            <Field label="Lead sources, one per line"><textarea rows={6} value={f.sources} onChange={on('sources')} /></Field>
            <Field label="Which field is the deal value? (drives “won value” on dashboards)"><select value={f.valueField} onChange={on('valueField')}><option value="">None</option>{valueFields.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</select></Field>
          </div>
        </>}
        {current === 'form' && <>
          <p className="muted">A branded form that drops enquiries straight into your pipeline. It collects name, phone, email and any fields marked required or shown in the list.</p>
          {!me.plan.publicForm && <div className="banner">The web capture form is part of the Growth plan and above.</div>}
          <label className="check" style={{ marginBottom: 16 }}><input type="checkbox" checked={f.formEnabled} disabled={!me.plan.publicForm} onChange={(e) => set('formEnabled', e.target.checked)} />Accept submissions</label>
          {ws.formEnabled && <>
            <Field label="Link to share"><input readOnly value={formUrl} onFocus={(e) => e.target.select()} /></Field>
            <Field label="Embed code for your website"><textarea readOnly value={`<iframe src="${formUrl}" width="100%" height="760" style="border:0"></iframe>`} onFocus={(e) => e.target.select()} /></Field>
            <p><a href={formUrl} target="_blank" rel="noreferrer">Open the live form ↗</a></p>
          </>}
        </>}
        {current === 'account' && <div style={{ maxWidth: 380 }}>
          <Field label="Current password"><input type="password" required value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} autoComplete="current-password" /></Field>
          <Field label="New password"><input type="password" required minLength={8} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} autoComplete="new-password" /></Field>
        </div>}
        <button className="btn grad" disabled={busy}>Save changes</button>
      </form>
    </>
  );
}

/* ---------------------------------------------------------------- Billing */
const loadCheckout = () => new Promise((resolve, reject) => {
  if (window.Razorpay) return resolve();
  const s = document.createElement('script');
  s.src = 'https://checkout.razorpay.com/v1/checkout.js';
  s.onload = resolve; s.onerror = () => reject(new Error('Could not load the payment window'));
  document.body.appendChild(s);
});

export function Billing({ say }) {
  const { me, refresh } = useSession();
  const status = useLoad('/billing/status');
  const plans = useLoad('/plans').data;
  const [error, setError] = useState('');
  const owner = me.user.role === 'owner';
  const subscribe = async (plan) => {
    setError('');
    try {
      const sub = await api('/billing/subscribe', { method: 'POST', body: { plan } });
      await loadCheckout();
      new window.Razorpay({
        key: sub.keyId, subscription_id: sub.subscriptionId, name: 'Resolvd', description: `${plans[plan].name} plan`,
        prefill: { name: me.user.name, email: me.user.email },
        handler: async (r) => { try { await api('/billing/verify', { method: 'POST', body: r }); await refresh(); status.reload(); say('Payment received — thank you!'); } catch (e) { setError(e.message); } },
      }).open();
    } catch (e) { setError(e.message); }
  };
  const cancel = async () => {
    if (!confirm('Cancel your subscription? You keep access until the end of the paid period.')) return;
    try { await api('/billing/cancel', { method: 'POST' }); await refresh(); status.reload(); say('Subscription cancelled'); } catch (e) { setError(e.message); }
  };
  const until = me.workspace.plan === 'trial' ? me.workspace.trialEndsAt : me.workspace.paidUntil;
  return (
    <>
      <div className="head">
        <div><h1>Plan &amp; billing</h1><p className="muted">On <b>{me.plan.name}</b>{until ? ` · ${me.workspace.plan === 'trial' ? 'trial ends' : 'renews'} ${fmtDate(until)}` : ''} · {me.workspace.leadCount.toLocaleString('en-US')} / {me.plan.leads.toLocaleString('en-US')} leads used</p></div>
        {owner && status.data?.subscribed && <button className="btn danger" onClick={cancel}>Cancel subscription</button>}
      </div>
      <div className="stack">
        <Err>{error || status.error}</Err>
        {status.data && !status.data.enabled && <div className="banner">Online payment is not switched on for this installation yet. Add your Razorpay keys, or change plans from the seller console.</div>}
        {plans && <PlanCards plans={plans} action={(k) => <button className="btn grad" style={{ width: '100%' }} disabled={!owner || !status.data?.enabled || status.data?.subscribed || me.workspace.plan === k} onClick={() => subscribe(k)}>{me.workspace.plan === k ? 'Current plan' : `Choose ${plans[k].name}`}</button>} />}
        {status.data?.history?.length > 0 && <div className="card pad0 table-wrap"><div style={{ padding: '16px 20px 0' }}><h2>Payment history</h2></div><table><tbody>{status.data.history.map((h) => <tr key={h._id}><td className="muted">{fmtTime(h.createdAt)}</td><td>{h.type.replace('subscription.', '')}</td><td className="tnum">{h.amount ? money(h.amount, 'USD') : ''}</td></tr>)}</tbody></table></div>}
      </div>
    </>
  );
}

/* ---------------------------------------------------------------- Platform (seller console) */
export function Platform({ say }) {
  const { data, error, reload } = useLoad('/platform/tenants');
  const [q, setQ] = useState('');
  const act = async (id, body, path = '', method = 'PUT') => { try { await api(`/platform/tenants/${id}${path}`, { method, body }); say('Done'); reload(); } catch (e) { say(e.message); } };
  const items = data?.items.filter((t) => !q || t.name.toLowerCase().includes(q.toLowerCase()) || t.owner.toLowerCase().includes(q.toLowerCase())) || [];
  return (
    <>
      <div className="head"><div><h1>Customers</h1><p className="muted">Every workspace running on Resolvd.</p></div></div>
      <Err>{error}</Err>
      {data && <div className="stack">
        <div className="tiles">
          {[['Workspaces', data.summary.workspaces], ['Paying', data.summary.paying], ['On trial', data.summary.trials], ['Monthly revenue', money(data.summary.mrr, 'USD')]].map(([l, n]) => (
            <div className="tile" key={l}><div className="lab">{l}</div><div className="n tnum">{n}</div></div>
          ))}
        </div>
        <input type="search" placeholder="Search by company or owner email…" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 360 }} />
        <div className="card pad0 table-wrap">
          <table>
            <thead><tr><th>Company</th><th>Plan</th><th>Admins</th><th>Agents</th><th>Records</th><th>Expires</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>{items.map((t) => (
              <tr key={t._id}>
                <td><b>{t.name}</b><div className="small muted">{t.owner}</div></td>
                <td><select aria-label={`Plan for ${t.name}`} value={t.plan} onChange={(e) => act(t._id, { plan: e.target.value })}>{['trial', 'starter', 'growth', 'scale'].map((p) => <option key={p}>{p}</option>)}</select></td>
                <td className="tnum">{t.admins}</td><td className="tnum">{t.agents}</td><td className="tnum">{t.records.toLocaleString('en-US')}</td>
                <td className="small">{fmtDate(t.expires) || '—'}</td>
                <td><span className={`pill ${t.active ? 'ok' : 'bad'}`}>{t.suspended ? 'Suspended' : t.active ? 'Active' : 'Lapsed'}</span></td>
                <td><div className="row nowrap" style={{ gap: 6 }}>
                  <button className="btn ghost sm" onClick={() => act(t._id, { days: 30 })}>+30d</button>
                  <button className="btn ghost sm" onClick={() => { const password = prompt(`New password for ${t.owner}`); if (password) act(t._id, { password }, '/reset-owner', 'POST'); }}>Reset pw</button>
                  <button className="btn danger sm" onClick={() => act(t._id, { suspended: !t.suspended })}>{t.suspended ? 'Restore' : 'Suspend'}</button>
                </div></td>
              </tr>
            ))}</tbody>
          </table>
          {!items.length && <div className="empty">No workspaces match.</div>}
        </div>
      </div>}
    </>
  );
}
