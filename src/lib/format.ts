const pad = (n: number) => String(n).padStart(2, "0");

/** Local calendar date as YYYY-MM-DD (avoids UTC off-by-one). */
export const isoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseDate = (s: string) => {
  const [y, m, d] = s.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
};

/** The demo dataset is anchored to this day so it stays internally consistent. */
export const TODAY = isoDate(new Date());
export const addDays = (s: string, n: number) => {
  const d = parseDate(s);
  d.setDate(d.getDate() + n);
  return isoDate(d);
};
export const daysBetween = (a: string, b: string) => Math.round((parseDate(b).getTime() - parseDate(a).getTime()) / 86400000);

export const fmtDate = (s: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) =>
  parseDate(s).toLocaleDateString("en-GB", opts);
export const fmtShort = (s: string) => fmtDate(s, { day: "numeric", month: "short" });
export const relDay = (s: string) => {
  const n = daysBetween(TODAY, s);
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  if (n === -1) return "Yesterday";
  return fmtShort(s);
};

const trim = (n: number) => n.toFixed(n >= 100 ? 0 : 1).replace(/\.0$/, "");
export const money = (n: number) => {
  if (n >= 1e9) return `₦${trim(n / 1e9)}bn`;
  if (n >= 1e6) return `₦${trim(n / 1e6)}m`;
  if (n >= 1e3) return `₦${trim(n / 1e3)}k`;
  return `₦${n}`;
};
export const moneyFull = (n: number) => `₦${Math.round(n).toLocaleString("en-NG")}`;
export const pct = (a: number, b: number) => (b ? (a / b) * 100 : 0);
export const initials = (name: string) => name.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase();
/** Real UUIDs, so records created in the app are valid database keys. */
export const newId = (): string => crypto.randomUUID?.() ??
  "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(c) / 4)))).toString(16));
export const uid = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
