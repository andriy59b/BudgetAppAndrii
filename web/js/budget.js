// Доменна логіка без DOM: дати за Києвом, гроші в копійках, розрахунок бюджету, CSV.

export const TIME_ZONE = 'Europe/Kyiv';
export const UNCATEGORIZED = 'Без категорії';

export const MONTH_NAMES = [
  'Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень',
  'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень',
];
const MONTH_GENITIVE = [
  'січня', 'лютого', 'березня', 'квітня', 'травня', 'червня',
  'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня',
];
const WEEKDAYS = ['нд', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];

// ---------- Дати ----------
// День зберігається рядком 'YYYY-MM-DD' (київська дата), місяць — 'YYYY-MM'.

const kyivFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
});

/** Сьогоднішня дата за Києвом: '2026-12-11'. */
export function todayKyiv(now = new Date()) {
  return kyivFormatter.format(now);
}

export function monthOf(day) { return day.slice(0, 7); }

export function addMonths(month, delta) {
  const [y, m] = month.split('-').map(Number);
  const index = y * 12 + (m - 1) + delta;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}

export function daysInMonth(month) {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function monthTitle(month) {
  const [y, m] = month.split('-').map(Number);
  return `${MONTH_NAMES[m - 1]} ${y}`;
}

export function firstDay(month) { return `${month}-01`; }

/** «пн, 7 грудня», «Сьогодні», «Учора». */
export function dayTitle(day, today = todayKyiv()) {
  if (day === today) return 'Сьогодні';
  if (day === shiftDay(today, -1)) return 'Учора';
  const [y, m, d] = day.split('-').map(Number);
  const weekday = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${weekday}, ${d} ${MONTH_GENITIVE[m - 1]}`;
}

export function shiftDay(day, delta) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

// ---------- Гроші (цілі копійки) ----------

const NBSP = ' ';

/** 123456 коп → «1 234,56». */
export function formatNumber(kop) {
  const sign = kop < 0 ? '−' : '';
  const abs = Math.abs(Math.round(kop));
  const integer = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  const cents = abs % 100;
  const fraction = cents === 0 ? '' : ',' + String(cents).padStart(2, '0').replace(/0$/, '');
  return sign + integer + fraction;
}

/** 123400 коп → «1 234 грн». */
export function formatUAH(kop) { return formatNumber(kop) + NBSP + 'грн'; }

/** Розбирає суму з тексту в копійки: «1 234,50», «1234.5», «-300 грн», «UAH 99,00». */
export function parseAmount(text) {
  if (text == null) return null;
  let cleaned = '';
  for (const ch of String(text)) {
    if (ch >= '0' && ch <= '9') cleaned += ch;
    else if (ch === ',' || ch === '.') cleaned += '.';
  }
  const last = cleaned.lastIndexOf('.');
  if (last >= 0) cleaned = cleaned.slice(0, last).replaceAll('.', '') + cleaned.slice(last);
  if (!cleaned || cleaned === '.') return null;
  const value = Number(cleaned);
  if (!Number.isFinite(value)) return null;
  return Math.round(value * 100);
}

// ---------- Клавіатура суми ----------

export const MAX_INTEGER_DIGITS = 7;

/** Повертає новий текст суми після натискання клавіші ('0'–'9', ',', '⌫'). */
export function typeKey(text, key) {
  if (key === '⌫') {
    const next = text.slice(0, -1);
    return next === '0' ? '' : next;
  }
  if (key === ',' || key === '.') {
    if (text.includes(',')) return text;
    return (text || '0') + ',';
  }
  if (!/^\d$/.test(key)) return text;
  const comma = text.indexOf(',');
  if (comma >= 0) return text.length - comma - 1 < 2 ? text + key : text;
  let current = text === '0' ? '' : text;
  if (current.length >= MAX_INTEGER_DIGITS) return text;
  if (!current && key === '0') return '0';
  return current + key;
}

export function inputToKop(text) { return parseAmount(text) ?? 0; }

export function displayInput(text) {
  if (!text) return '0';
  const [integer, fraction] = text.split(',');
  const grouped = formatNumber(Number(integer || 0) * 100);
  return fraction === undefined ? grouped : `${grouped},${fraction}`;
}

export function kopToInput(kop) {
  return kop > 0 ? formatNumber(kop).replaceAll(NBSP, '') : '';
}

// ---------- Розрахунок бюджету ----------

/** «Увага» з 80%, «Перевищено» лише понад ліміт. */
export function statusOf(limit, spent) {
  if (spent > limit) return 'exceeded';
  if (limit <= 0) return 'ok';
  if (spent * 5 >= limit * 4) return 'warning';
  return 'ok';
}

export const STATUS_TITLE = { ok: 'Ок', warning: 'Увага', exceeded: 'Перевищено' };

export function phaseOf(month, today) {
  const current = monthOf(today);
  if (month < current) return 'past';
  if (month > current) return 'future';
  return 'current';
}

/** Днів до кінця місяця включно з сьогодні; для майбутнього — усі дні. */
export function daysLeft(month, today) {
  const phase = phaseOf(month, today);
  if (phase === 'past') return 0;
  if (phase === 'future') return daysInMonth(month);
  return daysInMonth(month) - Number(today.slice(8, 10)) + 1;
}

/** Денна норма в копійках, округлена вниз до гривні. */
export function perDay(remaining, days) {
  if (days <= 0 || remaining <= 0) return 0;
  return Math.floor(remaining / days / 100) * 100;
}

/**
 * @param {object} p
 * @param {string} p.month 'YYYY-MM'
 * @param {string} p.today 'YYYY-MM-DD'
 * @param {{id:string,name:string,icon:string,color:string,order:number,archived?:boolean}[]} p.categories
 * @param {Record<string, number>} p.limits ліміти місяця: id категорії → копійки
 * @param {{date:string,amount:number,categoryId:string|null,draft?:boolean}[]} p.expenses
 * @param {{date:string,amount:number,categoryId:string|null,doneAt?:number|null}[]} [p.planned]
 *   заплановані витрати; categoryId = null — обов'язковий платіж поза категоріями
 */
export function summarize({ month, today, categories, limits, expenses, planned = [] }) {
  const phase = phaseOf(month, today);
  const days = daysLeft(month, today);
  const known = new Map(categories.map((c) => [c.id, c]));
  const spent = new Map();
  const spentBefore = new Map();
  let spentToday = 0;

  for (const e of expenses) {
    if (e.draft || monthOf(e.date) !== month) continue;
    const key = known.has(e.categoryId) ? e.categoryId : UNCATEGORIZED;
    spent.set(key, (spent.get(key) ?? 0) + e.amount);
    // Для поточного місяця норма рахується від залишку на початок дня.
    // Оплата запланованого (planId) вже була врахована в нормі, тож не «з'їдає» сьогоднішній день.
    if (e.planId || phase !== 'current' || e.date < today) spentBefore.set(key, (spentBefore.get(key) ?? 0) + e.amount);
    if (e.date === today && !e.planId) spentToday += e.amount;
  }

  // Ще не оплачене заплановане зменшує денну норму своєї категорії.
  const plannedLeft = new Map();
  let fixedLeft = 0;
  for (const p of planned) {
    if (p.doneAt || monthOf(p.date) !== month) continue;
    if (known.has(p.categoryId)) plannedLeft.set(p.categoryId, (plannedLeft.get(p.categoryId) ?? 0) + p.amount);
    else fixedLeft += p.amount;
  }

  const ordered = categories.filter((c) => !c.archived || spent.has(c.id)).sort((a, b) => a.order - b.order);
  if (spent.has(UNCATEGORIZED)) {
    ordered.push({ id: UNCATEGORIZED, name: UNCATEGORIZED, icon: '❔', color: '#8E8E93', order: Infinity });
  }

  const lines = [];
  for (const c of ordered) {
    const limit = limits[c.id] ?? 0;
    const s = spent.get(c.id) ?? 0;
    const pl = plannedLeft.get(c.id) ?? 0;
    if (limit <= 0 && s <= 0 && pl <= 0) continue;
    const before = spentBefore.get(c.id) ?? 0;
    lines.push({
      id: c.id, name: c.name, icon: c.icon, color: c.color,
      limit, spent: s, remaining: limit - s,
      ratio: limit > 0 ? s / limit : s > 0 ? 1 : 0,
      status: statusOf(limit, s),
      planned: pl,
      perDay: phase === 'past' ? null : perDay(limit - before - pl, days),
    });
  }

  const totalLimit = lines.reduce((a, l) => a + l.limit, 0);
  const totalSpent = lines.reduce((a, l) => a + l.spent, 0);
  const sumPerDay = lines.reduce((a, l) => a + (l.perDay ?? 0), 0);
  const worst = lines.filter((l) => l.spent > 0).sort((a, b) => b.ratio - a.ratio)[0] ?? null;

  return {
    month, phase, lines, daysLeft: days,
    spentToday: phase === 'current' ? spentToday : 0,
    todayAllowance: phase === 'past' ? null : phase === 'future' ? sumPerDay : sumPerDay - spentToday,
    totalLimit, totalSpent, totalRemaining: totalLimit - totalSpent,
    status: statusOf(totalLimit, totalSpent),
    totalPlanned: lines.reduce((a, l) => a + l.planned, 0),
    fixedPlanned: fixedLeft,
    worst,
  };
}

// ---------- CSV (сумісний із вкладкою «Витрати»: Дата, Категорія, Сума, Коментар) ----------

export const CSV_HEADER = ['Дата', 'Категорія', 'Сума', 'Коментар'];

function csvCell(value) {
  const s = String(value ?? '');
  return /[",;\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

/** 'YYYY-MM-DD' → 'ДД.ММ.РРРР' */
export function toSheetDate(day) {
  const [y, m, d] = day.split('-');
  return `${d}.${m}.${y}`;
}

/** Приймає 'ДД.ММ.РРРР', 'ДД.ММ.РР' або 'YYYY-MM-DD'. */
export function fromSheetDate(text) {
  const s = String(text).trim();
  let match = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (match) return `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`;
  match = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4}|\d{2})(?!\d)/);
  if (match) {
    const year = match[3].length === 2 ? `20${match[3]}` : match[3];
    return `${year}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`;
  }
  return null;
}

/** Сума з крапкою як десятковим роздільником: 1234.5 */
function csvAmount(kop) {
  return (kop / 100).toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
}

export function expensesToCSV(expenses, categoriesById) {
  const rows = [...expenses]
    .filter((e) => !e.draft)
    .sort((a, b) => (a.date === b.date ? a.createdAt - b.createdAt : a.date < b.date ? -1 : 1))
    .map((e) => [
      toSheetDate(e.date),
      categoriesById.get(e.categoryId)?.name ?? UNCATEGORIZED,
      csvAmount(e.amount),
      [e.merchant, e.comment].filter(Boolean).join(' · '),
    ]);
  return [CSV_HEADER, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

/** Розбирає CSV з комою, крапкою з комою або табуляцією, з лапками. */
export function parseCSV(text) {
  const src = text.replace(/^﻿/, '');
  const firstLine = src.split(/\r?\n/, 1)[0];
  const delimiter = ['\t', ';', ','].map((d) => [d, firstLine.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

/**
 * CSV → витрати. Колонки шукаються за заголовком (Дата, Категорія, Сума, Коментар).
 * @returns {{items:{date:string,categoryName:string,amount:number,comment:string}[], skipped:number}}
 */
export function expensesFromCSV(text, { allowZero = false } = {}) {
  const rows = parseCSV(text);
  if (!rows.length) return { items: [], skipped: 0 };
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const col = (name, fallback) => {
    const i = header.indexOf(name.toLowerCase());
    return i >= 0 ? i : fallback;
  };
  const hasHeader = header.includes('дата');
  const iDate = col('Дата', 0);
  const iCat = col('Категорія', 1);
  const iSum = col('Сума', 2);
  const iComment = col('Коментар', 3);
  const items = [];
  let skipped = 0;
  for (const r of rows.slice(hasHeader ? 1 : 0)) {
    const date = fromSheetDate(r[iDate] ?? '');
    let amount = parseAmount(r[iSum]);
    // Для плану рядок без суми (або 0) — це нагадування.
    if (allowZero && date && !amount) amount = 0;
    if (!date || amount == null || amount < 0 || (!allowZero && amount === 0)) { skipped++; continue; }
    items.push({ date, categoryName: (r[iCat] ?? '').trim(), amount, comment: (r[iComment] ?? '').trim() });
  }
  return { items, skipped };
}

// ---------- Нагадування (події без суми) ----------

/** Нагадування для екрана місяця: невиконані за датою, у поточному місяці ще й прострочені з попередніх. */
export function remindersFor({ reminders, month, today }) {
  const current = monthOf(today) === month;
  const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  const open = reminders
    .filter((r) => !r.doneAt && (monthOf(r.date) === month || (current && r.date < today)))
    .sort(byDate)
    .map((r) => ({ ...r, overdue: r.date < today, due: r.date === today }));
  const done = reminders.filter((r) => r.doneAt && monthOf(r.date) === month).sort(byDate);
  return { open, done };
}

/** Скільки невиконаних нагадувань на сьогодні чи прострочено (для значка на вкладці). */
export function dueReminders(reminders, today) {
  return reminders.filter((r) => !r.doneAt && r.date <= today).length;
}

/** «Сьогодні», «Завтра», «через 3 дні», «прострочено на 2 дні». */
export function daysUntil(day, today) {
  const toUTC = (d) => { const [y, m, dd] = d.split('-').map(Number); return Date.UTC(y, m - 1, dd); };
  const n = Math.round((toUTC(day) - toUTC(today)) / 86400000);
  if (n === 0) return 'сьогодні';
  if (n === 1) return 'завтра';
  const abs = Math.abs(n);
  const word = abs % 10 === 1 && abs % 100 !== 11 ? 'день'
    : abs % 10 >= 2 && abs % 10 <= 4 && (abs % 100 < 12 || abs % 100 > 14) ? 'дні' : 'днів';
  return n > 0 ? `через ${abs} ${word}` : `прострочено на ${abs} ${word}`;
}

// ---------- Гроші: баланс і прогноз по днях ----------

export const DEFAULT_MIN_BALANCE = 50000; // 500 грн — правило мінімального залишку

/** Чи відбулась подія після «якоря» балансу (дата + момент, коли баланс записано). */
function afterAnchor(date, at, anchor) {
  if (date > anchor.date) return true;
  return date === anchor.date && (at ?? 0) > anchor.at;
}

/**
 * Баланс зараз = записаний баланс + отримані надходження − витрати − оплачені обов'язкові платежі після запису.
 * @param {{amount:number,date:string,at:number}|null} anchor
 */
export function currentBalance({ anchor, expenses, planned, incomes }) {
  if (!anchor) return null;
  let balance = anchor.amount;
  for (const e of expenses) if (!e.draft && afterAnchor(e.date, e.createdAt, anchor)) balance -= e.amount;
  for (const p of planned) if (p.doneAt && !p.categoryId && afterAnchor(p.paidDate ?? p.date, p.doneAt, anchor)) balance -= p.amount;
  for (const i of incomes) if (i.receivedAt && afterAnchor(i.receivedDate ?? i.date, i.receivedAt, anchor)) balance += i.amount;
  return balance;
}

/**
 * Прогноз залишку від сьогодні до `to` включно.
 * Прострочене (дата раніше сьогодні, але не оплачене / не отримане) переноситься на сьогодні.
 * Порядок у межах дня, як у таблиці: щоденні витрати → покупки за категоріями → надходження (ввечері)
 * → обов'язкові платежі й відкладення (їх роблять після виплати).
 * @param {(day:string)=>number} normFor орієнтовні щоденні витрати за категоріями на цей день
 * @returns {{days:{day:string,items:object[],norm:number,start:number,low:number,end:number}[], min:{day:string,balance:number}|null}}
 */
export function projectCashflow({ today, to, balance, planned, incomes, normFor = () => 0 }) {
  const byDay = new Map();
  const push = (day, item) => {
    const key = day < today ? today : day;
    if (!byDay.has(key)) byDay.set(key, []);
    byDay.get(key).push(item);
  };
  for (const i of incomes) if (!i.receivedAt && i.date <= to) push(i.date, { kind: 'income', ...i });
  for (const p of planned) if (!p.doneAt && p.date <= to) push(p.date, { kind: 'planned', ...p });
  const rank = (x) => (x.kind === 'income' ? 1 : x.categoryId ? 0 : 2);

  const days = [];
  let running = balance;
  let min = null;
  for (let day = today; day <= to; day = shiftDay(day, 1)) {
    const items = (byDay.get(day) ?? []).sort((a, b) => rank(a) - rank(b));
    const norm = Math.max(0, normFor(day));
    const start = running;
    running -= norm;
    let low = running;
    for (const item of items) {
      running += item.kind === 'income' ? item.amount : -item.amount;
      low = Math.min(low, running);
    }
    days.push({ day, items, norm, start, low, end: running });
    if (!min || low < min.balance) min = { day, balance: low };
  }
  return { days, min };
}

// ---------- Накопичення ----------

/**
 * Скільки можна відкласти в накопичення в день `item.date`, щоб до наступного надходження
 * (включно з ранком того дня) на картці лишалось не менше `minBalance`.
 * Правило з таблиці: накопичення = залишок після резерву й конвертів − витрати до наступної виплати − 500.
 * @param {ReturnType<typeof projectCashflow>['days']} days прогноз, що вже враховує це накопичення
 * @returns {{recommended:number, extra:number, low:{day:string,balance:number}}|null} null — бракує даних
 */
export function savingsAdvice({ days, item, incomes, minBalance = DEFAULT_MIN_BALANCE }) {
  const next = incomes.map((i) => i.date).filter((d) => d > item.date).sort()[0];
  if (!next) return null;
  const window = days.filter((d) => d.day >= item.date && d.day <= next);
  if (!window.length || window.at(-1).day !== next) return null;
  let low = { day: window[0].day, balance: window[0].end }; // день накопичення — після всіх операцій
  for (const d of window.slice(1)) if (d.low < low.balance) low = { day: d.day, balance: d.low };
  const extra = low.balance - minBalance;
  return { recommended: Math.max(0, item.amount + extra), extra, low };
}
