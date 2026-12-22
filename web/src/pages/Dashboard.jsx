import { Link } from 'react-router-dom';
import { Users, UserPlus, CalendarClock, DollarSign, CheckCircle2, Copy, Target, Award } from 'lucide-react';
import { useLoad, useSession, plural, fmtDate, moneyShort, Err } from '../lib';
import { AreaChart, HBars, Donut, StatTile } from '../components/charts';

export default function Dashboard({ tick }) {
  const { me } = useSession();
  const ws = me.workspace, role = me.user.role;
  const manager = role === 'owner' || role === 'admin';
  const many = plural(ws.leadNoun), lower = many.toLowerCase();
  const { data: s, error } = useLoad('/stats', tick);
  if (error) return <Err>{error}</Err>;
  if (!s) return <div className="empty">Loading dashboard…</div>;
  const spark = s.daily.map((d) => d.n);
  const money = (v) => moneyShort(v, s.currency);
  const funnel = s.stages.filter((x) => x.n > 0 || x.type === 'open').map((x) => ({ label: x.label, n: x.n, color: x.color }));

  const tiles = manager
    ? [
        { label: `Total ${lower}`, value: s.total, sub: `${s.newToday} added today`, icon: <Users size={15} />, spark },
        { label: 'New today', value: s.newToday, sub: `${s.open} open in pipeline`, icon: <UserPlus size={15} /> },
        { label: 'Follow-ups due', value: s.due, sub: 'today or overdue', icon: <CalendarClock size={15} /> },
        { label: s.valueLabel + ' won', value: money(s.settledVolume), sub: s.conversion === null ? 'no closed deals yet' : `${s.conversion}% close rate`, icon: <DollarSign size={15} /> },
      ]
    : role === 'generator'
    ? [
        { label: `My ${lower}`, value: s.total, sub: `${s.newToday} added today`, icon: <Users size={15} />, spark },
        { label: 'New today', value: s.newToday, icon: <UserPlus size={15} /> },
        { label: 'Qualified & won', value: s.won, sub: s.conversion === null ? '' : `${s.conversion}% close rate`, icon: <CheckCircle2 size={15} /> },
        { label: 'Possible duplicates', value: s.duplicates, icon: <Copy size={15} /> },
      ]
    : [
        { label: `Assigned ${lower}`, value: s.total, sub: `${s.open} still open`, icon: <Users size={15} />, spark },
        { label: 'Follow-ups due', value: s.due, sub: 'today or overdue', icon: <CalendarClock size={15} /> },
        { label: 'Deals won', value: s.won, sub: s.conversion === null ? '' : `${s.conversion}% close rate`, icon: <Target size={15} /> },
        { label: s.valueLabel + ' won', value: money(s.settledVolume), icon: <DollarSign size={15} /> },
      ];

  return (
    <>
      <div className="head">
        <div>
          <h1>Welcome back, {me.user.name.split(' ')[0]}</h1>
          <p className="muted">{manager ? `A live view of ${ws.name}'s pipeline.` : `Your ${lower}, updated live.`}</p>
        </div>
        <Link to="/app/leads" className="btn">Open {lower}</Link>
      </div>
      <div className="stack">
        <div className="tiles">{tiles.map((t) => <StatTile key={t.label} {...t} />)}</div>

        <div className="grid g3">
          <div className="chart-card span2">
            <div className="chart-head"><h2>New {lower}</h2><span className="muted small">last 30 days</span></div>
            <AreaChart data={s.daily.map((d) => ({ label: d.day, value: d.n }))} format={(v) => `${v} ${v === 1 ? ws.leadNoun.toLowerCase() : lower}`} formatLabel={fmtDate} />
          </div>
          <div className="chart-card">
            <div className="chart-head"><h2>Outcomes</h2></div>
            <Donut data={s.outcomes} centerLabel={many} />
          </div>
        </div>

        <div className="grid g2">
          <div className="chart-card">
            <div className="chart-head"><h2>Pipeline</h2><Link to="/app/leads?view=board" className="small">Open board →</Link></div>
            <HBars rows={funnel} />
          </div>
          <div className="chart-card">
            <div className="chart-head"><h2>Where {lower} come from</h2></div>
            <HBars rows={s.sources} />
          </div>
        </div>

        {manager && s.team.length > 0 && (
          <div className="chart-card pad0">
            <div style={{ padding: '18px 20px 6px' }} className="chart-head"><h2><Award size={16} style={{ verticalAlign: '-3px' }} /> Agent leaderboard</h2><span className="muted small">by deals won</span></div>
            <div className="table-wrap">
              <table>
                <thead><tr><th style={{ width: 40 }}></th><th>Agent</th><th>Assigned</th><th>Won</th><th>{s.valueLabel}</th></tr></thead>
                <tbody>
                  {s.team.map((m, i) => (
                    <tr key={m.name + i}>
                      <td><span className={`rank ${i === 0 ? 'g' : ''}`}>{i + 1}</span></td>
                      <td><b>{m.name}</b></td><td className="tnum">{m.total}</td>
                      <td className="tnum">{m.won}</td><td className="tnum" style={{ fontWeight: 700, color: 'var(--brand-ink)' }}>{m.value ? money(m.value) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
