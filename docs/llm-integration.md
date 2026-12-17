# LLM and agent UI integration

quikdown is built for the **model ↔ markdown ↔ human** loop: small parser for chat bubbles, rich fences for artifacts, embeddable editor for documents agents read and write.

## Quick links

| Pattern | Example | When to use |
|---------|---------|-------------|
| **AI Canvas** | [examples/ai-canvas/](../examples/ai-canvas/) | Chat + document editor; simulated or live LLM (BYOK) |
| **MCP doc copilot** | [examples/mcp-doc-host/](../examples/mcp-doc-host/) | Node bridges MCP to browser editor; 24 tools |
| **Agent tool editor** | [examples/llm-tool-editor/](../examples/llm-tool-editor/) | Function calling: `read_editor`, `write_editor`, undo, stats |
| **Stream into editor** | [examples/llm-stream-editor/](../examples/llm-stream-editor/) | Long artifact; `editor.setMarkdown(buffer)` on each chunk |
| **Parser stream** | [pages/examples/integration-llm-stream.html](../pages/examples/integration-llm-stream.html) | Tokens → `quikdown(buffer)` in a div (chat reply) |
| **Chat + markdown** | [pages/examples/integration-quikchat.html](../pages/examples/integration-quikchat.html) | [quikchat](https://github.com/deftio/quikchat) widget renders bubbles |

Run local examples: `npm run serve` → `http://localhost:6811/examples/…`

## Three surfaces

```
┌─────────────────────────────────────────────────────────────┐
│  Chat bubble     quikdown(md)        Short replies, streaming│
├─────────────────────────────────────────────────────────────┤
│  Editor canvas   QuikdownEditor      Artifacts users edit    │
├─────────────────────────────────────────────────────────────┤
│  Agent tools     getMarkdown/setMarkdown   LLM mutates doc   │
└─────────────────────────────────────────────────────────────┘
```

### 1. Render-only (parser)

```javascript
import quikdown from 'quikdown';

let buffer = '';
for await (const chunk of streamFromLLM()) {
  buffer += chunk;
  preview.innerHTML = quikdown(buffer, { lazy_linefeeds: true });
}
```

- **XSS-safe by default** — treat LLM output as untrusted.
- **Re-parse whole buffer** — parser is ~22 KB minified (~9 KB gzipped), and a 4 KB buffer parses in about 0.1 ms.

### 2. Stream into the editor

```javascript
import QuikdownEditor from 'quikdown/edit';

const editor = new QuikdownEditor('#artifact', { mode: 'split' });
let buffer = '';

for await (const chunk of streamFromLLM()) {
  buffer += chunk;
  editor.setMarkdown(buffer);
}
```

Use when the output is a **document** (spec, report, README) with fences the user may edit after generation.

See [examples/llm-stream-editor/README.md](../examples/llm-stream-editor/README.md).

### 3. Agent tool calling (editor as canvas)

Register tools with your LLM API; execute against the editor in the browser:

| Tool | Editor API |
|------|----------------|
| `read_editor` | `editor.getMarkdown()` |
| `write_editor` | `editor.setMarkdown(content)` |
| `replace_text` | get → replace first match → set |
| `extract_text` | line slice (read-only) |
| `get_stats` | word/line/char counts |
| `undo` / `redo` | `editor.undo()` / `editor.redo()` |

Use **`stream: false`** during tool-call rounds so JSON parses completely. Keep a separate message array with `tool_calls` / `tool_call_id` fields.

Reference implementation: [examples/shared/agent-tools.js](../examples/shared/agent-tools.js)  
Simulated demo: [examples/llm-tool-editor/](../examples/llm-tool-editor/)  
Live BYOK demo: [quikchat example_tool_editor.html](https://deftio.github.io/quikchat/examples/example_tool_editor.html)

Pair with the **[quikchat](https://github.com/deftio/quikchat)** chat widget for UI, or your own input component.

### 4. MCP server (Model Context Protocol)

For agents that support MCP (Cursor, Claude Desktop, VS Code Copilot, Windsurf), quikdown ships a JSON-RPC 2.0 server that exposes 24 tools over stdio:

```bash
npx quikdown-mcp --root=.          # headless + filesystem tools
```

**Path A (IDE):** Agent calls MCP tools (`markdown_to_html`, `read_file_markdown`, `write_html_to_file`, etc.) while the human edits files in their IDE as usual. No browser window.

**Path B (Doc copilot):** A Node host serves QuikdownEditor in a browser tab and bridges MCP stdio to the editor. Agent drives the same buffer the human sees — full buffer control, regex search, rendered HTML export.

| Tool group | Count | What it does |
|------------|-------|--------------|
| Headless | 6 | Parse, convert, AST/JSON, stats — no file I/O or editor |
| Filesystem | 5 | Sandboxed read/write of markdown and HTML files |
| Editor | 13 | Buffer control, regex search/replace, undo/redo, rendered export |

**Path A config:** add `npx quikdown-mcp --root=.` to your host's MCP config.

**Path B config (doc copilot, from quikdown repo after `npm run build`):**
```json
{
  "mcpServers": {
    "quikdown-doc": {
      "command": "node",
      "args": ["examples/mcp-doc-host/start-mcp.js"]
    }
  }
}
```
Opens a browser tab with QuikdownEditor; see [examples/mcp-doc-host/README.md](../examples/mcp-doc-host/README.md).

Setup guides per host: [docs/quikdown-mcp.md](quikdown-mcp.md).

Programmatic use:

```javascript
import { createMcpServer } from 'quikdown/mcp';
const mcp = createMcpServer({ root: '.' });
const result = mcp.callTool('markdown_to_html', { markdown: '# Hello' });
```

## Dependencies and footprint

| Module | Runtime deps | Minified | Gzipped |
|--------|----------------|----------|---------|
| `quikdown` | Zero | ~22 KB | ~9 KB |
| `quikdown/bd` | Zero | ~30 KB | ~11 KB |
| `quikdown/edit` | Lazy CDN for fences | ~141 KB + on-demand libs | ~40 KB |
| `quikdown_edit_standalone` | Bundled fences | ~10.2 MB | ~2.9 MB |
| `quikdown/mcp` | quikdown, quikdown_bd, quikdown_ast, quikdown_json; Node `fs`, `path`, `readline` | ~27 KB (not minified) | ~6 KB |

For **air-gapped** agent UIs, use the [standalone editor](standalone-editor.md) — highlight.js, Mermaid, DOMPurify, Leaflet, Three.js, ABCJS, Vega, Vega-Lite, Vega-Embed, and MathJax bundled.

## Framework wrappers

React and Vue patterns: [framework-integration.md](framework-integration.md)  
Full editor API: [quikdown-editor.md](quikdown-editor.md)

## Security checklist

- Default parser options for any user/LLM-visible HTML path.
- Do not set `allow_unsafe_html: true` on untrusted markdown; pass a whitelist of tag names instead ([security.md](security.md)). With `true`, raw HTML blocks and inline tags pass through unescaped.
- Sanitize or render model **chat replies** with quikdown even when the document canvas uses the editor.
- Block `javascript:` and non-image `data:` URLs (default).

## Related

- [MCP Server](quikdown-mcp.md) — tool reference, setup guides, JSON-RPC protocol
- [Architecture](architecture.md) — parser phases
- [Release process](release-process.md) — standalone ships on every release
- [Examples hub](../pages/examples/) — all interactive demos
