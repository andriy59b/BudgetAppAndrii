import Foundation
import SwiftData

@Model
final class BudgetCategory {
    var name: String
    /// Назва SF Symbol.
    var symbol: String
    var colorHex: String
    var sortOrder: Int
    var isArchived: Bool = false

    @Relationship(deleteRule: .nullify, inverse: \Expense.category)
    var expenses: [Expense] = []

    @Relationship(deleteRule: .cascade, inverse: \MonthlyLimit.category)
    var limits: [MonthlyLimit] = []

    init(name: String, symbol: String, colorHex: String, sortOrder: Int) {
        self.name = name
        self.symbol = symbol
        self.colorHex = colorHex
        self.sortOrder = sortOrder
    }

    var info: CategoryInfo {
        CategoryInfo(name: name, symbol: symbol, colorHex: colorHex, sortOrder: sortOrder)
    }
}

@Model
final class Expense {
    var date: Date
    var amount: Decimal
    var comment: String
    /// Мерчант із банку (Shortcuts або виписка); для ручного вводу порожній.
    var merchant: String?
    /// Чернетка з автоматизації, яку ще треба підтвердити.
    var isDraft: Bool = false
    var createdAt: Date
    var category: BudgetCategory?

    init(date: Date, amount: Decimal, category: BudgetCategory?, comment: String = "", merchant: String? = nil, isDraft: Bool = false) {
        self.date = date
        self.amount = amount
        self.category = category
        self.comment = comment
        self.merchant = merchant
        self.isDraft = isDraft
        self.createdAt = Date()
    }

    var info: ExpenseInfo {
        ExpenseInfo(categoryName: category?.name, date: date, amount: amount)
    }
}

@Model
final class MonthlyLimit {
    /// Рік * 100 + місяць, напр. 202612.
    var monthRaw: Int
    var amount: Decimal
    var category: BudgetCategory?

    init(monthRaw: Int, amount: Decimal, category: BudgetCategory?) {
        self.monthRaw = monthRaw
        self.amount = amount
        self.category = category
    }
}

extension Array where Element == MonthlyLimit {
    /// Ліміти обраного місяця за назвою категорії.
    func amounts(for month: MonthKey) -> [String: Decimal] {
        var result: [String: Decimal] = [:]
        for limit in self where limit.monthRaw == month.raw {
            if let name = limit.category?.name { result[name, default: 0] += limit.amount }
        }
        return result
    }
}
