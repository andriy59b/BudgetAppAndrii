import SwiftData
import SwiftUI

@main
struct BudgetApp: App {
    let container: ModelContainer

    init() {
        do {
            container = try ModelContainer(for: BudgetCategory.self, Expense.self, MonthlyLimit.self)
        } catch {
            fatalError("Не вдалося відкрити сховище: \(error)")
        }
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .preferredColorScheme(.dark)
                .task { SeedData.seedIfNeeded(container.mainContext) }
        }
        .modelContainer(container)
    }
}
