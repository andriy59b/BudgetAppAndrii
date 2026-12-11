// Початкові категорії й ліміти з таблиці «Бюджет: грудень 2026 і місячний план».
// Ліміти в гривнях: грудень 2026, січень, лютий, березень 2027.

const MONTHS = ['2026-12', '2027-01', '2027-02', '2027-03'];

const CATEGORIES = [
  ['food', 'Продукти', '🛒', '#34C759', [5000, 5000, 5000, 5000]],
  ['cafe', 'Кафе й ресторани', '☕', '#FF9F0A', [0, 0, 2000, 2000]],
  ['transport', 'Транспорт', '🚋', '#0A84FF', [900, 600, 600, 600]],
  ['comms', "Зв'язок", '📶', '#64D2FF', [0, 270, 270, 270]],
  ['haircut', 'Стрижки', '✂️', '#BF5AF2', [200, 800, 800, 800]],
  ['sport', 'Спорт', '🏃', '#30D158', [0, 0, 1000, 1000]],
  ['hygiene', 'Гігієна', '🧴', '#5AC8FA', [0, 0, 500, 500]],
  ['unexpected', 'Непередбачені', '🩹', '#FF453A', [0, 0, 1000, 1000]],
  ['gifts', 'Подарунки', '🎁', '#FF375F', [3050, 0, 1000, 2500]],
  ['events', 'Свята й події', '🎉', '#FFD60A', [1500, 4158, 0, 0]],
  ['health', "Здоров'я", '💊', '#FF6482', [0, 0, 0, 0]],
  ['other', 'Інше', '📦', '#8E8E93', [1000, 0, 0, 0]],
];

export function seedState() {
  const limits = {};
  for (const month of MONTHS) limits[month] = {};
  const categories = CATEGORIES.map(([id, name, icon, color, amounts], order) => {
    amounts.forEach((uah, i) => { if (uah > 0) limits[MONTHS[i]][id] = uah * 100; });
    return { id, name, icon, color, order, archived: false };
  });
  return { version: 1, categories, limits, expenses: [] };
}
