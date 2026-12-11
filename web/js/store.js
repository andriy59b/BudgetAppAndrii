// Зберігання в localStorage цього пристрою. Суми — цілі копійки.
import { seedState } from './seed.js';

const KEY = 'budget.v1';
const listeners = new Set();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch (error) {
    console.error('Не вдалося прочитати дані', error);
  }
  return seedState();
}

export let state = load();
state.planned ??= []; // поле з'явилось у v0.2
state.incomes ??= []; // v0.3: надходження (заплановані й отримані)
state.balance ??= null; // v0.3: записаний баланс {amount, date, at}
state.settings ??= { projectNorms: false }; // прогноз: лише заплановане (як у таблиці) чи ще й денні норми
state.savingsStart ??= 0; // v0.4: скільки вже було накопичено до застосунку, коп.
state.reminders ??= []; // v0.5: нагадування без суми {id, date, title, doneAt}

/** Обов'язковий платіж із назвою «Накопичення…» — це накопичення (дані, вставлені до v0.4). */
const SAVINGS_TITLE = /^накопичення/i;
for (const p of state.planned) if (!p.categoryId && p.savings === undefined && SAVINGS_TITLE.test(p.title ?? '')) p.savings = true;

export const SAVINGS = 'Накопичення';

export function setSetting(key, value) {
  state.settings[key] = value;
  commit();
}

/** Скільки в плані ще відкритого: неоплачене, неотримане, невиконані нагадування. */
export function openPlanCount() {
  return state.planned.filter((p) => !p.doneAt).length + state.incomes.filter((i) => !i.receivedAt).length
    + state.reminders.filter((r) => !r.doneAt).length;
}

/** Видаляє неоплачене заплановане, неотримані надходження й невиконані нагадування (виконане лишається). */
export function clearOpenPlan() {
  const removed = openPlanCount();
  state.planned = state.planned.filter((p) => p.doneAt);
  state.incomes = state.incomes.filter((i) => i.receivedAt);
  state.reminders = state.reminders.filter((r) => r.doneAt);
  return removed;
}

/** Назва категорії в CSV для нагадувань (рядки без суми теж стають нагадуваннями). */
export const REMINDER = 'Нагадування';

/** Назви категорії в CSV, що означають надходження. */
export const INCOME_NAMES = ['дохід', 'надходження', 'виплата'];

/** Назва групи для обов'язкових платежів поза категоріями (оренда, комунальні, кредит). */
export const FIXED = "Обов'язкові";

function commit() {
  localStorage.setItem(KEY, JSON.stringify(state));
  for (const fn of listeners) fn(state);
}

export function subscribe(fn) { listeners.add(fn); }

export function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export function categoriesById() {
  return new Map(state.categories.map((c) => [c.id, c]));
}

export function activeCategories() {
  return state.categories.filter((c) => !c.archived).sort((a, b) => a.order - b.order);
}

export function addExpense({ date, amount, categoryId, comment = '', merchant = '' }) {
  state.expenses.push({ id: newId(), date, amount, categoryId, comment, merchant, draft: false, createdAt: Date.now() });
  commit();
}

export function updateExpense(id, patch) {
  const expense = state.expenses.find((e) => e.id === id);
  if (!expense) return;
  Object.assign(expense, patch, { draft: false });
  commit();
}

export function deleteExpense(id) {
  state.expenses = state.expenses.filter((e) => e.id !== id);
  // Якщо витрата була оплатою запланованого, план знову стає невиконаним.
  for (const p of state.planned) if (p.expenseId === id) { p.doneAt = null; p.expenseId = null; }
  commit();
}

// ---------- Заплановане ----------

export function addPlanned({ date, amount, categoryId, title = '', savings = false }) {
  state.planned.push({ id: newId(), date, amount, categoryId, title, savings, doneAt: null, expenseId: null });
  commit();
}

export function updatePlanned(id, patch) {
  const item = state.planned.find((p) => p.id === id);
  if (!item) return;
  Object.assign(item, patch);
  commit();
}

export function deletePlanned(id) {
  state.planned = state.planned.filter((p) => p.id !== id);
  commit();
}

/** Позначає оплаченим. Для категорії створює витрату на вказану дату. */
export function markPlannedDone(id, date) {
  const item = state.planned.find((p) => p.id === id);
  if (!item || item.doneAt) return;
  item.doneAt = Date.now();
  item.paidDate = date;
  if (item.categoryId) {
    const expense = { id: newId(), date, amount: item.amount, categoryId: item.categoryId,
      comment: item.title, merchant: '', draft: false, createdAt: Date.now(), planId: item.id };
    state.expenses.push(expense);
    item.expenseId = expense.id;
  }
  commit();
}

export function undoPlannedDone(id) {
  const item = state.planned.find((p) => p.id === id);
  if (!item) return;
  if (item.expenseId) state.expenses = state.expenses.filter((e) => e.id !== item.expenseId);
  item.doneAt = null;
  item.paidDate = null;
  item.expenseId = null;
  commit();
}

// ---------- Нагадування ----------

export function addReminder({ date, title }) {
  state.reminders.push({ id: newId(), date, title, doneAt: null });
  commit();
}

export function updateReminder(id, patch) {
  const item = state.reminders.find((r) => r.id === id);
  if (!item) return;
  Object.assign(item, patch);
  commit();
}

export function deleteReminder(id) {
  state.reminders = state.reminders.filter((r) => r.id !== id);
  commit();
}

export function setReminderDone(id, done) {
  const item = state.reminders.find((r) => r.id === id);
  if (!item) return;
  item.doneAt = done ? Date.now() : null;
  commit();
}

// ---------- Надходження й баланс ----------

export function addIncome({ date, amount, title = '' }) {
  state.incomes.push({ id: newId(), date, amount, title, receivedAt: null, receivedDate: null });
  commit();
}

export function updateIncome(id, patch) {
  const item = state.incomes.find((i) => i.id === id);
  if (!item) return;
  Object.assign(item, patch);
  commit();
}

export function deleteIncome(id) {
  state.incomes = state.incomes.filter((i) => i.id !== id);
  commit();
}

/** Позначає надходження отриманим; amount — фактична сума (може відрізнятися від очікуваної). */
export function receiveIncome(id, date, amount) {
  const item = state.incomes.find((i) => i.id === id);
  if (!item) return;
  item.receivedAt = Date.now();
  item.receivedDate = date;
  if (amount > 0) item.amount = amount;
  commit();
}

export function unreceiveIncome(id) {
  const item = state.incomes.find((i) => i.id === id);
  if (!item) return;
  item.receivedAt = null;
  item.receivedDate = null;
  commit();
}

export function setSavingsStart(amount) {
  state.savingsStart = amount;
  commit();
}

export function setBalance(amount, date) {
  state.balance = { amount, date, at: Date.now() };
  commit();
}

/** Імпорт плану з CSV (Дата, Категорія, Сума, Коментар → назва). Дублікати пропускаються. */
export function importPlanned(items) {
  const byName = new Map(state.categories.map((c) => [c.name.toLowerCase(), c]));
  const signature = (p) => `${p.date}|${p.amount}|${p.categoryId}|${p.title}`;
  const existing = new Set(state.planned.map(signature));
  let added = 0;
  let duplicates = 0;
  const unknown = new Set();
  const incomeSig = new Set(state.incomes.map((i) => `${i.date}|${i.amount}|${i.title}`));
  let incomes = 0;
  const reminderSig = new Set(state.reminders.map((r) => `${r.date}|${r.title}`));
  let reminders = 0;
  for (const item of items) {
    const name = item.categoryName.toLowerCase();
    if (!item.amount || name === REMINDER.toLowerCase()) {
      const title = item.comment || item.categoryName || REMINDER;
      const sig = `${item.date}|${title}`;
      if (reminderSig.has(sig)) { duplicates++; continue; }
      reminderSig.add(sig);
      state.reminders.push({ id: newId(), date: item.date, title, doneAt: null });
      reminders++;
      continue;
    }
    if (INCOME_NAMES.includes(name)) {
      const sig = `${item.date}|${item.amount}|${item.comment}`;
      if (incomeSig.has(sig)) { duplicates++; continue; }
      incomeSig.add(sig);
      state.incomes.push({ id: newId(), date: item.date, amount: item.amount, title: item.comment, receivedAt: null, receivedDate: null });
      incomes++;
      continue;
    }
    let categoryId = null;
    const savings = name === SAVINGS.toLowerCase() || (name === FIXED.toLowerCase() && SAVINGS_TITLE.test(item.comment));
    if (name && name !== FIXED.toLowerCase() && !savings) {
      let category = byName.get(name);
      if (!category) {
        category = { id: newId(), name: item.categoryName, icon: '🏷️', color: '#8E8E93', order: state.categories.length, archived: false };
        state.categories.push(category);
        byName.set(name, category);
        unknown.add(item.categoryName);
      }
      categoryId = category.id;
    }
    const planned = { id: newId(), date: item.date, amount: item.amount, categoryId, title: item.comment, savings, doneAt: null, expenseId: null };
    if (existing.has(signature(planned))) { duplicates++; continue; }
    existing.add(signature(planned));
    state.planned.push(planned);
    added++;
  }
  commit();
  return { added, incomes, reminders, duplicates, unknown: [...unknown] };
}

export function limitsFor(month) { return state.limits[month] ?? {}; }

export function setLimit(month, categoryId, amount) {
  state.limits[month] ??= {};
  if (amount > 0) state.limits[month][categoryId] = amount;
  else delete state.limits[month][categoryId];
  commit();
}

export function copyLimits(from, to) {
  state.limits[to] = { ...(state.limits[from] ?? {}) };
  commit();
}

/** Імпорт рядків CSV. Невідомі категорії створюються; точні дублікати пропускаються. */
export function importExpenses(items) {
  const byName = new Map(state.categories.map((c) => [c.name.toLowerCase(), c]));
  const signature = (e) => `${e.date}|${e.amount}|${e.categoryId}|${e.comment}`;
  const existing = new Set(state.expenses.map(signature));
  let added = 0;
  let duplicates = 0;
  for (const item of items) {
    let category = null;
    if (item.categoryName) {
      category = byName.get(item.categoryName.toLowerCase());
      if (!category) {
        category = { id: newId(), name: item.categoryName, icon: '🏷️', color: '#8E8E93', order: state.categories.length, archived: false };
        state.categories.push(category);
        byName.set(category.name.toLowerCase(), category);
      }
    }
    const expense = {
      id: newId(), date: item.date, amount: item.amount, categoryId: category?.id ?? null,
      comment: item.comment, merchant: '', draft: false, createdAt: Date.now() + added,
    };
    if (existing.has(signature(expense))) { duplicates++; continue; }
    existing.add(signature(expense));
    state.expenses.push(expense);
    added++;
  }
  commit();
  return { added, duplicates };
}
