# Mermaid diagram

`type: "mermaid"` with `source` (Mermaid code), optional `title` and `width` (320–2000, default 900).
The editor renders the code once and caches the SVG in `cache`; keep that cache so notes, exports
and MCP can draw the diagram offline. Use `flowchart TD`, `sequenceDiagram`, `classDiagram`, etc.
Example source:

```
flowchart TD
  A[Read the problem] --> B{Resident?}
  B -->|yes| C[Translate address]
  B -->|no| D[Page fault]
```
