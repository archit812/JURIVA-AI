import SwiftUI
import UniformTypeIdentifiers

#if !BRIEF_TEST
@main
struct BriefReader: App {
    #if os(iOS)
    @UIApplicationDelegateAdaptor(DeviceDelegate.self) var delegate
    #endif
    var body: some Scene {
        WindowGroup {
            TabView {
                ReaderWindow().tabItem { Label("Brief", systemImage: "doc.text") }
                DeviceWorkspace().tabItem { Label("Paired case", systemImage: "iphone") }
            }
                #if os(macOS)
                .frame(minWidth: 350, minHeight: 460)
                #endif
        }
    }
}

#endif

// One session per window. Never keep a second copy of a successful key.
struct ReaderSession {
    var key = ""
    private(set) var brief: HearingBrief?
    var message = ""

    mutating func transition(to phase: ScenePhase) {
        if phase != .active { lock() }
    }

    mutating func lock() {
        key = ""
        brief = nil
        message = ""
    }

    mutating func unlock(_ encrypted: EncryptedBrief) {
        defer { key = "" }
        do {
            brief = try encrypted.unlock(key)
            message = ""
        } catch {
            brief = nil
            message = "Cannot open this copy. Check the key or ask for a fresh export."
        }
    }
}

struct ReaderWindow: View {
    @Environment(\.scenePhase) private var phase
    @State private var choosing = false
    @State private var encrypted: EncryptedBrief?
    @State private var session = ReaderSession()
    @State private var loading = false

    private func unlock() {
        guard let encrypted, phase == .active else { return }
        session.unlock(encrypted)
    }

    var body: some View {
        NavigationStack {
            if let brief = session.brief, phase == .active {
                ReadingView(brief: brief)
                    .toolbar {
                        Button(action: { session.lock() }) { Label("Lock", systemImage: "lock") }
                    }
            } else {
                ScrollView {
                    VStack(alignment: .leading, spacing: 20) {
                        Label("Juriva", systemImage: "doc.text")
                            .font(.headline).foregroundStyle(.secondary)
                        Text("Hearing brief").font(.largeTitle.bold())
                        Text("Choose the encrypted text file saved from Prepare for court on your Mac.")
                            .foregroundStyle(.secondary)
                        Button(encrypted == nil ? "Choose brief" : "Choose another brief") {
                            session.lock()
                            choosing = true
                        }
                        .disabled(loading)
                        .buttonStyle(.bordered)
                        if loading {
                            ProgressView()
                        } else if encrypted != nil {
                            SecureField("Access key", text: $session.key)
                                .textFieldStyle(.roundedBorder)
                                .autocorrectionDisabled()
                                #if os(iOS)
                                .textInputAutocapitalization(.never)
                                #endif
                                .onSubmit(unlock)
                            Button("Open offline", action: unlock)
                                .disabled(session.key.isEmpty).buttonStyle(.borderedProminent)
                            Button("Forget file") {
                                session.lock()
                                encrypted = nil
                            }
                        }
                        if !session.message.isEmpty { Text(session.message).foregroundStyle(.orange) }
                        Divider()
                        Text("This reader keeps the brief in memory. Leaving the app locks it. Forget file clears the reader, leaving the original file on your device.")
                            .foregroundStyle(.secondary).font(.footnote)
                    }
                    .frame(maxWidth: 410).padding(30)
                    .frame(maxWidth: .infinity)
                }
            }
        }
        .privacySensitive()
        .onDisappear { session.lock() }
        .onChange(of: phase) { _, state in
            session.transition(to: state)
        }
        .fileImporter(isPresented: $choosing, allowedContentTypes: [.plainText]) { result in
            guard case .success(let url) = result else {
                session.message = "File unavailable. Try choosing the brief again."
                return
            }
            encrypted = nil
            loading = true
            Task {
                defer { loading = false }
                do {
                    encrypted = try await Task.detached { try EncryptedBrief.load(url) }.value
                } catch {
                    session.message = "Choose a complete encrypted Juriva hearing brief under 1.5 MB."
                }
            }
        }
    }
}

struct ReadingView: View {
    let brief: HearingBrief
    @State private var query = ""
    @State private var large = false
    @State private var checked = Set<Int>()

    var body: some View {
        let matches = brief.matches(query)
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 18) {
                if brief.fictional {
                    Text("Fictional case").font(.caption.bold()).foregroundStyle(.orange)
                }
                Text(brief.title).font(.title.bold())
                Text([brief.number, brief.court, brief.hearing].filter { !$0.isEmpty }.joined(separator: " · "))
                    .foregroundStyle(.secondary)
                if let date = try? Date(brief.created, strategy: .iso8601.time(includingFractionalSeconds: true)) {
                    Text("Offline copy · \(date.formatted(date: .abbreviated, time: .shortened))")
                        .font(.footnote).foregroundStyle(.secondary)
                }
                TextField("Find a passage or reference", text: $query)
                    .textFieldStyle(.roundedBorder).autocorrectionDisabled()
                if matches.isEmpty { Text("No matching passages.") }
                ForEach(matches, id: \.self) { index in
                    let row = brief.items[index]
                    Divider()
                    Text(row.section).font(.subheadline.bold()).foregroundStyle(.secondary)
                    if row.section == "Hearing checklist" {
                        Toggle(row.text, isOn: Binding(
                            get: { checked.contains(index) },
                            set: { if $0 { checked.insert(index) } else { checked.remove(index) } }
                        ))
                        Text("Checkmarks clear on lock. Desktop tasks stay unchanged.").font(.caption)
                    } else {
                        Text(row.text).font(large ? .title2 : .body).lineSpacing(5)
                    }
                    if !row.reference.isEmpty {
                        Label(row.reference, systemImage: "doc.text")
                            .font(.footnote).foregroundStyle(.secondary)
                    }
                }
            }
            .frame(maxWidth: 680, alignment: .leading)
            .padding(22).frame(maxWidth: .infinity)
        }
        .toolbar {
            Button { large.toggle() } label: {
                Label(large ? "Standard text" : "Larger text", systemImage: "textformat.size")
            }
        }
    }
}
