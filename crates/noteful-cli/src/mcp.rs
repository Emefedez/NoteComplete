#[path = "assets.rs"]
mod assets;
#[path = "design_tools.rs"]
mod design_tools;
#[path = "doc_prefabs.rs"]
mod doc_prefabs;
#[path = "drive_tools.rs"]
mod drive_tools;
#[path = "quiz_tools.rs"]
mod quiz_tools;
#[path = "edit_sessions.rs"]
mod sessions;
#[path = "mcp_storage.rs"]
mod storage;
pub(crate) use drive_tools::sign_in as drive_sign_in;
#[path = "ink_tools.rs"]
mod ink_tools;
use base64::{engine::general_purpose::STANDARD, Engine};
pub(crate) use ink_tools::convert;
#[cfg(test)]
use noteful_core::pack_notecomplete_with;
use noteful_core::{
    is_notecomplete, markdown_pages, notecomplete_audio, unpack_notecomplete, AddedAudio, Editor,
};
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    error::Error,
    io::{self, BufRead, Write},
    path::{Path, PathBuf},
    process::{Command, Stdio},
    time::SystemTime,
};

type Res<T> = Result<T, Box<dyn Error>>;
const VERSIONS: [&str; 3] = ["2025-06-18", "2025-03-26", "2024-11-05"];

pub fn serve() -> Res<()> {
    let mut server = Server::default();
    let mut out = io::stdout().lock();
    for line in io::stdin().lock().lines() {
        let line = line?;
        if line.trim().is_empty() {
            continue;
        }
        let reply = match serde_json::from_str::<Value>(&line) {
            Ok(message) => server.handle(&message),
            Err(e) => Some(
                json!({"jsonrpc":"2.0","id":null,"error":{"code":-32700,"message":e.to_string()}}),
            ),
        };
        if let Some(reply) = reply {
            writeln!(out, "{reply}")?;
            out.flush()?;
        }
    }
    Ok(())
}

#[derive(Default)]
struct Server {
    protocol: Option<&'static str>,
    notes: Vec<(PathBuf, u64, Option<SystemTime>, Editor)>,
    pdf_text: HashMap<(PathBuf, String), Vec<String>>,
    drive: drive_tools::Drive,
}

fn library() -> PathBuf {
    if let Some(dir) = std::env::var_os("NOTECOMPLETE_LIBRARY") {
        return dir.into();
    }
    let home = std::env::var_os("HOME")
        .map(PathBuf::from)
        .unwrap_or_default();
    let documents = Command::new("xdg-user-dir")
        .arg("DOCUMENTS")
        .output()
        .ok()
        .filter(|o| o.status.success())
        .map(|o| PathBuf::from(String::from_utf8_lossy(&o.stdout).trim()))
        .filter(|p| p.is_absolute())
        .unwrap_or_else(|| home.join("Documents"));
    documents.join("NoteComplete")
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum AiFormat {
    Both,
    Markdown,
    Ink,
}

fn parse_ai_format(s: &str) -> Option<AiFormat> {
    match s.trim().to_ascii_lowercase().as_str() {
        "both" | "mixed" | "auto" => Some(AiFormat::Both),
        "markdown" | "md" => Some(AiFormat::Markdown),
        "ink" | "handwriting" | "notebook" => Some(AiFormat::Ink),
        _ => None,
    }
}

pub(super) fn ai_format_setting() -> AiFormat {
    if let Ok(val) = std::env::var("NOTECOMPLETE_AI_FORMAT") {
        if let Some(fmt) = parse_ai_format(&val) {
            return fmt;
        }
    }
    if let Ok(val) = std::env::var("NOTECOMPLETE_PREFER_MARKDOWN") {
        let v = val.trim().to_ascii_lowercase();
        if matches!(v.as_str(), "1" | "true" | "yes" | "on") {
            return AiFormat::Markdown;
        }
        if matches!(v.as_str(), "0" | "false" | "no" | "off") {
            return AiFormat::Both;
        }
    }
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Some(explicit) = std::env::var_os("NOTECOMPLETE_MCP_SETTINGS") {
        candidates.push(PathBuf::from(explicit));
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(parent) = exe.parent() {
            if parent.file_name().is_some_and(|n| n == "mcp") {
                if let Some(user_data) = parent.parent() {
                    candidates.push(user_data.join("mcp-settings.json"));
                }
            }
        }
    }
    if let Some(xdg) = std::env::var_os("XDG_CONFIG_HOME") {
        candidates.push(PathBuf::from(xdg).join("notecomplete-desktop/mcp-settings.json"));
    }
    if let Some(home) = std::env::var_os("HOME") {
        let home = PathBuf::from(home);
        candidates.push(home.join(".config/notecomplete-desktop/mcp-settings.json"));
        candidates
            .push(home.join("Library/Application Support/notecomplete-desktop/mcp-settings.json"));
    }
    if let Some(appdata) = std::env::var_os("APPDATA") {
        candidates.push(PathBuf::from(appdata).join("notecomplete-desktop/mcp-settings.json"));
    }
    for path in candidates {
        if let Ok(raw) = std::fs::read_to_string(&path) {
            if let Ok(v) = serde_json::from_str::<Value>(&raw) {
                if let Some(fmt) = v
                    .get("aiFormat")
                    .and_then(Value::as_str)
                    .and_then(parse_ai_format)
                {
                    return fmt;
                }
                if let Some(pref) = v.get("preferMarkdown").and_then(Value::as_bool) {
                    return if pref {
                        AiFormat::Markdown
                    } else {
                        AiFormat::Both
                    };
                }
            }
        }
    }
    AiFormat::Both
}

fn tool(name: &str, description: &str, properties: Value, required: &[&str]) -> Value {
    json!({"name":name,"description":description,"inputSchema":{"type":"object","properties":properties,"required":required}})
}
fn tools(detail: Option<&str>) -> Vec<Value> {
    let path = json!({"type":"string","description":"Path to a .noteful, .nfedit or .notecomp file, or a Goodnotes (.goodnotes), Notability (.ntb), Rnote (.rnote) or Samsung Notes (.sdocx) notebook (read as the Noteful note it imports to)"});
    let page = json!({"type":"integer","minimum":1,"description":"Page number, starting at 1"});
    let mut list = vec![
        tool("list_notes", "List notes in a folder (default: the NoteComplete downloads folder) with title, page count and size.", json!({"folder":{"type":"string"}}), &[]),
        tool("note_outline", "Title, pages (size, PDF background, ink and typed-text counts, a text snippet) and recordings of a note.", json!({"path":path}), &["path"]),
        tool("page_text", "Typed text, PDF text, handwriting text (when written from Markdown or recognized with OCR), and audio_windows (recording timestamps for audio-synced ink on this page). If needs_page_image is true, call page_image to read the handwriting.", json!({"path":path,"page":page}), &["path","page"]),
        tool("page_audio_timeline", "Correlate audio recordings with handwritten ink timestamps on a page (or across all timed pages when page is omitted). Returns per-recording writing bursts ([start_s, end_s] and MM:SS) and whether handwriting OCR text is present or page_image is needed.", json!({"path":path,"page":{"type":"integer","minimum":1,"description":"Optional 1-based page number; omit to inspect all pages with timed ink"},"gap_seconds":{"type":"number","minimum":0,"maximum":300,"description":"Merge stroke bursts separated by at most this many seconds (default 8)"}}), &["path"]),
        tool("page_image", "PNG of one page as the reader draws it: PDF background, handwriting, highlights, images and typed text. Use it to read handwritten notes.", json!({"path":path,"page":page,"width":{"type":"integer","minimum":200,"maximum":2400,"description":"Pixel width (default 1100)"}}), &["path","page"]),
        tool("search_note", "Find words in a note's typed text and PDF text (accent- and case-insensitive). Returns pages and snippets.", json!({"path":path,"query":{"type":"string"}}), &["path","query"]),
        tool("extract_resource", "Write a note's embedded PDFs, recordings or cover image to a folder. Without `index` it lists them.", json!({"path":path,"kind":{"type":"string","enum":["pdf","audio","cover"]},"index":{"type":"integer","minimum":0},"out_dir":{"type":"string"}}), &["path","kind"]),
        tool("read_notes", "The Markdown notes kept with a note (.notecomp, .notepart or .nfedit), with the pages their <!-- page N --> markers tie sections to.", json!({"path":{"type":"string","description":"Path to a .notecomp, .notepart or .nfedit file"}}), &["path"]),
        tool("write_notes", "Add to or replace the Markdown notes kept with a note (.notecomp, .notepart or .nfedit). Pages, ink and recordings are untouched; the previous file is kept as <name>.bak. With `page`, appended text goes under a <!-- page N --> marker so it follows that page in NoteComplete.", json!({"path":{"type":"string","description":"Path to a .notecomp, .notepart or .nfedit file"},"text":{"type":"string","description":"Markdown to write"},"mode":{"type":"string","enum":["append","replace"],"description":"append (default) adds after the existing notes; replace overwrites them"},"page":page}), &["path","text"]),
        tool("create_markdown", "Create a new Markdown (.md) document in the NoteComplete folder (or `out`), optionally embedding editable NoteComplete prefabs. Pass a `prefabs` map of `{ \"key\": <spec> }` and reference them in `markdown` with `<!-- PREFAB:key -->` or `{{prefab:key}}` (unreferenced prefabs are appended at the end). Embedded prefabs stay double-click editable in NoteComplete.", json!({"title":{"type":"string","description":"Document title (used for the default filename)"},"markdown":{"type":"string","description":"Markdown content (may contain <!-- PREFAB:key --> or {{prefab:key}} placeholders)"},"assets":{"type":"object","description":"Bundle {{asset:key}} images from import_assets once per ID","properties":{"scope":{"type":"string"},"refs":{"type":"object","description":"key to asset ID","additionalProperties":{"type":"string"}}},"required":["scope","refs"]},"prefabs":{"type":"object","description":"Optional map of placeholder key -> NoteComplete prefab spec object (same spec shapes as add_prefab)"},"out":{"type":"string","description":"Optional output .md or .markdown path (default: a new file in the NoteComplete folder)"},"overwrite":{"type":"boolean","description":"Replace an existing out file"}}), &["title","markdown"]),
        tool("write_anki_deck", "Write flashcards as an Anki-importable text file (File → Import in Anki). Refuses to overwrite unless overwrite is true.", json!({"path":{"type":"string","description":"Output .txt or .tsv path"},"deck":{"type":"string"},"cards":{"type":"array","items":{"type":"object","properties":{"front":{"type":"string"},"back":{"type":"string"},"tags":{"type":"array","items":{"type":"string"}}},"required":["front","back"]}},"overwrite":{"type":"boolean"}}), &["path","deck","cards"]),
    ];
    for entry in &mut list {
        if matches!(
            entry["name"].as_str(),
            Some("create_markdown" | "write_notes")
        ) {
            let props = &mut entry["inputSchema"]["properties"];
            props["session"] = json!({"type":"string","description":"Optional session ID to stage only. Supply operation_id and an explicit path or out. Review via edit_session."});
            props["operation_id"] =
                json!({"type":"string","description":"Stable ID for retrying this staged change"});
            props["actor"] = json!({"type":"string","description":"Optional agent label"});
        }
    }
    list.push(sessions::tool_spec());
    list.push(quiz_tools::tool_spec());
    list.extend(assets::tools());
    list.extend(ink_tools::tools(detail == Some("add_prefab")));
    list.extend(design_tools::tools());
    list.extend(drive_tools::tools());
    list.push(tool("get_capabilities", "Discover formats, renderers, packs, styles and limits. Pass one section, tool name (full schema and guide), or module ID (prefab examples).",
            json!({"section":{"type":"string","enum":SECTIONS},"tool":{"type":"string"},"module":{"type":"string"}}), &[]));
    list
}

const SECTIONS: &[&str] = &[
    "protocol",
    "tools",
    "formats",
    "packs",
    "styles",
    "renderers",
    "limits",
];

// Keep input schemas intact for clients which call tools directly. Move large examples
// and dialect references to opt-in help, never the consent or overwrite rules.
fn compact_tools() -> Vec<Value> {
    let mut list = tools(None);
    for entry in &mut list {
        let summary = match entry["name"].as_str().unwrap_or("") {
            "create_notebook" => "Create an editable handwritten notebook from Markdown. Read example_pages first. Returns the path and page 1 preview.",
            "add_pages" => "Insert handwritten Markdown pages after a page or append. Read example_pages first. Writes a copy unless in_place.",
            "clean_copy" => "Read page_image and page_text, then insert your Markdown rewrite after that page as neat handwriting. Copy unless in_place.",
            "write_on_page" => r#"Mark a page using page_layout coordinates from top left. Example item {"type":"check","x":100,"y":150}. Use textbox with math:true for LaTeX. Copy unless in_place. Get full item fields via get_capabilities with tool=write_on_page."#,
            "design_page" => "Turn mockups into ink using mockup_grid pixel coordinates. Supply title for a new notebook or path to append (copy unless in_place). Request get_capabilities with tool=design_page for the page spec.",
            _ => continue,
        };
        entry["description"] = json!(summary);
    }
    list
}

fn on_path(name: &str) -> bool {
    let Some(path) = std::env::var_os("PATH") else {
        return false;
    };
    let cmd = format!("{name}{}", std::env::consts::EXE_SUFFIX);
    std::env::split_paths(&path).any(|dir| {
        let Ok(meta) = dir.join(&cmd).metadata() else {
            return false;
        };
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            if meta.permissions().mode() & 0o111 == 0 {
                return false;
            }
        }
        meta.is_file()
    })
}

// A pack can contain several versions. Report each installed module, not browser
// localStorage choices which aren't shared with the standalone Node renderer.
fn prefab_catalog(module: Option<&str>) -> Res<Value> {
    let mut packs = json!({});
    if let Some(dir) = ink_tools::find_prefabs_js()
        .and_then(|js| js.parent().map(|p| p.join("prefabs")))
        .and_then(|dir| std::fs::read_dir(dir).ok())
    {
        for entry in dir.flatten() {
            if !entry.file_type().is_ok_and(|kind| kind.is_dir())
                || entry.file_name().to_string_lossy().starts_with('_')
            {
                continue;
            }
            let path = entry.path();
            let Some(m) = std::fs::read(path.join("module.json"))
                .ok()
                .and_then(|bytes| serde_json::from_slice::<Value>(&bytes).ok())
            else {
                continue;
            };
            let Some(id) = m["id"].as_str() else { continue };
            if m["api"] != 1
                || !matches!(m["kind"].as_str(), Some("custom" | "window" | "type"))
                || !(m["prefabs"].is_array() || m["prefabs"] == "code")
                || module.is_some_and(|wanted| wanted != id)
            {
                continue;
            }
            let pack = m["pack"].as_str().unwrap_or(id);
            if module.is_some() {
                let examples: Vec<_> = m["prefabs"]
                    .as_array()
                    .into_iter()
                    .flatten()
                    .filter_map(|card| card.get("spec"))
                    .collect();
                return Ok(json!({"module":id,"pack":pack,"version":m["version"],
                    "kind":m["kind"],"output":m["output"],"types":m["types"],"examples":examples,
                    "guide":std::fs::read_to_string(path.join("ai.md")).ok()}));
            }
            packs[pack][id] = m["version"].clone();
        }
    }
    if module.is_some() {
        return Err(
            "Unknown or unavailable prefab module. Request section=packs for module IDs or tool=add_prefab for the full guide.".into(),
        );
    }
    Ok(packs)
}

impl Server {
    fn capabilities(&self, args: &Value) -> Res<Value> {
        if !args.is_null() && !args.is_object() {
            return Err("Use an object with at most one of section, tool or module".into());
        }
        let filter = args.as_object().and_then(|map| map.iter().next());
        if args.as_object().is_some_and(|map| map.len() > 1) {
            return Err("Choose one of section, tool or module".into());
        }
        let section = if let Some((kind, value)) = filter {
            let item = value.as_str().ok_or("Expected a string filter")?;
            match kind.as_str() {
                "tool" => {
                    return tools(Some(item))
                        .into_iter()
                        .find(|t| t["name"] == item)
                        .ok_or_else(|| format!("Unknown tool {item}").into());
                }
                "module" => return prefab_catalog(Some(item)),
                "section" if SECTIONS.contains(&item) => Some(item),
                _ => return Err("Unknown filter. Use section, tool or module.".into()),
            }
        } else {
            None
        };
        let mut result = json!({});
        for &key in SECTIONS {
            if section.is_some_and(|s| s != key) {
                continue;
            }
            result[key] = match key {
                "protocol" => json!({"revision":1,"negotiated":self.protocol,"supported":VERSIONS}),
                "tools" => Value::Array(
                    tools(None)
                        .into_iter()
                        .map(|mut t| t["name"].take())
                        .collect(),
                ),
                "formats" => {
                    json!({"imageAssets":["png","jpeg"],"notebooks":["noteful","notecomp","nfedit"],
                    "import":["goodnotes","ntb","rnote","sdocx"],"notes":["notecomp","notepart","nfedit"],
                    "prefabDocuments":["md","markdown","txt","html","htm","docx","pptx","odt","odp"],
                    "interactiveQuiz":"ncstudy","anki":["txt","tsv"],"nfedit":{"version":13}})
                }
                "packs" => prefab_catalog(None)?,
                "styles" => {
                    json!({"inkLook":["study","classic"],"readerOnly":["default","cheatsheet"]})
                }
                "renderers" => {
                    json!({"node":on_path("node"),"prefabsJs":ink_tools::find_prefabs_js().is_some(),
                    "rsvg-convert":on_path("rsvg-convert"),"pdftoppm":on_path("pdftoppm"),"pdftotext":on_path("pdftotext")})
                }
                "limits" => {
                    json!({"assets":assets::limits(),"inkMarkdownBytes":noteful_core::ink::MAX_MARKDOWN,
                    "pageImageWidthPx":[200,2400],"audioGapSeconds":[0,300]})
                }
                _ => unreachable!(),
            };
        }
        if section == Some("formats") {
            result["formats"]["nfedit"]["migration"] = json!("Older JSON projects open. Save a copy as a v13 tar archive. Imported notebooks are written as nfedit.");
        }
        Ok(result)
    }

    fn handle(&mut self, message: &Value) -> Option<Value> {
        let id = message.get("id")?.clone();
        let params = &message["params"];
        let result = match message["method"].as_str().unwrap_or("") {
            "initialize" => {
                let asked = params["protocolVersion"].as_str().unwrap_or("");
                let version = VERSIONS
                    .iter()
                    .find(|v| **v == asked)
                    .unwrap_or(&VERSIONS[0]);
                self.protocol = Some(*version);
                let pref_notice = match ai_format_setting() {
                    AiFormat::Both => "Combine handwriting and Markdown with prefabs as appropriate, including within one notebook.",
                    AiFormat::Markdown => "USER PREFERENCE (Markdown only + prefabs). Use create_markdown unless handwriting is requested.",
                    AiFormat::Ink => "USER PREFERENCE (Handwritten ink only + prefabs). Use ink unless Markdown is requested.",
                };
                Ok(
                    json!({"protocolVersion":version,"capabilities":{"tools":{},"prompts":{},"resources":{}},
                    "serverInfo":{"name":"notecomplete","version":env!("CARGO_PKG_VERSION")},
                    "instructions":format!("{pref_notice} For quizzes use write_quiz (.ncstudy) unless a different format is requested. Library: {}. Start with note_outline, read handwriting with page_image. Read example_pages before composing ink, page_layout before marking. Use boxes, never stacked highlights. Always use add_prefab or inline prefabs for charts, R plots (r_figure), diagrams, timelines, UML and truth tables. For full guides and examples use get_capabilities with tool or module. Prefer copies and check previews.", library().display())}),
                )
            }
            "ping" => Ok(json!({})),
            "tools/list" => Ok(json!({"tools":compact_tools()})),
            "prompts/list" => {
                let mut prompts = vec![
                    json!({"name":"flashcards","description":"Make Anki flashcards (and optionally a short quiz) from a note's pages","arguments":[{"name":"path","required":true},{"name":"pages","description":"e.g. 3-8; default all"},{"name":"deck","description":"Anki deck name"}]}),
                ];
                prompts.extend(ink_tools::prompts());
                Ok(json!({"prompts":prompts}))
            }
            "prompts/get" => match params["name"].as_str().unwrap_or("flashcards") {
                "flashcards" => Ok(flashcards_prompt(&params["arguments"])),
                name => ink_tools::prompt(name, &params["arguments"]).ok_or_else(
                    || json!({"code":-32602,"message":format!("Unknown prompt {name}")}),
                ),
            },
            "resources/list" => Ok(ink_tools::resources()),
            "resources/templates/list" => Ok(ink_tools::resource_templates()),
            "resources/read" => self
                .read_resource(params["uri"].as_str().unwrap_or(""))
                .map_err(|e| json!({"code":-32002,"message":e.to_string()})),
            "tools/call" => Ok(
                match self.call(params["name"].as_str().unwrap_or(""), &params["arguments"]) {
                    Ok(content) => json!({"content":content}),
                    Err(e) => {
                        json!({"content":[{"type":"text","text":format!("Error: {e}")}],"isError":true})
                    }
                },
            ),
            other => Err(json!({"code":-32601,"message":format!("Unknown method {other}")})),
        };
        Some(match result {
            Ok(result) => json!({"jsonrpc":"2.0","id":id,"result":result}),
            Err(error) => json!({"jsonrpc":"2.0","id":id,"error":error}),
        })
    }

    fn call(&mut self, name: &str, args: &Value) -> Res<Value> {
        if let Some(result) = self
            .call_ink(name, args)
            .or_else(|| self.call_design(name, args))
            .or_else(|| self.call_drive(name, args))
        {
            return result;
        }
        let text = |v: Value| -> Res<Value> {
            Ok(json!([{"type":"text","text":serde_json::to_string_pretty(&v)?}]))
        };
        match name {
            "get_capabilities" => {
                Ok(json!([{"type":"text","text":self.capabilities(args)?.to_string()}]))
            }
            "write_quiz" => text(quiz_tools::write(args)?),
            "edit_session" => text(sessions::manage(args)?),
            "import_assets" | "list_assets" => assets::call(name, args),
            "list_notes" => text(list_notes(
                args["folder"]
                    .as_str()
                    .map(PathBuf::from)
                    .unwrap_or_else(library),
            )?),
            "note_outline" => {
                let editor = self.open(args)?;
                let pages = (0..editor.page_order().len())
                    .map(|display| {
                        let v = editor.view(editor.slot(display)?)?;
                        let typed = typed_text(&v);
                        let (handwriting, _) = handwriting_text(&v);
                        Ok(json!({"page":display + 1,"size":v["size"],"pdf":v["pdf_background"],
                            "ink_and_objects":v["visible_imported"],"typed_text":snippet(&typed, 160),
                            "handwriting_text":snippet(&handwriting, 160),
                            "timed_ink":v["timings"].as_array().map_or(0, Vec::len)}))
                    })
                    .collect::<Res<Vec<_>>>()?;
                let first = editor.view(0)?;
                text(json!({"title":first["title"],"pages":pages,"recordings":first["recordings"]}))
            }
            "page_text" => {
                let (path, display) = (note_path(args)?, page_arg(args)?);
                let v = self.view(args, display)?;
                let (pdf, pdf_error) = match v["pdf_background"].as_object() {
                    Some(bg) => match self.pdf_page_text(&path, bg) {
                        Ok(t) => (t, None),
                        Err(e) => (String::new(), Some(e.to_string())),
                    },
                    None => (String::new(), None),
                };
                let (handwriting, source) = handwriting_text(&v);
                let audio_windows = page_audio_windows(&v, 8.0);
                let mut out = json!({"page":display + 1,"typed_text":typed_text(&v),"pdf_text":pdf,"handwriting_text":handwriting,"needs_page_image":source.is_none()});
                if !audio_windows.is_empty() {
                    out["audio_windows"] = json!(audio_windows);
                }
                if let Some(e) = pdf_error {
                    out["pdf_text_note"] = e.into();
                }
                if let Some(source) = source {
                    out["handwriting_source"] = source.into();
                } else {
                    out["handwriting_note"] =
                        "Not known for this page: read it with page_image.".into();
                }
                text(out)
            }
            "page_audio_timeline" => text(self.audio_timeline(args)?),
            "page_image" => {
                let display = page_arg(args)?;
                let width = args["width"].as_u64().unwrap_or(1100).clamp(200, 2400) as u32;
                let v = self.view(args, display)?;
                let png = self.page_png(args, &v, width)?;
                Ok(
                    json!([{"type":"image","data":STANDARD.encode(png),"mimeType":"image/png"},
                    {"type":"text","text":format!("Page {} of {}", display + 1, v["pages"])}]),
                )
            }
            "search_note" => text(self.search(args)?),
            "extract_resource" => text(self.extract(args)?),
            "read_notes" => text(read_notes(args)?),
            "write_notes" => text(write_notes(args)?),
            "create_markdown" => doc_prefabs::create_markdown(args),
            "write_anki_deck" => text(write_deck(args)?),
            other => Err(format!("Unknown tool {other}").into()),
        }
    }

    fn open(&mut self, args: &Value) -> Res<&Editor> {
        let path = note_path(args)?;
        let meta = std::fs::metadata(&path)?;
        let (len, modified) = (meta.len(), meta.modified().ok());
        if let Some(i) = self
            .notes
            .iter()
            .position(|(p, l, m, _)| *p == path && *l == len && *m == modified)
        {
            let entry = self.notes.remove(i);
            self.notes.push(entry);
        } else {
            let data = std::fs::read(&path)?;
            let editor = open_note(&path, &data)?;
            self.notes.retain(|(p, ..)| *p != path);
            if self.notes.len() >= 2 {
                self.notes.remove(0);
            }
            self.notes.push((path, len, modified, editor));
        }
        Ok(&self.notes.last().unwrap().3)
    }
    fn view(&mut self, args: &Value, display: usize) -> Res<Value> {
        let editor = self.open(args)?;
        let slot = editor.slot(display).map_err(|_| {
            format!(
                "Page {} does not exist; the note has {} pages",
                display + 1,
                editor.page_order().len()
            )
        })?;
        Ok(editor.view(slot)?)
    }
    fn pdf_file(&mut self, args: &Value, resource: &str) -> Res<PathBuf> {
        let path = note_path(args)?;
        let dir = std::env::temp_dir().join(format!("notecomplete-mcp-{}", std::process::id()));
        std::fs::create_dir_all(&dir)?;
        let file = dir.join(format!(
            "{:016x}-{}.pdf",
            hash(&path.to_string_lossy()),
            safe(resource)
        ));
        if !file.exists() {
            let bytes = self.open(args)?.pdf_bytes(resource)?.to_vec();
            std::fs::write(&file, bytes)?;
        }
        Ok(file)
    }
    fn pdf_page_text(&mut self, path: &Path, bg: &serde_json::Map<String, Value>) -> Res<String> {
        let resource = bg["resource_id"].as_str().unwrap_or_default().to_owned();
        let index = bg["page_index"].as_u64().unwrap_or(0) as usize;
        let key = (path.to_path_buf(), resource.clone());
        if !self.pdf_text.contains_key(&key) {
            let file = self.pdf_file(&json!({"path":path}), &resource)?;
            let output = Command::new("pdftotext")
                .args(["-layout", "-enc", "UTF-8"])
                .arg(&file)
                .arg("-")
                .output()
                .map_err(|_| "PDF text needs pdftotext (poppler) installed")?;
            let pages = String::from_utf8_lossy(&output.stdout)
                .split('\u{c}')
                .map(str::to_owned)
                .collect();
            self.pdf_text.insert(key.clone(), pages);
        }
        Ok(self.pdf_text[&key].get(index).cloned().unwrap_or_default())
    }
    fn page_png(&mut self, args: &Value, v: &Value, width: u32) -> Res<Vec<u8>> {
        let mut svg = v["svg"].as_str().unwrap_or_default().to_owned();
        let size = [
            v["size"][0].as_f64().unwrap_or(1.),
            v["size"][1].as_f64().unwrap_or(1.),
        ];
        if let Some(bg) = v["pdf_background"].as_object() {
            let rect: Vec<f64> = bg["rect"]
                .as_array()
                .map(|r| r.iter().filter_map(Value::as_f64).collect())
                .unwrap_or_default();
            let [x, y, w, h] = <[f64; 4]>::try_from(rect).unwrap_or([0., 0., size[0], size[1]]);
            let resource = bg["resource_id"].as_str().unwrap_or_default();
            let index = bg["page_index"].as_u64().unwrap_or(0);
            let paper = self
                .open(args)?
                .pdf_bytes(resource)
                .ok()
                .and_then(|pdf| ink_tools::paper_background(pdf, index, [x, y, w, h]));
            let marker = "<g data-background=\"true\">";
            let end_of_background = |svg: &str| {
                svg.find(marker)
                    .and_then(|at| svg[at..].find("</g>").map(|end| at + end))
            };
            if let Some(paper) = paper {
                if let Some(at) = end_of_background(&svg) {
                    svg.insert_str(at, &paper);
                }
                return rasterize(svg, width);
            }
            let file = self.pdf_file(args, resource)?;
            let page = bg["page_index"].as_u64().unwrap_or(0) + 1;
            let raster_width = ((width as f64) * w / size[0]).ceil().max(1.) as u32;
            let output = Command::new("pdftoppm")
                .args([
                    "-png",
                    "-singlefile",
                    "-f",
                    &page.to_string(),
                    "-l",
                    &page.to_string(),
                    "-scale-to-x",
                    &raster_width.to_string(),
                    "-scale-to-y",
                    "-1",
                ])
                .arg(&file)
                .output()
                .map_err(|_| "Page images need pdftoppm (poppler) installed")?;
            if !output.status.success() || output.stdout.is_empty() {
                return Err(format!(
                    "pdftoppm failed: {}",
                    String::from_utf8_lossy(&output.stderr).trim()
                )
                .into());
            }
            let image = format!("<image x=\"{x}\" y=\"{y}\" width=\"{w}\" height=\"{h}\" preserveAspectRatio=\"none\" href=\"data:image/png;base64,{}\"/>", STANDARD.encode(&output.stdout));
            if let Some(at) = end_of_background(&svg) {
                svg.insert_str(at, &image);
            }
        }
        rasterize(svg, width)
    }
}

fn rasterize(svg: String, width: u32) -> Res<Vec<u8>> {
    {
        let mut child = Command::new("rsvg-convert")
            .args(["-w", &width.to_string(), "-b", "white", "-f", "png"])
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .map_err(|_| "Page images need rsvg-convert (librsvg) installed")?;
        let mut stdin = child.stdin.take().unwrap();
        let writer = std::thread::spawn(move || stdin.write_all(svg.as_bytes()));
        let output = child.wait_with_output()?;
        writer.join().map_err(|_| "rsvg-convert input failed")??;
        if !output.status.success() {
            return Err(format!(
                "rsvg-convert failed: {}",
                String::from_utf8_lossy(&output.stderr).trim()
            )
            .into());
        }
        Ok(output.stdout)
    }
}
impl Server {
    fn search(&mut self, args: &Value) -> Res<Value> {
        let path = note_path(args)?;
        let terms: Vec<String> = fold(args["query"].as_str().unwrap_or_default())
            .split_whitespace()
            .map(str::to_owned)
            .collect();
        if terms.is_empty() {
            return Err("Empty query".into());
        }
        let pages = self.open(args)?.page_order().len();
        let mut hits = Vec::new();
        for display in 0..pages {
            let v = self.view(args, display)?;
            let mut sources = vec![
                ("text", typed_text(&v)),
                ("handwriting", handwriting_text(&v).0),
            ];
            if let Some(bg) = v["pdf_background"].as_object() {
                sources.push(("pdf", self.pdf_page_text(&path, bg).unwrap_or_default()));
            }
            for (source, content) in sources {
                let folded = fold(&content);
                if terms.iter().all(|t| folded.contains(t.as_str())) {
                    let at = folded.find(terms[0].as_str()).unwrap_or(0);
                    let start = folded[..at].chars().count().saturating_sub(60);
                    let excerpt: String = content.chars().skip(start).take(200).collect();
                    hits.push(json!({"page":display + 1,"source":source,"snippet":excerpt.split_whitespace().collect::<Vec<_>>().join(" ")}));
                }
            }
        }
        Ok(
            json!({"query":args["query"],"hits":hits,"note":"Handwriting is searched where its text is known (written from Markdown or recognized in NoteComplete); for other pages use page_image."}),
        )
    }
    fn extract(&mut self, args: &Value) -> Res<Value> {
        let kind = args["kind"].as_str().unwrap_or("");
        let editor = self.open(args)?;
        let first = editor.view(0)?;
        let items: Vec<(String, String)> = match kind {
            "pdf" => {
                let mut ids: Vec<String> = Vec::new();
                for display in 0..editor.page_order().len() {
                    let v = editor.view(editor.slot(display)?)?;
                    if let Some(id) = v["pdf_background"]["resource_id"].as_str() {
                        if !ids.iter().any(|i| i == id) {
                            ids.push(id.to_owned());
                        }
                    }
                }
                ids.into_iter().map(|id| (id, "pdf".to_owned())).collect()
            }
            "audio" => first["audio"]
                .as_array()
                .into_iter()
                .flatten()
                .map(|a| {
                    (
                        a["id"].as_str().unwrap_or_default().to_owned(),
                        a["kind"].as_str().unwrap_or("bin").to_owned(),
                    )
                })
                .collect(),
            "cover" => vec![("cover".to_owned(), "jpg".to_owned())],
            _ => return Err("kind must be pdf, audio or cover".into()),
        };
        let Some(index) = args["index"].as_u64().map(|i| i as usize) else {
            return Ok(
                json!({"kind":kind,"available":items.iter().enumerate().map(|(i, (id, ext))| json!({"index":i,"id":id,"extension":ext})).collect::<Vec<_>>()}),
            );
        };
        let (id, ext) = items
            .get(index)
            .ok_or("No resource with that index")?
            .clone();
        let dir = PathBuf::from(
            args["out_dir"]
                .as_str()
                .ok_or("out_dir is required to write a file")?,
        );
        std::fs::create_dir_all(&dir)?;
        let stem = note_path(args)?
            .file_stem()
            .map(|s| s.to_string_lossy().into_owned())
            .unwrap_or_default();
        let target = dir.join(format!("{}-{}.{ext}", safe(&stem), safe(&id)));
        if target.exists() {
            return Err(format!("{} already exists", target.display()).into());
        }
        let bytes = match kind {
            "pdf" => editor.pdf_bytes(&id)?.to_vec(),
            "audio" => editor.audio_bytes(&id)?.to_vec(),
            _ => cover(&std::fs::read(note_path(args)?)?).ok_or("This note has no cover image")?,
        };
        std::fs::write(&target, bytes)?;
        Ok(json!({"written":target}))
    }

    fn audio_timeline(&mut self, args: &Value) -> Res<Value> {
        let gap_s = args["gap_seconds"]
            .as_f64()
            .unwrap_or(8.0)
            .clamp(0.0, 300.0);
        let single = match args["page"].as_u64() {
            Some(p) if p >= 1 => Some(p as usize - 1),
            Some(_) => return Err("page must be 1 or more".into()),
            None => None,
        };
        let total = self.open(args)?.page_order().len();
        let recordings = self.open(args)?.view(0)?["recordings"].clone();
        let range: Vec<usize> = match single {
            Some(d) => vec![d],
            None => (0..total).collect(),
        };
        let mut pages = Vec::new();
        for display in range {
            let v = self.view(args, display)?;
            let windows = page_audio_windows(&v, gap_s);
            if single.is_none() && windows.is_empty() {
                continue;
            }
            let (_, source) = handwriting_text(&v);
            let timed_strokes = v["timings"].as_array().map_or(0, Vec::len);
            pages.push(json!({
                "page": display + 1,
                "timed_strokes": timed_strokes,
                "has_handwriting_text": source.is_some(),
                "handwriting_source": source,
                "needs_page_image": source.is_none(),
                "audio_windows": windows,
            }));
        }
        Ok(json!({
            "recordings": recordings,
            "gap_seconds": gap_s,
            "pages": pages,
        }))
    }
}

fn format_mmss(secs: f64) -> String {
    let s = secs.max(0.0).round() as u64;
    let h = s / 3600;
    let m = (s % 3600) / 60;
    let rem = s % 60;
    if h > 0 {
        format!("{h}:{m:02}:{rem:02}")
    } else {
        format!("{m:02}:{rem:02}")
    }
}

fn page_audio_windows(v: &Value, gap_s: f64) -> Vec<Value> {
    let Some(timings) = v["timings"].as_array().filter(|t| !t.is_empty()) else {
        return Vec::new();
    };
    let mut rec_meta: HashMap<&str, (&str, &str, f64)> = HashMap::new();
    if let Some(recs) = v["recordings"].as_array() {
        for r in recs {
            if let Some(id) = r["id"].as_str() {
                rec_meta.insert(
                    id,
                    (
                        r["name"].as_str().unwrap_or(""),
                        r["asset_id"].as_str().unwrap_or(""),
                        r["duration"].as_f64().unwrap_or(0.0),
                    ),
                );
            }
        }
    }
    let mut by_rec: HashMap<String, Vec<(f64, f64)>> = HashMap::new();
    for t in timings {
        let Some(rec_id) = t["recording_id"].as_str() else {
            continue;
        };
        let start = t["start"].as_f64().unwrap_or(0.0);
        let end = t["end"].as_f64().unwrap_or(start).max(start);
        by_rec
            .entry(rec_id.to_owned())
            .or_default()
            .push((start, end));
    }
    let mut out = Vec::new();
    let mut keys: Vec<String> = by_rec.keys().cloned().collect();
    keys.sort();
    for rec_id in keys {
        let mut spans = by_rec.remove(&rec_id).unwrap_or_default();
        spans.sort_by(|a, b| a.0.total_cmp(&b.0));
        let total_strokes = spans.len();
        let mut bursts: Vec<(f64, f64, usize)> = Vec::new();
        for (s, e) in spans {
            match bursts.last_mut() {
                Some(last) if s - last.1 <= gap_s => {
                    last.1 = last.1.max(e);
                    last.2 += 1;
                }
                _ => bursts.push((s, e, 1)),
            }
        }
        let first_s = bursts.first().map_or(0.0, |b| b.0);
        let last_s = bursts.last().map_or(0.0, |b| b.1);
        let (name, asset_id, duration) = rec_meta
            .get(rec_id.as_str())
            .copied()
            .unwrap_or(("", "", 0.0));
        out.push(json!({
            "recording_id": rec_id,
            "recording_name": name,
            "asset_id": asset_id,
            "duration_s": (duration * 10.0).round() / 10.0,
            "total_strokes": total_strokes,
            "first_s": (first_s * 10.0).round() / 10.0,
            "last_s": (last_s * 10.0).round() / 10.0,
            "first_mmss": format_mmss(first_s),
            "last_mmss": format_mmss(last_s),
            "bursts": bursts.into_iter().map(|(s, e, n)| json!({
                "start_s": (s * 10.0).round() / 10.0,
                "end_s": (e * 10.0).round() / 10.0,
                "start_mmss": format_mmss(s),
                "end_mmss": format_mmss(e),
                "strokes": n,
            })).collect::<Vec<_>>(),
        }));
    }
    out
}

fn note_path(args: &Value) -> Res<PathBuf> {
    let path = PathBuf::from(args["path"].as_str().ok_or("path is required")?);
    if !path.is_file() {
        return Err(format!("{} is not a file", path.display()).into());
    }
    Ok(path)
}
fn page_arg(args: &Value) -> Res<usize> {
    Ok(args["page"]
        .as_u64()
        .filter(|p| *p >= 1)
        .ok_or("page must be 1 or more")? as usize
        - 1)
}
fn handwriting_text(v: &Value) -> (String, Option<&'static str>) {
    let words = |key: &str| -> Vec<(String, [f64; 4])> {
        v[key]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|w| {
                let b = w["bounds"].as_array()?;
                let n = |i: usize| b.get(i).and_then(Value::as_f64).unwrap_or(0.);
                Some((w["text"].as_str()?.to_owned(), [n(0), n(1), n(2), n(3)]))
            })
            .collect()
    };
    let (written, recognized) = (words("ink_text"), words("recognized_text"));
    let source = match (written.is_empty(), recognized.is_empty()) {
        (true, true) => return (String::new(), None),
        (false, true) => "written",
        (true, false) => "recognized",
        (false, false) => "written and recognized",
    };
    let mut all: Vec<_> = written.into_iter().chain(recognized).collect();
    let middle = |b: &[f64; 4]| b[1] + b[3] / 2.;
    all.sort_by(|a, b| middle(&a.1).total_cmp(&middle(&b.1)));
    let mut rows: Vec<Vec<(String, [f64; 4])>> = Vec::new();
    for word in all {
        match rows.last_mut() {
            Some(row)
                if (middle(&word.1) - middle(&row[0].1)).abs()
                    < row[0].1[3].min(word.1[3]) * 0.6 =>
            {
                row.push(word)
            }
            _ => rows.push(vec![word]),
        }
    }
    let out = rows
        .into_iter()
        .map(|mut row| {
            row.sort_by(|a, b| a.1[0].total_cmp(&b.1[0]));
            row.into_iter().map(|w| w.0).collect::<Vec<_>>().join(" ")
        })
        .collect::<Vec<_>>()
        .join("\n");
    (out, Some(source))
}
fn typed_text(v: &Value) -> String {
    v["texts"]
        .as_array()
        .into_iter()
        .flatten()
        .map(|t| {
            t["runs"]
                .as_array()
                .into_iter()
                .flatten()
                .filter_map(|r| r["text"].as_str())
                .collect::<String>()
        })
        .collect::<Vec<_>>()
        .join("\n")
}
fn snippet(text: &str, n: usize) -> String {
    let flat = text.split_whitespace().collect::<Vec<_>>().join(" ");
    if flat.chars().count() > n {
        flat.chars().take(n).collect::<String>() + "…"
    } else {
        flat
    }
}
fn safe(s: &str) -> String {
    s.chars()
        .map(|c| {
            if c.is_alphanumeric() || "-_.+ ".contains(c) {
                c
            } else {
                '_'
            }
        })
        .collect()
}
fn hash(s: &str) -> u64 {
    s.bytes().fold(0xcbf29ce484222325, |h, b| {
        (h ^ b as u64).wrapping_mul(0x100000001b3)
    })
}
fn fold(s: &str) -> String {
    s.chars()
        .flat_map(char::to_lowercase)
        .map(|c| match c {
            'á' | 'à' | 'ä' | 'â' | 'ã' | 'å' => 'a',
            'é' | 'è' | 'ë' | 'ê' => 'e',
            'í' | 'ì' | 'ï' | 'î' => 'i',
            'ó' | 'ò' | 'ö' | 'ô' | 'õ' => 'o',
            'ú' | 'ù' | 'ü' | 'û' => 'u',
            'ñ' => 'n',
            'ç' => 'c',
            c => c,
        })
        .collect()
}
fn cover(data: &[u8]) -> Option<Vec<u8>> {
    let package = noteful_core::Package::parse(data).ok()?;
    let meta = package.blocks.iter().find(|b| b.id.starts_with("n:"))?;
    let fields = meta.fields.as_ref()?;
    let links = fields.iter().find(|f| f.tag == 7)?.value.as_fields()?;
    let id = links.iter().find(|f| f.tag == 1)?.value.as_text()?;
    package.resource(id).map(<[u8]>::to_vec)
}

fn list_notes(folder: PathBuf) -> Res<Value> {
    let mut notes = Vec::new();
    for entry in std::fs::read_dir(&folder).map_err(|e| format!("{}: {e}", folder.display()))? {
        let path = entry?.path();
        let ext = path
            .extension()
            .map(|e| e.to_string_lossy().to_lowercase())
            .unwrap_or_default();
        if !matches!(
            ext.as_str(),
            "noteful"
                | "notecomp"
                | "nfedit"
                | "goodnotes"
                | "ntb"
                | "rnote"
                | "sdocx"
                | "md"
                | "markdown"
                | "docx"
                | "pptx"
                | "odt"
                | "odp"
        ) {
            continue;
        }
        let meta = std::fs::metadata(&path)?;
        let modified = meta
            .modified()
            .ok()
            .and_then(|m| m.duration_since(SystemTime::UNIX_EPOCH).ok())
            .map(|d| d.as_secs());
        let summary = if ext == "noteful" {
            peek(&path).ok()
        } else {
            None
        };
        notes.push(
            json!({"path":path,"bytes":meta.len(),"modified_unix":modified,
            "title":summary.as_ref().map(|s| s.0.clone()),"pages":summary.map(|s| s.1)}),
        );
    }
    notes.sort_by(|a, b| {
        b["modified_unix"]
            .as_u64()
            .cmp(&a["modified_unix"].as_u64())
    });
    Ok(json!({"folder":folder,"notes":notes}))
}
fn peek(path: &Path) -> Res<(String, usize)> {
    use std::io::{Read, Seek, SeekFrom};
    let mut file = std::fs::File::open(path)?;
    let len = file.metadata()?.len();
    let mut tail = [0u8; 16];
    file.seek(SeekFrom::Start(len.checked_sub(16).ok_or("short file")?))?;
    file.read_exact(&mut tail)?;
    let at = u64::from_be_bytes(tail[4..12].try_into()?);
    let size = u32::from_be_bytes(tail[12..16].try_into()?) as usize;
    let mut read = |offset: u64, n: usize| -> Res<Vec<u8>> {
        let mut buf = vec![0; n];
        file.seek(SeekFrom::Start(offset))?;
        file.read_exact(&mut buf)?;
        Ok(buf)
    };
    let index = noteful_core::decode_fields(&read(at, size)?, 0)?;
    let arr = |tag| {
        index
            .iter()
            .find(|f| f.tag == tag)
            .and_then(|f| f.value.as_array())
            .unwrap_or(&[])
    };
    let (keys, offsets, sizes) = (arr(10), arr(11), arr(12));
    let block = |prefix: &str| {
        keys.iter()
            .position(|k| k.as_text().is_some_and(|k| k.starts_with(prefix)))
    };
    let mut title = String::new();
    if let Some(i) = block("n:") {
        let fields = noteful_core::decode_fields(
            &read(
                offsets[i].as_uint().unwrap_or(0),
                sizes[i].as_uint().unwrap_or(0) as usize,
            )?,
            0,
        )?;
        title = fields
            .iter()
            .find(|f| f.tag == 3)
            .and_then(|f| f.value.as_text())
            .unwrap_or_default()
            .to_owned();
    }
    let mut pages = 0;
    if let Some(i) = block("d:") {
        let fields = noteful_core::decode_fields(
            &read(
                offsets[i].as_uint().unwrap_or(0),
                sizes[i].as_uint().unwrap_or(0) as usize,
            )?,
            0,
        )?;
        pages = fields
            .iter()
            .find(|f| f.tag == 2)
            .and_then(|f| f.value.as_fields())
            .and_then(|c| c.iter().find(|f| f.tag == 0))
            .and_then(|f| f.value.as_array())
            .map_or(0, <[_]>::len);
    }
    Ok((title, pages))
}

fn write_deck(args: &Value) -> Res<Value> {
    let path = PathBuf::from(args["path"].as_str().ok_or("path is required")?);
    let ext = path
        .extension()
        .map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default();
    if ext != "txt" && ext != "tsv" {
        return Err("Write the deck to a .txt or .tsv file".into());
    }
    if path.exists() && args["overwrite"].as_bool() != Some(true) {
        return Err(format!(
            "{} exists; pass overwrite: true to replace it",
            path.display()
        )
        .into());
    }
    let deck = args["deck"]
        .as_str()
        .filter(|d| !d.trim().is_empty())
        .ok_or("deck is required")?;
    let cards = args["cards"]
        .as_array()
        .filter(|c| !c.is_empty())
        .ok_or("cards must be a non-empty list")?;
    let cell = |s: &str| {
        s.replace('\t', "    ")
            .replace("\r\n", "<br>")
            .replace('\n', "<br>")
    };
    let mut out = format!(
        "#separator:tab\n#html:true\n#deck:{}\n#tags column:3\n",
        cell(deck).replace("<br>", " ")
    );
    for card in cards {
        let front = card["front"]
            .as_str()
            .filter(|s| !s.trim().is_empty())
            .ok_or("every card needs a front")?;
        let back = card["back"]
            .as_str()
            .filter(|s| !s.trim().is_empty())
            .ok_or("every card needs a back")?;
        let tags: Vec<String> = card["tags"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(Value::as_str)
            .map(|t| t.split_whitespace().collect::<Vec<_>>().join("_"))
            .collect();
        out.push_str(&format!(
            "{}\t{}\t{}\n",
            cell(front),
            cell(back),
            tags.join(" ")
        ));
    }
    if let Some(dir) = path.parent().filter(|d| !d.as_os_str().is_empty()) {
        std::fs::create_dir_all(dir)?;
    }
    std::fs::write(&path, out)?;
    Ok(
        json!({"written":path,"cards":cards.len(),"import":"In Anki: File → Import, choose this file; deck, separator and tags are read from its header."}),
    )
}

fn notes_of(path: &Path, data: &[u8]) -> Res<String> {
    if is_nfedit(path) {
        Ok(Editor::open_project_bytes(data)?.markdown().to_owned())
    } else if is_notecomplete(data) {
        Ok(unpack_notecomplete(data)?.1)
    } else {
        Err("Notes are kept in .notecomp, .notepart or .nfedit files; a plain .noteful file has none. Save it from NoteComplete as one of those first.".into())
    }
}
pub(crate) fn open_note(path: &Path, data: &[u8]) -> Res<Editor> {
    Ok(
        if is_nfedit(path) || noteful_core::is_project_archive(data) {
            Editor::open_project_bytes(data)?
        } else if is_notecomplete(data) {
            Editor::open_notecomplete(data)?
        } else if noteful_import::format_of(data).is_some() {
            let name = path
                .file_name()
                .map_or_else(|| "Notebook".into(), |n| n.to_string_lossy().into_owned());
            noteful_import::import(&name, data)?.editor
        } else {
            Editor::open(data)?
        },
    )
}
fn is_nfedit(path: &Path) -> bool {
    path.extension()
        .is_some_and(|e| e.eq_ignore_ascii_case("nfedit"))
}
fn read_notes(args: &Value) -> Res<Value> {
    let path = note_path(args)?;
    let markdown = notes_of(&path, &std::fs::read(&path)?)?;
    let pages: Vec<usize> = markdown_pages(&markdown).iter().map(|(p, _)| *p).collect();
    Ok(json!({"markdown":markdown,"pages_with_notes":pages}))
}
fn merged_notes(old: &str, text: &str, mode: &str, page: Option<usize>) -> Res<String> {
    let text = text.trim_end();
    if text.trim().is_empty() {
        return Err("text is empty".into());
    }
    let block = match page {
        Some(p) => format!("<!-- page {p} -->\n{text}"),
        None => text.to_owned(),
    };
    let merged = match mode {
        "replace" => format!("{block}\n"),
        "append" if old.trim().is_empty() => format!("{block}\n"),
        "append" => format!("{}\n\n{block}\n", old.trim_end()),
        other => return Err(format!("mode must be append or replace, not {other}").into()),
    };
    if merged.len() > 8 << 20 {
        return Err("Notes would be too large (limit 8 MB)".into());
    }
    Ok(merged)
}
fn merge_request(original: &str, args: &Value) -> Res<String> {
    let mode = args["mode"].as_str().unwrap_or("append");
    let page = match args["page"].as_u64() {
        Some(p) if p > 0 => Some(p as usize),
        Some(_) => return Err("page starts at 1".into()),
        None => None,
    };
    merged_notes(
        original,
        args["text"].as_str().ok_or("text is required")?,
        mode,
        page,
    )
}

fn updated_notebook(path: &Path, data: &[u8], merged: &str) -> Res<Vec<u8>> {
    if is_nfedit(path) && !noteful_core::is_project_archive(data) {
        let mut editor = Editor::open_project_bytes(data)?;
        editor.set_markdown(merged)?;
        return Ok(editor.save_project_archive()?);
    }
    let out = noteful_core::replace_archive_markdown(data, merged)?;
    if notes_of(path, &out)? != merged {
        return Err("Updated archive verification failed".into());
    }
    Ok(out)
}

fn write_notes(args: &Value) -> Res<Value> {
    let path = note_path(args)?;
    if args.get("session").is_some() {
        return sessions::stage(args, &path, None);
    }
    let data = std::fs::read(&path)?;
    let mode = args["mode"].as_str().unwrap_or("append");
    let merged = merge_request(&notes_of(&path, &data)?, args)?;
    let out = updated_notebook(&path, &data, &merged)?;
    let backup = PathBuf::from(format!("{}.bak", path.display()));
    std::fs::copy(&path, &backup)?;
    let temp = PathBuf::from(format!("{}.tmp", path.display()));
    std::fs::write(&temp, out)?;
    std::fs::rename(&temp, &path)?;
    Ok(
        json!({"written":path,"backup":backup,"mode":mode,"notes_characters":merged.chars().count(),
        "reopen":"Reopen the note in NoteComplete to see the change."}),
    )
}

fn flashcards_prompt(args: &Value) -> Value {
    let path = args["path"].as_str().unwrap_or("<note path>");
    let pages = args["pages"].as_str().unwrap_or("all pages");
    let deck = args["deck"].as_str().unwrap_or("NoteComplete");
    json!({"description":"Flashcards from a note","messages":[{"role":"user","content":{"type":"text","text":format!(
        "Make study flashcards from the Noteful note {path} ({pages}).\n\
         1. Call note_outline, then for each page in range call page_text and page_image: the handwriting, highlights and margin notes are the student's own emphasis, so weigh them heavily.\n\
         2. Write concise cards in the note's language: one fact or concept per card, the question on the front, a short answer on the back, a tag with the page (p12). Prefer definitions, comparisons, causes/effects, formulas and worked steps; skip trivia and slide decoration.\n\
         3. Show me the cards grouped by page and ask what to change.\n\
         4. When I confirm, call write_anki_deck with deck \"{deck}\" and a path next to the note. Offer a five-question interactive quiz from the same cards afterwards. If accepted, call write_quiz with zero-based answer indices.")}}]})
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn notebooks_open_as_notes_and_write_as_nfedit() {
        let dir = concat!(env!("CARGO_MANIFEST_DIR"), "/../../tests/fixtures/import/");
        for (name, pages) in [
            ("goodnotes-basic.goodnotes", 2),
            ("notability-pdf.ntb", 1),
            ("sdocx-stroke.sdocx", 1),
        ] {
            let path = Path::new(dir).join(name);
            let editor = open_note(&path, &std::fs::read(&path).unwrap()).unwrap();
            assert_eq!(editor.page_order().len(), pages, "{name}");
            assert_eq!(editor.origin().unwrap().name, name);
            let out =
                std::env::temp_dir().join(format!("nc-mcp-{}-{name}.nfedit", std::process::id()));
            super::ink_tools::save(&editor, &out, None, None).unwrap();
            let back = open_note(&out, &std::fs::read(&out).unwrap()).unwrap();
            assert!(
                back.origin().is_some(),
                "{name}: the notebook stays with the project"
            );
            let _ = std::fs::remove_file(out);
        }
    }
    const EXAM: &str = concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/../../samples/Examen wuolah.noteful"
    );

    #[test]
    fn handwriting_text_written_or_recognized_is_read_and_searched() {
        let dir = std::env::temp_dir().join(format!("nc-hand-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let mut e =
            Editor::create_document_with("Bio", &[([800., 600.], None)], &[], "x", 1.).unwrap();
        let w = |t: &str, x: f64, y: f64| noteful_core::InkWord {
            text: t.into(),
            bounds: [x, y, 50., 20.],
            link: None,
        };
        e.set_recognized_words(
            0,
            vec![
                w("fase", 80., 101.),
                w("anafase", 10., 160.),
                w("mitosis", 10., 100.),
            ],
        )
        .unwrap();
        let path = dir.join("bio.notecomp");
        std::fs::write(&path, e.export_notecomplete().unwrap()).unwrap();
        let mut server = Server::default();
        let call = |server: &mut Server, name: &str, args: Value| -> Value {
            let r = server.handle(&json!({"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":name,"arguments":args}})).unwrap();
            let text = r["result"]["content"][0]["text"].as_str().unwrap();
            serde_json::from_str(text).unwrap_or_else(|_| panic!("{name}: {text}"))
        };
        let page = call(&mut server, "page_text", json!({"path":path,"page":1}));
        assert_eq!(page["handwriting_text"], "mitosis fase\nanafase");
        assert_eq!(page["handwriting_source"], "recognized");
        let found = call(
            &mut server,
            "search_note",
            json!({"path":path,"query":"anafase"}),
        );
        assert_eq!(found["hits"][0]["source"], "handwriting");
        let plain_path = dir.join("plain.notecomp");
        let plain =
            Editor::create_document_with("Plain", &[([800., 600.], None)], &[], "x", 1.).unwrap();
        std::fs::write(&plain_path, plain.export_notecomplete().unwrap()).unwrap();
        let plain = call(
            &mut server,
            "page_text",
            json!({"path":plain_path,"page":1}),
        );
        assert!(plain["handwriting_note"]
            .as_str()
            .unwrap()
            .contains("page_image"));
        std::fs::remove_dir_all(dir).ok();
    }

    #[test]
    fn discovery_preserves_schemas_and_scopes_large_guides() {
        let mut server = Server::default();
        server.handle(
            &json!({"id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05"}}),
        );
        let reply = server
            .handle(&json!({"id":2,"method":"tools/call","params":{"name":"get_capabilities"}}))
            .unwrap();
        let summary: Value =
            serde_json::from_str(reply["result"]["content"][0]["text"].as_str().unwrap()).unwrap();
        assert_eq!(summary["protocol"]["negotiated"], "2024-11-05");
        assert_eq!(
            summary["limits"]["inkMarkdownBytes"],
            noteful_core::ink::MAX_MARKDOWN
        );
        assert!(summary["formats"]["nfedit"]["migration"].is_null());
        let formats = server.capabilities(&json!({"section":"formats"})).unwrap();
        assert_eq!(formats.as_object().unwrap().len(), 1);
        assert!(formats["formats"]["nfedit"]["migration"].is_string());
        let compact = compact_tools();
        let detailed = tools(Some("add_prefab"));
        assert_eq!(compact.len(), detailed.len());
        for (index, (listed, full)) in compact.iter().zip(&detailed).enumerate() {
            assert_eq!(listed["name"], summary["tools"][index]);
            assert_eq!(listed["name"], full["name"]);
            assert_eq!(listed["inputSchema"], full["inputSchema"]);
            assert!(!listed["description"].as_str().unwrap().is_empty());
        }
        let wire = serde_json::to_string(&compact).unwrap();
        assert!(!wire.contains("Markdown dialect:"));
        assert!(!wire.contains("Spec shapes:"));
        let guide = server
            .capabilities(&json!({"tool":"create_notebook"}))
            .unwrap();
        assert!(guide["description"]
            .as_str()
            .unwrap()
            .contains("Markdown dialect:"));
        let guide = server.capabilities(&json!({"tool":"add_prefab"})).unwrap();
        assert!(guide["description"]
            .as_str()
            .unwrap()
            .contains("Spec shapes:"));
        for bad in [
            json!({"tool":"missing"}),
            json!({"module":"../charts"}),
            json!({"section":"unknown"}),
            json!({"tool":"page_image","section":"tools"}),
            json!({"tool":3}),
            json!([]),
        ] {
            let reply=server.handle(&json!({"id":3,"method":"tools/call","params":{"name":"get_capabilities","arguments":bad}})).unwrap();
            assert_eq!(reply["result"]["isError"], true);
        }
    }

    #[test]
    fn discovery_lists_installed_modules_and_only_the_requested_examples() {
        let server = Server::default();
        let summary = server.capabilities(&json!({"section":"packs"})).unwrap();
        assert_eq!(summary.as_object().unwrap().len(), 1);
        assert!(summary["packs"]["charts"]["charts"].is_string());
        assert!(!summary.to_string().contains("examples"));
        let details = server.capabilities(&json!({"module":"charts"})).unwrap();
        assert_eq!(details["version"], summary["packs"]["charts"]["charts"]);
        assert_eq!(details["module"], "charts");
        assert_eq!(details["output"], "picture");
        let table = server.capabilities(&json!({"module":"table"})).unwrap();
        assert_eq!(table["output"], "items");
        assert!(details["examples"]
            .as_array()
            .unwrap()
            .iter()
            .any(|e| e["type"] == "histogram"));
        assert!(details["guide"].as_str().unwrap().contains("Histogram"));
    }

    #[test]
    fn protocol_lists_tools_and_reports_tool_errors_as_results() {
        let mut server = Server::default();
        let init = server.handle(&json!({"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05"}})).unwrap();
        assert_eq!(init["result"]["protocolVersion"], "2024-11-05");
        assert!(server
            .handle(&json!({"jsonrpc":"2.0","method":"notifications/initialized"}))
            .is_none());
        let tools = server
            .handle(&json!({"jsonrpc":"2.0","id":2,"method":"tools/list"}))
            .unwrap();
        assert_eq!(tools["result"]["tools"].as_array().unwrap().len(), 39);
        let bad = server.handle(&json!({"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"page_text","arguments":{"path":EXAM,"page":9}}})).unwrap();
        assert_eq!(bad["result"]["isError"], true);
        let outline = server.handle(&json!({"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"note_outline","arguments":{"path":EXAM}}})).unwrap();
        let text: Value =
            serde_json::from_str(outline["result"]["content"][0]["text"].as_str().unwrap())
                .unwrap();
        assert_eq!(text["pages"].as_array().unwrap().len(), 3);
        assert_eq!(
            server
                .handle(&json!({"jsonrpc":"2.0","id":5,"method":"nope"}))
                .unwrap()["error"]["code"],
            -32601
        );
    }

    #[test]
    fn decks_escape_cells_and_refuse_overwrites() {
        let dir = std::env::temp_dir().join(format!("nc-deck-{}", std::process::id()));
        let path = dir.join("deck.txt");
        let args = json!({"path":path,"deck":"ACII::Memoria","cards":[{"front":"a\tb","back":"line1\nline2","tags":["p 7"]}]});
        write_deck(&args).unwrap();
        let text = std::fs::read_to_string(&path).unwrap();
        assert!(
            text.starts_with("#separator:tab\n#html:true\n#deck:ACII::Memoria\n#tags column:3\n")
        );
        assert!(text.ends_with("a    b\tline1<br>line2\tp_7\n"));
        assert!(write_deck(&args).is_err());
        assert!(write_deck(
            &json!({"path":dir.join("x.csv"),"deck":"d","cards":[{"front":"a","back":"b"}]})
        )
        .is_err());
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn notes_are_appended_under_page_markers_and_kept_with_the_note() {
        assert_eq!(
            merged_notes("", "hi", "append", Some(2)).unwrap(),
            "<!-- page 2 -->\nhi\n"
        );
        assert_eq!(
            merged_notes("a\n", "b", "append", None).unwrap(),
            "a\n\nb\n"
        );
        assert_eq!(merged_notes("a", "b", "replace", None).unwrap(), "b\n");
        assert!(merged_notes("a", " ", "append", None).is_err());
        assert!(merged_notes("a", "b", "x", None).is_err());
        let dir = std::env::temp_dir().join(format!("nc-notes-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let note = std::fs::read(EXAM).unwrap();
        let webm = [0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3];
        let meta = AddedAudio {
            id: "a".into(),
            name: "Take".into(),
            mime: "audio/webm".into(),
            created: 1.0,
        };
        let path = dir.join("n.notecomp");
        std::fs::write(
            &path,
            pack_notecomplete_with(&note, "old", "T", &[(meta, &webm)]).unwrap(),
        )
        .unwrap();
        let args = json!({"path":path,"text":"new","page":1});
        write_notes(&args).unwrap();
        let data = std::fs::read(&path).unwrap();
        let (kept, md) = unpack_notecomplete(&data).unwrap();
        assert_eq!(md, "old\n\n<!-- page 1 -->\nnew\n");
        assert_eq!(kept, note);
        let e = &notecomplete_audio(&data).unwrap()[0];
        assert_eq!(&data[e.offset..e.offset + e.length], &webm);
        assert!(dir.join("n.notecomp.bak").exists());
        assert_eq!(
            read_notes(&json!({"path":path})).unwrap()["pages_with_notes"],
            json!([1])
        );
        assert!(write_notes(&json!({"path":EXAM,"text":"x"})).is_err());
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn covers_titles_and_folding() {
        let data = std::fs::read(EXAM).unwrap();
        assert!(cover(&data).unwrap().starts_with(&[0xff, 0xd8, 0xff]));
        let (title, pages) = peek(Path::new(EXAM)).unwrap();
        assert_eq!(pages, 3);
        assert!(!title.is_empty());
        assert_eq!(fold("Memória CACHÉ ñ"), "memoria cache n");
        assert_eq!(fold("Ä").chars().count(), 1);
    }

    #[test]
    fn ai_format_setting_reads_mcp_settings_file() {
        let dir = std::env::temp_dir().join(format!("nc-mcp-pref-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let file = dir.join("mcp-settings.json");
        std::fs::write(&file, r#"{"preferMarkdown": true}"#).unwrap();
        std::env::set_var("NOTECOMPLETE_MCP_SETTINGS", &file);
        std::env::remove_var("NOTECOMPLETE_AI_FORMAT");
        std::env::remove_var("NOTECOMPLETE_PREFER_MARKDOWN");
        assert_eq!(ai_format_setting(), AiFormat::Markdown);
        let mut server = Server::default();
        let init = server
            .handle(&json!({"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18"}}))
            .unwrap();
        assert!(init["result"]["instructions"]
            .as_str()
            .unwrap()
            .contains("USER PREFERENCE (Markdown only + prefabs)"));
        std::fs::write(&file, r#"{"aiFormat": "ink"}"#).unwrap();
        assert_eq!(ai_format_setting(), AiFormat::Ink);
        std::fs::write(&file, r#"{"aiFormat": "both", "preferMarkdown": false}"#).unwrap();
        assert_eq!(ai_format_setting(), AiFormat::Both);
        std::env::remove_var("NOTECOMPLETE_MCP_SETTINGS");
        std::fs::remove_dir_all(dir).ok();
    }

    #[test]
    fn page_audio_windows_merges_writing_bursts_and_formats_timestamps() {
        let view = json!({
            "recordings": [{"id": "r1", "name": "Lecture 1", "asset_id": "a1", "duration": 3665.0}],
            "timings": [
                {"item_id": "s1", "recording_id": "r1", "start": 10.0, "end": 12.0},
                {"item_id": "s2", "recording_id": "r1", "start": 15.0, "end": 18.0},
                {"item_id": "s3", "recording_id": "r1", "start": 125.0, "end": 130.0},
            ]
        });
        let w = page_audio_windows(&view, 8.0);
        assert_eq!(w.len(), 1);
        assert_eq!(w[0]["recording_name"], "Lecture 1");
        assert_eq!(w[0]["total_strokes"], 3);
        assert_eq!(w[0]["first_mmss"], "00:10");
        assert_eq!(w[0]["last_mmss"], "02:10");
        let bursts = w[0]["bursts"].as_array().unwrap();
        assert_eq!(bursts.len(), 2);
        assert_eq!(bursts[0]["strokes"], 2);
        assert_eq!(bursts[1]["start_mmss"], "02:05");
        assert_eq!(format_mmss(3665.0), "1:01:05");
    }
}
