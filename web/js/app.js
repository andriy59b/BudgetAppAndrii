import * as B from './budget.js';
import * as S from './store.js';

export const APP_VERSION = '0.5.0';

const ui = {
  showDone: false,
  showDoneReminders: false,
  tab: 'control',
  month: B.monthOf(B.todayKyiv()),
};

const $view = document.getElementById('view');
const $fab = document.getElementById('fab');
const $sheet = document.getElementById('sheet');
const $toast = document.getElementById('toast');
const $haptic = document.getElementById('haptic');

// ---------- Допоміжне ----------

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

/** Тактильний відгук: на iOS 18+ через перемикач-«switch», на Android через vibrate. */
function haptic() {
  if (navigator.vibrate) navigator.vibrate(10);
  else $haptic.click();
}

let toastTimer;
function toast(text) {
  $toast.textContent = text;
  $toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $toast.hidden = true; }, 2200);
}

function iconHTML(icon, color, size = '') {
  return `<span class="icon ${size}" style="background:${esc(color)}33" aria-hidden="true">${esc(icon)}</span>`;
}

function monthSwitcher() {
  return `
    <div class="month">
      <button data-action="month" data-delta="-1" aria-label="Попередній місяць">‹</button>
      <button class="month-title" data-action="month" data-delta="0" aria-label="${esc(B.monthTitle(ui.month))}, повернутися до поточного">${esc(B.monthTitle(ui.month))}</button>
      <button data-action="month" data-delta="1" aria-label="Наступний місяць">›</button>
    </div>`;
}

function bar(ratio, status) {
  const width = Math.max(0, Math.min(1, ratio)) * 100;
  return `<div class="bar ${status}" role="presentation"><i style="width:${width.toFixed(1)}%"></i></div>`;
}

function summary() {
  return B.summarize({
    month: ui.month,
    today: B.todayKyiv(),
    categories: S.state.categories,
    limits: S.limitsFor(ui.month),
    expenses: S.state.expenses,
    planned: S.state.planned,
  });
}

const FIXED_ID = '__fixed';
const FIXED_ICON = '🏠';
const FIXED_COLOR = '#AC8E68';
const SAVINGS_ID = '__savings';
const SAVINGS_ICON = '🐷';
const SAVINGS_COLOR = '#FF9FD6';

function plannedCategory(p, byId = S.categoriesById()) {
  if (p.savings) return { name: S.SAVINGS, icon: SAVINGS_ICON, color: SAVINGS_COLOR };
  const c = byId.get(p.categoryId);
  return c ?? { name: S.FIXED, icon: FIXED_ICON, color: FIXED_COLOR };
}

// ---------- Накопичення (розділ у «Грошах») ----------

function savingsSection(balance, today) {
  const minBalance = S.state.minBalance ?? B.DEFAULT_MIN_BALANCE;
  const items = S.state.planned.filter((p) => p.savings).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const done = items.filter((p) => p.doneAt).reduce((a, p) => a + p.amount, 0);
  const open = items.filter((p) => !p.doneAt);
  const openSum = open.reduce((a, p) => a + p.amount, 0);
  const total = S.state.savingsStart + done;

  // Прогноз до останньої виплати, щоб для кожного накопичення бачити вікно до наступної.
  let days = [];
  if (balance != null && open.length) {
    const to = S.state.incomes.map((i) => i.date).sort().at(-1) ?? today;
    if (to >= today) days = B.projectCashflow({ today, to, balance, planned: S.state.planned, incomes: S.state.incomes }).days;
  }

  const rows = items.map((p) => {
    let advice = '';
    if (!p.doneAt) {
      const a = days.length ? B.savingsAdvice({ days, item: p, incomes: S.state.incomes, minBalance }) : null;
      if (balance == null) advice = '<span class="note block">Вкажіть залишок на картці, щоб перевірити суму</span>';
      else if (!a) advice = '<span class="note block">Бракує плану до наступної виплати — суму не перевірити</span>';
      else if (a.extra >= 0) {
        advice = `<span class="note block ok-text">✓ До виплати лишиться мін. ${B.formatUAH(a.low.balance)} (${esc(B.dayTitle(a.low.day, today))})${a.extra >= 10000 ? ` · можна до ${B.formatUAH(a.recommended)}` : ''}</span>`;
      } else {
        advice = `<span class="note block overdue">⚠️ Забагато: ${esc(B.dayTitle(a.low.day, today))} лишиться ${B.formatUAH(a.low.balance)}. Рекомендовано ${B.formatUAH(a.recommended)}</span>`;
      }
      if (a && a.recommended !== p.amount && Math.abs(a.extra) >= 10000) {
        advice += `<button class="link small" data-action="savings-apply" data-id="${esc(p.id)}" data-amount="${a.recommended}">Встановити ${B.formatUAH(a.recommended)}</button>`;
      }
    }
    return `
      <div class="item plan ${p.doneAt ? 'done' : ''}">
        <button class="plan-main" data-action="edit-plan" data-id="${esc(p.id)}">
          ${iconHTML(SAVINGS_ICON, SAVINGS_COLOR)}
          <span class="text"><span class="block">${esc(p.title || S.SAVINGS)} · ${esc(B.dayTitle(p.paidDate ?? p.date, today))}</span>
            ${p.doneAt ? '<span class="note block">відкладено</span>' : ''}</span>
          <span class="amount">${B.formatUAH(p.amount)}</span>
        </button>
        ${p.doneAt
          ? `<button class="check done" data-action="plan-undo" data-id="${esc(p.id)}" aria-label="Скасувати">✓</button>`
          : `<button class="check" data-action="plan-done" data-id="${esc(p.id)}" aria-label="Позначити відкладеним">✓</button>`}
      </div>
      ${advice ? `<div class="advice">${advice}</div>` : ''}`;
  }).join('');

  return `
    <div class="section-head">
      <h2>Накопичення</h2>
      <button class="pill" data-action="add-savings">＋ Відкласти</button>
    </div>
    <section class="hero savings">
      <button class="hero-tap" data-action="set-savings-start" aria-label="Змінити початкову суму накопичень">
        <div class="caption">Накопичено всього ✎</div>
        <div class="big">${B.formatUAH(total)}</div>
      </button>
      <div class="stats">
        <div><span>Було до плану</span><b>${B.formatUAH(S.state.savingsStart)}</b></div>
        <div><span>Відкладено</span><b>${B.formatUAH(done)}</b></div>
        <div><span>Заплановано</span><b>${B.formatUAH(openSum)}</b></div>
      </div>
      ${openSum ? `<div class="muted small" style="margin-top:8px">Після всіх запланованих: ${B.formatUAH(total + openSum)}</div>` : ''}
    </section>
    ${items.length ? `<div class="list">${rows}</div>` : '<p class="hint">Накопичень ще не заплановано. Правило: 25-го після резерву на оренду й конвертів відкладати все, що лишається понад витрати до 14-го і 500 грн запасу.</p>'}
    <p class="hint">Галочка — гроші справді відкладено: вони зменшують залишок на картці й додаються до «Накопичено всього». Перевірка суми: прогноз до наступної виплати з мінімальним залишком ${B.formatUAH(minBalance)}.</p>`;
}

/** Список запланованого на місяць: спершу неоплачене за датою, оплачене згорнуте. */
function plannedSection(month) {
  const today = B.todayKyiv();
  const byId = S.categoriesById();
  const items = S.state.planned.filter((p) => B.monthOf(p.date) === month).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const open = items.filter((p) => !p.doneAt);
  const done = items.filter((p) => p.doneAt);
  const total = open.reduce((a, p) => a + p.amount, 0);
  const r = B.remindersFor({ reminders: S.state.reminders, month, today });
  const hasReminders = r.open.length + r.done.length > 0; // інакше кнопка «Нагадати» живе в розділі нагадувань

  const row = (p) => {
    const c = plannedCategory(p, byId);
    const overdue = !p.doneAt && p.date < today;
    return `
      <div class="item plan ${p.doneAt ? 'done' : ''}">
        <button class="plan-main" data-action="edit-plan" data-id="${esc(p.id)}">
          ${iconHTML(c.icon, c.color)}
          <span class="text">
            <span class="block">${esc(p.title || c.name)}</span>
            <span class="note block ${overdue ? 'overdue' : ''}">${esc(B.dayTitle(p.date, today))} · ${esc(c.name)}</span>
          </span>
          <span class="amount">${B.formatUAH(p.amount)}</span>
        </button>
        ${p.doneAt
          ? `<button class="check done" data-action="plan-undo" data-id="${esc(p.id)}" aria-label="Скасувати оплату">✓</button>`
          : `<button class="check" data-action="plan-done" data-id="${esc(p.id)}" aria-label="Позначити оплаченим">✓</button>`}
      </div>`;
  };

  return `
    <div class="section-head">
      <h2>Заплановано</h2>
      <span class="pills">
        ${hasReminders ? '' : '<button class="pill" data-action="add-reminder" aria-label="Додати нагадування">＋ 🔔</button>'}
        <button class="pill" data-action="add-plan">＋ Запланувати</button>
      </span>
    </div>
    ${items.length ? `
      <div class="list">${open.map(row).join('')}${ui.showDone ? done.map(row).join('') : ''}</div>
      <div class="plan-foot">
        <span>${open.length ? `Ще до оплати: <b class="num">${B.formatUAH(total)}</b>` : 'Усе оплачено 🎉'}</span>
        ${done.length ? `<button class="link" data-action="toggle-done">${ui.showDone ? 'Сховати оплачене' : `Оплачено: ${done.length}`}</button>` : ''}
      </div>`
      : '<p class="hint">На цей місяць нічого не заплановано.</p>'}`;
}

/** Нагадування без суми: невиконані зверху, у поточному місяці ще й прострочені з минулих. */
function remindersSection(month) {
  const today = B.todayKyiv();
  const { open, done } = B.remindersFor({ reminders: S.state.reminders, month, today });
  if (!open.length && !done.length) return '';

  const row = (r) => `
      <div class="item plan reminder ${r.doneAt ? 'done' : ''}">
        <button class="plan-main" data-action="edit-reminder" data-id="${esc(r.id)}">
          <span class="icon" style="background:${REMINDER_COLOR}33" aria-hidden="true">🔔</span>
          <span class="text">
            <span class="block">${esc(r.title)}</span>
            <span class="note block ${!r.doneAt && r.date <= today ? 'overdue' : ''}">${esc(B.dayTitle(r.date, today))}${r.doneAt || r.date === today ? '' : ` · ${esc(B.daysUntil(r.date, today))}`}</span>
          </span>
        </button>
        ${r.doneAt
          ? `<button class="check done" data-action="reminder-undo" data-id="${esc(r.id)}" aria-label="Повернути: ще не зроблено">✓</button>`
          : `<button class="check" data-action="reminder-done" data-id="${esc(r.id)}" aria-label="Позначити зробленим">✓</button>`}
      </div>`;

  return `
    <div class="section-head">
      <h2>Нагадування</h2>
      <button class="pill" data-action="add-reminder">＋ Нагадати</button>
    </div>
    <div class="list">${open.map(row).join('')}${ui.showDoneReminders ? done.map(row).join('') : ''}</div>
    ${open.length && !done.length ? '' : `<div class="plan-foot">
      <span>${open.length ? '' : 'Усе зроблено 🎉'}</span>
      ${done.length ? `<button class="link" data-action="toggle-done-reminders">${ui.showDoneReminders ? 'Сховати зроблене' : `Зроблено: ${done.length}`}</button>` : ''}
    </div>`}`;
}

// ---------- Екран «Контроль» ----------

function renderControl() {
  const s = summary();
  const ratio = s.totalLimit > 0 ? s.totalSpent / s.totalLimit : 0;

  const cards = s.lines.map((l) => `
    <article class="cat ${l.status}" aria-label="${esc(l.name)}: ${esc(B.STATUS_TITLE[l.status])}">
      <div class="row">
        ${iconHTML(l.icon, l.color)}
        <div>
          <div class="name">${esc(l.name)}</div>
          <div class="sub">${B.formatUAH(l.spent)} з ${B.formatUAH(l.limit)}</div>
        </div>
        <span class="badge ${l.status}">${B.STATUS_TITLE[l.status]}</span>
      </div>
      ${bar(l.ratio, l.status)}
      <div class="foot">
        ${l.remaining >= 0
          ? `<span>Залишок ${B.formatUAH(l.remaining)}</span>`
          : `<span class="over">Понад ліміт ${B.formatUAH(-l.remaining)}</span>`}
      </div>
      ${l.planned > 0 ? `<div class="foot"><span>📌 Заплановано ще ${B.formatUAH(l.planned)}</span>${l.planned > Math.max(l.remaining, 0) ? '<span class="over">не вміщається в ліміт</span>' : ''}</div>` : ''}
    </article>`).join('');

  $view.innerHTML = `
    <h1 class="title">Контроль</h1>
    ${monthSwitcher()}
    <section class="hero" aria-label="Підсумок місяця">
      <div class="stats" style="margin-top:0">
        <div><span>Витрачено</span><b>${B.formatUAH(s.totalSpent)}</b></div>
        <div><span>Ліміт</span><b>${B.formatUAH(s.totalLimit)}</b></div>
        <div><span>Залишок</span><b class="${s.totalRemaining < 0 ? 'neg' : ''}">${B.formatUAH(s.totalRemaining)}</b></div>
      </div>
      <div style="margin-top:12px">${bar(ratio, s.status)}</div>
      ${s.phase === 'current' ? `<div class="muted small" style="margin-top:8px">До кінця місяця днів: ${s.daysLeft}</div>` : ''}
    </section>
    ${remindersSection(ui.month)}
    ${plannedSection(ui.month)}
    <div class="section-head"><h2>Категорії</h2></div>
    ${s.lines.length
      ? `<div class="cards">${cards}</div>`
      : `<div class="empty"><span class="emoji">🗓️</span>Лімітів на цей місяць немає.<br>Задайте їх на вкладці «Ліміти».</div>`}`;
}

// ---------- Екран «Гроші»: баланс, надходження, план по днях ----------

/** Орієнтовні щоденні витрати за категоріями (денні норми) для прогнозу. */
function normForFactory(today) {
  const cache = new Map();
  return (day) => {
    const month = B.monthOf(day);
    if (!cache.has(month)) {
      cache.set(month, B.summarize({ month, today, categories: S.state.categories, limits: S.limitsFor(month),
        expenses: S.state.expenses, planned: S.state.planned }));
    }
    const s = cache.get(month);
    if (day === today) return Math.max(0, s.todayAllowance ?? 0);
    return s.lines.reduce((a, l) => a + (l.perDay ?? 0), 0);
  };
}

function lastDay(month) { return `${month}-${String(B.daysInMonth(month)).padStart(2, '0')}`; }

function renderMoney() {
  const today = B.todayKyiv();
  const month = ui.month;
  const phase = B.phaseOf(month, today);
  const byId = S.categoriesById();
  const balance = B.currentBalance({ anchor: S.state.balance, expenses: S.state.expenses, planned: S.state.planned, incomes: S.state.incomes });
  const minBalance = S.state.minBalance ?? B.DEFAULT_MIN_BALANCE;

  const incomes = S.state.incomes.filter((i) => B.monthOf(i.date) === month).sort((a, b) => (a.date < b.date ? -1 : 1));
  const received = incomes.filter((i) => i.receivedAt).reduce((a, i) => a + i.amount, 0);
  const expected = incomes.filter((i) => !i.receivedAt).reduce((a, i) => a + i.amount, 0);
  const plannedMonth = S.state.planned.filter((p) => B.monthOf(p.date) === month);
  const plannedOpen = plannedMonth.filter((p) => !p.doneAt).reduce((a, p) => a + p.amount, 0);
  const plannedAll = plannedMonth.reduce((a, p) => a + p.amount, 0);

  let projection = null;
  if (balance != null && phase !== 'past') {
    const normFor = S.state.settings.projectNorms ? normForFactory(today) : () => 0;
    const all = B.projectCashflow({ today, to: lastDay(month), balance, planned: S.state.planned, incomes: S.state.incomes, normFor });
    const days = all.days.filter((d) => B.monthOf(d.day) === month);
    let min = null;
    for (const d of days) if (!min || d.low < min.balance) min = { day: d.day, balance: d.low };
    projection = { days, min, end: days.at(-1)?.end ?? balance, start: days[0]?.start ?? balance };
  }

  const balanceCard = balance == null
    ? `<section class="hero"><div class="caption">Залишок на картці</div>
         <p class="muted" style="margin:6px 0 12px">Вкажіть, скільки зараз на картці, щоб бачити прогноз по днях.</p>
         <button class="button primary" data-action="set-balance">Вказати залишок</button></section>`
    : `<section class="hero" aria-label="Гроші">
        <button class="hero-tap" data-action="set-balance" aria-label="Змінити залишок">
          <div class="caption">На картці зараз ✎</div>
          <div class="big">${B.formatUAH(balance)}</div>
        </button>
        <div class="stats">
          <div><span>Надійшло</span><b>${B.formatUAH(received)}</b></div>
          <div><span>Очікується</span><b>${B.formatUAH(expected)}</b></div>
          <div><span>Заплановано</span><b>${B.formatUAH(plannedOpen)}</b></div>
        </div>
        ${projection ? `
          <div class="stats two">
            <div><span>${phase === 'future' ? 'На початок місяця' : 'На кінець місяця'}</span><b>${B.formatUAH(phase === 'future' ? projection.start : projection.end)}</b></div>
            <div><span>Найменше (${esc(B.dayTitle(projection.min.day, today))})</span>
              <b class="${projection.min.balance < minBalance ? 'neg' : ''}">${B.formatUAH(projection.min.balance)}</b></div>
          </div>
          ${projection.min.balance < minBalance ? `<div class="over-today">⚠️ Залишок опуститься нижче ${B.formatUAH(minBalance)}</div>` : ''}` : ''}
      </section>`;

  const incomeRows = incomes.map((i) => `
    <div class="item plan ${i.receivedAt ? 'done' : ''}">
      <button class="plan-main" data-action="edit-income" data-id="${esc(i.id)}">
        <span class="icon" style="background:#30d15833" aria-hidden="true">💰</span>
        <span class="text"><span class="block">${esc(i.title || 'Надходження')}</span>
          <span class="note block">${esc(B.dayTitle(i.receivedDate ?? i.date, today))}${i.receivedAt ? ' · отримано' : ''}</span></span>
        <span class="amount plus">+${B.formatUAH(i.amount)}</span>
      </button>
      ${i.receivedAt
        ? `<button class="check done" data-action="income-undo" data-id="${esc(i.id)}" aria-label="Скасувати отримання">✓</button>`
        : `<button class="check" data-action="income-receive" data-id="${esc(i.id)}" aria-label="Позначити отриманим">✓</button>`}
    </div>`).join('');

  let timeline = '';
  if (projection) {
    const norm = projection.days.find((d) => d.day !== today)?.norm ?? 0;
    const eventDays = projection.days.filter((d) => d.items.length || d.day === projection.min.day);
    timeline = `
      <div class="section-head"><h2>По днях</h2></div>
      <label class="toggle"><input type="checkbox" data-setting="projectNorms" ${S.state.settings.projectNorms ? 'checked' : ''}>
        <span>Додавати щоденні витрати за лімітами${S.state.settings.projectNorms ? ` (≈ ${B.formatUAH(norm)}/день)` : ''}</span></label>
      <p class="hint">${S.state.settings.projectNorms
        ? 'Прогноз: заплановане, надходження й незаплановані залишки лімітів, розкладені по днях.'
        : 'Прогноз як у таблиці: лише заплановане й очікувані надходження. Оплачене позначайте галочкою, щоб воно не віднімалось двічі.'}</p>
      ${eventDays.length ? eventDays.map((d) => `
        <div class="day"><span>${esc(B.dayTitle(d.day, today))}</span>
          <span class="num ${d.low < minBalance ? 'neg' : ''}">залишок ≈ ${B.formatUAH(d.end)}</span></div>
        <div class="list">
          ${d.items.length ? d.items.map((x) => {
            if (x.kind === 'income') {
              return `<button class="item" data-action="edit-income" data-id="${esc(x.id)}">
                <span class="icon" style="background:#30d15833" aria-hidden="true">💰</span>
                <span class="text"><span class="block">${esc(x.title || 'Надходження')}</span>${x.date < today ? '<span class="note block overdue">очікувалось раніше</span>' : ''}</span>
                <span class="amount plus">+${B.formatUAH(x.amount)}</span></button>`;
            }
            const c = plannedCategory(x, byId);
            return `<button class="item" data-action="edit-plan" data-id="${esc(x.id)}">
              ${iconHTML(c.icon, c.color)}
              <span class="text"><span class="block">${esc(x.title || c.name)}</span>
                <span class="note block ${x.date < today ? 'overdue' : ''}">${x.date < today ? 'прострочено · ' : ''}${esc(c.name)}</span></span>
              <span class="amount">−${B.formatUAH(x.amount)}</span></button>`;
          }).join('') : '<div class="item muted small">Лише щоденні витрати — найнижча точка місяця</div>'}
        </div>`).join('') : '<p class="hint">До кінця місяця нічого не заплановано.</p>'}`;
  } else if (phase === 'past') {
    timeline = `<p class="hint">Минулий місяць: заплановано було ${B.formatUAH(plannedAll)}, надійшло ${B.formatUAH(received)}.</p>`;
  }

  $view.innerHTML = `
    <h1 class="title">Гроші</h1>
    ${monthSwitcher()}
    ${balanceCard}
    <div class="section-head">
      <h2>Надходження</h2>
      <button class="pill" data-action="add-income">＋ Надходження</button>
    </div>
    ${incomes.length ? `<div class="list">${incomeRows}</div>` : '<p class="hint">Надходжень на цей місяць не заплановано.</p>'}
    ${timeline}
    ${savingsSection(balance, today)}`;
}

// ---------- Екран «Журнал» ----------

function renderJournal() {
  const today = B.todayKyiv();
  const byId = S.categoriesById();
  const items = S.state.expenses
    .filter((e) => B.monthOf(e.date) === ui.month)
    .sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1));

  const groups = [];
  for (const e of items) {
    const last = groups.at(-1);
    if (last?.day === e.date) last.items.push(e);
    else groups.push({ day: e.date, items: [e] });
  }

  const html = groups.map((g) => `
    <div class="day"><span>${esc(B.dayTitle(g.day, today))}</span><span class="num">${B.formatUAH(g.items.reduce((a, e) => a + e.amount, 0))}</span></div>
    <div class="list">
      ${g.items.map((e) => {
        const c = byId.get(e.categoryId);
        const note = [e.merchant, e.comment].filter(Boolean).join(' · ');
        return `
          <button class="item" data-action="edit" data-id="${esc(e.id)}">
            ${iconHTML(c?.icon ?? '❔', c?.color ?? '#8E8E93')}
            <span class="text">
              <span class="block">${esc(c?.name ?? B.UNCATEGORIZED)}${e.draft ? ' <span class="badge warning">чернетка</span>' : ''}</span>
              ${note ? `<span class="note block">${esc(note)}</span>` : ''}
            </span>
            <span class="amount">${B.formatUAH(e.amount)}</span>
          </button>`;
      }).join('')}
    </div>`).join('');

  $view.innerHTML = `
    <h1 class="title">Журнал</h1>
    ${monthSwitcher()}
    ${html || '<div class="empty"><span class="emoji">🧾</span>Витрат ще немає.<br>Натисніть «＋», щоб додати першу.</div>'}`;
}

// ---------- Екран «Ліміти» ----------

function renderLimits() {
  const limits = S.limitsFor(ui.month);
  const total = Object.values(limits).reduce((a, v) => a + v, 0);
  const rows = S.activeCategories().map((c) => `
    <div class="limit-row">
      ${iconHTML(c.icon, c.color)}
      <label for="limit-${esc(c.id)}">${esc(c.name)}</label>
      <input id="limit-${esc(c.id)}" data-limit="${esc(c.id)}" inputmode="decimal" enterkeyhint="done"
             value="${limits[c.id] ? esc(B.kopToInput(limits[c.id])) : ''}" placeholder="0" autocomplete="off">
      <span class="muted">грн</span>
    </div>`).join('');

  $view.innerHTML = `
    <h1 class="title">Ліміти</h1>
    ${monthSwitcher()}
    <div class="list">${rows}</div>
    <div class="total"><span>Разом</span><span class="num">${B.formatUAH(total)}</span></div>
    <button class="button" data-action="copy-limits">Скопіювати з місяця «${esc(B.monthTitle(B.addMonths(ui.month, -1)))}»</button>
    <p class="hint">Оренда, комунальні, кредит і накопичення сюди не входять: вони лише в кешфлоу-плані.</p>`;
}

// ---------- Екран «Ще» ----------

async function renderMore() {
  const count = S.state.expenses.length;
  $view.innerHTML = `
    <h1 class="title">Ще</h1>
    <div class="list" style="padding:14px">
      <div><b>Дані</b></div>
      <div class="muted small" style="margin-top:4px">Витрат у журналі: ${count}. Усе зберігається лише на цьому пристрої.</div>
      <div class="muted small" id="persist" style="margin-top:4px"></div>
      <div class="muted small" style="margin-top:4px">Версія застосунку: ${APP_VERSION}</div>
    </div>
    <button class="button" data-action="export">Експорт витрат у CSV</button>
    <button class="button" data-action="import">Імпорт витрат із CSV</button>
    <input type="file" id="csv-file" accept=".csv,text/csv,text/plain" hidden>
    <p class="hint">Колонки CSV: Дата, Категорія, Сума, Коментар — як на вкладці «Витрати» таблиці. Дати: ДД.ММ.РРРР. Однакові рядки повторно не імпортуються. Робіть експорт хоча б раз на тиждень як резервну копію.</p>

    <div class="section-head"><h2>Вставити текстом</h2></div>
    <textarea id="paste-csv" class="paste" rows="6" placeholder="Дата,Категорія,Сума,Коментар&#10;24.12.2026,Подарунки,1350,Різдво"></textarea>
    <button class="button" data-action="paste-plan">Додати як заплановане</button>
    <button class="button" data-action="paste-replace">Замінити весь план вставленим</button>
    <button class="button" data-action="paste-expenses">Додати як витрати</button>
    <p class="hint">Для плану категорія «Дохід» додає очікуване надходження, а «${esc(S.FIXED)}» означає платіж поза категоріями: оренда, комунальні, кредит. Рядок без суми, на 0 грн або з категорією «${esc(S.REMINDER)}» стає нагадуванням. Коментар стає назвою.</p>`;

  const $persist = document.getElementById('persist');
  if (navigator.storage?.persisted) {
    const persisted = await navigator.storage.persisted();
    $persist.textContent = persisted
      ? 'Сховище постійне: браузер не видалятиме дані сам.'
      : 'Порада: встановіть застосунок на головний екран («Поділитися» → «На початковий екран»), щоб дані не очищувались.';
  }
}

// ---------- Швидке додавання / редагування ----------

const sheet = { mode: 'expense', input: '', categoryId: null, date: '', comment: '', editingId: null, details: false };

function defaultDate() {
  const today = B.todayKyiv();
  return B.monthOf(today) === ui.month ? today : B.firstDay(ui.month);
}

function openSheet(expense = null, mode = 'expense') {
  Object.assign(sheet, expense
    ? { mode: 'expense', input: B.kopToInput(expense.amount), categoryId: expense.categoryId, date: expense.date,
        comment: expense.comment ?? '', editingId: expense.id, details: true }
    : { mode, input: '', categoryId: null, date: defaultDate(), comment: '', editingId: null, details: mode === 'plan' });
  renderSheet();
  $sheet.showModal();
}

function openPlanSheet(item) {
  Object.assign(sheet, { mode: 'plan', input: B.kopToInput(item.amount), categoryId: item.savings ? SAVINGS_ID : item.categoryId ?? FIXED_ID,
    date: item.date, comment: item.title ?? '', editingId: item.id, details: true });
  renderSheet();
  $sheet.showModal();
}

function closeSheet() { $sheet.close(); }

const REMINDER_COLOR = '#BF5AF2';

/** Нагадування: лише назва й дата, без суми й клавіатури. */
function openReminderSheet(item = null) {
  Object.assign(sheet, item
    ? { mode: 'reminder', input: '', categoryId: null, date: item.date, comment: item.title, editingId: item.id, details: true }
    : { mode: 'reminder', input: '', categoryId: null, date: defaultDate(), comment: '', editingId: null, details: true });
  renderSheet();
  $sheet.showModal();
  if (!item) $sheet.querySelector('#sheet-comment')?.focus();
}

function renderReminderSheet() {
  $sheet.innerHTML = `
    <div class="sheet-inner">
      <div class="grabber"></div>
      <div class="sheet-head">
        <button data-action="close">Скасувати</button>
        <h2 id="sheet-title">${sheet.editingId ? 'Нагадування' : 'Нове нагадування'}</h2>
        <span style="min-width:44px"></span>
      </div>
      <div class="details">
        <input type="text" id="sheet-comment" value="${esc(sheet.comment)}" placeholder="Що зробити, напр. «Скасувати спортзал»" enterkeyhint="done" autocomplete="off" aria-label="Що зробити">
        <input type="date" id="sheet-date" value="${esc(sheet.date)}" aria-label="До якої дати">
      </div>
      <p class="hint">Нагадування без суми: не впливає на ліміти й прогноз. Показується на «Контролі», а прострочене — доки не позначите «зроблено».</p>
      <button class="button primary" data-action="save" ${sheet.comment.trim() ? '' : 'disabled'}>${sheet.editingId ? 'Зберегти' : 'Додати нагадування'}</button>
      ${sheet.editingId ? '<button class="button danger" data-action="delete">Видалити нагадування</button>' : ''}
    </div>`;
}

function canSave() { return B.inputToKop(sheet.input) > 0 && (sheet.mode === 'income' || sheet.categoryId); }

function openIncomeSheet(item) {
  Object.assign(sheet, { mode: 'income', input: B.kopToInput(item.amount), categoryId: null,
    date: item.date, comment: item.title ?? '', editingId: item.id, details: true });
  renderSheet();
  $sheet.showModal();
}

function renderSheet() {
  if (sheet.mode === 'reminder') { renderReminderSheet(); return; }
  const today = B.todayKyiv();
  const plan = sheet.mode === 'plan';
  const income = sheet.mode === 'income';
  const options = S.activeCategories();
  if (plan) options.unshift({ id: FIXED_ID, name: S.FIXED, icon: FIXED_ICON, color: FIXED_COLOR },
    { id: SAVINGS_ID, name: S.SAVINGS, icon: SAVINGS_ICON, color: SAVINGS_COLOR });
  const chips = options.map((c) => `
    <button class="chip" data-action="pick" data-id="${esc(c.id)}" aria-pressed="${sheet.categoryId === c.id}"
            style="--chip-color:${esc(c.color)}">${esc(c.icon)} ${esc(c.name)}</button>`).join('');
  const title = income ? (sheet.editingId ? 'Надходження' : 'Нове надходження')
    : sheet.editingId ? (plan ? 'Заплановане' : 'Редагування') : (plan ? 'Запланувати' : 'Нова витрата');
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', '⌫'];

  $sheet.innerHTML = `
    <div class="sheet-inner ${sheet.details ? 'compact' : ''}">
      <div class="grabber"></div>
      <div class="sheet-head">
        <button data-action="close">Скасувати</button>
        <h2 id="sheet-title">${title}</h2>
        ${plan || income ? '<span style="min-width:44px"></span>' : `<button data-action="details" aria-label="Дата й коментар" aria-expanded="${sheet.details}">${sheet.details ? 'Сховати' : 'Дата'}</button>`}
      </div>
      ${sheet.editingId ? '' : `
        <div class="segmented three" role="tablist">
          <button role="tab" data-action="mode" data-mode="expense" aria-selected="${sheet.mode === 'expense'}">Витрата</button>
          <button role="tab" data-action="mode" data-mode="plan" aria-selected="${plan}">План</button>
          <button role="tab" data-action="mode" data-mode="income" aria-selected="${income}">Дохід</button>
        </div>`}
      <div class="amount-display" aria-live="polite">
        <span class="value ${sheet.input ? '' : 'placeholder'}" id="amount-value">${esc(B.displayInput(sheet.input))}</span><span class="cur">грн</span>
        <div class="amount-tools">
          <button class="pill" data-action="paste">📋 Вставити</button>
          ${!sheet.details && sheet.date !== today ? `<span class="pill">${esc(B.dayTitle(sheet.date, today))}</span>` : ''}
        </div>
      </div>
      ${income ? '' : `<div class="chips" role="group" aria-label="Категорія">${chips}</div>`}
      ${sheet.details ? `
        <div class="details">
          <input type="date" id="sheet-date" value="${esc(sheet.date)}" aria-label="Дата">
          <input type="text" id="sheet-comment" value="${esc(sheet.comment)}" placeholder="${income ? 'Назва, напр. «Виплата 25-го»' : plan ? 'Назва, напр. «Оренда» чи «Подарунок на Різдво»' : 'Коментар'}" enterkeyhint="done" autocomplete="off">
        </div>` : ''}
      <div class="keypad">
        ${keys.map((k) => `<button data-key="${k}" aria-label="${k === '⌫' ? 'Стерти' : k === ',' ? 'Кома' : k}">${k}</button>`).join('')}
      </div>
      <button class="button primary" data-action="save" ${canSave() ? '' : 'disabled'}>${sheet.editingId ? 'Зберегти' : plan ? 'Запланувати' : 'Додати'}</button>
      ${sheet.editingId ? `<button class="button danger" data-action="delete">${income ? 'Видалити надходження' : plan ? 'Видалити з плану' : 'Видалити витрату'}</button>` : ''}
    </div>`;
}

function updateAmount() {
  const $value = document.getElementById('amount-value');
  $value.textContent = B.displayInput(sheet.input);
  $value.classList.toggle('placeholder', !sheet.input);
  $sheet.querySelector('[data-action="save"]').disabled = !canSave();
}

function pressKey(key) {
  const next = B.typeKey(sheet.input, key);
  if (next !== sheet.input) { sheet.input = next; haptic(); updateAmount(); }
}

function saveSheet() {
  if (sheet.mode === 'reminder') {
    const data = { date: sheet.date, title: sheet.comment.trim() };
    if (!data.title) return;
    if (sheet.editingId) S.updateReminder(sheet.editingId, data);
    else S.addReminder(data);
    haptic();
    closeSheet();
    toast(`🔔 ${data.title} — ${B.dayTitle(data.date)}`);
    return;
  }
  if (!canSave()) return;
  if (sheet.mode === 'income') {
    const data = { date: sheet.date, amount: B.inputToKop(sheet.input), title: sheet.comment.trim() };
    if (sheet.editingId) S.updateIncome(sheet.editingId, data);
    else S.addIncome(data);
    haptic();
    closeSheet();
    toast(`💰 Очікується: ${B.formatUAH(data.amount)} — ${B.dayTitle(data.date)}`);
    return;
  }
  if (sheet.mode === 'plan') {
    const data = { date: sheet.date, amount: B.inputToKop(sheet.input),
      categoryId: sheet.categoryId === FIXED_ID || sheet.categoryId === SAVINGS_ID ? null : sheet.categoryId,
      savings: sheet.categoryId === SAVINGS_ID, title: sheet.comment.trim() };
    if (sheet.editingId) S.updatePlanned(sheet.editingId, data);
    else S.addPlanned(data);
    haptic();
    closeSheet();
    toast(`📌 Заплановано: ${B.formatUAH(data.amount)} на ${B.dayTitle(data.date)}`);
    return;
  }
  const data = { date: sheet.date, amount: B.inputToKop(sheet.input), categoryId: sheet.categoryId, comment: sheet.comment.trim() };
  if (sheet.editingId) S.updateExpense(sheet.editingId, data);
  else S.addExpense(data);
  haptic();
  closeSheet();
  toast(`${sheet.editingId ? 'Збережено' : 'Додано'}: ${B.formatUAH(data.amount)}`);
  warnIfNeeded(data.categoryId, B.monthOf(data.date));
}

/** Після збереження: попередження, якщо категорія перейшла в «Увага» чи «Перевищено». */
function warnIfNeeded(categoryId, month) {
  const s = B.summarize({ month, today: B.todayKyiv(), categories: S.state.categories, limits: S.limitsFor(month), expenses: S.state.expenses });
  const line = s.lines.find((l) => l.id === categoryId);
  if (!line || line.status === 'ok') return;
  setTimeout(() => {
    toast(line.status === 'exceeded'
      ? `⛔ ${line.name}: понад ліміт на ${B.formatUAH(-line.remaining)}`
      : `⚠️ ${line.name}: витрачено ${Math.round(line.ratio * 100)}% ліміту`);
  }, 2300);
}

// ---------- Події ----------

function render() {
  for (const b of document.querySelectorAll('.tabbar button')) {
    const active = b.dataset.tab === ui.tab;
    b.classList.toggle('active', active);
    b.setAttribute('aria-current', active ? 'page' : 'false');
  }
  const due = B.dueReminders(S.state.reminders, B.todayKyiv());
  const controlTab = document.querySelector('.tabbar button[data-tab="control"]');
  controlTab.dataset.badge = due ? String(due) : '';
  controlTab.setAttribute('aria-label', due ? `Контроль, нагадувань на сьогодні: ${due}` : 'Контроль');
  $fab.hidden = !(ui.tab === 'control' || ui.tab === 'journal' || ui.tab === 'money');
  ({ control: renderControl, money: renderMoney, journal: renderJournal, limits: renderLimits, more: renderMore })[ui.tab]();
}

document.querySelector('.tabbar').addEventListener('click', (event) => {
  const button = event.target.closest('button[data-tab]');
  if (!button || button.dataset.tab === ui.tab) return;
  ui.tab = button.dataset.tab;
  haptic();
  render();
  window.scrollTo({ top: 0 });
});

$fab.addEventListener('click', () => { haptic(); openSheet(); });

$view.addEventListener('click', async (event) => {
  const el = event.target.closest('[data-action]');
  if (!el) return;
  const action = el.dataset.action;
  if (action === 'month') {
    const delta = Number(el.dataset.delta);
    ui.month = delta === 0 ? B.monthOf(B.todayKyiv()) : B.addMonths(ui.month, delta);
    haptic();
    render();
  } else if (action === 'edit') {
    const expense = S.state.expenses.find((e) => e.id === el.dataset.id);
    if (expense) openSheet(expense);
  } else if (action === 'copy-limits') {
    const from = B.addMonths(ui.month, -1);
    if (confirm(`Замінити ліміти «${B.monthTitle(ui.month)}» лімітами «${B.monthTitle(from)}»?`)) {
      S.copyLimits(from, ui.month);
      toast('Ліміти скопійовано');
    }
  } else if (action === 'set-balance') {
    const current = B.currentBalance({ anchor: S.state.balance, expenses: S.state.expenses, planned: S.state.planned, incomes: S.state.incomes });
    const answer = prompt('Скільки зараз на картці, грн?', current != null ? B.kopToInput(current) : '');
    if (answer == null) return;
    const amount = B.parseAmount(answer);
    if (amount == null) { toast('Не схоже на суму'); return; }
    S.setBalance(amount, B.todayKyiv());
    haptic();
    toast(`Залишок записано: ${B.formatUAH(amount)}`);
  } else if (action === 'set-savings-start') {
    const answer = prompt('Скільки вже накопичено до плану, грн?', B.kopToInput(S.state.savingsStart));
    if (answer == null) return;
    const amount = answer.trim() ? B.parseAmount(answer) : 0;
    if (amount == null) { toast('Не схоже на суму'); return; }
    S.setSavingsStart(amount);
    haptic();
  } else if (action === 'add-savings') {
    haptic();
    openSheet(null, 'plan');
    sheet.categoryId = SAVINGS_ID;
    sheet.comment = S.SAVINGS;
    renderSheet();
  } else if (action === 'savings-apply') {
    const amount = Number(el.dataset.amount);
    if (confirm(`Змінити суму накопичення на ${B.formatUAH(amount)}?`)) {
      S.updatePlanned(el.dataset.id, { amount });
      haptic();
    }
  } else if (action === 'add-income') {
    haptic();
    openSheet(null, 'income');
  } else if (action === 'edit-income') {
    const item = S.state.incomes.find((i) => i.id === el.dataset.id);
    if (item) openIncomeSheet(item);
  } else if (action === 'income-receive') {
    const item = S.state.incomes.find((i) => i.id === el.dataset.id);
    if (!item) return;
    const answer = prompt(`Скільки прийшло? (очікувалось ${B.formatNumber(item.amount)} грн)`, B.kopToInput(item.amount));
    if (answer == null) return;
    const amount = B.parseAmount(answer);
    if (!amount) { toast('Не схоже на суму'); return; }
    const today = B.todayKyiv();
    S.receiveIncome(item.id, B.monthOf(today) === B.monthOf(item.date) ? today : item.date, amount);
    haptic();
    toast(`💰 Отримано: ${B.formatUAH(amount)}`);
  } else if (action === 'income-undo') {
    if (confirm('Позначити як ще не отримане?')) S.unreceiveIncome(el.dataset.id);
  } else if (action === 'add-plan') {
    haptic();
    openSheet(null, 'plan');
  } else if (action === 'edit-plan') {
    const item = S.state.planned.find((p) => p.id === el.dataset.id);
    if (item) openPlanSheet(item);
  } else if (action === 'plan-done') {
    const item = S.state.planned.find((p) => p.id === el.dataset.id);
    if (!item) return;
    const today = B.todayKyiv();
    const date = B.monthOf(today) === B.monthOf(item.date) ? today : item.date;
    S.markPlannedDone(item.id, date);
    haptic();
    toast(item.savings ? `🐷 Відкладено в накопичення: ${B.formatUAH(item.amount)}`
      : item.categoryId ? `✓ Оплачено й додано у витрати: ${B.formatUAH(item.amount)}` : `✓ Оплачено: ${item.title || S.FIXED}`);
  } else if (action === 'plan-undo') {
    if (confirm('Скасувати оплату? Пов\'язану витрату буде видалено з журналу.')) S.undoPlannedDone(el.dataset.id);
  } else if (action === 'add-reminder') {
    haptic();
    openReminderSheet();
  } else if (action === 'edit-reminder') {
    const item = S.state.reminders.find((r) => r.id === el.dataset.id);
    if (item) openReminderSheet(item);
  } else if (action === 'reminder-done') {
    S.setReminderDone(el.dataset.id, true);
    haptic();
    toast('✓ Зроблено');
  } else if (action === 'reminder-undo') {
    S.setReminderDone(el.dataset.id, false);
    haptic();
  } else if (action === 'toggle-done-reminders') {
    ui.showDoneReminders = !ui.showDoneReminders;
    render();
  } else if (action === 'toggle-done') {
    ui.showDone = !ui.showDone;
    render();
  } else if (action === 'paste-plan' || action === 'paste-expenses' || action === 'paste-replace') {
    const text = document.getElementById('paste-csv').value;
    const { items, skipped } = B.expensesFromCSV(text, { allowZero: action !== 'paste-expenses' });
    if (!items.length) { toast('Не знайдено рядків із датою й сумою'); return; }
    if (action === 'paste-replace') {
      if (!confirm(`Видалити весь неоплачений план, неотримані надходження й невиконані нагадування (${S.openPlanCount()}) та додати ${items.length} рядків зі вставленого? Оплачене, отримане й зроблене залишиться.`)) return;
      S.clearOpenPlan();
      const { added, incomes, reminders, unknown } = S.importPlanned(items);
      toast(`План замінено: ${added} витрат, ${incomes} надходжень${reminders ? `, ${reminders} нагадувань` : ''}${unknown.length ? `. Нові категорії: ${unknown.join(', ')}` : ''}`);
      return;
    }
    const what = action === 'paste-plan' ? 'запланованих' : 'витрат';
    if (!confirm(`Додати ${items.length} ${what}?${skipped ? ` Пропущено рядків без дати чи суми: ${skipped}.` : ''}`)) return;
    if (action === 'paste-plan') {
      const { added, incomes, reminders, duplicates, unknown } = S.importPlanned(items);
      toast(`У план додано: ${added}${incomes ? `, надходжень: ${incomes}` : ''}${reminders ? `, нагадувань: ${reminders}` : ''}${duplicates ? `, дублікатів: ${duplicates}` : ''}${unknown.length ? `. Нові категорії: ${unknown.join(', ')}` : ''}`);
    } else {
      const { added, duplicates } = S.importExpenses(items);
      toast(`Додано витрат: ${added}${duplicates ? `, дублікатів: ${duplicates}` : ''}`);
    }
  } else if (action === 'export') {
    await exportCSV();
  } else if (action === 'import') {
    document.getElementById('csv-file').click();
  }
});

$view.addEventListener('change', async (event) => {
  const input = event.target;
  if (input.dataset?.setting) {
    S.setSetting(input.dataset.setting, input.checked);
    haptic();
    return;
  }
  if (input.dataset?.limit) {
    const amount = input.value.trim() ? B.parseAmount(input.value) : 0;
    if (amount === null) { toast('Не схоже на суму'); return; }
    S.setLimit(ui.month, input.dataset.limit, amount);
    return;
  }
  if (input.id === 'csv-file' && input.files?.[0]) {
    const text = await input.files[0].text();
    const { items, skipped } = B.expensesFromCSV(text);
    if (!items.length) { toast('У файлі не знайдено витрат'); return; }
    if (!confirm(`Імпортувати ${items.length} витрат?${skipped ? ` Пропущено рядків без дати чи суми: ${skipped}.` : ''}`)) return;
    const { added, duplicates } = S.importExpenses(items);
    toast(`Імпортовано: ${added}${duplicates ? `, дублікатів пропущено: ${duplicates}` : ''}`);
  }
});

$view.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && event.target.dataset?.limit) event.target.blur();
});

async function exportCSV() {
  const csv = '﻿' + B.expensesToCSV(S.state.expenses, S.categoriesById());
  const name = `budget-${B.todayKyiv()}.csv`;
  const file = new File([csv], name, { type: 'text/csv' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; } catch (error) {
      if (error.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

$sheet.addEventListener('click', async (event) => {
  if (event.target === $sheet) { closeSheet(); return; } // тап по затемненню
  const key = event.target.closest('[data-key]');
  if (key) { pressKey(key.dataset.key); return; }
  const el = event.target.closest('[data-action]');
  if (!el) return;
  switch (el.dataset.action) {
    case 'close': closeSheet(); break;
    case 'pick':
      sheet.categoryId = el.dataset.id;
      haptic();
      for (const chip of $sheet.querySelectorAll('.chip')) chip.setAttribute('aria-pressed', String(chip.dataset.id === sheet.categoryId));
      updateAmount();
      break;
    case 'details': sheet.details = !sheet.details; renderSheet(); break;
    case 'paste': {
      try {
        const amount = B.parseAmount(await navigator.clipboard.readText());
        if (amount > 0) { sheet.input = B.kopToInput(amount); haptic(); updateAmount(); } else toast('У буфері немає суми');
      } catch {
        toast('Немає доступу до буфера');
      }
      break;
    }
    case 'save': saveSheet(); break;
    case 'delete':
      if (sheet.mode === 'reminder') {
        if (confirm('Видалити нагадування?')) { S.deleteReminder(sheet.editingId); closeSheet(); toast('Видалено'); }
      } else if (sheet.mode === 'income') {
        if (confirm('Видалити надходження?')) { S.deleteIncome(sheet.editingId); closeSheet(); toast('Видалено'); }
      } else if (sheet.mode === 'plan') {
        if (confirm('Видалити з плану?')) { S.deletePlanned(sheet.editingId); closeSheet(); toast('Видалено з плану'); }
      } else if (confirm('Видалити витрату?')) { S.deleteExpense(sheet.editingId); closeSheet(); toast('Видалено'); }
      break;
    case 'mode':
      sheet.mode = el.dataset.mode;
      sheet.details = sheet.mode !== 'expense' || sheet.details;
      if (sheet.categoryId === FIXED_ID || sheet.categoryId === SAVINGS_ID) sheet.categoryId = null;
      haptic();
      renderSheet();
      break;
  }
});

$sheet.addEventListener('input', (event) => {
  if (event.target.id === 'sheet-comment') {
    sheet.comment = event.target.value;
    if (sheet.mode === 'reminder') $sheet.querySelector('[data-action="save"]').disabled = !sheet.comment.trim();
  }
  if (event.target.id === 'sheet-date' && event.target.value) sheet.date = event.target.value;
});

// Фізична клавіатура (Mac, iPad).
$sheet.addEventListener('keydown', (event) => {
  if (sheet.mode === 'reminder') {
    if (event.key === 'Enter' && event.target.id === 'sheet-comment') { event.preventDefault(); saveSheet(); }
    return;
  }
  if (event.target.tagName === 'INPUT') return;
  if (/^[0-9]$/.test(event.key) || event.key === ',' || event.key === '.') pressKey(event.key);
  else if (event.key === 'Backspace') pressKey('⌫');
  else if (event.key === 'Enter') saveSheet();
});

S.subscribe(() => render());

// Перемальовуємо, коли застосунок повертається з фону (могла змінитися дата).
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });

render();

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  const hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((registration) => {
    // Перевіряємо оновлення щоразу, коли застосунок повертається на екран.
    document.addEventListener('visibilitychange', () => { if (!document.hidden) registration.update(); });
  });
  // Нова версія взяла керування — перезавантажуємося один раз, щоб показати її.
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloaded) return;
    reloaded = true;
    location.reload();
  });
}
navigator.storage?.persist?.();
