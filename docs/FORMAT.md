# Project JSON

UTF-8 JSON, at most 8 MiB. Project documents contain sheet models. The example is a complete, importable document.

```json
{"version":2,"active":"first","sheets":[{"id":"first","name":"Main","col":0,"row":0,"model":{"version":1,"layoutVersion":2,"columns":3,"rows":12,"grid":true,"snap":true,"side":true,"nodes":[{"id":"a","type":"terminal","text":"Start","x":380,"y":90},{"id":"b","type":"action","text":"Process","x":380,"y":174}],"edges":[{"id":"ab","from":"a","to":"b","port":"bottom","points":[],"label":"","join":null,"segmentRoute":false}]}}]}
```

- A project has 1–20 sheets. Sheet IDs are unique within the project. Column and row are integers from −1000 to 1000. Names are limited to 48 characters. Old sheets without positions acquire free cells in file order.
- Each sheet has up to 250 nodes and 500 edges. Node and edge IDs are unique in their respective lists and match `^[a-zA-Z0-9_-]{1,80}$`. References resolve within the sheet.
- Coordinates are finite SVG units on a 760 × 1075 page. Block centers respect the printable margins. Grid dimensions are 1–5 columns and 1–20 rows. Default dimensions are 3 × 12.
- Node types are `terminal`, `action`, `condition`, `io`, `call` and `connector`. Text is a string of up to 160 UTF-16 code units. An edge label can contain up to 24.
- An edge starts at a node and a `bottom`, `left` or `right` port. It targets either a node or an earlier edge. For the latter, `to` is null and `join` contains the host `id`, nonnegative `segment`, fraction `t` in [0,1], and an optional `anchor` point. Requiring the host first permits loops between blocks while preventing cyclic edge-to-edge dependencies.
- An empty `points` array selects automatic routing. Up to 50 finite [x,y] waypoints can be saved. `segmentRoute` preserves a manually edited sequence.
- Version 1 top-level sheet models import into a one-sheet project. Legacy wide grids and old loop templates have explicit migrations. Saving writes version 2. Interface language, history, selection, zoom and credentials are outside the project format.
