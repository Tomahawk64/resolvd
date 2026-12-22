import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, Plus, Upload, AlertTriangle } from 'lucide-react';
import { api, useLoad, useSession, useSubmit, plural, fmtDate, fmtTime, fmtValue, Err, Field, Modal } from '../lib';
import { FieldInput } from './Public';

const Stage = ({ ws, k }) => { const s = ws.stages.find((x) => x.key === k); return <span className="pill" style={{ background: 'transparent', border: '1px solid var(--line)' }}><i className="dot" style={{ background: s?.color }} />{s?.label || k}</span>; };
const toLocal = (d) => (d ? new Date(new Date(d) - new Date(d).getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : '');

function LeadForm({ lead, team, onSaved }) {
  const { me } = useSession();
  const ws = me.workspace, role = me.user.role;
  const [f, setF] = useState(() => ({
    name: lead?.name || '', phone: lead?.phone || '', email: lead?.email || '', source: lead?.source || '',
    stage: lead?.stage || ws.stages[0].key, assignedTo: lead?.assignedTo?._id || '', followUpAt: toLocal(lead?.followUpAt), custom: { ...lead?.custom }, note: '',
  }));
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const canAssign = lead && role !== 'closer';
  const { busy, error, run } = useSubmit(async () => {
    const body = { ...f, followUpAt: f.followUpAt ? new Date(f.followUpAt).toISOString() : '' };
    body.custom = Object.fromEntries(ws.fields.map((x) => [x.key, f.custom[x.key] ?? '']));
    if (!canAssign) delete body.assignedTo;
    if (!lead) { delete body.followUpAt; delete body.note; }
    onSaved(await api(lead ? `/leads/${lead._id}` : '/leads', { method: lead ? 'PUT' : 'POST', body }));
  });
  const closers = team.filter((u) => u.active && u.role !== 'generator');
  return (
    <form onSubmit={run}>
      <Err>{error}</Err>
      <Field label="Full name"><input required value={f.name} onChange={set('name')} /></Field>
      <div className="grid g2" style={{ gap: 10 }}>
        <Field label="Phone"><input type="tel" value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Email"><input type="email" value={f.email} onChange={set('email')} /></Field>
        <Field label="Stage"><select value={f.stage} onChange={set('stage')}>{ws.stages.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select></Field>
        <Field label="Source"><select value={f.source} onChange={set('source')}><option value="">Not set</option>{[...new Set([...ws.sources, f.source].filter(Boolean))].map((s) => <option key={s}>{s}</option>)}</select></Field>
        {canAssign && <Field label="Assigned to"><select value={f.assignedTo} onChange={set('assignedTo')}><option value="">Unassigned</option>{closers.map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}</select></Field>}
        {lead && <Field label="Follow up on"><input type="datetime-local" value={f.followUpAt} onChange={set('followUpAt')} /></Field>}
        {ws.fields.map((x) => (
          <Field label={x.label + (x.required ? ' *' : '')} key={x.key}>
            <FieldInput field={x} value={f.custom[x.key] ?? ''} onChange={(e) => setF({ ...f, custom: { ...f.custom, [x.key]: e.target.value } })} />
          </Field>
        ))}
      </div>
      {lead && <Field label="Add a note to the timeline"><textarea value={f.note} maxLength={2000} onChange={set('note')} placeholder="What happened on this call?" /></Field>}
      <button className="btn grad" disabled={busy}>{lead ? 'Save changes' : `Add ${ws.leadNoun.toLowerCase()}`}</button>
    </form>
  );
}

function Detail({ id, team, onClose, onChanged, say }) {
  const { me } = useSession();
  const ws = me.workspace;
  const { data: lead, error, reload } = useLoad(`/leads/${id}`);
  const remove = async () => {
    if (!confirm(`Delete ${lead.name}? This cannot be undone.`)) return;
    try { await api(`/leads/${id}`, { method: 'DELETE' }); say('Record deleted'); onChanged(); onClose(); } catch (e) { say(e.message); }
  };
  return (
    <Modal drawer title={lead ? lead.name : 'Loading…'} subtitle={lead ? `${lead.code} · added ${fmtTime(lead.createdAt)}${lead.createdBy ? ` by ${lead.createdBy.name}` : ''}` : ''} onClose={onClose}>
      <Err>{error}</Err>
      {lead && <>
        {lead.duplicateOf && <div className="banner"><AlertTriangle size={16} /> Possible duplicate of {lead.duplicateOf.code}{lead.duplicateOf.name ? ` (${lead.duplicateOf.name})` : ''}.</div>}
        <LeadForm key={lead.updatedAt} lead={lead} team={team} onSaved={() => { say('Saved'); reload(); onChanged(); }} />
        <h3 style={{ marginTop: 26, marginBottom: 12 }}>Activity</h3>
        <ul className="timeline">{[...lead.activity].reverse().map((a, i) => <li key={i}><div>{a.text}</div><div className="small faint">{a.by} · {fmtTime(a.at)}</div></li>)}</ul>
        {['owner', 'admin'].includes(me.user.role) && <button className="btn danger" style={{ marginTop: 8 }} onClick={remove}>Delete record</button>}
      </>}
    </Modal>
  );
}

function ImportModal({ onClose, onDone }) {
  const { me } = useSession();
  const [csv, setCsv] = useState('');
  const [result, setResult] = useState(null);
  const { busy, error, run } = useSubmit(async () => { setResult(await api('/leads/import', { method: 'POST', body: { csv } })); onDone(); });
  const columns = ['Name', 'Email', 'Phone', 'Source', 'Stage', ...me.workspace.fields.map((f) => f.label)];
  return (
    <Modal title="Import from CSV" onClose={onClose}>
      <p className="muted small">Add a header row with any of: <b>{columns.join(', ')}</b>. Only <b>Name</b> is required. Up to 2,000 rows.</p>
      <Err>{error}</Err>
      {result ? <>
        <div className="row" style={{ gap: 20, margin: '8px 0 12px' }}><div><div className="tile n" style={{ color: 'var(--brand)' }}>{result.imported}</div><div className="small muted">imported</div></div><div><div className="tile n" style={{ color: result.failed ? 'var(--warn)' : 'var(--muted)' }}>{result.failed}</div><div className="small muted">skipped</div></div></div>
        {result.errors.map((e) => <div className="small muted" key={e.row}>Row {e.row}: {e.message}</div>)}
        <button className="btn" onClick={onClose} style={{ marginTop: 14 }}>Done</button>
      </> : <form onSubmit={run}>
        <Field label="CSV file"><input type="file" accept=".csv,text/csv" required onChange={async (e) => setCsv((await e.target.files[0]?.text()) || '')} /></Field>
        <button className="btn grad" disabled={busy || !csv}>{busy ? 'Importing…' : 'Import leads'}</button>
      </form>}
    </Modal>
  );
}

export default function Leads({ tick, say }) {
  const { me } = useSession();
  const ws = me.workspace, manager = ['owner', 'admin'].includes(me.user.role);
  const noun = ws.leadNoun.toLowerCase(), many = plural(ws.leadNoun);
  const [params, setParams] = useSearchParams();
  const [view, setView] = useState(params.get('view') || localStorage.getItem('ll_view') || 'table');
  const [search, setSearch] = useState(params.get('search') || '');
  const [open, setOpen] = useState(null);
  const [modal, setModal] = useState(null);
  const [over, setOver] = useState('');
  const set = (k, v) => setParams((p) => { const n = new URLSearchParams(p); if (v) n.set(k, v); else n.delete(k); if (k !== 'page') n.delete('page'); return n; }, { replace: true });
  useEffect(() => { const t = setTimeout(() => search !== (params.get('search') || '') && set('search', search), 300); return () => clearTimeout(t); }, [search]);

  const query = new URLSearchParams(params); query.delete('view');
  if (view === 'board') { query.set('limit', '300'); query.delete('page'); }
  const { data, error, reload } = useLoad(`/leads?${query}`, tick);
  const team = useLoad('/team').data || [];
  const show = (v) => { setView(v); localStorage.setItem('ll_view', v); set('view', v === 'table' ? '' : v); };
  const tableFields = ws.fields.filter((f) => f.showInTable);
  const valueKey = ws.valueField || ws.fields.find((f) => f.type === 'currency')?.key;

  const exportCsv = async () => {
    try {
      const url = URL.createObjectURL(await api(`/leads/export?${query}`, { raw: true }));
      Object.assign(document.createElement('a'), { href: url, download: `${many.toLowerCase()}.csv` }).click();
      URL.revokeObjectURL(url);
    } catch (e) { say(e.message); }
  };
  const drop = async (stage, id) => { setOver(''); try { await api(`/leads/${id}`, { method: 'PUT', body: { stage } }); reload(); } catch (e) { say(e.message); } };

  return (
    <>
      <div className="head">
        <div><h1>{many}</h1><p className="muted">{data ? `${data.total.toLocaleString('en-US')} ${data.total === 1 ? noun : 'total'}` : 'Loading…'}</p></div>
        <div className="row">
          {manager && <><button className="btn ghost" onClick={() => setModal('import')}><Upload size={15} />Import</button><button className="btn ghost" onClick={exportCsv}><Download size={15} />Export</button></>}
          <button className="btn grad" onClick={() => setModal('new')}><Plus size={16} />Add {noun}</button>
        </div>
      </div>
      <div className="toolbar">
        <input type="search" aria-label="Search" placeholder="Search name, phone, email or ID…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select aria-label="Stage" value={params.get('stage') || ''} onChange={(e) => set('stage', e.target.value)}><option value="">All stages</option>{ws.stages.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select>
        <select aria-label="Source" value={params.get('source') || ''} onChange={(e) => set('source', e.target.value)}><option value="">All sources</option>{ws.sources.map((s) => <option key={s}>{s}</option>)}</select>
        {me.user.role !== 'closer' && <select aria-label="Assignee" value={params.get('assignedTo') || ''} onChange={(e) => set('assignedTo', e.target.value)}><option value="">Anyone</option><option value="none">Unassigned</option>{team.filter((u) => u.role !== 'generator').map((u) => <option key={u._id} value={u._id}>{u.name}</option>)}</select>}
        <label className="check"><input type="checkbox" checked={params.get('due') === 'true'} onChange={(e) => set('due', e.target.checked ? 'true' : '')} />Due</label>
        <label className="check"><input type="checkbox" checked={params.get('duplicates') === 'true'} onChange={(e) => set('duplicates', e.target.checked ? 'true' : '')} />Duplicates</label>
        <div className="seg"><button className={view === 'table' ? 'on' : ''} onClick={() => show('table')}>Table</button><button className={view === 'board' ? 'on' : ''} onClick={() => show('board')}>Board</button></div>
      </div>
      <Err>{error}</Err>
      {view === 'board' ? <>
        {data && data.total > data.items.length && <p className="small muted">Showing the newest {data.items.length}. Use filters to narrow the board.</p>}
        <div className="board">
          {ws.stages.map((s) => {
            const items = data?.items.filter((l) => l.stage === s.key) || [];
            return (
              <div key={s.key} className={`lane ${over === s.key ? 'over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(s.key); }} onDragLeave={() => setOver('')} onDrop={(e) => drop(s.key, e.dataTransfer.getData('id'))}>
                <div className="lane-head"><span><i className="dot" style={{ background: s.color, display: 'inline-block', marginRight: 7 }} />{s.label}</span><span className="muted">{items.length}</span></div>
                {items.map((l) => (
                  <div className="kard" key={l._id} draggable tabIndex={0} onDragStart={(e) => e.dataTransfer.setData('id', l._id)} onClick={() => setOpen(l._id)} onKeyDown={(e) => e.key === 'Enter' && setOpen(l._id)}>
                    <div className="row between" style={{ gap: 6 }}><span className="nm">{l.name}</span>{valueKey && l.custom?.[valueKey] !== undefined && <span className="amt">{fmtValue({ type: 'currency' }, l.custom[valueKey], ws.currency)}</span>}</div>
                    <div className="small muted">{l.phone || l.email || '—'}</div>
                    <div className="small faint" style={{ marginTop: 4 }}>{l.assignedTo?.name || 'Unassigned'}{l.duplicateOf ? ' · possible dup' : ''}</div>
                  </div>
                ))}
                {!items.length && <div className="small faint" style={{ padding: '10px 2px' }}>Empty</div>}
              </div>
            );
          })}
        </div>
      </> : (
        <div className="card pad0 table-wrap">
          <table>
            <thead><tr><th>ID</th><th>Name</th><th>Contact</th><th>Stage</th>{tableFields.map((f) => <th key={f.key}>{f.label}</th>)}<th>Assigned</th><th>Follow&nbsp;up</th></tr></thead>
            <tbody>
              {data?.items.map((l) => (
                <tr key={l._id} className="click" onClick={() => setOpen(l._id)}>
                  <td className="small faint tnum" style={{ whiteSpace: 'nowrap' }}>{l.code}</td>
                  <td><button className="linkish">{l.name}</button>{l.duplicateOf && <> <span className="pill warn">Dup</span></>}</td>
                  <td>{l.phone}<div className="small muted">{l.email}</div></td>
                  <td><Stage ws={ws} k={l.stage} /></td>
                  {tableFields.map((f) => <td key={f.key} className="tnum">{fmtValue(f, l.custom?.[f.key], ws.currency)}</td>)}
                  <td>{l.assignedTo?.name || <span className="faint">—</span>}</td>
                  <td className="small">{fmtDate(l.followUpAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {data && !data.items.length && <div className="empty">No {many.toLowerCase()} here yet. Add one{manager ? ', or import a CSV file' : ''}.</div>}
        </div>
      )}
      {view === 'table' && data?.pages > 1 && (
        <div className="row" style={{ justifyContent: 'center', marginTop: 16 }}>
          <button className="btn ghost sm" disabled={data.page <= 1} onClick={() => set('page', String(data.page - 1))}>Previous</button>
          <span className="muted small">Page {data.page} of {data.pages}</span>
          <button className="btn ghost sm" disabled={data.page >= data.pages} onClick={() => set('page', String(data.page + 1))}>Next</button>
        </div>
      )}
      {modal === 'new' && <Modal title={`Add ${noun}`} onClose={() => setModal(null)}><LeadForm team={team} onSaved={(l) => { setModal(null); say(l.duplicateOf ? `Added — looks like a duplicate of ${l.duplicateOf.code}` : 'Lead added'); reload(); }} /></Modal>}
      {modal === 'import' && <ImportModal onClose={() => setModal(null)} onDone={reload} />}
      {open && <Detail id={open} team={team} say={say} onClose={() => setOpen(null)} onChanged={reload} />}
    </>
  );
}
