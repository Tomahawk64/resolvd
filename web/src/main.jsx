import { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import { Layers, LayoutDashboard, LogOut, Menu, Settings as Cog, Users, UserCog, CreditCard, Building2 } from 'lucide-react';
import './styles.css';
import { Session, api, token, applyBrand, plural, roleName, useSession } from './lib';
import { Landing, Auth, PublicForm } from './pages/Public';
import Onboarding from './pages/Onboarding';
import Dashboard from './pages/Dashboard';
import Leads from './pages/Leads';
import { Team, Settings, Billing, Platform } from './pages/Admin';

function Shell() {
  const { me, logout } = useSession();
  const [open, setOpen] = useState(false);
  const [tick, setTick] = useState(0);
  const [toast, setToast] = useState('');
  const timer = useRef();
  const loc = useLocation();
  const say = useCallback((m) => { clearTimeout(timer.current); setToast(m); timer.current = setTimeout(() => setToast(''), 3500); }, []);
  useEffect(() => setOpen(false), [loc.pathname]);
  const ws = me.workspace, role = me.user.role, platform = role === 'platform';
  useEffect(() => {
    if (platform) return undefined;
    const socket = io({ auth: (cb) => cb({ token: token.get() }) });
    let t;
    socket.on('changed', () => { clearTimeout(t); t = setTimeout(() => setTick((x) => x + 1), 400); });
    return () => { clearTimeout(t); socket.disconnect(); };
  }, [platform]);

  if (!platform && !ws.onboarded && role === 'owner') return <Navigate to="/setup" replace />;
  const manager = role === 'owner' || role === 'admin';
  const nav = platform ? [['/app', 'Customers', Building2]] : [
    ['/app', 'Dashboard', LayoutDashboard],
    ['/app/leads', plural(ws.leadNoun), Users],
    ...(manager ? [['/app/team', 'Team', UserCog]] : []),
    ['/app/settings', 'Settings', Cog],
    ...(manager ? [['/app/billing', 'Plan & billing', CreditCard]] : []),
  ];
  const brand = (
    <div className="logo">
      {ws?.brand?.logo ? <img src={ws.brand.logo} alt="" /> : <span className="mark"><Layers size={18} color="#fff" /></span>}
      <span className="nm">{ws?.name || 'Resolvd'}</span>
    </div>
  );
  return (
    <div className="shell">
      <div className="mobile-bar">{brand}<button className="icon-btn" aria-label="Menu" onClick={() => setOpen(!open)}><Menu size={20} /></button></div>
      <aside className={`side ${open ? 'open' : ''}`}>
        {brand}
        <div className="navgroup">{platform ? 'Platform' : 'Workspace'}</div>
        {nav.map(([to, label, Icon]) => <NavLink key={to} to={to} end={to === '/app'} className="nav" onClick={() => setOpen(false)}><Icon size={17} />{label}</NavLink>)}
        <div className="who">
          <div className="row nowrap" style={{ gap: 10, minWidth: 0 }}>
            <span className="avatar">{me.user.name.charAt(0).toUpperCase()}</span>
            <div style={{ minWidth: 0 }}><b style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{me.user.name}</b><div className="small muted">{roleName(role, ws)}</div></div>
          </div>
          <button className="icon-btn" aria-label="Sign out" title="Sign out" onClick={logout}><LogOut size={17} /></button>
        </div>
      </aside>
      <main className="main wide">
        {me.plan && !me.plan.active && <div className="banner">{me.plan.reason} {manager && <Link to="/app/billing">See plans →</Link>}</div>}
        {platform ? <Platform say={say} /> : (
          <Routes>
            <Route index element={<Dashboard tick={tick} />} />
            <Route path="leads" element={<Leads tick={tick} say={say} />} />
            <Route path="settings" element={<Settings say={say} />} />
            {manager && <Route path="team" element={<Team say={say} />} />}
            {manager && <Route path="billing" element={<Billing say={say} />} />}
            <Route path="*" element={<Navigate to="/app" replace />} />
          </Routes>
        )}
      </main>
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

function App() {
  const [me, setMe] = useState(null);
  const [ready, setReady] = useState(!token.get());
  const [failed, setFailed] = useState('');
  const nav = useNavigate();
  const loc = useLocation();
  const refresh = useCallback(async () => setMe(await api('/me')), []);
  useEffect(() => { if (token.get()) refresh().then(() => setReady(true), (e) => { setFailed(e.message); setReady(true); }); }, [refresh]);
  const inApp = loc.pathname.startsWith('/app') || loc.pathname === '/setup';
  useEffect(() => { if (!loc.pathname.startsWith('/f/')) applyBrand(inApp ? me?.workspace?.brand?.color : null); }, [inApp, me, loc.pathname]);
  const logout = () => { token.set(null); setMe(null); nav('/login'); };
  if (!ready) return <div className="empty" style={{ paddingTop: '20vh' }}>Loading…</div>;
  const guard = (el) => (me ? el : failed && token.get() ? <div className="empty">{failed}. <a href={loc.pathname}>Try again</a></div> : <Navigate to="/login" replace />);
  return (
    <Session.Provider value={{ me, setMe, refresh, logout }}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={me ? <Navigate to="/app" replace /> : <Auth mode="login" />} />
        <Route path="/signup" element={me ? <Navigate to="/app" replace /> : <Auth mode="signup" />} />
        <Route path="/f/:key" element={<PublicForm />} />
        <Route path="/setup" element={guard(me?.workspace && !me.workspace.onboarded ? <Onboarding /> : <Navigate to="/app" replace />)} />
        <Route path="/app/*" element={guard(<Shell />)} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Session.Provider>
  );
}
createRoot(document.getElementById('root')).render(<BrowserRouter><App /></BrowserRouter>);
