# Flowchart Editor

[Русский](README.ru.md) · [Downloads](https://github.com/ChernevMS/flowchart_editor/releases)

An offline, bilingual editor for drawing orthogonal flowcharts on A4 sheets. Open **editor.html** directly in a browser, or use the desktop app for system file dialogs and printing. Projects and labels stay on the device.

![English editor with a decision and a loop](docs/editor-en.png)

## Working with a diagram

- Create process, decision, terminator, input/output, predefined process and connector blocks. Double-click a block to edit its text. Align blocks to the address grid or move them freely.
- Draw orthogonal connectors, branch from decision ports, connect to an existing line and move or add bends. A layout that introduces an invalid crossing may be rolled back. A crowded diagram can reach the routing budget. Split it across sheets before exporting.
- Shift-click or drag a selection box. Move a group or copy and paste it with its internal connectors. Undo and redo apply to diagram and sheet operations.
- Drag a sheet by its title, exchange grid positions or reorder thumbnails. Scroll with two fingers to pan. Pinch over the canvas to zoom at the pointer. The toolbar shows Fit sheet, Fit all, minus, the current percentage and plus.
- Choose System, Русский or English in the inspector or desktop Language menu. Existing sheet names, labels and block text stay as entered.
- Save all sheets as JSON. Export the active sheet as SVG, or choose Print / PDF for A4 output. Desktop PDF availability on Windows/Linux depends on the system print service.

## Installation and platform status

| Target | Install and remove | Verification |
| --- | --- | --- |
| Browser | Download editor.html and open it locally. Delete the file to remove the editor. | Chromium, Firefox and WebKit automation on Apple Silicon and Ubuntu. Browser storage belongs to the browser profile and file origin. |
| macOS | Open the matching DMG. Drag the app to Applications for a new installation. For an existing copy follow the update guide. Quit and move the app to Trash to remove it. | AppKit/WebKit tested on an M4. Deployment target 12.0. Tests on the minimum OS and Intel hardware remain pending. |
| Windows | Candidate NSIS EXE and MSI for x64. Install one package and remove it in Installed apps. The build includes the offline WebView2 installer. | English and Russian MSI and the NSIS installer passed install, launch and uninstall on Windows Server 2022 x64. Windows 10/11 remain hardware testing targets. |
| Linux | Candidate x86_64 DEB, RPM and AppImage. Use the distribution package manager or make the AppImage executable. Uninstall through the package manager or delete the AppImage. | The GTK3 and WebKitGTK 4.1 shell passed native tests on Ubuntu 24.04 x86_64 under X11 and Wayland. See the release report for package-manager tests. |

On Debian or Ubuntu, run `sudo apt install "./downloaded file.deb"`. On Fedora, use `sudo dnf install "./downloaded file.rpm"`. Substitute the downloaded filename. For an AppImage, run `chmod +x "./downloaded file.AppImage"` and open the file. Installing missing system libraries may require a network connection.

Version 2.2.0 is a release candidate on the feature branch. The Downloads link lists published versions. Distribution and build status are recorded in the [release report](docs/REPORT.ru.md).

## Storage

macOS production uses `~/Library/Application Support/FlowchartEditor/autosave.json` and preferences for `local.flowchart.seminar`. The development build uses `FlowchartEditor-Development` and a separate bundle identifier. Browser and Tauri use the WebView or browser profile's local storage under `seminar-flowchart-v1`. Two previous generations can be recovered. If none is readable, export a separate project file. Removing a browser profile or clearing its site data removes its autosaves. Keep JSON exports of important projects.

## Build

With Node.js and Xcode Command Line Tools on a Mac, run `bash build.sh "./Flowchart Editor Dev.app"`. This creates a development app with separate storage. `npm run build` generates the standalone HTML without installing frontend dependencies. Browser tests require `npm ci` and Playwright's browsers. See [build, tests and release](docs/RELEASE.md), [architecture](docs/ARCHITECTURE.md), [JSON format](docs/FORMAT.md) and [safe macOS update](docs/UPDATE.md).
