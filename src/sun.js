// Where the sun is. Low-precision NOAA formulas, good to about a tenth of a degree.
const R = Math.PI / 180;

/** ms = UTC time, returns { el, az } in radians; az is clockwise from north. */
export function sunAt(ms, lat, lon) {
  const n = ms / 86400000 + 2440587.5 - 2451545;
  const g = (357.529 + 0.98560028 * n) * R;
  const q = 280.459 + 0.98564736 * n;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * R;
  const e = (23.439 - 0.00000036 * n) * R;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const h = ((18.697374558 + 24.06570982441908 * n) * 15 + lon) * R - ra;
  const p = lat * R;
  const el = Math.asin(Math.sin(p) * Math.sin(dec) + Math.cos(p) * Math.cos(dec) * Math.cos(h));
  const az = Math.atan2(-Math.sin(h) * Math.cos(dec), Math.cos(p) * Math.sin(dec) - Math.sin(p) * Math.cos(dec) * Math.cos(h));
  return { el, az: (az + 2 * Math.PI) % (2 * Math.PI) };
}

const fmts = {};
/** Minutes that a time zone is ahead of UTC at that moment. */
export function offsetAt(ms, tz) {
  const f = fmts[tz] ||= new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric',
  });
  const p = {};
  for (const { type, value } of f.formatToParts(ms)) p[type] = +value;
  return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - ms) / 60000);
}

/** UTC time of a local date ("2026-12-23") plus minutes after local midnight. */
export function localToUtc(date, minutes, tz) {
  const [y, m, d] = date.split('-').map(Number);
  const wall = Date.UTC(y, m - 1, d) + minutes * 60000;
  const guess = wall - offsetAt(wall, tz) * 60000;
  return wall - offsetAt(guess, tz) * 60000;
}

/** Highest sun, and the minutes around it when the sun is up. */
export function dayOf(date, city) {
  const t0 = localToUtc(date, 0, city.tz);
  let noon = 0, max = -9;
  for (let m = 0; m < 1440; m += 2) {
    const { el } = sunAt(t0 + m * 60000, city.lat, city.lon);
    if (el > max) { max = el; noon = m; }
  }
  const at = (m) => sunAt(t0 + m * 60000, city.lat, city.lon);
  let rise = noon, set = noon;
  while (rise > noon - 720 && at(rise).el > 0) rise--;
  while (set < noon + 720 && at(set).el > 0) set++;
  return { t0, noon, max, rise, set, at };
}

/** The minute before or after noon when the sun stands at height el. */
export function minuteAt(day, el, evening) {
  let lo = day.noon, hi = evening ? day.set : day.rise;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (day.at(mid).el > el) lo = mid; else hi = mid;
  }
  return Math.round((lo + hi) / 2);
}
