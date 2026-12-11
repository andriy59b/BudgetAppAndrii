import Foundation

/// Стан цифрової клавіатури швидкого додавання. Тримає суму як рядок «1234,5».
struct AmountInput: Equatable {
    private(set) var text: String = ""

    static let maxIntegerDigits = 7

    init(text: String = "") { self.text = text }

    init(value: Decimal) {
        text = value > 0 ? UAH.number(value).replacingOccurrences(of: "\u{00A0}", with: "") : ""
    }

    var value: Decimal { UAH.parse(text) ?? 0 }
    var isEmpty: Bool { text.isEmpty }

    /// Як показувати: «1 234,5» або «0».
    var display: String {
        guard !text.isEmpty else { return "0" }
        let parts = text.split(separator: ",", omittingEmptySubsequences: false)
        let integer = UAH.number(Decimal(string: String(parts[0])) ?? 0)
        return parts.count > 1 ? integer + "," + parts[1] : integer
    }

    mutating func type(_ key: Character) {
        if key == "," || key == "." {
            guard !text.contains(",") else { return }
            text = (text.isEmpty ? "0" : text) + ","
            return
        }
        guard key.isNumber else { return }
        if let comma = text.firstIndex(of: ",") {
            guard text[text.index(after: comma)...].count < 2 else { return }
            text.append(key)
        } else {
            if text == "0" { text = "" }
            guard text.count < Self.maxIntegerDigits else { return }
            if text.isEmpty && key == "0" { text = "0"; return }
            text.append(key)
        }
    }

    mutating func backspace() {
        guard !text.isEmpty else { return }
        text.removeLast()
        if text == "0" { text = "" }
    }

    mutating func clear() { text = "" }
}
