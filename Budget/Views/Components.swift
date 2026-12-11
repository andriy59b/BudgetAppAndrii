import SwiftUI

extension Color {
    init(hex: String) {
        let value = UInt64(hex.trimmingCharacters(in: CharacterSet(charactersIn: "#")), radix: 16) ?? 0x8E8E93
        self.init(
            red: Double((value >> 16) & 0xFF) / 255,
            green: Double((value >> 8) & 0xFF) / 255,
            blue: Double(value & 0xFF) / 255
        )
    }
}

extension BudgetStatus {
    var color: Color {
        switch self {
        case .ok: .green
        case .warning: .yellow
        case .exceeded: .red
        }
    }
}

/// «‹ Грудень 2026 ›». Тап по назві повертає до поточного місяця.
struct MonthSwitcher: View {
    @Binding var month: MonthKey

    var body: some View {
        HStack {
            Button { month = month.adding(months: -1) } label: {
                Image(systemName: "chevron.left").frame(width: 44, height: 44)
            }
            .accessibilityLabel("Попередній місяць")
            Spacer()
            Button { month = .current() } label: {
                Text(month.title).font(.title3.weight(.semibold)).foregroundStyle(.primary)
            }
            .accessibilityHint("Повернутися до поточного місяця")
            Spacer()
            Button { month = month.adding(months: 1) } label: {
                Image(systemName: "chevron.right").frame(width: 44, height: 44)
            }
            .accessibilityLabel("Наступний місяць")
        }
        .sensoryFeedback(.selection, trigger: month)
    }
}

struct CategoryIcon: View {
    let symbol: String
    let colorHex: String
    var size: CGFloat = 40

    var body: some View {
        Image(systemName: symbol)
            .font(.system(size: size * 0.45, weight: .semibold))
            .foregroundStyle(.white)
            .frame(width: size, height: size)
            .background(Color(hex: colorHex).gradient, in: RoundedRectangle(cornerRadius: size * 0.28, style: .continuous))
            .accessibilityHidden(true)
    }
}

struct ProgressBar: View {
    let ratio: Double
    let color: Color

    var body: some View {
        GeometryReader { proxy in
            ZStack(alignment: .leading) {
                Capsule().fill(.quaternary)
                Capsule()
                    .fill(color.gradient)
                    .frame(width: proxy.size.width * min(max(ratio, 0), 1))
            }
        }
        .frame(height: 8)
        .animation(.spring(duration: 0.4), value: ratio)
    }
}

struct StatusBadge: View {
    let status: BudgetStatus

    var body: some View {
        Text(status.title)
            .font(.caption.weight(.semibold))
            .padding(.horizontal, 8)
            .padding(.vertical, 3)
            .foregroundStyle(status.color)
            .background(status.color.opacity(0.15), in: Capsule())
    }
}

/// Кругла кнопка «+» для швидкого додавання.
struct AddButton: View {
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Image(systemName: "plus")
                .font(.system(size: 28, weight: .bold))
                .foregroundStyle(.black)
                .frame(width: 68, height: 68)
                .background(Color.accentColor.gradient, in: Circle())
                .shadow(color: .accentColor.opacity(0.4), radius: 12, y: 4)
        }
        .accessibilityLabel("Додати витрату")
        .padding(20)
    }
}
