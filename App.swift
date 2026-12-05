import AppKit
import PDFKit
import UniformTypeIdentifiers
import WebKit

let appName = "Flowchart Editor"
let bridgeName = "flowchart"
let maxProjectSize = 8 * 1024 * 1024

private let dictionaries: [String: [String: Any]] = {
    var result: [String: [String: Any]] = [:]
    for lang in ["en", "ru"] {
        guard let url = Bundle.main.url(forResource: lang, withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let strings = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            fatalError("Missing bundled language: " + lang)
        }
        result[lang] = strings
    }
    return result
}()
private let systemLanguage = Locale.preferredLanguages.first?.hasPrefix("ru") == true ? "ru" : "en"
private var languageChoice = UserDefaults.standard.string(forKey: "FlowchartLanguage") ?? "system"
func tr(_ key: String) -> String {
    let lang = languageChoice == "system" ? systemLanguage : languageChoice
    return (dictionaries[lang]?[key] ?? dictionaries["en"]?[key]) as? String ?? key
}

final class MessageBridge: NSObject, WKScriptMessageHandlerWithReply {
    var receive: ((WKScriptMessage) throws -> Void)?
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        do { try receive?(message); replyHandler(true, nil) }
        catch { replyHandler(nil, error.localizedDescription) }
    }
}

final class PrintableSheet: NSObject, WKNavigationDelegate {
    static let paperSize = NSSize(width: 210 * 72 / 25.4, height: 297 * 72 / 25.4)
    private let view: WKWebView
    private let completion: (Result<Data, Error>) -> Void

    init(svg: String, completion: @escaping (Result<Data, Error>) -> Void) {
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .nonPersistent()
        configuration.defaultWebpagePreferences.allowsContentJavaScript = false
        view = WKWebView(frame: CGRect(origin: .zero, size: Self.paperSize), configuration: configuration)
        self.completion = completion
        super.init()
        view.navigationDelegate = self
        let html = """
        <!doctype html><html lang="ru"><meta charset="utf-8">
        <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'">
        <style>html,body{margin:0;padding:0;height:100%;overflow:hidden;background:white}
        svg{display:block;width:100%;height:100%}</style><body>\(svg)</body></html>
        """
        view.loadHTMLString(html, baseURL: nil)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        let pdf = WKPDFConfiguration()
        pdf.rect = CGRect(origin: .zero, size: Self.paperSize)
        webView.createPDF(configuration: pdf, completionHandler: completion)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        completion(.failure(error))
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        completion(.failure(error))
    }
}

final class AppearanceWebView: WKWebView {
    var didChangeAppearance: ((NSAppearance) -> Void)?

    override func magnify(with event: NSEvent) {
        let p = convert(event.locationInWindow, from: nil)
        let y = isFlipped ? p.y : bounds.height - p.y
        callAsyncJavaScript("""
            const viewport = document.getElementById('viewport');
            const box = viewport.getBoundingClientRect();
            if (x >= box.left && x < box.right && y >= box.top && y < box.bottom)
              zoomAt(scale * factor, [x - box.left, y - box.top]);
            """, arguments: ["x":p.x,"y":y,"factor":1 + event.magnification], in: nil, in: .page)
    }

    override func viewDidChangeEffectiveAppearance() {
        super.viewDidChangeEffectiveAppearance()
        didChangeAppearance?(effectiveAppearance)
    }
}

final class EditorApp: NSObject, NSApplicationDelegate, WKNavigationDelegate {
    private var window: NSWindow!
    private var editor: WKWebView!
    private var sheet: PrintableSheet?
    private let drafts: DraftStore
    private var currentIconIsDark: Bool?
    private let projectURL: URL
    private let editorURL = Bundle.main.url(forResource: "editor", withExtension: "html")!
    private let bridge = MessageBridge()
    #if SMOKE_TEST
    private let testDirectory: URL?
    #endif

    init(projectURL: URL) {
        self.projectURL = projectURL
        drafts = DraftStore(url: projectURL)
        #if SMOKE_TEST
        testDirectory = ProcessInfo.processInfo.environment["FLOWCHART_TEST_DIR"].map {
            URL(fileURLWithPath: $0, isDirectory: true)
        }
        #endif
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        configureMenu()
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .nonPersistent()
        let users = configuration.userContentController
        let snapshot = drafts.snapshot()
        let encoded = (try! JSONSerialization.data(withJSONObject: snapshot)).base64EncodedString()
        let javascript = """
        window.flowchartHost = Object.freeze({
          language: '\(["en","ru"].contains(languageChoice) ? languageChoice : "system")',
          systemLanguage: '\(systemLanguage)',
          draft: JSON.parse(new TextDecoder().decode(Uint8Array.from(atob('\(encoded)'), c => c.charCodeAt(0)))),
          send(action, data = '') {
            return window.webkit.messageHandlers.\(bridgeName).postMessage({action, data});
          }
        });
        """
        users.addUserScript(WKUserScript(source: javascript, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        bridge.receive = { [weak self] message in try self?.receive(message) }
        users.addScriptMessageHandler(bridge, contentWorld: .page, name: bridgeName)
        let webView = AppearanceWebView(frame: .zero, configuration: configuration)
        webView.didChangeAppearance = { [weak self] appearance in self?.updateAppIcon(for: appearance) }
        editor = webView
        editor.navigationDelegate = self
        window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 1270, height: 925),
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered, defer: false
        )
        window.title = appName
        window.titlebarAppearsTransparent = true
        window.backgroundColor = NSColor(name: nil) { appearance in
            let dark = appearance.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua
            return dark ? NSColor(srgbRed: 23/255, green: 23/255, blue: 25/255, alpha: 1) : .windowBackgroundColor
        }
        window.minSize = NSSize(width: 670, height: 430)
        window.contentView = editor
        if let screen = window.screen ?? NSScreen.main {
            window.setContentSize(NSSize(width: min(1270, screen.visibleFrame.width - 30),
                                         height: min(925, screen.visibleFrame.height - 65)))
        }
        window.center()
        window.setFrameAutosaveName("FlowchartEditorWindow")
        updateAppIcon(for: window.effectiveAppearance)
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        editor.loadFileURL(editorURL, allowingReadAccessTo: editorURL)
    }

    private func updateAppIcon(for appearance: NSAppearance) {
        let dark = appearance.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua
        guard currentIconIsDark != dark,
              let file = Bundle.main.url(forResource: dark ? "AppIconGraphite" : "AppIconLight", withExtension: "icns"),
              let image = NSImage(contentsOf: file) else { return }
        NSApp.applicationIconImage = image
        currentIconIsDark = dark
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let url = navigationAction.request.url
        decisionHandler(url?.standardizedFileURL == editorURL.standardizedFileURL ? .allow : .cancel)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        #if SMOKE_TEST
        if let testDirectory {
            checkSmokeTheme(dark: false) {
                self.checkSmokeTheme(dark: true) {
                    self.checkSmokeTheme(dark: false) {
                        NSApp.appearance = nil
                        print("AppKit and WebKit: light → dark → light verified")
                        self.runSmokeTest(in: testDirectory)
                    }
                }
            }
        }
        #endif
    }

    private func readProject(_ url: URL) throws -> String {
        let size = try url.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? 0
        guard size <= maxProjectSize else { throw EditorError.projectTooLarge }
        return try String(contentsOf: url, encoding: .utf8)
    }

    private func receive(_ message: WKScriptMessage) throws {
        guard message.webView === editor, message.frameInfo.isMainFrame,
              message.frameInfo.request.url?.standardizedFileURL == editorURL.standardizedFileURL,
              let body = message.body as? [String: String],
              let action = body["action"], let data = body["data"], data.utf8.count <= maxProjectSize * 2 else { throw EditorError.invalidMessage }
        switch action {
        case "autosave", "recoverDraft": try drafts.save(data, damaged: action == "recoverDraft")
        case "language":
            guard ["ru","en","system"].contains(data) else { throw EditorError.invalidMessage }
            languageChoice = data
            UserDefaults.standard.set(data, forKey: "FlowchartLanguage")
            configureMenu()
        case "openProject": openProject()
        case "saveProject": chooseDestination(data, ext: "json", contentType: .json)
        case "saveSVG": chooseDestination(data, ext: "svg", contentType: .svg)
        case "print": printSheet(data)
        default: break
        }
    }

    private func report(_ text: String) {
        editor.callAsyncJavaScript("showMacNotice(message)", arguments: ["message": text], in: nil, in: .page)
    }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        guard let editor, !editor.isLoading else { return .terminateNow }
        window.makeFirstResponder(nil)
        editor.callAsyncJavaScript("return draftForExit()", arguments: [:], in: nil, in: .page) { result in
            do {
                if let draft = try result.get() as? [String: Any], let text = draft["data"] as? String {
                    try self.drafts.save(text, damaged: draft["damaged"] as? Bool == true)
                }
                sender.reply(toApplicationShouldTerminate: true)
            } catch {
                let alert = NSAlert(error: error)
                alert.addButton(withTitle: tr("cancel"))
                alert.addButton(withTitle: tr("quitUnsaved"))
                sender.reply(toApplicationShouldTerminate: alert.runModal() == .alertSecondButtonReturn)
            }
        }
        return .terminateLater
    }

    private func openProject() {
        let panel = NSOpenPanel()
        panel.message = tr("chooseProject")
        panel.allowedContentTypes = [.json]
        panel.canChooseDirectories = false
        panel.allowsMultipleSelection = false
        panel.beginSheetModal(for: window) { [weak self] response in
            guard response == .OK, let self, let url = panel.url else { return }
            do {
                let contents = try self.readProject(url)
                self.editor.callAsyncJavaScript("openProjectText(contents)", arguments: ["contents": contents], in: nil, in: .page)
            } catch { self.showError(tr("openError"), error) }
        }
    }

    private func chooseDestination(_ text: String, ext: String, contentType: UTType) {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = tr("flowchart") + "." + ext
        panel.allowedContentTypes = [contentType]
        panel.canCreateDirectories = true
        panel.beginSheetModal(for: window) { [weak self] response in
            guard response == .OK, let self, let url = panel.url else { return }
            do {
                try Data(text.utf8).write(to: url, options: .atomic)
                self.report(ext == "svg" ? tr("svgSaved") : tr("saved"))
            } catch { self.showError(tr("fileError"), error) }
        }
    }

    private func printSheet(_ svg: String) {
        guard sheet == nil else { return }
        sheet = PrintableSheet(svg: svg) { [weak self] result in
            guard let self else { return }
            defer { self.sheet = nil }
            do {
                let data = try result.get()
                guard let document = PDFDocument(data: data), document.pageCount == 1 else {
                    throw EditorError.printPreparation
                }
                let info = NSPrintInfo()
                info.paperName = NSPrinter.PaperName("iso-a4")
                info.paperSize = PrintableSheet.paperSize
                info.orientation = .portrait
                info.topMargin = 0; info.bottomMargin = 0
                info.leftMargin = 0; info.rightMargin = 0
                guard let operation = document.printOperation(for: info, scalingMode: .pageScaleToFit, autoRotate: false) else {
                    throw EditorError.printPreparation
                }
                operation.jobTitle = tr("flowchart")
                operation.showsPrintPanel = true
                operation.run()
            } catch { self.showError(tr("printError"), error) }
        }
    }

    private func showError(_ title: String, _ error: Error) {
        let alert = NSAlert(error: error)
        alert.messageText = title
        alert.informativeText = error.localizedDescription
        alert.beginSheetModal(for: window)
    }

    @objc private func runEditorCommand(_ sender: NSMenuItem) {
        guard let name = sender.representedObject as? String else { return }
        editor.callAsyncJavaScript("document.getElementById(name)?.click()", arguments: ["name": name], in: nil, in: .page)
    }

    @objc private func undoInEditor() { editor.evaluateJavaScript("historyFromMenu(false)") }
    @objc private func redoInEditor() { editor.evaluateJavaScript("historyFromMenu(true)") }

    @objc private func editSelection(_ sender: NSMenuItem) {
        guard let action = sender.representedObject as? String else { return }
        editor.callAsyncJavaScript("return selectionCommand(action)", arguments: ["action": action],
                                   in: nil, in: .page) { result in
            if (try? result.get() as? Bool) != true {
                NSApp.sendAction(Selector(action + ":"), to: nil, from: sender)
            }
        }
    }

    @objc private func selectLanguage(_ sender: NSMenuItem) {
        guard let value = sender.representedObject as? String else { return }
        editor.callAsyncJavaScript("setLanguage(value)", arguments: ["value":value], in: nil, in: .page)
    }

    private func configureMenu() {
        let bar = NSMenu()
        func submenu(_ title: String) -> NSMenu {
            let item = NSMenuItem()
            bar.addItem(item)
            let menu = NSMenu(title: title)
            item.submenu = menu
            return menu
        }
        func command(_ menu: NSMenu, _ title: String, _ id: String, _ key: String,
                     modifiers: NSEvent.ModifierFlags = [.command]) {
            let item = menu.addItem(withTitle: title, action: #selector(runEditorCommand(_:)), keyEquivalent: key)
            item.keyEquivalentModifierMask = modifiers
            item.target = self
            item.representedObject = id
        }
        let application = submenu(appName)
        application.addItem(withTitle: tr("about"), action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        application.addItem(.separator())
        application.addItem(withTitle: tr("quit"), action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")

        let file = submenu(tr("file"))
        command(file, tr("addSheet"), "add-sheet", "n")
        command(file, tr("openMenu"), "open", "o")
        command(file, tr("saveMenu"), "save", "s")
        command(file, tr("svgMenu"), "svg-export", "e", modifiers: [.command, .shift])
        file.addItem(.separator())
        command(file, tr("printMenu"), "print", "p")

        let edit = submenu(tr("edit"))
        edit.addItem(withTitle: tr("undo"), action: #selector(undoInEditor), keyEquivalent: "z").target = self
        let redo = edit.addItem(withTitle: tr("redo"), action: #selector(redoInEditor), keyEquivalent: "z")
        redo.keyEquivalentModifierMask = [.command, .shift]
        redo.target = self
        edit.addItem(.separator())
        edit.addItem(withTitle: tr("cut"), action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        for (title, action, key) in [(tr("copy"), "copy", "c"), (tr("paste"), "paste", "v"),
                                      (tr("selectAll"), "selectAll", "a")] {
            let item = edit.addItem(withTitle: title, action: #selector(editSelection(_:)), keyEquivalent: key)
            item.target = self
            item.representedObject = action
        }
        let languages = submenu(tr("language"))
        for (id,title) in [("system",tr("system")),("ru","Русский"),("en","English")] {
            let item = languages.addItem(withTitle: title, action: #selector(selectLanguage(_:)), keyEquivalent: "")
            item.target = self
            item.representedObject = id
            item.state = id == languageChoice ? .on : .off
        }
        NSApp.mainMenu = bar
    }

    #if SMOKE_TEST
    private func checkSmokeTheme(dark: Bool, attempt: Int = 0, completion: @escaping () -> Void) {
        if attempt == 0 { NSApp.appearance = NSAppearance(named: dark ? .darkAqua : .aqua) }
        let query = """
        return {
            dark: matchMedia('(prefers-color-scheme: dark)').matches,
            theme: getComputedStyle(document.documentElement).colorScheme,
            paper: getComputedStyle(document.getElementById('board')).backgroundColor
        };
        """
        editor.callAsyncJavaScript(query, arguments: [:], in: nil, in: .page) { [weak self] result in
            guard let self else { exit(1) }
            if let value = try? result.get() as? [String: Any],
               value["dark"] as? Bool == dark, value["theme"] as? String == (dark ? "dark" : "light"),
               value["paper"] as? String == "rgb(255, 255, 255)", self.currentIconIsDark == dark {
                completion()
            } else if attempt < 30 {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) {
                    self.checkSmokeTheme(dark: dark, attempt: attempt + 1, completion: completion)
                }
            } else {
                fputs("Smoke test: editor appearance did not match macOS\n", stderr)
                exit(1)
            }
        }
    }

    private func runSmokeTest(in directory: URL) {
        let script = """
        const initial = state.nodes[0].text;
        selectForTest: {
          const project = JSON.parse(JSON.stringify(state));
          project.nodes[0].text = 'Проверка macOS';
          openProjectText(JSON.stringify(project));
        }
        await flushSave();
        return {initial, count: state.nodes.length, svg: svgContent()};
        """
        editor.callAsyncJavaScript(script, arguments: [:], in: nil, in: .page) { [weak self] result in
            guard let self else { exit(1) }
            do {
                guard let value = try result.get() as? [String: Any],
                      value["initial"] as? String == "До запуска",
                      value["count"] as? Int == 9, let svg = value["svg"] as? String else {
                    throw EditorError.testFailed
                }
                self.sheet = PrintableSheet(svg: svg) { response in
                    do {
                        let data = try response.get()
                        guard let pdf = PDFDocument(data: data), pdf.pageCount == 1,
                              let page = pdf.page(at: 0),
                              page.string?.contains("Проверка macOS") == true,
                              abs(page.bounds(for: .mediaBox).width - PrintableSheet.paperSize.width) < 1,
                              abs(page.bounds(for: .mediaBox).height - PrintableSheet.paperSize.height) < 1,
                              try self.readProject(self.projectURL).contains("Проверка macOS") else {
                            throw EditorError.testFailed
                        }
                        try data.write(to: directory.appendingPathComponent("native-print.pdf"))
                        print("WKWebView: project import, disk autosave and one-page A4 PDF verified")
                        exit(0)
                    } catch {
                        fputs("Smoke test: \(error)\n", stderr)
                        exit(1)
                    }
                }
            } catch {
                fputs("Smoke test: \(error)\n", stderr)
                exit(1)
            }
        }
    }
    #endif
}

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

let projectURL: URL
#if SMOKE_TEST
if let path = ProcessInfo.processInfo.environment["FLOWCHART_TEST_DIR"] {
    projectURL = URL(fileURLWithPath: path, isDirectory: true).appendingPathComponent("autosave.json")
} else {
    fatalError("FLOWCHART_TEST_DIR is required")
}
#else
projectURL = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
    .appendingPathComponent(Bundle.main.bundleIdentifier == "local.flowchart.seminar" ? "FlowchartEditor" : "FlowchartEditor-Development", isDirectory: true).appendingPathComponent("autosave.json")
#endif
let app = NSApplication.shared
let delegate = EditorApp(projectURL: projectURL)
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
