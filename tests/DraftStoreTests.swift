import Foundation

func tr(_ key: String) -> String { key }

@main struct DraftStoreTests {
    static func main() throws {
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
        print("DraftStore: two generations, concurrent writer, damaged bytes and size limit verified")
    }
}
