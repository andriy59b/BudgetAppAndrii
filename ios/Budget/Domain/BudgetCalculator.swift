import Foundation

enum BudgetStatus: Equatable {
    case ok, warning, exceeded

    var title: String {
        switch self {
        case .ok: "Ок"
        case .warning: "Увага"
        case .exceeded: "Перевищено"
        }
    }

    /// «Увага» з 80%, «Перевищено» лише коли витрачено понад ліміт.
    static func of(limit: Decimal, spent: Decimal) -> BudgetStatus {
        if spent > limit { return .exceeded }
        if limit <= 0 { return .ok }
        if spent * 5 >= limit * 4 { return .warning }
        return .ok
    }
}

struct CategoryInfo: Hashable {
    let name: String
    let symbol: String
    let colorHex: String
    let sortOrder: Int
}

struct ExpenseInfo {
    let categoryName: String?
    let date: Date
    let amount: Decimal
}

struct CategoryLine: Identifiable, Equatable {
    var id: String { name }
    let name: String
    let symbol: String
    let colorHex: String
    let limit: Decimal
    let spent: Decimal
    let status: BudgetStatus
    /// Скільки можна витрачати на день до кінця місяця; nil для минулих місяців.
    let perDay: Decimal?

    var remaining: Decimal { limit - spent }
    var ratio: Double { limit > 0 ? (spent / limit).doubleValue : (spent > 0 ? 1 : 0) }
}

enum MonthPhase { case past, current, future }

struct MonthSummary {
    let month: MonthKey
    let phase: MonthPhase
    let lines: [CategoryLine]
    /// Днів до кінця місяця, включно з сьогодні (для майбутнього місяця: усі дні).
    let daysLeft: Int
    let spentToday: Decimal
    /// Поточний місяць: денна норма мінус уже витрачене сьогодні. Майбутній: норма на день.
    let todayAllowance: Decimal?

    var totalLimit: Decimal { lines.map(\.limit).sum() }
    var totalSpent: Decimal { lines.map(\.spent).sum() }
    var totalRemaining: Decimal { totalLimit - totalSpent }
    var status: BudgetStatus { .of(limit: totalLimit, spent: totalSpent) }

    /// Категорія з найбільшою часткою витраченого (для віджета й підказок).
    var worstLine: CategoryLine? {
        lines.filter { $0.spent > 0 }.max { $0.ratio < $1.ratio }
    }
}

enum BudgetCalculator {
    static let uncategorizedName = "Без категорії"

    static func phase(of month: MonthKey, today: Date, calendar: Calendar = Kyiv.calendar) -> MonthPhase {
        let current = MonthKey(date: today, calendar: calendar)
        if month < current { return .past }
        if month > current { return .future }
        return .current
    }

    static func daysLeft(in month: MonthKey, today: Date, calendar: Calendar = Kyiv.calendar) -> Int {
        switch phase(of: month, today: today, calendar: calendar) {
        case .past: return 0
        case .future: return month.numberOfDays(calendar: calendar)
        case .current:
            let day = calendar.component(.day, from: today)
            return month.numberOfDays(calendar: calendar) - day + 1
        }
    }

    /// Денна норма, округлена вниз до гривні.
    static func perDay(remaining: Decimal, days: Int) -> Decimal {
        guard days > 0, remaining > 0 else { return 0 }
        return (remaining / Decimal(days)).rounded(scale: 0, mode: .down)
    }

    static func summary(
        month: MonthKey,
        today: Date = Date(),
        categories: [CategoryInfo],
        limits: [String: Decimal],
        expenses: [ExpenseInfo],
        calendar: Calendar = Kyiv.calendar
    ) -> MonthSummary {
        let phase = phase(of: month, today: today, calendar: calendar)
        let days = daysLeft(in: month, today: today, calendar: calendar)
        let todayStart = calendar.startOfDay(for: today)
        let todayEnd = calendar.date(byAdding: .day, value: 1, to: todayStart)!
        // Для денної норми поточного місяця беремо витрати до сьогодні, щоб норма не «стрибала» протягом дня.
        let cutoff = phase == .current ? todayStart : month.endDate(calendar: calendar)

        let known = Set(categories.map(\.name))
        var spent: [String: Decimal] = [:]
        var spentBeforeCutoff: [String: Decimal] = [:]
        var spentToday: Decimal = 0

        for expense in expenses where month.contains(expense.date, calendar: calendar) {
            let key = expense.categoryName.flatMap { known.contains($0) ? $0 : nil } ?? uncategorizedName
            spent[key, default: 0] += expense.amount
            if expense.date < cutoff { spentBeforeCutoff[key, default: 0] += expense.amount }
            if expense.date >= todayStart && expense.date < todayEnd { spentToday += expense.amount }
        }

        var all = categories.sorted { $0.sortOrder < $1.sortOrder }
        if spent[uncategorizedName] != nil {
            all.append(CategoryInfo(name: uncategorizedName, symbol: "questionmark.circle.fill", colorHex: "8E8E93", sortOrder: .max))
        }

        let lines: [CategoryLine] = all.compactMap { category in
            let limit = limits[category.name] ?? 0
            let categorySpent = spent[category.name] ?? 0
            guard limit > 0 || categorySpent > 0 else { return nil }
            let before = spentBeforeCutoff[category.name] ?? 0
            return CategoryLine(
                name: category.name,
                symbol: category.symbol,
                colorHex: category.colorHex,
                limit: limit,
                spent: categorySpent,
                status: .of(limit: limit, spent: categorySpent),
                perDay: phase == .past ? nil : perDay(remaining: limit - before, days: days)
            )
        }

        let allowance: Decimal?
        switch phase {
        case .past: allowance = nil
        case .future: allowance = lines.compactMap(\.perDay).sum()
        case .current: allowance = lines.compactMap(\.perDay).sum() - spentToday
        }

        return MonthSummary(
            month: month,
            phase: phase,
            lines: lines,
            daysLeft: days,
            spentToday: phase == .current ? spentToday : 0,
            todayAllowance: allowance
        )
    }
}
