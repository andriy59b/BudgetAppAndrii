import SwiftData
import SwiftUI

/// Редагування лімітів по категоріях для обраного місяця.
struct LimitsView: View {
    @Binding var month: MonthKey

    @Environment(\.modelContext) private var context
    @Query(sort: \BudgetCategory.sortOrder) private var categories: [BudgetCategory]
    @Query private var limits: [MonthlyLimit]

    @State private var confirmCopy = false

    private var total: Decimal { limits.amounts(for: month).values.sum() }

    var body: some View {
        NavigationStack {
            List {
                Section { MonthSwitcher(month: $month) }
                    .listRowBackground(Color.clear)
                Section {
                    ForEach(categories.filter { !$0.isArchived }) { category in
                        HStack(spacing: 12) {
                            CategoryIcon(symbol: category.symbol, colorHex: category.colorHex, size: 32)
                            Text(category.name)
                            Spacer()
                            TextField("0", value: binding(for: category), format: .number.grouping(.never))
                                .keyboardType(.decimalPad)
                                .multilineTextAlignment(.trailing)
                                .frame(maxWidth: 110)
                                .monospacedDigit()
                            Text("грн").foregroundStyle(.secondary)
                        }
                    }
                } footer: {
                    HStack {
                        Text("Разом")
                        Spacer()
                        Text(UAH.format(total)).font(.headline)
                    }
                    .padding(.top, 4)
                }
                Section {
                    Button("Скопіювати з попереднього місяця") { confirmCopy = true }
                } footer: {
                    Text("Оренда, комунальні, кредит і накопичення сюди не входять: вони лише в кешфлоу-плані.")
                }
            }
            .navigationTitle("Ліміти")
            .toolbarTitleDisplayMode(.inline)
            .scrollDismissesKeyboard(.interactively)
            .confirmationDialog("Замінити ліміти \(month.title) лімітами \(month.adding(months: -1).title)?",
                                isPresented: $confirmCopy, titleVisibility: .visible) {
                Button("Замінити") { copyFromPrevious() }
            }
        }
    }

    private func limit(for category: BudgetCategory, month: MonthKey) -> MonthlyLimit? {
        limits.first { $0.monthRaw == month.raw && $0.category?.persistentModelID == category.persistentModelID }
    }

    private func binding(for category: BudgetCategory) -> Binding<Decimal> {
        Binding(
            get: { limit(for: category, month: month)?.amount ?? 0 },
            set: { setLimit($0, for: category, month: month) }
        )
    }

    private func setLimit(_ amount: Decimal, for category: BudgetCategory, month: MonthKey) {
        let value = max(amount, 0)
        if let existing = limit(for: category, month: month) {
            existing.amount = value
        } else if value > 0 {
            context.insert(MonthlyLimit(monthRaw: month.raw, amount: value, category: category))
        }
        try? context.save()
    }

    private func copyFromPrevious() {
        let previous = month.adding(months: -1)
        for category in categories {
            setLimit(limit(for: category, month: previous)?.amount ?? 0, for: category, month: month)
        }
    }
}
