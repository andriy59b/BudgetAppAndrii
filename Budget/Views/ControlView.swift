import SwiftData
import SwiftUI

struct ControlView: View {
    @Binding var month: MonthKey

    @Query(sort: \BudgetCategory.sortOrder) private var categories: [BudgetCategory]
    @Query private var limits: [MonthlyLimit]
    @Query private var expenses: [Expense]

    @State private var showingAdd = false

    private var summary: MonthSummary {
        BudgetCalculator.summary(
            month: month,
            categories: categories.filter { !$0.isArchived }.map(\.info),
            limits: limits.amounts(for: month),
            expenses: expenses.filter { !$0.isDraft }.map(\.info)
        )
    }

    var body: some View {
        let summary = summary
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    MonthSwitcher(month: $month)
                    HeroCard(summary: summary)
                    if summary.lines.isEmpty {
                        ContentUnavailableView(
                            "Лімітів немає",
                            systemImage: "slider.horizontal.3",
                            description: Text("Задайте ліміти на вкладці «Ліміти».")
                        )
                    } else {
                        VStack(spacing: 10) {
                            ForEach(summary.lines) { line in
                                CategoryRow(line: line)
                            }
                        }
                    }
                }
                .padding(.horizontal)
                .padding(.bottom, 100)
            }
            .navigationTitle("Контроль")
            .toolbarTitleDisplayMode(.inline)
            .overlay(alignment: .bottomTrailing) {
                AddButton { showingAdd = true }
            }
            .sheet(isPresented: $showingAdd) {
                QuickAddView(defaultDate: defaultDate)
            }
        }
    }

    /// Для поточного місяця дата сьогодні; для іншого — перше число.
    private var defaultDate: Date {
        MonthKey.current() == month ? Date() : month.startDate()
    }
}

private struct HeroCard: View {
    let summary: MonthSummary

    private var caption: String {
        switch summary.phase {
        case .current: "Можна витратити сьогодні"
        case .future: "На день у цьому місяці"
        case .past: "Залишок за місяць"
        }
    }

    private var amount: Decimal {
        summary.todayAllowance ?? summary.totalRemaining
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(caption).font(.subheadline).foregroundStyle(.secondary)
            Text(UAH.format(amount))
                .font(.system(size: 48, weight: .bold, design: .rounded))
                .foregroundStyle(amount < 0 ? Color.red : Color.primary)
                .contentTransition(.numericText())
                .minimumScaleFactor(0.5)
                .lineLimit(1)
            if summary.phase == .current && summary.spentToday > 0 {
                Text("Сьогодні вже: \(UAH.format(summary.spentToday))")
                    .font(.footnote).foregroundStyle(.secondary)
            }
            ProgressBar(ratio: summary.totalLimit > 0 ? (summary.totalSpent / summary.totalLimit).doubleValue : 0,
                        color: summary.status.color)
            HStack {
                VStack(alignment: .leading) {
                    Text("Витрачено").font(.caption).foregroundStyle(.secondary)
                    Text(UAH.format(summary.totalSpent)).font(.callout.weight(.semibold))
                }
                Spacer()
                VStack(alignment: .center) {
                    Text("Ліміт").font(.caption).foregroundStyle(.secondary)
                    Text(UAH.format(summary.totalLimit)).font(.callout.weight(.semibold))
                }
                Spacer()
                VStack(alignment: .trailing) {
                    Text(summary.phase == .current ? "Днів лишилось" : "Залишок").font(.caption).foregroundStyle(.secondary)
                    Text(summary.phase == .current ? "\(summary.daysLeft)" : UAH.format(summary.totalRemaining))
                        .font(.callout.weight(.semibold))
                }
            }
        }
        .padding(20)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(.thinMaterial, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
        .accessibilityElement(children: .combine)
    }
}

private struct CategoryRow: View {
    let line: CategoryLine

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 12) {
                CategoryIcon(symbol: line.symbol, colorHex: line.colorHex)
                VStack(alignment: .leading, spacing: 2) {
                    Text(line.name).font(.headline)
                    Text("\(UAH.format(line.spent)) з \(UAH.format(line.limit))")
                        .font(.subheadline).foregroundStyle(.secondary)
                }
                Spacer()
                StatusBadge(status: line.status)
            }
            ProgressBar(ratio: line.ratio, color: line.status.color)
            HStack {
                Text(line.remaining >= 0 ? "Залишок \(UAH.format(line.remaining))" : "Понад ліміт \(UAH.format(-line.remaining))")
                    .foregroundStyle(line.remaining >= 0 ? Color.secondary : Color.red)
                Spacer()
                if let perDay = line.perDay, line.remaining > 0 {
                    Text("\(UAH.format(perDay))/день").foregroundStyle(.secondary)
                }
            }
            .font(.footnote)
        }
        .padding(14)
        .background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 18, style: .continuous)
                .strokeBorder(line.status == .ok ? Color.clear : line.status.color.opacity(0.5), lineWidth: 1)
        )
        .accessibilityElement(children: .combine)
    }
}
