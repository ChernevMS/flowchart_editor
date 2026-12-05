# Flowchart Editor

An offline flowchart editor for macOS. It also runs as a standalone HTML file in a browser. The interface is in Russian.

- Keep multiple sheets on a workspace grid. Drag a sheet by its title to an empty cell or drop it on another sheet to exchange positions. Pan the workspace with two fingers on the trackpad. Click a thumbnail or sheet to edit it, drag thumbnails to change their order, or use the overview to fit all sheets.
- Add blocks on an adjustable address grid. Row labels skip J and O and have their own margin.
- Drag a selection box or Shift-click to select multiple blocks. Move, copy, paste, or delete them together. Copying a group includes connections within it.
- Connect blocks with orthogonal lines, label branches, and drag the square handles to move line sections. Use the bend tool to add a detour to an existing line.
- Automatic routing avoids crossings. After moving blocks, the editor repairs routes that now intersect other lines or pass through blocks. If a valid route cannot be found, the blocks return to their previous positions. Manual routes can cross while editing and can be saved as JSON. Resolve highlighted crossings before exporting the active sheet as SVG or printing it on one A4 page. Saving a project writes all sheets, their names, and their grid positions to JSON.

## Build and run on macOS

Install the Xcode Command Line Tools if you do not already have them.

```sh
bash build.sh "./Flowchart Editor.app"
open "./Flowchart Editor.app"
```

The script uses the host architecture and creates a locally signed app. The minimum deployment target is macOS 12. You can also open `editor.html` directly in a modern browser.
