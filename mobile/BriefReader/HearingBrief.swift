import CryptoKit
import Foundation

struct HearingBrief: Decodable, Sendable {
    struct Item: Decodable, Sendable {
        let section: String
        let text: String
        let reference: String
    }

    let title: String
    let number: String
    let court: String
    let hearing: String
    let fictional: Bool
    let created: String
    let items: [Item]

    func matches(_ term: String) -> [Int] {
        let query = term.trimmingCharacters(in: .whitespacesAndNewlines)
        return items.indices.filter { index in
            let item = items[index]
            return query.isEmpty || [item.section, item.text, item.reference].contains {
                $0.localizedCaseInsensitiveContains(query)
            }
        }
    }
}

struct EncryptedBrief: Sendable {
    enum Failure: Error { case invalid, tooLarge }
    private let data: Data
    private static let limit = 1_500_000

    static func load(_ url: URL) throws -> Self {
        guard url.isFileURL else { throw Failure.invalid }
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        guard try url.resourceValues(forKeys: [.isRegularFileKey]).isRegularFile == true
        else { throw Failure.invalid }
        let handle = try FileHandle(forReadingFrom: url)
        defer { try? handle.close() }
        var data = Data()
        while let chunk = try handle.read(upToCount: 65536), !chunk.isEmpty {
            guard data.count + chunk.count <= limit else { throw Failure.tooLarge }
            data.append(chunk)
        }
        return try Self(data)
    }

    init(_ file: Data) throws {
        let prefix = Data("JURIVA-HEARING-1\n".utf8)
        guard file.count <= Self.limit, file.starts(with: prefix),
              let payload = Data(base64Encoded: Data(file.dropFirst(prefix.count))),
              payload.count > 28, payload.count <= 1_048_576 + 28
        else { throw Failure.invalid }
        data = payload
    }

    func unlock(_ raw: String) throws -> HearingBrief {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let key = Data(base64Encoded: trimmed), key.count == 32 else { throw Failure.invalid }
        // The desktop exchange helper uses a 12-byte nonce followed by ciphertext and tag.
        let sealed = try AES.GCM.SealedBox(combined: data)
        let plain = try AES.GCM.open(sealed, using: SymmetricKey(data: key),
                                     authenticating: Data("juriva-1/hearing-brief".utf8))
        let brief = try JSONDecoder().decode(HearingBrief.self, from: plain)
        guard !brief.title.isEmpty, (1...500).contains(brief.items.count) else { throw Failure.invalid }
        return brief
    }
}
