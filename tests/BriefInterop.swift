import Foundation
import SwiftUI

@main
struct BriefInterop {
    struct Sample: Decodable { let key: String; let bytes: String }

    static func main() throws {
        let data = FileHandle.standardInput.readDataToEndOfFile()
        let files = try JSONDecoder().decode([Sample].self, from: data)
        let location = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".txt")
        defer { try? FileManager.default.removeItem(at: location) }
        let raw = Data(files[0].bytes.utf8)
        try raw.write(to: location, options: .atomic)
        let locked = try EncryptedBrief.load(location)
        let opened = try locked.unlock(files[0].key)
        precondition(opened.fictional && opened.title.contains("Sharma") && opened.items.count == 3)
        precondition(opened.matches("न्याय") == [0])
        precondition(opened.matches("DELIVERY REGISTER") == [0])
        precondition(opened.matches("Check the exhibit") == [1])
        precondition(opened.matches("P-1") == [2])
        precondition(opened.matches("Confidential").isEmpty)
        var session = ReaderSession()
        session.key = files[1].key
        session.unlock(locked)
        precondition(session.brief == nil && session.key.isEmpty && !session.message.isEmpty)
        for phase in [ScenePhase.inactive, .background] {
            session.key = files[0].key
            session.unlock(locked)
            precondition(session.brief != nil && session.key.isEmpty && session.message.isEmpty)
            session.transition(to: phase)
            precondition(session.brief == nil && session.key.isEmpty)
        }
        var damaged = raw
        damaged[35] = damaged[35] == 65 ? 66 : 65
        for invalid in [damaged, Data(raw.dropLast(12)), Data(raw.dropFirst()), Data(repeating: 65, count: 1_500_001)] {
            try invalid.write(to: location, options: .atomic)
            let rejected = try? EncryptedBrief.load(location).unlock(files[0].key)
            precondition(rejected == nil)
        }
        print("Swift file import, source search, Unicode, wrong key, interrupted and malformed copies, background and inactive locking passed")
    }
}
