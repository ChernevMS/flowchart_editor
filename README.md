# Flowchart Editor

An offline flowchart editor for macOS. It also runs as a standalone HTML file in a browser. The interface is in Russian.

- Add and move flowchart blocks on an adjustable address grid. Row labels skip J and O and have their own margin.
- Connect blocks with orthogonal lines, label branches, and drag the square handles on a selected line to adjust its route. Automatic routes avoid intersecting other lines, and the editor rejects edits that introduce new crossings.
- Save editable projects as JSON. Export SVG or print one diagram per A4 page.

## Build and run on macOS

Install the Xcode Command Line Tools if you do not already have them.

```sh
bash build.sh "./Flowchart Editor.app"
open "./Flowchart Editor.app"
```

The script uses the host architecture and creates a locally signed app. The minimum deployment target is macOS 12. You can also open `editor.html` directly in a modern browser.
