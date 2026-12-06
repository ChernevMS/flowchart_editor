import Foundation

final class DraftStore {
    let url: URL
    private var expected: String?
    private var readable = false
    private var damagedIdentity: [AnyHashable]?

    init(url: URL) { self.url = url }

    func read(_ file: URL) throws -> String? {
        do {
            let size = try file.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? 0
            guard size <= maxProjectSize else { throw EditorError.projectTooLarge }
            let handle = try FileHandle(forReadingFrom: file)
            defer { try? handle.close() }
            let bytes = try handle.read(upToCount: maxProjectSize + 1) ?? Data()
            guard bytes.count <= maxProjectSize else { throw EditorError.projectTooLarge }
            guard let text = String(data: bytes, encoding: .utf8) else {
                throw CocoaError(.fileReadInapplicableStringEncoding)
            }
            return text
        } catch let error as NSError where error.domain == NSCocoaErrorDomain &&
                    error.code == NSFileReadNoSuchFileError { return nil }
    }

    private func sibling(_ name: String) -> URL {
        url.deletingLastPathComponent().appendingPathComponent(name)
    }

    private func identity() throws -> [AnyHashable] {
        let attrs = try FileManager.default.attributesOfItem(atPath: url.path)
        return [.systemNumber, .systemFileNumber, .size, .modificationDate].compactMap {
            attrs[$0] as? AnyHashable
        }
    }

    private func damagedContents(_ error: Error) -> Bool {
        if case EditorError.projectTooLarge = error { return true }
        let cocoa = error as NSError
        return cocoa.domain == NSCocoaErrorDomain && cocoa.code == NSFileReadInapplicableStringEncodingError
    }

    private func archiveName() -> URL {
        sibling("autosave.damaged-\(UUID().uuidString).json")
    }

    func snapshot() -> [String: Any] {
        readable = false
        expected = nil
        damagedIdentity = nil
        var result: [String: Any] = [:]
        do {
            expected = try read(url)
            result["primary"] = expected as Any? ?? NSNull()
            readable = true
        } catch {
            guard damagedContents(error) else { return ["error": error.localizedDescription] }
            // Keep the original bytes on disk, including oversized or non-UTF-8 drafts.
            do { damagedIdentity = try identity(); result["invalidPrimary"] = true }
            catch { return ["error": error.localizedDescription] }
            result["primary"] = NSNull()
        }
        for name in ["previous","older"] {
            do { result[name] = try read(sibling("autosave." + name + ".json")) as Any? ?? NSNull() }
            catch { result[name] = NSNull(); result["backupError"] = error.localizedDescription }
        }
        return result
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
        if let previousIdentity = damagedIdentity {
            guard damaged, try identity() == previousIdentity else { throw EditorError.draftConflict }
            try manager.copyItem(at: url, to: archiveName())
        } else {
            guard readable, try read(url) == expected else { throw EditorError.draftConflict }
        }
        if data == expected { return }
        if let old = expected {
            if damaged {
                try Data(old.utf8).write(to: archiveName(), options: .atomic)
            } else {
                let previous = sibling("autosave.previous.json")
                let backup: String?
                do { backup = try read(previous) }
                catch where damagedContents(error) {
                    try manager.moveItem(at: previous, to: archiveName())
                    backup = nil
                }
                if let backup, backup != old {
                    try Data(backup.utf8).write(to: sibling("autosave.older.json"), options: .atomic)
                }
                try Data(old.utf8).write(to: previous, options: .atomic)
            }
        }
        try Data(data.utf8).write(to: url, options: .atomic)
        damagedIdentity = nil
        readable = true
        expected = data
    }
}

let maxProjectSize = 8 * 1024 * 1024

enum EditorError: LocalizedError {
    case projectTooLarge, printPreparation, invalidMessage, draftConflict
    #if SMOKE_TEST
    case testFailed
    #endif

    var errorDescription: String? {
        switch self {
        case .invalidMessage: return tr("invalidMessage")
        case .draftConflict: return tr("conflict")
        case .projectTooLarge: return tr("eightMB")
        case .printPreparation: return tr("pdfError")
        #if SMOKE_TEST
        case .testFailed: return "Native editor smoke test failed."
        #endif
        }
    }
}
