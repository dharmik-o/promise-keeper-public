// SPEC 6.9 strict date formats for Rovo input: yyyy-MM-dd, d MMM yyyy, d MMM (next occurrence), plus MMM d[, yyyy]. Pure.
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const pad = (n: number) => String(n).padStart(2, '0');

function valid(y: number, m: number, d: number): string | null {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? `${y}-${pad(m)}-${pad(d)}` : null;
}

/** Returns YYYY-MM-DD, or null when the text is not one of the accepted formats. */
export function parsePromiseDate(text: string, today: string): string | null {
  const t = String(text ?? '').trim().toLowerCase().replace(/(\d)(st|nd|rd|th)\b/g, '$1').replace(/,/g, ' ').replace(/\s+/g, ' ');
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return valid(+m[1], +m[2], +m[3]);
  const mon = (w: string) => { const i = MONTHS.indexOf(w.slice(0, 3)); return i < 0 || (w.length > 3 && !w.startsWith(['january','february','march','april','may','june','july','august','september','october','november','december'][i].slice(0, w.length))) ? 0 : i + 1; };
  let d = 0, mo = 0, y = 0;
  if ((m = t.match(/^(\d{1,2}) ([a-z]+)(?: (\d{4}))?$/))) { d = +m[1]; mo = mon(m[2]); y = m[3] ? +m[3] : 0; }
  else if ((m = t.match(/^([a-z]+) (\d{1,2})(?: (\d{4}))?$/))) { mo = mon(m[1]); d = +m[2]; y = m[3] ? +m[3] : 0; }
  else return null;
  if (!mo) return null;
  if (y) return valid(y, mo, d);
  const ty = +today.slice(0, 4);
  const thisYear = valid(ty, mo, d);
  return thisYear && thisYear >= today ? thisYear : valid(ty + 1, mo, d);
}
