// Midnight today in an IANA time zone, returned as a UTC Date.
function offsetMs(zone, date) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(date).map((x) => [x.type, x.value]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(date.getTime() / 1000) * 1000;
}
const dayKey = (zone, date) => new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
function startOfDay(zone, now = new Date()) {
  const utcMidnight = Date.parse(`${dayKey(zone, now)}T00:00:00Z`);
  const first = utcMidnight - offsetMs(zone, new Date(utcMidnight));
  return new Date(utcMidnight - offsetMs(zone, new Date(first)));
}
module.exports = { startOfDay, dayKey };
