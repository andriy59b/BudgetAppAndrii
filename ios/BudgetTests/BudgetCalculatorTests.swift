import XCTest
@testable import Budget

final class BudgetCalculatorTests: XCTestCase {
    private let calendar = Kyiv.calendar

    private func date(_ y: Int, _ m: Int, _ d: Int, _ h: Int = 12) -> Date {
        calendar.date(from: DateComponents(year: y, month: m, day: d, hour: h))!
    }

    private let categories = [
        CategoryInfo(name: "Продукти", symbol: "cart.fill", colorHex: "34C759", sortOrder: 0),
        CategoryInfo(name: "Транспорт", symbol: "tram.fill", colorHex: "0A84FF", sortOrder: 1),
        CategoryInfo(name: "Кафе й ресторани", symbol: "cup.and.saucer.fill", colorHex: "FF9F0A", sortOrder: 2),
    ]

    func testStatusThresholds() {
        XCTAssertEqual(BudgetStatus.of(limit: 1000, spent: 0), .ok)
        XCTAssertEqual(BudgetStatus.of(limit: 1000, spent: 799), .ok)
        XCTAssertEqual(BudgetStatus.of(limit: 1000, spent: 800), .warning)
        XCTAssertEqual(BudgetStatus.of(limit: 1000, spent: 1000), .warning, "Рівно ліміт ще не перевищення")
        XCTAssertEqual(BudgetStatus.of(limit: 1000, spent: 1000.01), .exceeded)
        XCTAssertEqual(BudgetStatus.of(limit: 0, spent: 0), .ok)
        XCTAssertEqual(BudgetStatus.of(limit: 0, spent: 50), .exceeded)
    }

    func testDaysLeft() {
        let month = MonthKey(year: 2026, month: 12)
        XCTAssertEqual(BudgetCalculator.daysLeft(in: month, today: date(2026, 12, 11)), 21)
        XCTAssertEqual(BudgetCalculator.daysLeft(in: month, today: date(2026, 12, 31)), 1)
        XCTAssertEqual(BudgetCalculator.daysLeft(in: month, today: date(2027, 1, 5)), 0)
        XCTAssertEqual(BudgetCalculator.daysLeft(in: month, today: date(2026, 11, 20)), 31)
    }

    func testCurrentMonthSummary() {
        let month = MonthKey(year: 2026, month: 12)
        let today = date(2026, 12, 11, 15)
        let expenses = [
            ExpenseInfo(categoryName: "Продукти", date: date(2026, 12, 3), amount: 625),
            ExpenseInfo(categoryName: "Продукти", date: date(2026, 12, 7), amount: 600),
            ExpenseInfo(categoryName: "Продукти", date: date(2026, 12, 11, 9), amount: 610),
            ExpenseInfo(categoryName: "Транспорт", date: date(2026, 12, 10), amount: 800),
            ExpenseInfo(categoryName: "Продукти", date: date(2026, 11, 30), amount: 9999), // інший місяць
        ]
        let summary = BudgetCalculator.summary(
            month: month, today: today, categories: categories,
            limits: ["Продукти": 5000, "Транспорт": 900], expenses: expenses
        )

        XCTAssertEqual(summary.phase, .current)
        XCTAssertEqual(summary.daysLeft, 21)
        XCTAssertEqual(summary.lines.map(\.name), ["Продукти", "Транспорт"], "Категорії без ліміту й витрат приховані")

        let food = summary.lines[0]
        XCTAssertEqual(food.spent, 1835)
        XCTAssertEqual(food.remaining, 3165)
        XCTAssertEqual(food.status, .ok)
        // Норма рахується від залишку на початок дня: (5000 − 1225) / 21 = 179,76 → 179
        XCTAssertEqual(food.perDay, 179)

        let transport = summary.lines[1]
        XCTAssertEqual(transport.status, .warning)
        XCTAssertEqual(transport.perDay, 4) // (900 − 800) / 21 = 4,76 → 4

        XCTAssertEqual(summary.spentToday, 610)
        XCTAssertEqual(summary.todayAllowance, 179 + 4 - 610)
        XCTAssertEqual(summary.worstLine?.name, "Транспорт")
    }

    func testUnknownCategoryGoesToUncategorized() {
        let summary = BudgetCalculator.summary(
            month: MonthKey(year: 2026, month: 12), today: date(2026, 12, 11),
            categories: categories, limits: [:],
            expenses: [ExpenseInfo(categoryName: nil, date: date(2026, 12, 1), amount: 100)]
        )
        XCTAssertEqual(summary.lines.map(\.name), [BudgetCalculator.uncategorizedName])
        XCTAssertEqual(summary.lines.first?.status, .exceeded)
    }

    func testPastAndFutureMonths() {
        let past = BudgetCalculator.summary(
            month: MonthKey(year: 2026, month: 11), today: date(2026, 12, 11),
            categories: categories, limits: ["Продукти": 5000], expenses: []
        )
        XCTAssertEqual(past.phase, .past)
        XCTAssertNil(past.todayAllowance)
        XCTAssertNil(past.lines.first?.perDay)

        let future = BudgetCalculator.summary(
            month: MonthKey(year: 2027, month: 2), today: date(2026, 12, 11),
            categories: categories, limits: ["Продукти": 5000, "Кафе й ресторани": 2000], expenses: []
        )
        XCTAssertEqual(future.phase, .future)
        XCTAssertEqual(future.daysLeft, 28)
        XCTAssertEqual(future.todayAllowance, 178 + 71) // 5000/28, 2000/28 вниз
    }

    func testMonthBoundaryUsesKyivTime() {
        // 01.01 00:30 за Києвом — це вже січень, хоча за UTC ще 31.12 22:30.
        let newYearNight = calendar.date(from: DateComponents(year: 2027, month: 1, day: 1, hour: 0, minute: 30))!
        XCTAssertTrue(MonthKey(year: 2027, month: 1).contains(newYearNight))
        XCTAssertFalse(MonthKey(year: 2026, month: 12).contains(newYearNight))
    }
}

final class MonthKeyTests: XCTestCase {
    func testArithmetic() {
        let december = MonthKey(year: 2026, month: 12)
        XCTAssertEqual(december.adding(months: 1), MonthKey(year: 2027, month: 1))
        XCTAssertEqual(december.adding(months: -12), MonthKey(year: 2025, month: 12))
        XCTAssertEqual(MonthKey(year: 2027, month: 1).adding(months: -1), december)
        XCTAssertEqual(december.raw, 202612)
        XCTAssertEqual(MonthKey(raw: 202703), MonthKey(year: 2027, month: 3))
        XCTAssertEqual(december.title, "Грудень 2026")
        XCTAssertEqual(MonthKey(year: 2027, month: 2).numberOfDays(), 28)
    }
}

final class MoneyTests: XCTestCase {
    func testFormat() {
        XCTAssertEqual(UAH.format(1234), "1\u{00A0}234\u{00A0}грн")
        XCTAssertEqual(UAH.format(12.5), "12,5\u{00A0}грн")
        XCTAssertEqual(UAH.format(-300), "−300\u{00A0}грн")
        XCTAssertEqual(UAH.format(0), "0\u{00A0}грн")
    }

    func testParse() {
        XCTAssertEqual(UAH.parse("1 234,50"), Decimal(string: "1234.5"))
        XCTAssertEqual(UAH.parse("1234.5"), Decimal(string: "1234.5"))
        XCTAssertEqual(UAH.parse("UAH 99,00"), 99)
        XCTAssertEqual(UAH.parse("1,234.56"), Decimal(string: "1234.56"))
        XCTAssertNil(UAH.parse("грн"))
        XCTAssertNil(UAH.parse(""))
    }

    func testAmountInput() {
        var input = AmountInput()
        "0012,345".forEach { input.type($0) }
        XCTAssertEqual(input.text, "12,34")
        XCTAssertEqual(input.value, Decimal(string: "12.34"))
        input.backspace(); input.backspace(); input.backspace()
        XCTAssertEqual(input.text, "12")
        input.type(","); input.type(",")
        XCTAssertEqual(input.text, "12,")
        "34567".forEach { input.type($0) }
        XCTAssertEqual(input.display, "12,34")

        var big = AmountInput()
        "123456789".forEach { big.type($0) }
        XCTAssertEqual(big.text, "1234567")
        XCTAssertEqual(big.display, "1\u{00A0}234\u{00A0}567")

        XCTAssertEqual(AmountInput(value: 1234.5).text, "1234,5")
        XCTAssertEqual(AmountInput(text: "").display, "0")
    }
}
