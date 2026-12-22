import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Layers, Check, ArrowRight, ShieldCheck, Users, GitBranch, Zap, PhoneCall, FileDown, Globe, Repeat } from 'lucide-react';
import { api, token, useLoad, useSubmit, useSession, applyBrand, money, moneyShort, Err, Field } from '../lib';

export const Brand = ({ className = 'm-logo' }) => (
  <Link to="/" className={className}><span className="mark"><Layers size={18} color="#04120c" /></span>Resolvd</Link>
);

/* -------------------------------------------------------------- hero canvas */
function HeroCanvas() {
  const ref = useRef(null);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const cv = ref.current, ctx = cv.getContext('2d');
    let raf, w, h, pts;
    const DPR = Math.min(devicePixelRatio || 1, 2);
    const resize = () => {
      w = cv.clientWidth; h = cv.clientHeight;
      cv.width = w * DPR; cv.height = h * DPR; ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      pts = Array.from({ length: Math.min(70, Math.round(w / 18)) }, () => ({ x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - 0.5) * 0.35, vy: (Math.random() - 0.5) * 0.35 }));
    };
    resize();
    const onR = () => resize();
    addEventListener('resize', onR);
    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      for (const p of pts) {
        p.x += p.vx; p.y += p.vy;
        if (p.x < 0 || p.x > w) p.vx *= -1;
        if (p.y < 0 || p.y > h) p.vy *= -1;
      }
      for (let i = 0; i < pts.length; i++) {
        for (let j = i + 1; j < pts.length; j++) {
          const dx = pts[i].x - pts[j].x, dy = pts[i].y - pts[j].y, d = Math.hypot(dx, dy);
          if (d < 130) { ctx.strokeStyle = `rgba(14,159,110,${0.16 * (1 - d / 130)})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(pts[i].x, pts[i].y); ctx.lineTo(pts[j].x, pts[j].y); ctx.stroke(); }
        }
      }
      for (const p of pts) { ctx.fillStyle = 'rgba(110,231,183,0.8)'; ctx.beginPath(); ctx.arc(p.x, p.y, 1.6, 0, 7); ctx.fill(); }
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', onR); };
  }, []);
  return <canvas ref={ref} />;
}

/* -------------------------------------------------------------- scroll fx */
function useScrollFx() {
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const onScroll = () => setStuck(scrollY > 12);
    addEventListener('scroll', onScroll, { passive: true });
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && e.target.classList.add('in')), { threshold: 0.18 });
    document.querySelectorAll('.reveal').forEach((el) => io.observe(el));
    return () => { removeEventListener('scroll', onScroll); io.disconnect(); };
  }, []);
  return stuck;
}

function Count({ to, suffix = '', prefix = '' }) {
  const [v, setV] = useState(0);
  const ref = useRef(null);
  useEffect(() => {
    const io = new IntersectionObserver((es) => {
      if (es[0].isIntersecting) {
        io.disconnect();
        const start = performance.now(), dur = 1300;
        const tick = (t) => { const k = Math.min(1, (t - start) / dur); setV(Math.round((1 - (1 - k) ** 3) * to)); if (k < 1) requestAnimationFrame(tick); };
        requestAnimationFrame(tick);
      }
    }, { threshold: 0.5 });
    if (ref.current) io.observe(ref.current);
    return () => io.disconnect();
  }, [to]);
  return <span ref={ref}>{prefix}{v.toLocaleString('en-US')}{suffix}</span>;
}

/* -------------------------------------------------------------- loader */
function Loader() {
  const [done, setDone] = useState(false);
  useEffect(() => { const t = setTimeout(() => setDone(true), matchMedia('(prefers-reduced-motion: reduce)').matches ? 150 : 1350); return () => clearTimeout(t); }, []);
  return (
    <div className={`loader ${done ? 'done' : ''}`} aria-hidden={done}>
      <div className="lmark">
        <svg className="ring" viewBox="0 0 60 60">
          <circle cx="30" cy="30" r="26" fill="none" stroke="rgba(255,255,255,.1)" strokeWidth="4" />
          <circle cx="30" cy="30" r="26" fill="none" stroke="#0e9f6e" strokeWidth="4" strokeLinecap="round" strokeDasharray="60 180" transform="rotate(-90 30 30)">
            <animateTransform attributeName="transform" type="rotate" from="-90 30 30" to="270 30 30" dur="1s" repeatCount="indefinite" />
          </circle>
        </svg>
        <div className="bar"><i /></div>
        <div className="lt">Resolvd</div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------- landing */
const STEPS = [
  { q: 'The leak', h: 'How many qualified debtors slipped away last month?', a: 'Every inbound call, aged lead and web enquiry lands in one pipeline — deduplicated on the spot, scored, and never lost in a spreadsheet again.',
    vis: <> <div className="mini-bar"><span>Captured</span><div className="t"><div className="f" style={{ width: '94%' }} /></div><span className="v">1,240</span></div><div className="mini-bar"><span>Qualified</span><div className="t"><div className="f" style={{ width: '61%' }} /></div><span className="v">758</span></div><div className="mini-bar"><span>Enrolled</span><div className="t"><div className="f" style={{ width: '34%' }} /></div><span className="v">421</span></div></> },
  { q: 'The hand-off', h: 'Who is actually closing — and who is coasting?', a: 'Openers qualify, senior consultants close. Live leaderboards rank every agent by enrolled volume, so coaching is based on numbers, not hunches.',
    vis: <div className="kpi-row"><div className="kpi"><div className="n">$2.4M</div><div className="l">Enrolled this month</div></div><div className="kpi"><div className="n">38%</div><div className="l">Close rate</div></div></div> },
  { q: 'The momentum', h: 'Is your floor trending up or quietly stalling?', a: 'A live 30-day curve of new leads and enrollments, updating the moment an agent saves — no refresh, no end-of-day export.',
    vis: <div className="spark-cols">{[30, 42, 38, 55, 48, 63, 60, 72, 68, 81, 88, 95].map((v, i) => <i key={i} style={{ height: `${v}%` }} />)}</div> },
  { q: 'The audit', h: 'Could you prove every call was compliant?', a: 'Full activity trail on every lead, DNC handling, and exportable records — so QA, clients and regulators always get a straight answer.',
    vis: <> <div className="mini-bar"><span>Call logged</span><div className="t"><div className="f" style={{ width: '100%' }} /></div><span className="v">✓</span></div><div className="mini-bar"><span>Disposition</span><div className="t"><div className="f" style={{ width: '100%' }} /></div><span className="v">✓</span></div><div className="mini-bar"><span>DNC honored</span><div className="t"><div className="f" style={{ width: '100%' }} /></div><span className="v">✓</span></div></> },
];
const FEATURES = [
  [<PhoneCall size={20} />, 'Built for the phone floor', 'Openers and closers, auto-rotation of fresh leads, callbacks and follow-up queues made for high-volume calling.'],
  [<GitBranch size={20} />, 'Your pipeline, your words', 'Rename stages, add fields, pick dispositions. Debt settlement, credit repair, tax relief or student loans — out of the box.'],
  [<Zap size={20} />, 'Live everything', 'Dashboards, leaderboards and counts update in real time over websockets as the floor works.'],
  [<Users size={20} />, 'Seat-based packages', 'One Super Admin, admins and agents with clean role boundaries. Agents only ever see their own book.'],
  [<ShieldCheck size={20} />, 'Compliance-ready', 'Full activity history, duplicate detection, DNC stages and role-scoped access on every record.'],
  [<Globe size={20} />, 'Capture from anywhere', 'Drop a branded web form on your landing pages and lead-vendor pages; submissions arrive instantly.'],
];
const FAQS = [
  ['Is this only for debt settlement?', 'No — debt settlement is the default, and credit repair, tax relief, student loan and general-sales presets are built in. You can rename stages and fields to match any program.'],
  ['How are seats counted?', 'Each package includes one Super Admin plus a set number of admins and agents. Agents (openers and closers) and admins are counted separately, so you always know what you are paying for.'],
  ['Can we import our existing leads?', 'Yes. Import from CSV in a couple of clicks, with duplicate detection on phone and email as rows come in.'],
  ['Is our data isolated from other companies?', 'Completely. Every workspace is separated at the database query level — one company can never see another’s leads, team or stats.'],
  ['How does billing work?', 'Subscriptions are handled through Razorpay in US dollars. Start on a 14-day free trial, no card required, and upgrade when you are ready.'],
];

export function Landing() {
  const stuck = useScrollFx();
  const plans = useLoad('/plans').data;
  const [open, setOpen] = useState(0);
  return (
    <div className="m">
      <Loader />
      <nav className={`m-nav ${stuck ? 'stuck' : ''}`}>
        <div className="wrap">
          <Brand />
          <div className="row">
            <a href="#pricing" className="small muted" style={{ marginRight: 8 }}>Pricing</a>
            <Link to="/login" className="btn line sm">Sign in</Link>
            <Link to="/signup" className="btn grad sm">Start free</Link>
          </div>
        </div>
      </nav>

      <header className="hero">
        <div className="glow" />
        <HeroCanvas />
        <div className="wrap inner">
          <div className="eyebrow"><span className="dot" /> The lead engine for debt-settlement floors</div>
          <h1>Your leads are leaking. <span className="grad">Resolvd</span> stops it.</h1>
          <p className="sub">The CRM built for debt settlement, credit repair and tax-relief BPOs — qualify faster, close more, and prove every call. Set up your floor in minutes.</p>
          <div className="cta">
            <Link to="/signup" className="btn grad big">Start 14-day free trial <ArrowRight size={18} /></Link>
            <a href="#how" className="btn line big">See how it works</a>
          </div>
          <div className="metrics">
            <div><div className="mv"><Count to={38} suffix="%" /></div><div className="ml">higher close rate</div></div>
            <div><div className="mv"><Count prefix="$" to={2} suffix="M+" /></div><div className="ml">enrolled / floor / mo</div></div>
            <div><div className="mv"><Count to={11} suffix="s" /></div><div className="ml">to add an agent</div></div>
          </div>
        </div>
      </header>

      <section className="coach wrap">
        <div className="reveal"><div className="kicker">From chaos to resolved</div><h2 className="big">You don’t have a lead problem. You have a <span className="grad">visibility</span> problem.</h2><p className="lead">Walk through the four questions every BPO owner asks — and how Resolvd answers each one.</p></div>
        {STEPS.map((s, i) => (
          <div className="step reveal" key={i}>
            <div>
              <div className="qn"><span className="num">0{i + 1}</span> {s.q}</div>
              <h3>{s.h}</h3>
              <p className="ans">{s.a}</p>
            </div>
            <div className="vis">{s.vis}</div>
          </div>
        ))}
      </section>

      <section className="wrap">
        <div className="reveal"><div className="kicker">Everything on one floor</div><h2 className="big">Engineered for high-volume calling teams.</h2></div>
        <div className="feat">
          {FEATURES.map(([ic, h, p], i) => (
            <div className="f reveal" key={h} style={{ transitionDelay: `${(i % 3) * 80}ms` }}>
              <div className="ic">{ic}</div><h4>{h}</h4><p>{p}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="wrap" id="how">
        <div className="reveal"><div className="kicker">Live in an afternoon</div><h2 className="big">Three steps to a working floor.</h2></div>
        <div className="how">
          {[['Pick your program', 'Choose debt settlement or another preset. Your pipeline, fields and dispositions are ready instantly.'],
            ['Add your team', 'Invite admins and agents into clean roles. Openers capture, closers enroll — each sees only their own book.'],
            ['Work the pipeline', 'Import or capture leads, watch the dashboard move in real time, and coach from the leaderboard.']].map(([h, p], i) => (
            <div className="st reveal" key={h} style={{ transitionDelay: `${i * 90}ms` }}><div className="num">{i + 1}</div><h4>{h}</h4><p>{p}</p></div>
          ))}
        </div>
      </section>

      <section className="wrap" id="pricing">
        <div className="reveal"><div className="kicker">Simple, in dollars</div><h2 className="big">Pricing that scales with your floor.</h2><p className="lead">Every plan includes one Super Admin. Start free for 14 days — no card required.</p></div>
        {plans && (
          <div className="price-grid">
            {['starter', 'growth', 'scale'].map((k) => {
              const p = plans[k];
              return (
                <div className={`plan reveal ${k === 'growth' ? 'feature' : ''}`} key={k}>
                  {k === 'growth' && <div className="tag">Most popular</div>}
                  <h3>{p.name}</h3>
                  <div className="amt">${p.price}<small> /mo</small></div>
                  <div className="seatline">1 Super Admin · {p.admins} admins · {p.agents} agents</div>
                  <ul>
                    <li><Check size={17} /> {p.leads.toLocaleString('en-US')} leads included</li>
                    <li><Check size={17} /> Custom pipeline, fields & branding</li>
                    <li><Check size={17} /> Live dashboards & leaderboards</li>
                    <li><Check size={17} /> CSV import & export</li>
                    <li><Check size={17} /> Branded web capture form</li>
                    <li><Check size={17} /> Full activity audit trail</li>
                  </ul>
                  <Link to="/signup" className={`btn ${k === 'growth' ? 'grad' : 'line'} big`} style={{ width: '100%' }}>Start free trial</Link>
                </div>
              );
            })}
          </div>
        )}
        <p className="muted small" style={{ textAlign: 'center', marginTop: 20 }}>Need more than Scale, or on-prem? <a href="mailto:studiolast504@gmail.com" style={{ color: 'var(--brand-2)' }}>Talk to us</a>.</p>
      </section>

      <section className="wrap faq">
        <div className="reveal"><div className="kicker">Questions</div><h2 className="big">Everything you’re wondering.</h2></div>
        <div className="reveal">
          {FAQS.map(([q, a], i) => (
            <div className={`q ${open === i ? 'open' : ''}`} key={q} onClick={() => setOpen(open === i ? -1 : i)}>
              <h4>{q}<span className="pm">+</span></h4>
              {open === i && <p>{a}</p>}
            </div>
          ))}
        </div>
      </section>

      <section className="wrap">
        <div className="cta-band reveal">
          <div className="kicker" style={{ textAlign: 'center' }}>Ready when you are</div>
          <h2>Stop guessing. Start closing.</h2>
          <p className="muted" style={{ maxWidth: 520, margin: '12px auto 26px' }}>Spin up your floor in minutes and see your pipeline come alive.</p>
          <Link to="/signup" className="btn grad big">Start your free trial <ArrowRight size={18} /></Link>
        </div>
      </section>

      <footer>
        <div className="wrap">
          <div><Brand /><p className="muted small" style={{ margintop: 10, maxWidth: 280 }}>The lead engine for debt-settlement and financial-services BPOs.</p></div>
          <div className="row" style={{ gap: 28, alignItems: 'flex-start' }}>
            <div><div className="small" style={{ color: '#fff', fontWeight: 700, marginBottom: 8 }}>Product</div><a href="#pricing" className="muted small" style={{ display: 'block' }}>Pricing</a><a href="#how" className="muted small" style={{ display: 'block' }}>How it works</a><Link to="/login" className="muted small" style={{ display: 'block' }}>Sign in</Link></div>
            <div><div className="small" style={{ color: '#fff', fontWeight: 700, marginBottom: 8 }}>Contact</div><a href="mailto:studiolast504@gmail.com" className="muted small" style={{ display: 'block' }}>studiolast504@gmail.com</a></div>
          </div>
        </div>
        <div className="wrap" style={{ marginTop: 24 }}><span className="small faint">© {new Date().getFullYear()} Resolvd. All rights reserved.</span></div>
      </footer>
    </div>
  );
}

/* -------------------------------------------------------------- auth */
export function Auth({ mode }) {
  const signup = mode === 'signup';
  const nav = useNavigate();
  const { refresh } = useSession();
  const [form, setForm] = useState({ company: '', name: '', email: '', password: '' });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const { busy, error, run } = useSubmit(async () => {
    const r = await api(`/auth/${mode}`, { method: 'POST', body: form });
    token.set(r.token);
    await refresh();
    nav('/app');
  });
  return (
    <div className="auth">
      <div className="pane">
        <form className="formcard" onSubmit={run}>
          <Brand className="logo" />
          <h1 style={{ marginTop: 18 }}>{signup ? 'Create your workspace' : 'Welcome back'}</h1>
          <p className="muted">{signup ? 'Your 14-day free trial starts now. No card required.' : 'Sign in to your Resolvd workspace.'}</p>
          <Err>{error}</Err>
          {signup && <>
            <Field label="Company name"><input required value={form.company} onChange={set('company')} autoComplete="organization" placeholder="Apex Recovery LLC" /></Field>
            <Field label="Your name"><input required value={form.name} onChange={set('name')} autoComplete="name" /></Field>
          </>}
          <Field label="Work email"><input required type="email" value={form.email} onChange={set('email')} autoComplete="email" /></Field>
          <Field label="Password"><input required type="password" minLength={signup ? 8 : 1} value={form.password} onChange={set('password')} autoComplete={signup ? 'new-password' : 'current-password'} /></Field>
          {signup && <p className="small muted" style={{ marginTop: -4 }}>8+ characters, with a letter and a number.</p>}
          <button className="btn grad big" style={{ width: '100%' }} disabled={busy}>{busy ? 'Please wait…' : signup ? 'Create workspace' : 'Sign in'}</button>
          <p className="small muted" style={{ marginTop: 16, marginBottom: 0 }}>
            {signup ? <>Already have an account? <Link to="/login">Sign in</Link></> : <>New to Resolvd? <Link to="/signup">Start free</Link>. Forgot your password? Ask your Super Admin to reset it.</>}
          </p>
        </form>
      </div>
      <div className="aside">
        <div className="glow" /><div className="glow b" />
        <div className="inner">
          <Brand className="m-logo" />
          <h2 style={{ marginTop: 36 }}>The floor runs on <span className="grad">Resolvd</span>.</h2>
          <p>Qualify faster, close more, and prove every call — with a CRM built for high-volume debt-settlement teams.</p>
          <div className="quote">
            <p style={{ color: 'var(--m-ink)', fontSize: 16 }}>“We finally see which openers feed the best deals. Coaching got a lot easier.”</p>
            <p className="small" style={{ margin: 0 }}>— Operations Director, debt-settlement BPO</p>
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------- public capture form */
export function PublicForm() {
  const { key } = useParams();
  const { data, error: loadError } = useLoad(`/public/forms/${key}`);
  const [form, setForm] = useState({ name: '', phone: '', email: '', website: '', custom: {} });
  const [done, setDone] = useState(false);
  if (data) applyBrand(data.brand.color);
  const { busy, error, run } = useSubmit(async () => { await api(`/public/forms/${key}`, { method: 'POST', body: form }); setDone(true); });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const setC = (k) => (e) => setForm({ ...form, custom: { ...form.custom, [k]: e.target.value } });
  if (loadError) return <div className="formpage"><div className="card" style={{ maxWidth: 420 }}><h2>Form unavailable</h2><p className="muted">{loadError}</p></div></div>;
  if (!data) return <div className="formpage"><div className="muted">Loading…</div></div>;
  return (
    <div className="formpage">
      <form className="card" style={{ width: 'min(460px, 100%)' }} onSubmit={run}>
        <div className="logo" style={{ padding: 0, marginBottom: 12 }}>{data.brand.logo ? <img src={data.brand.logo} alt="" /> : <span className="mark"><Layers size={18} /></span>}<span className="nm">{data.name}</span></div>
        {done ? <><h2>Thank you</h2><p className="muted">We have your details and will be in touch shortly.</p></> : <>
          <h2 style={{ marginBottom: 2 }}>Request a free consultation</h2>
          <p className="muted small">Tell us a little and our team will reach out.</p>
          <Err>{error}</Err>
          <Field label="Full name"><input required value={form.name} onChange={set('name')} /></Field>
          <Field label="Phone"><input type="tel" value={form.phone} onChange={set('phone')} /></Field>
          <Field label="Email"><input type="email" value={form.email} onChange={set('email')} /></Field>
          {data.fields.map((f) => <Field label={f.label} key={f.key}><FieldInput field={f} value={form.custom[f.key] || ''} onChange={setC(f.key)} /></Field>)}
          <input name="website" value={form.website} onChange={set('website')} tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: 'absolute', left: -9999 }} />
          <button className="btn grad big" style={{ width: '100%' }} disabled={busy}>{busy ? 'Sending…' : 'Send my request'}</button>
          <p className="small faint" style={{ textAlign: 'center', marginTop: 12, marginBottom: 0 }}>Powered by Resolvd</p>
        </>}
      </form>
    </div>
  );
}

export function FieldInput({ field, ...p }) {
  if (field.type === 'select') return <select required={field.required} {...p}><option value="">Choose…</option>{field.options.map((o) => <option key={o}>{o}</option>)}</select>;
  if (field.type === 'textarea') return <textarea required={field.required} {...p} />;
  const type = field.type === 'date' ? 'date' : field.type === 'number' || field.type === 'currency' ? 'number' : 'text';
  return <input type={type} step="any" required={field.required} {...p} />;
}

/* -------------------------------------------------------------- light plan cards (billing) */
export function PlanCards({ plans, action }) {
  return (
    <div className="grid g3">
      {['starter', 'growth', 'scale'].map((k) => {
        const p = plans[k];
        return (
          <div key={k} className="card" style={k === 'growth' ? { borderColor: 'var(--brand)', boxShadow: '0 0 0 1px var(--brand)' } : {}}>
            <div className="row between"><h3>{p.name}</h3>{k === 'growth' && <span className="pill ok">Popular</span>}</div>
            <div style={{ margin: '6px 0' }}><span style={{ fontSize: 32, fontWeight: 800, letterSpacing: '-.03em' }}>${p.price}</span> <span className="muted">/mo</span></div>
            <div className="small muted" style={{ marginBottom: 12 }}>1 Super Admin · {p.admins} admins · {p.agents} agents</div>
            <div className="stack" style={{ gap: 7, marginBottom: 16 }}>
              {[`${p.leads.toLocaleString('en-US')} leads`, 'Custom pipeline & fields', 'Live dashboards', 'CSV import & export', 'Web capture form'].map((t) => (
                <div key={t} className="row small" style={{ gap: 8 }}><Check size={15} color="var(--brand)" />{t}</div>
              ))}
            </div>
            {action(k, p)}
          </div>
        );
      })}
    </div>
  );
}
