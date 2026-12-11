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
  commit();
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
