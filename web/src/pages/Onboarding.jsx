import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Layers, Check } from 'lucide-react';
import { api, useLoad, useSession, useSubmit, applyBrand, Err, Field } from '../lib';

export default function Onboarding() {
  const { me, setMe } = useSession();
  const nav = useNavigate();
  const templates = useLoad('/templates').data;
  const [step, setStep] = useState(1);
  const [form, setForm] = useState({ template: 'debt', color: me.workspace.brand.color, leadPrefix: me.workspace.leadPrefix, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
  const tpl = templates?.find((t) => t.key === form.template);
  const { busy, error, run } = useSubmit(async () => { setMe(await api('/onboarding', { method: 'POST', body: form })); nav('/app'); });
  const set = (k) => (e) => { setForm({ ...form, [k]: e.target.value }); if (k === 'color') applyBrand(e.target.value); };
  return (
    <div className="auth"><div className="pane" style={{ gridColumn: '1 / -1' }}>
      <div className="formcard wide">
        <div className="logo" style={{ padding: 0, marginBottom: 20 }}><span className="mark"><Layers size={18} /></span>Resolvd</div>
        <div className="steps"><div className={`s ${step >= 1 ? 'on' : ''}`} /><div className={`s ${step >= 2 ? 'on' : ''}`} /></div>
        <Err>{error}</Err>
        {step === 1 ? <>
          <h1>What does {me.workspace.name} run?</h1>
          <p className="muted">We’ll build your pipeline, fields, dispositions and role names for it. You can change all of it later in Settings.</p>
          <div className="grid g3" style={{ marginTop: 18 }}>
            {templates?.map((t) => (
              <button type="button" key={t.key} className={`choice ${form.template === t.key ? 'on' : ''}`} aria-pressed={form.template === t.key} onClick={() => setForm({ ...form, template: t.key })}>
                <div className="row between" style={{ marginBottom: 4 }}><h3>{t.name}</h3>{form.template === t.key && <Check size={16} color="var(--brand)" />}</div>
                <span className="muted small">{t.description}</span>
              </button>
            ))}
          </div>
          {tpl && <div className="card" style={{ marginTop: 18, background: 'var(--raise)' }}>
            <div className="small faint" style={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.05em', marginBottom: 8 }}>Your pipeline</div>
            <div className="row" style={{ gap: 7 }}>{tpl.stages.map((s) => <span className="pill" key={s.key}><i className="dot" style={{ background: s.color }} />{s.label}</span>)}</div>
            <p className="small muted" style={{ margin: '12px 0 0' }}>Fields: {tpl.fields.map((f) => f.label).join(', ')}. Roles: {tpl.roles.generator} &amp; {tpl.roles.closer}. Currency: {tpl.currency}.</p>
          </div>}
          <div className="row" style={{ justifyContent: 'flex-end', marginTop: 20 }}><button className="btn" disabled={!tpl} onClick={() => setStep(2)}>Continue</button></div>
        </> : <form onSubmit={run}>
          <h1>Make it yours</h1>
          <p className="muted">Your brand colour and ID prefix show across the app. Add a logo any time in Settings.</p>
          <div className="grid g3" style={{ marginTop: 16 }}>
            <Field label="Brand colour"><br /><input type="color" value={form.color} onChange={set('color')} /></Field>
            <Field label="Lead ID prefix"><input value={form.leadPrefix} maxLength={5} onChange={set('leadPrefix')} /></Field>
            <Field label="Time zone"><input value={form.timezone} onChange={set('timezone')} /></Field>
          </div>
          <div className="row between" style={{ marginTop: 10 }}><button type="button" className="btn ghost" onClick={() => setStep(1)}>Back</button><button className="btn grad" disabled={busy}>{busy ? 'Setting up…' : 'Enter my workspace'}</button></div>
        </form>}
      </div>
    </div></div>
  );
}
