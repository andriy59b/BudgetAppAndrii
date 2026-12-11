import Foundation
import SwiftData

/// Початкові категорії й ліміти з таблиці «Бюджет: грудень 2026 і місячний план».
enum SeedData {
    struct Seed {
        let name: String
        let symbol: String
        let colorHex: String
        /// Ліміти: грудень 2026, січень, лютий, березень 2027.
        let limits: [Decimal]
    }

    static let months = [202612, 202701, 202702, 202703]

    static let categories: [Seed] = [
        Seed(name: "Продукти", symbol: "cart.fill", colorHex: "34C759", limits: [5000, 5000, 5000, 5000]),
        Seed(name: "Кафе й ресторани", symbol: "cup.and.saucer.fill", colorHex: "FF9F0A", limits: [0, 0, 2000, 2000]),
        Seed(name: "Транспорт", symbol: "tram.fill", colorHex: "0A84FF", limits: [900, 600, 600, 600]),
        Seed(name: "Зв'язок", symbol: "antenna.radiowaves.left.and.right", colorHex: "64D2FF", limits: [0, 270, 270, 270]),
        Seed(name: "Стрижки", symbol: "scissors", colorHex: "BF5AF2", limits: [200, 800, 800, 800]),
        Seed(name: "Спорт", symbol: "figure.run", colorHex: "30D158", limits: [0, 0, 1000, 1000]),
        Seed(name: "Гігієна", symbol: "drop.fill", colorHex: "5AC8FA", limits: [0, 0, 500, 500]),
        Seed(name: "Непередбачені", symbol: "cross.case.fill", colorHex: "FF453A", limits: [0, 0, 1000, 1000]),
        Seed(name: "Подарунки", symbol: "gift.fill", colorHex: "FF375F", limits: [3050, 0, 1000, 2500]),
        Seed(name: "Свята й події", symbol: "party.popper.fill", colorHex: "FFD60A", limits: [1500, 4158, 0, 0]),
        Seed(name: "Здоров'я", symbol: "heart.fill", colorHex: "FF6482", limits: [0, 0, 0, 0]),
        Seed(name: "Інше", symbol: "ellipsis.circle.fill", colorHex: "8E8E93", limits: [1000, 0, 0, 0]),
    ]

    /// Заповнює базу, лише якщо категорій ще немає.
    @MainActor
    static func seedIfNeeded(_ context: ModelContext) {
        let count = (try? context.fetchCount(FetchDescriptor<BudgetCategory>())) ?? 0
        guard count == 0 else { return }
        for (index, seed) in categories.enumerated() {
            let category = BudgetCategory(name: seed.name, symbol: seed.symbol, colorHex: seed.colorHex, sortOrder: index)
            context.insert(category)
            for (month, amount) in zip(months, seed.limits) where amount > 0 {
                context.insert(MonthlyLimit(monthRaw: month, amount: amount, category: category))
            }
        }
        try? context.save()
    }
}
