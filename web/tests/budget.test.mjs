import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../js/budget.js';

const NB = ' ';
const cats = [
  { id: 'food', name: 'Продукти', icon: '🛒', color: '#34C759', order: 0 },
  { id: 'transport', name: 'Транспорт', icon: '🚋', color: '#0A84FF', order: 1 },
  { id: 'cafe', name: 'Кафе й ресторани', icon: '☕', color: '#FF9F0A', order: 2 },
];
const e = (date, categoryId, uah, extra = {}) => ({ date, categoryId, amount: uah * 100, ...extra });

test('статуси: Увага з 80%, Перевищено лише понад ліміт', () => {
  assert.equal(B.statusOf(100000, 0), 'ok');
  assert.equal(B.statusOf(100000, 79900), 'ok');
  assert.equal(B.statusOf(100000, 80000), 'warning');
  assert.equal(B.statusOf(100000, 100000), 'warning');
  assert.equal(B.statusOf(100000, 100001), 'exceeded');
  assert.equal(B.statusOf(0, 0), 'ok');
  assert.equal(B.statusOf(0, 5000), 'exceeded');
});

test('дати за Києвом', () => {
  // 31.12 22:30 UTC = 01.01 00:30 за Києвом
  assert.equal(B.todayKyiv(new Date('2026-12-31T22:30:00Z')), '2027-01-01');
  assert.equal(B.todayKyiv(new Date('2026-12-11T10:00:00Z')), '2026-12-11');
  assert.equal(B.addMonths('2026-12', 1), '2027-01');
  assert.equal(B.addMonths('2027-01', -1), '2026-12');
  assert.equal(B.addMonths('2026-12', -12), '2025-12');
  assert.equal(B.daysInMonth('2027-02'), 28);
  assert.equal(B.monthTitle('2026-12'), 'Грудень 2026');
  assert.equal(B.dayTitle('2026-12-07', '2026-12-11'), 'пн, 7 грудня');
  assert.equal(B.dayTitle('2026-12-10', '2026-12-11'), 'Учора');
  assert.equal(B.shiftDay('2027-01-01', -1), '2026-12-31');
});

test('днів лишилось', () => {
  assert.equal(B.daysLeft('2026-12', '2026-12-11'), 21);
  assert.equal(B.daysLeft('2026-12', '2026-12-31'), 1);
  assert.equal(B.daysLeft('2026-12', '2027-01-05'), 0);
  assert.equal(B.daysLeft('2026-12', '2026-11-20'), 31);
});

test('підсумок поточного місяця', () => {
  const s = B.summarize({
    month: '2026-12', today: '2026-12-11', categories: cats,
    limits: { food: 500000, transport: 90000 },
    expenses: [
      e('2026-12-03', 'food', 625), e('2026-12-07', 'food', 600), e('2026-12-11', 'food', 610),
      e('2026-12-10', 'transport', 800), e('2026-11-30', 'food', 9999),
      e('2026-12-11', 'food', 5000, { draft: true }),
    ],
  });
  assert.equal(s.phase, 'current');
  assert.deepEqual(s.lines.map((l) => l.name), ['Продукти', 'Транспорт']);
  const [food, transport] = s.lines;
  assert.equal(food.spent, 183500);
  assert.equal(food.status, 'ok');
  assert.equal(food.perDay, 17900); // (5000 − 1225) / 21 = 179,76 → 179
  assert.equal(transport.status, 'warning');
  assert.equal(transport.perDay, 400);
  assert.equal(s.spentToday, 61000);
  assert.equal(s.todayAllowance, 17900 + 400 - 61000);
  assert.equal(s.worst.name, 'Транспорт');
});

test('без категорії, минулий і майбутній місяць', () => {
  const unc = B.summarize({ month: '2026-12', today: '2026-12-11', categories: cats, limits: {},
    expenses: [e('2026-12-01', null, 100)] });
  assert.deepEqual(unc.lines.map((l) => [l.name, l.status]), [[B.UNCATEGORIZED, 'exceeded']]);

  const past = B.summarize({ month: '2026-11', today: '2026-12-11', categories: cats, limits: { food: 500000 }, expenses: [] });
  assert.equal(past.todayAllowance, null);
  assert.equal(past.lines[0].perDay, null);

  const future = B.summarize({ month: '2027-02', today: '2026-12-11', categories: cats,
    limits: { food: 500000, cafe: 200000 }, expenses: [] });
  assert.equal(future.daysLeft, 28);
  assert.equal(future.todayAllowance, 17800 + 7100);
});

test('формат гривні', () => {
  assert.equal(B.formatUAH(123400), `1${NB}234${NB}грн`);
  assert.equal(B.formatUAH(1250), `12,5${NB}грн`);
  assert.equal(B.formatUAH(1205), `12,05${NB}грн`);
  assert.equal(B.formatUAH(-30000), `−300${NB}грн`);
  assert.equal(B.formatUAH(0), `0${NB}грн`);
  assert.equal(B.formatNumber(123456700), `1${NB}234${NB}567`);
});

test('розбір суми', () => {
  assert.equal(B.parseAmount('1 234,50'), 123450);
  assert.equal(B.parseAmount('1234.5'), 123450);
  assert.equal(B.parseAmount('UAH 99,00'), 9900);
  assert.equal(B.parseAmount('1,234.56'), 123456);
  assert.equal(B.parseAmount('0,1'), 10);
  assert.equal(B.parseAmount('грн'), null);
  assert.equal(B.parseAmount(''), null);
});

test('цифрова клавіатура', () => {
  let t = '';
  for (const k of '0012,345') t = B.typeKey(t, k);
  assert.equal(t, '12,34');
  assert.equal(B.inputToKop(t), 1234);
  t = B.typeKey(B.typeKey(B.typeKey(t, '⌫'), '⌫'), '⌫');
  assert.equal(t, '12');
  t = B.typeKey(B.typeKey(t, ','), ',');
  assert.equal(t, '12,');
  let big = '';
  for (const k of '123456789') big = B.typeKey(big, k);
  assert.equal(big, '1234567');
  assert.equal(B.displayInput(big), `1${NB}234${NB}567`);
  assert.equal(B.displayInput(''), '0');
  assert.equal(B.displayInput('5,'), '5,');
  assert.equal(B.kopToInput(123450), '1234,5');
});

test('CSV: експорт і повторний імпорт', () => {
  const byId = new Map(cats.map((c) => [c.id, c]));
  const csv = B.expensesToCSV([
    { ...e('2026-12-07', 'food', 600), createdAt: 2 },
    { date: '2026-12-03', categoryId: 'cafe', amount: 12550, comment: 'Кава, "лате"', createdAt: 1 },
    { ...e('2026-12-08', 'food', 1), draft: true, createdAt: 3 },
  ], byId);
  assert.equal(csv.split('\r\n')[0], 'Дата,Категорія,Сума,Коментар');
  assert.equal(csv.split('\r\n')[1], '03.12.2026,Кафе й ресторани,125.5,"Кава, ""лате"""');
  const back = B.expensesFromCSV(csv);
  assert.equal(back.skipped, 0);
  assert.deepEqual(back.items, [
    { date: '2026-12-03', categoryName: 'Кафе й ресторани', amount: 12550, comment: 'Кава, "лате"' },
    { date: '2026-12-07', categoryName: 'Продукти', amount: 60000, comment: '' },
  ]);
});

test('CSV: крапка з комою, українська кома в сумі, порожні рядки', () => {
  const text = '﻿Дата;Категорія;Сума;Коментар\n9.12.2026;Транспорт;1 234,5;Uklon\n\n;;;\nабв;Інше;10;\n';
  const r = B.expensesFromCSV(text);
  assert.deepEqual(r.items, [{ date: '2026-12-09', categoryName: 'Транспорт', amount: 123450, comment: 'Uklon' }]);
  assert.equal(r.skipped, 1);
});

test('заплановане зменшує денну норму, оплачене й обов\'язкове — ні', () => {
  const s = B.summarize({
    month: '2026-12', today: '2026-12-11', categories: cats,
    limits: { food: 500000, cafe: 0 },
    expenses: [e('2026-12-03', 'food', 625)],
    planned: [
      { date: '2026-12-24', categoryId: 'food', amount: 105000 },
      { date: '2026-12-20', categoryId: 'food', amount: 50000, doneAt: 1 },
      { date: '2026-12-31', categoryId: 'cafe', amount: 30000 },
      { date: '2026-12-22', categoryId: null, amount: 800000 },
      { date: '2027-01-23', categoryId: 'food', amount: 999900 },
    ],
  });
  const food = s.lines.find((l) => l.id === 'food');
  assert.equal(food.planned, 105000);
  assert.equal(food.status, 'ok', 'статус рахується лише за фактом');
  assert.equal(food.perDay, 15800); // (5000 − 625 − 1050) / 21 = 158,3 → 158
  const cafe = s.lines.find((l) => l.id === 'cafe');
  assert.equal(cafe.planned, 30000, 'категорія без ліміту, але з планом, показується');
  assert.equal(cafe.perDay, 0);
  assert.equal(s.fixedPlanned, 800000);
  assert.equal(s.totalPlanned, 135000);
});

test('оплата запланованого сьогодні не зменшує сьогоднішню норму', () => {
  const s = B.summarize({
    month: '2026-12', today: '2026-12-11', categories: cats,
    limits: { food: 500000, transport: 90000 },
    expenses: [e('2026-12-11', 'transport', 900, { planId: 'p1' }), e('2026-12-11', 'food', 100)],
    planned: [{ date: '2026-12-11', categoryId: 'transport', amount: 90000, doneAt: 1 }],
  });
  const transport = s.lines.find((l) => l.id === 'transport');
  assert.equal(transport.perDay, 0);
  assert.equal(s.spentToday, 10000);
  assert.equal(s.todayAllowance, 23800 - 10000); // 5000/21 = 238
});

test('баланс зараз після запису', () => {
  const anchor = { amount: 1056800, date: '2026-12-09', at: 100 };
  const b = B.currentBalance({
    anchor,
    expenses: [
      { date: '2026-12-09', amount: 1000, createdAt: 50 },   // до запису — не рахуємо
      { date: '2026-12-09', amount: 2000, createdAt: 150 },  // після запису
      { date: '2026-12-10', amount: 3000, createdAt: 10 },   // наступний день
      { date: '2026-12-08', amount: 9999, createdAt: 999 },  // раніше дати запису
    ],
    planned: [
      { categoryId: null, amount: 800000, doneAt: 200, paidDate: '2026-12-10' }, // оплачена оренда
      { categoryId: 'food', amount: 5000, doneAt: 200, paidDate: '2026-12-10' },  // уже є у витратах
      { categoryId: null, amount: 150000, doneAt: null, date: '2026-12-31' },
    ],
    incomes: [{ date: '2026-12-14', amount: 600000, receivedAt: 300, receivedDate: '2026-12-14' }, { date: '2026-12-25', amount: 2060000 }],
  });
  assert.equal(b, 1056800 - 2000 - 3000 - 800000 + 600000);
  assert.equal(B.currentBalance({ anchor: null, expenses: [], planned: [], incomes: [] }), null);
});

test('прогноз по днях: прострочене на сьогодні, мінімум до вечірнього надходження', () => {
  const { days, min } = B.projectCashflow({
    today: '2026-12-11', to: '2026-12-15', balance: 300000,
    planned: [
      { date: '2026-12-10', amount: 50000, title: 'прострочене' },
      { date: '2026-12-14', amount: 100000, title: 'оренда' },
      { date: '2026-12-20', amount: 999900, title: 'поза горизонтом' },
      { date: '2026-12-12', amount: 1, doneAt: 1 },
    ],
    incomes: [{ date: '2026-12-14', amount: 600000, title: 'виплата' }],
    normFor: () => 20000,
  });
  assert.equal(days.length, 5);
  assert.equal(days[0].items.length, 1);
  assert.equal(days[0].end, 300000 - 50000 - 20000);
  // 14-го: старт 190000; спершу щоденні 200 грн, потім виплата, і лише після неї оренда (обов'язкова)
  assert.equal(days[3].start, 190000);
  assert.equal(days[3].low, 170000);
  assert.equal(days[3].end, 190000 - 20000 + 600000 - 100000);
  assert.deepEqual(min, { day: '2026-12-14', balance: 170000 });
});

test('покупка за категорією в день виплати — до виплати', () => {
  const { days } = B.projectCashflow({
    today: '2026-12-25', to: '2026-12-25', balance: 50000,
    planned: [{ date: '2026-12-25', categoryId: 'transport', amount: 30000 }, { date: '2026-12-25', categoryId: null, amount: 543500 }],
    incomes: [{ date: '2026-12-25', amount: 2060000 }],
  });
  assert.equal(days[0].low, 20000);
  assert.equal(days[0].end, 50000 - 30000 + 2060000 - 543500);
});

test('накопичення: скільки можна відкласти, щоб до наступної виплати лишалось 500 грн', () => {
  const planned = [
    { date: '2027-01-25', categoryId: null, amount: 180500, savings: true, id: 's1' },
    { date: '2027-01-31', categoryId: null, amount: 150000 },
    { date: '2027-02-10', categoryId: 'food', amount: 400000 },
  ];
  const incomes = [{ date: '2027-01-25', amount: 2080000 }, { date: '2027-02-14', amount: 620000 }];
  const { days } = B.projectCashflow({ today: '2027-01-20', to: '2027-02-14', balance: 100000, planned, incomes });
  const advice = B.savingsAdvice({ days, item: planned[0], incomes });
  // після 25.01: 1000 + 20800 − 1805 = 19995; 31.01: 18495; 10.02: 14495 — найнижче до 14.02
  assert.equal(advice.low.balance, 1449500);
  assert.equal(advice.low.day, '2027-02-10');
  assert.equal(advice.extra, 1449500 - 50000);
  assert.equal(advice.recommended, 180500 + 1399500);
  // без наступної виплати — даних бракує
  assert.equal(B.savingsAdvice({ days, item: { date: '2027-02-20', amount: 1 }, incomes }), null);
  // забагато: рекомендація не від'ємна
  const tight = B.projectCashflow({ today: '2027-01-20', to: '2027-02-14', balance: 0,
    planned: [{ ...planned[0], amount: 2500000 }], incomes });
  const a2 = B.savingsAdvice({ days: tight.days, item: { ...planned[0], amount: 2500000 }, incomes });
  assert.ok(a2.extra < 0);
  assert.equal(a2.recommended, Math.max(0, 2500000 + a2.extra));
});

test('нагадування: місяць, прострочені з минулого, значок', () => {
  const reminders = [
    { id: 'a', date: '2026-12-14', title: 'Перевірити виплату', doneAt: null },
    { id: 'b', date: '2026-12-22', title: 'Скасувати спортзал', doneAt: null },
    { id: 'c', date: '2027-01-06', title: 'Сума на подарунок', doneAt: null },
    { id: 'd', date: '2026-11-30', title: 'Старе', doneAt: null },
    { id: 'e', date: '2026-12-05', title: 'Зроблене', doneAt: 1 },
  ];
  const dec = B.remindersFor({ reminders, month: '2026-12', today: '2026-12-14' });
  assert.deepEqual(dec.open.map((r) => r.id), ['d', 'a', 'b']);
  assert.equal(dec.open[0].overdue, true);
  assert.equal(dec.open[1].due, true);
  assert.deepEqual(dec.done.map((r) => r.id), ['e']);
  // У майбутньому місяці прострочені з минулого не показуються.
  const jan = B.remindersFor({ reminders, month: '2027-01', today: '2026-12-14' });
  assert.deepEqual(jan.open.map((r) => r.id), ['c']);
  assert.equal(B.dueReminders(reminders, '2026-12-14'), 2);
  assert.equal(B.dueReminders(reminders, '2026-12-13'), 1);
});

test('нагадування: скільки днів лишилось', () => {
  assert.equal(B.daysUntil('2026-12-11', '2026-12-11'), 'сьогодні');
  assert.equal(B.daysUntil('2026-12-12', '2026-12-11'), 'завтра');
  assert.equal(B.daysUntil('2026-12-14', '2026-12-11'), 'через 3 дні');
  assert.equal(B.daysUntil('2026-12-22', '2026-12-11'), 'через 11 днів');
  assert.equal(B.daysUntil('2027-01-06', '2026-12-11'), 'через 26 днів');
  assert.equal(B.daysUntil('2026-12-10', '2026-12-11'), 'прострочено на 1 день');
  assert.equal(B.daysUntil('2026-12-06', '2026-12-11'), 'прострочено на 5 днів');
});

test('CSV плану: рядки без суми лишаються для нагадувань, у витратах пропускаються', () => {
  const text = 'Дата,Категорія,Сума,Коментар\n22.12.2026,Нагадування,,Скасувати спортзал\n14.12.2026,,0,Перевірити виплату\n24.12.2026,Подарунки,1350,Різдво';
  const plan = B.expensesFromCSV(text, { allowZero: true });
  assert.equal(plan.items.length, 3);
  assert.equal(plan.items[0].amount, 0);
  assert.equal(plan.items[1].amount, 0);
  const expenses = B.expensesFromCSV(text);
  assert.equal(expenses.items.length, 1);
  assert.equal(expenses.skipped, 2);
});
