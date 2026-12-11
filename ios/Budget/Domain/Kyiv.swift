import Foundation

/// Календар і локаль застосунку: Europe/Kyiv, українська, тиждень з понеділка.
enum Kyiv {
    static let timeZone = TimeZone(identifier: "Europe/Kyiv")!
    static let locale = Locale(identifier: "uk_UA")
    static let calendar: Calendar = {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = timeZone
        calendar.locale = locale
        calendar.firstWeekday = 2
        return calendar
    }()
}

/// Місяць бюджету. `raw` = рік * 100 + місяць (202612), так він зберігається в SwiftData.
struct MonthKey: Hashable, Comparable, Codable {
    let year: Int
    let month: Int

    init(year: Int, month: Int) {
        self.year = year
        self.month = month
    }

    init(raw: Int) {
        self.init(year: raw / 100, month: raw % 100)
    }

    init(date: Date, calendar: Calendar = Kyiv.calendar) {
        let parts = calendar.dateComponents([.year, .month], from: date)
        self.init(year: parts.year!, month: parts.month!)
    }

    static func current(calendar: Calendar = Kyiv.calendar) -> MonthKey {
        MonthKey(date: Date(), calendar: calendar)
    }

    var raw: Int { year * 100 + month }

    func startDate(calendar: Calendar = Kyiv.calendar) -> Date {
        calendar.date(from: DateComponents(year: year, month: month, day: 1))!
    }

    /// Початок наступного місяця (межа не включається).
    func endDate(calendar: Calendar = Kyiv.calendar) -> Date {
        calendar.date(byAdding: .month, value: 1, to: startDate(calendar: calendar))!
    }

    func numberOfDays(calendar: Calendar = Kyiv.calendar) -> Int {
        calendar.range(of: .day, in: .month, for: startDate(calendar: calendar))!.count
    }

    func adding(months: Int) -> MonthKey {
        let index = year * 12 + (month - 1) + months
        return MonthKey(year: index / 12, month: index % 12 + 1)
    }

    func contains(_ date: Date, calendar: Calendar = Kyiv.calendar) -> Bool {
        date >= startDate(calendar: calendar) && date < endDate(calendar: calendar)
    }

    /// «Грудень 2026»
    var title: String {
        "\(MonthKey.names[month - 1]) \(year)"
    }

    static let names = [
        "Січень", "Лютий", "Березень", "Квітень", "Травень", "Червень",
        "Липень", "Серпень", "Вересень", "Жовтень", "Листопад", "Грудень",
    ]

    static func < (lhs: MonthKey, rhs: MonthKey) -> Bool { lhs.raw < rhs.raw }
}
