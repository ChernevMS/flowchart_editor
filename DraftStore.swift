import Foundation

final class DraftStore {
    let url: URL
    private var expected: String?
    private var readable = false

    init(url: URL) { self.url = url }

    func read(_ file: URL) throws -> String? {
        do {
            let size = try file.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? 0
            guard size <= maxProjectSize else { throw EditorError.projectTooLarge }
            return try String(contentsOf: file, encoding: .utf8)
        } catch let error as NSError where error.domain == NSCocoaErrorDomain &&
                    error.code == NSFileReadNoSuchFileError { return nil }
    }

    private func sibling(_ name: String) -> URL {
        url.deletingLastPathComponent().appendingPathComponent(name)
    }

    func snapshot() -> [String: Any] {
        do {
            expected = try read(url)
            let result: [String: Any] = ["primary": expected as Any? ?? NSNull(),
                "previous": try read(sibling("autosave.previous.json")) as Any? ?? NSNull(),
                "older": try read(sibling("autosave.older.json")) as Any? ?? NSNull()]
            readable = true
            return result
        } catch { return ["error": error.localizedDescription] }
    }

    func save(_ data: String, damaged: Bool) throws {
        guard data.utf8.count <= maxProjectSize else { throw EditorError.projectTooLarge }
        let manager = FileManager.default
        try manager.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        let lock = open(sibling(".autosave.lock").path, O_CREAT | O_RDWR, 0o600)
        guard lock >= 0 else { throw NSError(domain: NSPOSIXErrorDomain, code: Int(errno)) }
        defer { close(lock) }
        guard flock(lock, LOCK_EX | LOCK_NB) == 0 else { throw EditorError.draftConflict }
        defer { flock(lock, LOCK_UN) }
        guard readable, try read(url) == expected else { throw EditorError.draftConflict }
        if data == expected { return }
        if let old = expected {
            if damaged {
                try Data(old.utf8).write(to: sibling("autosave.damaged-\(UUID().uuidString).json"), options: .atomic)
            } else {
                let previous = sibling("autosave.previous.json")
                if let backup = try read(previous), backup != old {
                    try Data(backup.utf8).write(to: sibling("autosave.older.json"), options: .atomic)
                }
                try Data(old.utf8).write(to: previous, options: .atomic)
            }
        }
        try Data(data.utf8).write(to: url, options: .atomic)
        expected = data
    }
}
