import SwiftData
import SwiftUI

/// Швидке додавання (і редагування) витрати: сума → категорія → «Додати».
struct QuickAddView: View {
    @Environment(\.modelContext) private var context
    @Environment(\.dismiss) private var dismiss

    @Query(sort: \BudgetCategory.sortOrder) private var categories: [BudgetCategory]

    private let editing: Expense?

    @State private var input: AmountInput
    @State private var category: BudgetCategory?
    @State private var date: Date
    @State private var comment: String
    @State private var showingDetails: Bool
    @State private var keyTaps = 0
    @State private var saved = false

    init(defaultDate: Date = Date()) {
        editing = nil
        _input = State(initialValue: AmountInput())
        _category = State(initialValue: nil)
        _date = State(initialValue: defaultDate)
        _comment = State(initialValue: "")
        _showingDetails = State(initialValue: false)
    }

    init(editing expense: Expense) {
        editing = expense
        _input = State(initialValue: AmountInput(value: expense.amount))
        _category = State(initialValue: expense.category)
        _date = State(initialValue: expense.date)
        _comment = State(initialValue: expense.comment)
        _showingDetails = State(initialValue: true)
    }

    private var canSave: Bool { input.value > 0 && category != nil }

    var body: some View {
        NavigationStack {
            VStack(spacing: 14) {
                amountDisplay
                categoryChips
                if showingDetails { details }
                Spacer(minLength: 0)
                Keypad(input: $input, taps: $keyTaps)
                saveButton
            }
            .padding(.horizontal)
            .padding(.bottom, 8)
            .navigationTitle(editing == nil ? "Нова витрата" : "Редагування")
            .toolbarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Скасувати") { dismiss() }
                }
                ToolbarItem(placement: .primaryAction) {
                    Button {
                        withAnimation { showingDetails.toggle() }
                    } label: {
                        Image(systemName: showingDetails ? "calendar.badge.minus" : "calendar.badge.plus")
                    }
                    .accessibilityLabel("Дата й коментар")
                }
            }
            .sensoryFeedback(.selection, trigger: keyTaps)
            .sensoryFeedback(.selection, trigger: category?.name)
            .sensoryFeedback(.success, trigger: saved)
        }
        .presentationDetents([.large])
        .presentationDragIndicator(.visible)
    }

    private var amountDisplay: some View {
        VStack(spacing: 6) {
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Text(input.display)
                    .font(.system(size: 64, weight: .bold, design: .rounded))
                    .contentTransition(.numericText())
                    .animation(.snappy(duration: 0.15), value: input)
                    .foregroundStyle(input.isEmpty ? Color.secondary : Color.primary)
                    .minimumScaleFactor(0.4)
                    .lineLimit(1)
                Text("грн").font(.title2.weight(.semibold)).foregroundStyle(.secondary)
            }
            .accessibilityElement(children: .combine)
            .accessibilityLabel("Сума \(UAH.format(input.value))")

            HStack(spacing: 12) {
                PasteButton(payloadType: String.self) { strings in
                    guard let value = strings.lazy.compactMap(UAH.parse).first(where: { $0 > 0 }) else { return }
                    Task { @MainActor in input = AmountInput(value: value) }
                }
                .labelStyle(.titleAndIcon)
                .buttonBorderShape(.capsule)
                .controlSize(.small)

                if !showingDetails && !Kyiv.calendar.isDateInToday(date) {
                    Text(date, format: .dateTime.day().month(.wide).locale(Kyiv.locale))
                        .font(.footnote).foregroundStyle(.secondary)
                }
            }
        }
        .frame(maxWidth: .infinity)
        .padding(.top, 8)
    }

    private var categoryChips: some View {
        ScrollView {
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 104), spacing: 8)], spacing: 8) {
                ForEach(categories.filter { !$0.isArchived }) { item in
                    let selected = category?.persistentModelID == item.persistentModelID
                    Button {
                        category = item
                    } label: {
                        HStack(spacing: 6) {
                            Image(systemName: item.symbol)
                            Text(item.name).lineLimit(1).minimumScaleFactor(0.7)
                        }
                        .font(.subheadline.weight(.medium))
                        .padding(.horizontal, 10)
                        .frame(maxWidth: .infinity, minHeight: 44)
                        .foregroundStyle(selected ? Color.black : Color.primary)
                        .background(
                            selected ? AnyShapeStyle(Color(hex: item.colorHex).gradient) : AnyShapeStyle(Color(.tertiarySystemFill)),
                            in: Capsule()
                        )
                    }
                    .buttonStyle(.plain)
                    .accessibilityAddTraits(selected ? .isSelected : [])
                }
            }
        }
        .frame(maxHeight: 200)
        .scrollBounceBehavior(.basedOnSize)
    }

    private var details: some View {
        VStack(spacing: 8) {
            DatePicker("Дата", selection: $date, displayedComponents: .date)
                .environment(\.locale, Kyiv.locale)
                .environment(\.calendar, Kyiv.calendar)
            TextField("Коментар", text: $comment)
                .textFieldStyle(.roundedBorder)
                .submitLabel(.done)
        }
        .transition(.opacity.combined(with: .move(edge: .top)))
    }

    private var saveButton: some View {
        Button(action: save) {
            Text(editing == nil ? "Додати" : "Зберегти")
                .font(.title3.weight(.bold))
                .frame(maxWidth: .infinity, minHeight: 56)
        }
        .buttonStyle(.borderedProminent)
        .buttonBorderShape(.roundedRectangle(radius: 18))
        .tint(.accentColor)
        .foregroundStyle(.black)
        .disabled(!canSave)
    }

    private func save() {
        guard canSave else { return }
        if let editing {
            editing.amount = input.value
            editing.category = category
            editing.date = date
            editing.comment = comment
            editing.isDraft = false
        } else {
            context.insert(Expense(date: date, amount: input.value, category: category, comment: comment))
        }
        try? context.save()
        saved.toggle()
        // Даємо тактильному відгуку спрацювати перед закриттям.
        Task { @MainActor in
            try? await Task.sleep(for: .milliseconds(120))
            dismiss()
        }
    }
}

/// Цифрова клавіатура 3×4 з великими зонами дотику.
private struct Keypad: View {
    @Binding var input: AmountInput
    @Binding var taps: Int

    private let rows: [[String]] = [
        ["1", "2", "3"],
        ["4", "5", "6"],
        ["7", "8", "9"],
        [",", "0", "⌫"],
    ]

    var body: some View {
        Grid(horizontalSpacing: 10, verticalSpacing: 10) {
            ForEach(rows, id: \.self) { row in
                GridRow {
                    ForEach(row, id: \.self) { key in
                        Button { press(key) } label: {
                            Group {
                                if key == "⌫" {
                                    Image(systemName: "delete.left")
                                } else {
                                    Text(key)
                                }
                            }
                            .font(.system(size: 28, weight: .medium, design: .rounded))
                            .frame(maxWidth: .infinity, minHeight: 58)
                            .background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel(key == "⌫" ? "Стерти" : key == "," ? "Кома" : key)
                        .simultaneousGesture(LongPressGesture().onEnded { _ in
                            if key == "⌫" { input.clear(); taps += 1 }
                        })
                    }
                }
            }
        }
    }

    private func press(_ key: String) {
        if key == "⌫" { input.backspace() } else if let character = key.first { input.type(character) }
        taps += 1
    }
}
