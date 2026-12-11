import SwiftData
import SwiftUI

/// Журнал витрат обраного місяця: тап — редагувати, свайп — видалити.
struct JournalView: View {
    @Binding var month: MonthKey

    @Environment(\.modelContext) private var context
    @Query(sort: \Expense.date, order: .reverse) private var expenses: [Expense]

    @State private var showingAdd = false
    @State private var editing: Expense?
    @State private var pendingDelete: Expense?

    private var days: [(day: Date, items: [Expense])] {
        let calendar = Kyiv.calendar
        let grouped = Dictionary(grouping: expenses.filter { month.contains($0.date) }) {
            calendar.startOfDay(for: $0.date)
        }
        return grouped
            .map { entry in
                (day: entry.key, items: entry.value.sorted { a, b in (a.date, a.createdAt) > (b.date, b.createdAt) })
            }
            .sorted { $0.day > $1.day }
    }

    var body: some View {
        let days = days
        NavigationStack {
            List {
                Section { MonthSwitcher(month: $month) }
                    .listRowBackground(Color.clear)
                if days.isEmpty {
                    ContentUnavailableView("Витрат ще немає", systemImage: "tray",
                                           description: Text("Натисніть «+», щоб додати першу."))
                        .listRowBackground(Color.clear)
                }
                ForEach(days, id: \.day) { group in
                    Section {
                        ForEach(group.items) { expense in
                            ExpenseRow(expense: expense)
                                .contentShape(Rectangle())
                                .onTapGesture { editing = expense }
                                .swipeActions(edge: .trailing, allowsFullSwipe: false) {
                                    Button(role: .destructive) { pendingDelete = expense } label: {
                                        Label("Видалити", systemImage: "trash")
                                    }
                                }
                        }
                    } header: {
                        HStack {
                            Text(dayTitle(group.day))
                            Spacer()
                            Text(UAH.format(group.items.map(\.amount).sum()))
                        }
                    }
                }
            }
            .navigationTitle("Журнал")
            .toolbarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .primaryAction) {
                    Button { showingAdd = true } label: { Image(systemName: "plus") }
                        .accessibilityLabel("Додати витрату")
                }
            }
            .sheet(isPresented: $showingAdd) {
                QuickAddView(defaultDate: MonthKey.current() == month ? Date() : month.startDate())
            }
            .sheet(item: $editing) { expense in
                QuickAddView(editing: expense)
            }
            .confirmationDialog(
                "Видалити витрату?",
                isPresented: Binding(get: { pendingDelete != nil }, set: { if !$0 { pendingDelete = nil } }),
                titleVisibility: .visible,
                presenting: pendingDelete
            ) { expense in
                Button("Видалити \(UAH.format(expense.amount))", role: .destructive) {
                    context.delete(expense)
                    try? context.save()
                }
            }
        }
    }

    private func dayTitle(_ day: Date) -> String {
        let calendar = Kyiv.calendar
        if calendar.isDateInToday(day) { return "Сьогодні" }
        if calendar.isDateInYesterday(day) { return "Учора" }
        let style = Date.FormatStyle(locale: Kyiv.locale, calendar: calendar, timeZone: Kyiv.timeZone)
        return day.formatted(style.weekday(.abbreviated).day().month(.wide))
    }
}

private struct ExpenseRow: View {
    let expense: Expense

    var body: some View {
        HStack(spacing: 12) {
            CategoryIcon(
                symbol: expense.category?.symbol ?? "questionmark.circle.fill",
                colorHex: expense.category?.colorHex ?? "8E8E93",
                size: 36
            )
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 6) {
                    Text(expense.category?.name ?? BudgetCalculator.uncategorizedName)
                    if expense.isDraft {
                        Text("чернетка").font(.caption2.weight(.semibold))
                            .padding(.horizontal, 6).padding(.vertical, 2)
                            .background(Color.orange.opacity(0.2), in: Capsule())
                            .foregroundStyle(Color.orange)
                    }
                }
                let note = [expense.merchant, expense.comment].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · ")
                if !note.isEmpty {
                    Text(note).font(.footnote).foregroundStyle(.secondary).lineLimit(1)
                }
            }
            Spacer()
            Text(UAH.format(expense.amount)).font(.body.weight(.semibold)).monospacedDigit()
        }
        .accessibilityElement(children: .combine)
    }
}
