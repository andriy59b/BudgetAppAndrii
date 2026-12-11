import Foundation

extension Decimal {
    func rounded(scale: Int = 0, mode: NSDecimalNumber.RoundingMode = .plain) -> Decimal {
        var value = self
        var result = Decimal()
        NSDecimalRound(&result, &value, scale, mode)
        return result
    }

    var doubleValue: Double { NSDecimalNumber(decimal: self).doubleValue }
}

extension Sequence where Element == Decimal {
    func sum() -> Decimal { reduce(Decimal.zero) { $0 + $1 } }
}

/// Форматування гривні: «1 234 грн», «12,50 грн», «−300 грн».
enum UAH {
    private static let formatter: NumberFormatter = {
        let formatter = NumberFormatter()
        formatter.locale = Kyiv.locale
        formatter.numberStyle = .decimal
        formatter.usesGroupingSeparator = true
        formatter.groupingSize = 3
        formatter.groupingSeparator = "\u{00A0}"
        formatter.decimalSeparator = ","
        formatter.minusSign = "−"
        formatter.minimumFractionDigits = 0
        formatter.maximumFractionDigits = 2
        return formatter
    }()

    static func number(_ value: Decimal) -> String {
        formatter.string(from: NSDecimalNumber(decimal: value)) ?? "\(value)"
    }

    static func format(_ value: Decimal) -> String {
        number(value) + "\u{00A0}грн"
    }

    /// Розбирає суму з тексту: «1 234,50», «1234.5», «-300 грн», «UAH 99,00».
    static func parse(_ text: String) -> Decimal? {
        var cleaned = ""
        for character in text {
            if character.isNumber {
                cleaned.append(character)
            } else if character == "," || character == "." {
                cleaned.append(".")
            }
        }
        // Якщо роздільників кілька, дробовим вважаємо лише останній.
        if let last = cleaned.lastIndex(of: ".") {
            let integer = cleaned[..<last].replacingOccurrences(of: ".", with: "")
            cleaned = integer + cleaned[last...]
        }
        guard !cleaned.isEmpty, cleaned != ".",
              let value = Decimal(string: cleaned, locale: Locale(identifier: "en_US_POSIX"))
        else { return nil }
        return value.rounded(scale: 2)
    }
}
