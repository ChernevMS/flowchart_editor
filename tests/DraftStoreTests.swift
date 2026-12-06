import Foundation

func tr(_ key: String) -> String { key }

@main struct DraftStoreTests {
    static func main() throws {
        if CommandLine.arguments.count == 3, CommandLine.arguments[1] == "--writer" {
            let store = DraftStore(url: URL(fileURLWithPath: CommandLine.arguments[2]))
            _ = store.snapshot()
            for generation in 0... {
                try store.save(String(repeating: generation.isMultiple(of: 2) ? "a" : "b", count: 65536), damaged: false)
                if generation == 0 { FileHandle.standardOutput.write(Data([1])) }
            }
            return
        }
        let fm = FileManager.default
        let dir = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try fm.createDirectory(at: dir, withIntermediateDirectories: true)
        defer { try? fm.removeItem(at: dir) }
        let url = dir.appendingPathComponent("autosave.json")
        let store = DraftStore(url: url)
        precondition(store.snapshot()["primary"] is NSNull)
        for value in ["first","second","third"] { try store.save(value, damaged: false) }
        let snapshot = store.snapshot()
        precondition(snapshot["older"] as? String == "first" && snapshot["previous"] as? String == "second")
        try Data("external".utf8).write(to: url, options: .atomic)
        do { try store.save("mine", damaged: false); fatalError("overwrote external edit") }
        catch EditorError.draftConflict {}
        let bytes = Data([0xff, 0xfe, 0xf1])
        try bytes.write(to: url)
        let recovered = DraftStore(url: url)
        precondition(recovered.snapshot()["invalidPrimary"] as? Bool == true)
        try recovered.save("recovered",damaged:true)
        let damaged = try fm.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil).first {
            $0.lastPathComponent.hasPrefix("autosave.damaged-")
        }
        let archived = try Data(contentsOf: damaged!)
        precondition(archived == bytes)
        do { try recovered.save(String(repeating:"x",count:maxProjectSize+1),damaged:false); fatalError("size limit") }
        catch EditorError.projectTooLarge {}
        let previous = dir.appendingPathComponent("autosave.previous.json")
        let older = dir.appendingPathComponent("autosave.older.json")
        try bytes.write(to: previous)
        let savedOlder = try Data(contentsOf: older)
        try recovered.save("after damaged backup", damaged: false)
        let retainedOlder = try Data(contentsOf: older)
        precondition(savedOlder == retainedOlder)
        let archives = try fm.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil)
            .filter { $0.lastPathComponent.hasPrefix("autosave.damaged-") }
        let damagedCopies = try archives.map { try Data(contentsOf: $0) }
        precondition(damagedCopies == [bytes, bytes])

        let child = Process(), signal = Pipe()
        child.executableURL = URL(fileURLWithPath: CommandLine.arguments[0])
        child.arguments = ["--writer", url.path]
        child.standardOutput = signal
        try child.run()
        precondition(signal.fileHandleForReading.readData(ofLength: 1) == Data([1]))
        precondition(kill(child.processIdentifier, SIGKILL) == 0)
        child.waitUntilExit()
        let restarted = DraftStore(url: url)
        let contents = restarted.snapshot()["primary"] as? String
        precondition(["a","b"].contains { contents == String(repeating: $0, count: 65536) })
        try restarted.save("after restart", damaged: false)
        print("DraftStore: recovery generations, corrupt bytes, conflict, size limit and killed writer verified")
    }
}
