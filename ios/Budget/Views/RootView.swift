import SwiftUI

struct RootView: View {
    @State private var month: MonthKey = .current()

    var body: some View {
        TabView {
            ControlView(month: $month)
                .tabItem { Label("Контроль", systemImage: "gauge.with.dots.needle.33percent") }
            JournalView(month: $month)
                .tabItem { Label("Журнал", systemImage: "list.bullet.rectangle") }
            LimitsView(month: $month)
                .tabItem { Label("Ліміти", systemImage: "slider.horizontal.3") }
        }
    }
}
