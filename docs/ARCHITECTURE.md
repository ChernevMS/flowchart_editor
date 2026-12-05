# Architecture

The source HTML and CSS live in src/editor.html. scripts/build.mjs assembles the sources in dependency order into a classic script. This supports file URLs without a server or module loader. SHA-256 protects the inline script in the content security policy. The browser and Pages builds match byte for byte. The desktop copy additionally permits Tauri's local IPC transport.

| Code | Responsibility |
| --- | --- |
| model, validation, geometry | Shapes, dimensions, grid, project migration, validated references, hit and segment calculations |
| state, session, history | Active sheet, commands, selection and bounded undo/redo |
| pathfinding, routing | Orthogonal candidates, visibility-grid A*, connection host order, crossing detection and repair |
| render, workspace | SVG, preview generation, placement, camera and anchored zoom |
| inspector, commands, interaction, bootstrap | Accessible controls, pointer and keyboard events |
| localization, locales | Shared keys, parameters, plural forms, language selection |
| files, autosave, platform | Validated import, per-sheet export, recovery, debounced writes and host messages |
| App.swift, DraftStore.swift, Icon.swift | AppKit, constrained WKWebView, system menus, atomic files, print-to-PDF and appearance-aware icons |
| src-tauri | Windows/Linux host, allowlisted local navigation, one application capability, system file dialogs and window state |

Existing short, legal routes retain priority. A fallback searches obstacle boundaries and line offsets. The path state includes its arrival axis, so a bend has a distinct cost. Stable traversal order and finite work budgets bound the search. Manual paths and host-line joins use their saved points. Dense layouts can exceed the budget and require simplification before graphical export. Model-keyed caching avoids recomputing unchanged routes during selection, status updates and thumbnail rendering.

macOS keeps the primary autosave path of 2.1.3. The draft store locks the directory's writer, compares the current file to the last snapshot, rotates previous generations and atomically replaces the primary. Recovery preserves damaged bytes. Web storage similarly writes backups before replacing the primary key. Each setItem is atomic; a sequence of storage-key operations is not a cross-process transaction. Close and visibility hooks flush pending changes. A force-kill can lose the last debounce interval.

Privileged views load bundled content only. JSON values are validated and rendered as text or constrained SVG attributes. macOS prints a single generated SVG in a separate nonpersistent WebView with scripting disabled. Tauri opens a system print dialog for a printable copy of the active SVG. The shared frontend has no remote fonts, telemetry, server or CDN.
