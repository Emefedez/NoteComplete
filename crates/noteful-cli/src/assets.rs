//! Per-document staging for portable Markdown. Only published catalog entries are
//! visible. A Markdown file never needs this store to open or move to another device.
use super::*;
use sha2::{Digest, Sha256};
use std::collections::BTreeMap;
use std::fs::{self, File};
use std::io::{Cursor, Read};

const MAX_FILE: usize = 5 << 20;
const MAX_BATCH: usize = 16 << 20;
const MAX_CHUNK: usize = 256 << 10;
const MAX_COUNT: usize = 32;
const MAX_MD: usize = 8 << 20;
const MAX_RENDER: u64 = 32 << 20;
const MAX_SIDE: u32 = 8192;
const MAX_PIXELS: u64 = 16_000_000;
pub(super) fn limits() -> Value {
    json!({"fileBytes":MAX_FILE,"batchBytes":MAX_BATCH,"inlineOrChunkBytes":MAX_CHUNK,
        "batchCount":MAX_COUNT,"markdownBytes":MAX_MD,"expandedImageBytes":MAX_RENDER,"sidePx":MAX_SIDE,"pixels":MAX_PIXELS})
}

pub(super) fn tools() -> Vec<Value> {
    let scope =
        json!({"type":"string","description":"Stable document key (1-64 letters, digits, - or _)"});
    let source = json!({"type":"object","properties":{
        "path":{"type":"string"},"data":{"type":"string","description":"Base64, at most 256 KiB decoded"},
        "name":{"type":"string"},"credit":{"type":"string"}}});
    let upload = json!({"type":"object","properties":{
        "sha256":{"type":"string","pattern":"^[a-f0-9]{64}$"},"size":{"type":"integer","minimum":1,"maximum":MAX_FILE},
        "offset":{"type":"integer","minimum":0},"data":source["properties"]["data"],
        "name":{"type":"string"},"credit":{"type":"string"}},"required":["sha256","size"]});
    vec![
        tool("import_assets","Stage PNG/JPEGs for create_markdown. Supply files with path or base64 data, optionally relative to folder. Or send upload chunks with sha256, total size and byte offset. Omit data to query resume offset.",
            json!({"scope":scope,"folder":{"type":"string"},"files":{"type":"array","maxItems":MAX_COUNT,"items":source},"upload":upload}), &["scope"]),
        tool("list_assets","List staged image IDs, credits and dimensions without payloads.",json!({"scope":scope}),&["scope"]),
    ]
}

fn digest(bytes: &[u8]) -> String {
    format!("{:x}", Sha256::digest(bytes))
}
fn key(s: &str) -> bool {
    (1..=64).contains(&s.len())
        && s.bytes()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'-' | b'_'))
}
fn id(s: &str) -> bool {
    s.len() == 64
        && s.bytes()
            .all(|c| c.is_ascii_hexdigit() && !c.is_ascii_uppercase())
}

fn directory(args: &Value) -> Res<PathBuf> {
    let scope = args["scope"]
        .as_str()
        .filter(|s| key(s))
        .ok_or("Provide a document scope of 1-64 ASCII letters, digits, - or _")?;
    let base = std::env::var_os("NOTECOMPLETE_CONFIG")
        .map(PathBuf::from)
        .or_else(|| {
            std::env::var_os("XDG_CONFIG_HOME")
                .or_else(|| std::env::var_os("APPDATA"))
                .map(|p| PathBuf::from(p).join("notecomplete-desktop"))
        })
        .or_else(|| {
            std::env::var_os("HOME").map(|p| PathBuf::from(p).join(".config/notecomplete-desktop"))
        })
        .ok_or("Set NOTECOMPLETE_CONFIG for local asset storage")?;
    let root = base.join("mcp-assets");
    let dir = root.join(digest(scope.as_bytes()));
    let mut builder = fs::DirBuilder::new();
    builder.recursive(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::DirBuilderExt;
        builder.mode(0o700);
    }
    for path in [&root, &dir] {
        if path.is_symlink() {
            return Err("Symlink in asset store".into());
        }
        builder.create(path)?;
    }
    Ok(dir)
}

fn reject_link(path: &Path) -> Res<()> {
    if path.is_symlink() {
        return Err("Asset symlinks are not supported".into());
    }
    Ok(())
}

fn read_file(path: &Path, max: usize) -> Res<Vec<u8>> {
    reject_link(path)?;
    if !path.is_file() {
        return Err(format!("Expected a regular file: {}", path.display()).into());
    }
    let mut bytes = Vec::new();
    File::open(path)?
        .take((max + 1) as u64)
        .read_to_end(&mut bytes)?;
    if bytes.len() > max {
        return Err(format!("Asset exceeds {max} bytes").into());
    }
    Ok(bytes)
}

fn source_path(folder: Option<&Path>, raw: &str) -> Res<PathBuf> {
    let path = Path::new(raw);
    if folder.is_some() && (path.is_absolute() || raw.contains(['\\', ':'])) {
        return Err("Use a relative path under folder".into());
    }
    let file = folder.map_or_else(|| path.to_owned(), |base| base.join(path));
    let mut prefix = PathBuf::new();
    for part in file.components() {
        if part == std::path::Component::ParentDir {
            return Err("Parent traversal is forbidden".into());
        }
        prefix.push(part);
        reject_link(&prefix)?;
    }
    if let Some(base) = folder {
        if !fs::canonicalize(&file)?.starts_with(fs::canonicalize(base)?) {
            return Err("Asset is outside folder".into());
        }
    }
    Ok(file)
}

fn decode(data: &Value) -> Res<Vec<u8>> {
    let encoded = data.as_str().ok_or("Expected base64 data")?;
    if encoded.len() > MAX_CHUNK.div_ceil(3) * 4 {
        return Err("Inline data exceeds 256 KiB".into());
    }
    let bytes = STANDARD.decode(encoded)?;
    if bytes.is_empty() || bytes.len() > MAX_CHUNK {
        return Err("Expected 1 to 262144 bytes".into());
    }
    Ok(bytes)
}

fn image_info(bytes: &[u8]) -> Res<Value> {
    let format = image::guess_format(bytes)?;
    let mime = match format {
        image::ImageFormat::Png => "image/png",
        image::ImageFormat::Jpeg => "image/jpeg",
        _ => return Err("Only PNG and JPEG are supported".into()),
    };
    let reader = || image::ImageReader::with_format(Cursor::new(bytes), format);
    let (w, h) = reader().into_dimensions()?;
    if w == 0 || h == 0 || w.max(h) > MAX_SIDE || u64::from(w) * u64::from(h) > MAX_PIXELS {
        return Err("Image exceeds dimension limits".into());
    }
    let mut decoder = reader();
    let mut bounds = image::Limits::default();
    bounds.max_alloc = Some(160 << 20);
    decoder.limits(bounds);
    decoder.decode()?; // Validate actual image data before publishing any manifest entries.
    Ok(json!({"mime":mime,"bytes":bytes.len(),"width":w,"height":h,"sources":[]}))
}

type Catalog = BTreeMap<String, Value>;

fn catalog(dir: &Path) -> Res<Catalog> {
    let path = dir.join("index.json");
    reject_link(&path)?;
    if !path.try_exists()? {
        return Ok(Catalog::new());
    }
    Ok(serde_json::from_slice(&read_file(&path, MAX_BATCH)?)?)
}

fn replace(path: &Path, bytes: &[u8]) -> Res<()> {
    let tmp = path.with_extension("tmp");
    reject_link(path)?;
    reject_link(&tmp)?;
    // The per-scope file lock serializes writers, including crash recovery.
    if tmp.try_exists()? {
        fs::remove_file(&tmp)?;
    }
    let mut f = File::create_new(&tmp)?;
    f.write_all(bytes)?;
    f.sync_all()?;
    drop(f);
    fs::rename(tmp, path)?;
    Ok(())
}

fn source_meta(item: &Value, default_name: &str) -> Res<Value> {
    let name = item
        .get("name")
        .map_or(Some(default_name), Value::as_str)
        .ok_or("Invalid name")?;
    let credit = item
        .get("credit")
        .map_or(Some(""), Value::as_str)
        .ok_or("Invalid credit")?;
    if name.len() > 255 || name.contains(['/', '\\']) || credit.len() > 512 {
        return Err("Use a basename up to 255 bytes and credit up to 512 bytes".into());
    }
    Ok(json!({"name":name,"credit":credit}))
}

fn publish(dir: &Path, mut index: Catalog, files: Vec<(Vec<u8>, Value)>) -> Res<Value> {
    let mut added = BTreeMap::new();
    let mut ids = Vec::new();
    for (bytes, source) in files {
        let hash = digest(&bytes);
        if !index.contains_key(&hash) {
            let mut info = image_info(&bytes)?;
            info["id"] = json!(hash);
            index.insert(hash.clone(), info);
            added.insert(hash.clone(), bytes);
        }
        let sources = index.get_mut(&hash).unwrap()["sources"]
            .as_array_mut()
            .ok_or("Invalid asset catalog")?;
        if !sources.contains(&source) {
            sources.push(source);
        }
        ids.push(hash);
    }
    let manifest = serde_json::to_vec(&index)?;
    if manifest.len() > MAX_BATCH {
        return Err("Asset catalog too large".into());
    }
    for (hash, bytes) in &added {
        replace(&dir.join(hash), bytes)?;
    }
    replace(&dir.join("index.json"), &manifest)?;
    let assets: Vec<_> = ids.iter().map(|hash| &index[hash]).collect();
    Ok(json!({"assets":assets,"newBlobs":added.len(),"complete":true}))
}

fn upload(dir: &Path, index: Catalog, item: &Value) -> Res<Value> {
    let hash = item["sha256"]
        .as_str()
        .filter(|s| id(s))
        .ok_or("Expected lowercase SHA-256")?;
    let total = item["size"]
        .as_u64()
        .filter(|n| (1..=MAX_FILE as u64).contains(n))
        .ok_or("Invalid upload size")?;
    let data = item.get("data").map(decode).transpose()?;
    if let Some(info) = index.get(hash) {
        if info["bytes"] != total {
            return Err("Size disagrees with stored asset".into());
        }
        return Ok(json!({"assets":[info],"complete":true,"newBlobs":0}));
    }
    let path = dir.join(format!("{hash}.{total}.part"));
    reject_link(&path)?;
    let offset = if path.try_exists()? {
        fs::metadata(&path)?.len()
    } else {
        0
    };
    let status = |n: u64| json!({"complete":false,"offset":n,"size":total});
    let Some(bytes) = data else {
        return Ok(status(offset));
    };
    if item["offset"].as_u64() != Some(offset) {
        return Err(format!("Expected offset {offset}").into());
    }
    let end = offset + bytes.len() as u64;
    if end > total {
        return Err("Chunk exceeds declared size".into());
    }
    let meta = path.with_extension("source");
    if end < total {
        if offset == 0 {
            replace(&meta, &serde_json::to_vec(&source_meta(item, hash)?)?)?;
        }
        let mut f = File::options().create(true).append(true).open(path)?;
        f.write_all(&bytes)?;
        f.sync_all()?;
        return Ok(status(end));
    }
    let mut all = if offset > 0 {
        read_file(&path, MAX_FILE)?
    } else {
        Vec::new()
    };
    all.extend(bytes);
    if digest(&all) != hash {
        if offset > 0 {
            fs::remove_file(path)?;
            let _ = fs::remove_file(meta);
        }
        return Err("Upload checksum mismatch. Restart at offset 0.".into());
    }
    let source = if offset > 0 {
        let mut first: Value = serde_json::from_slice(&read_file(&meta, 8192)?)?;
        for field in ["name", "credit"] {
            if let Some(value) = item.get(field) {
                first[field] = value.clone();
            }
        }
        source_meta(&first, hash)?
    } else {
        source_meta(item, hash)?
    };
    let result = publish(dir, index, vec![(all, source)]);
    if offset > 0 {
        let _ = fs::remove_file(path);
        let _ = fs::remove_file(meta);
    }
    result
}

fn import(dir: &Path, args: &Value) -> Res<Value> {
    let lock = dir.join("store.lock");
    reject_link(&lock)?;
    let guard = File::options().create(true).append(true).open(lock)?;
    guard.lock()?;
    let index = catalog(dir)?;
    if let Some(item) = args.get("upload") {
        if args.get("files").is_some() || args.get("folder").is_some() {
            return Err("Choose files or upload".into());
        }
        return upload(dir, index, item);
    }
    let items = args["files"]
        .as_array()
        .filter(|a| (1..=MAX_COUNT).contains(&a.len()))
        .ok_or("Expected 1 to 32 files")?;
    let folder = args
        .get("folder")
        .map(|v| {
            v.as_str()
                .filter(|s| !s.is_empty())
                .map(Path::new)
                .ok_or("Expected folder path")
        })
        .transpose()?;
    let mut files = Vec::new();
    let mut size = 0;
    for item in items {
        let (bytes, source) = match (item.get("path"), item.get("data")) {
            (Some(p), None) => {
                let path = source_path(folder, p.as_str().ok_or("Invalid path")?)?;
                let name = path
                    .file_name()
                    .and_then(|n| n.to_str())
                    .ok_or("Invalid filename")?;
                (read_file(&path, MAX_FILE)?, source_meta(item, name)?)
            }
            (None, Some(data)) => (decode(data)?, source_meta(item, "image")?),
            _ => return Err("Each file needs either path or data".into()),
        };
        size += bytes.len();
        if size > MAX_BATCH {
            return Err("Batch exceeds 16 MiB".into());
        }
        files.push((bytes, source));
    }
    publish(dir, index, files)
}

pub(super) fn call(name: &str, args: &Value) -> Res<Value> {
    let dir = directory(args)?;
    let result = if name == "list_assets" {
        json!({"assets":catalog(&dir)?.into_values().collect::<Vec<_>>()})
    } else {
        import(&dir, args)?
    };
    Ok(json!([{"type":"text","text":result.to_string()}]))
}

// Standard Markdown reference definitions bundle one exact data URI per hash.
// Repeated captions refer to that definition without expanding base64 in the source.
pub(super) fn embed(md: &mut String, assets: &Value) -> Res<usize> {
    let dir = directory(assets)?;
    embed_from(&dir, md, &assets["refs"])
}

fn embed_from(dir: &Path, md: &mut String, refs: &Value) -> Res<usize> {
    let aliases = refs
        .as_object()
        .filter(|a| (1..=MAX_COUNT).contains(&a.len()))
        .ok_or("Expected 1 to 32 asset refs")?;
    // Reserve the generated label namespace. CommonMark uses the first definition
    // case-insensitively, so an earlier label could silently redirect every figure.
    if md.split('[').skip(1).any(|s| {
        s.get(..3).is_some_and(|p| p.eq_ignore_ascii_case("nc-"))
            && s.get(3..67)
                .is_some_and(|label| label.bytes().all(|c| c.is_ascii_hexdigit()))
            && s.as_bytes().get(67) == Some(&b']')
    }) {
        return Err("Reserved Markdown label [nc-<asset ID>] already in use".into());
    }
    let index = catalog(dir)?;
    let mut used = BTreeMap::new();
    let mut output = String::new();
    let mut rest = md.as_str();
    let mut rendered_bytes = 0u64;
    while let Some((before, after)) = rest.split_once("{{asset:") {
        let (alias, tail) = after.split_once("}}").ok_or("Unclosed asset placeholder")?;
        let hash = aliases
            .get(alias)
            .and_then(Value::as_str)
            .filter(|s| key(alias) && id(s))
            .ok_or_else(|| format!("Invalid or missing asset ref {alias}"))?;
        let info = index.get(hash).ok_or("Unknown asset in this scope")?;
        // Each Markdown image expands back to a complete URL in the rendered HTML.
        let len = info["bytes"]
            .as_u64()
            .filter(|n| *n <= MAX_FILE as u64)
            .ok_or("Invalid asset size")?;
        rendered_bytes += len.div_ceil(3) * 4;
        if rendered_bytes > MAX_RENDER {
            return Err("Repeated image URLs would exceed 32 MiB".into());
        }
        used.insert(hash, info);
        output.push_str(before);
        output.push_str(&format!("![{alias}][nc-{hash}]"));
        if output.len() > MAX_MD {
            return Err("Markdown exceeds 8 MiB".into());
        }
        rest = tail;
    }
    output.push_str(rest);
    if used.is_empty() {
        return Err("No {{asset:key}} placeholders found".into());
    }
    output.push_str("\n\n");
    for (hash, info) in &used {
        let bytes = read_file(&dir.join(hash), MAX_FILE)?;
        if digest(&bytes) != **hash || info["bytes"] != bytes.len() {
            return Err("Stored asset checksum mismatch".into());
        }
        let mime = match info["mime"].as_str() {
            Some(m @ ("image/png" | "image/jpeg")) => m,
            _ => return Err("Unsupported asset type".into()),
        };
        output.push_str(&format!("[nc-{hash}]: data:{mime};base64,"));
        if output.len() + bytes.len().div_ceil(3) * 4 + 1 > MAX_MD {
            return Err("Embedded Markdown exceeds 8 MiB".into());
        }
        STANDARD.encode_string(bytes, &mut output);
        output.push('\n');
    }
    *md = output;
    Ok(used.len())
}

#[cfg(test)]
mod tests {
    use super::*;
    fn fixture(name: &str) -> (PathBuf, Vec<u8>) {
        let path = std::env::temp_dir().join(format!("nc-assets-{}-{name}", std::process::id()));
        fs::create_dir_all(&path).unwrap();
        let mut bytes = Cursor::new(Vec::new());
        image::RgbImage::new(8, 5)
            .write_to(&mut bytes, image::ImageFormat::Png)
            .unwrap();
        (path, bytes.into_inner())
    }

    #[test]
    fn portable_image_is_stored_once_and_renders_after_moving() {
        let (dir, bytes) = fixture("move");
        fs::write(dir.join("clock.png"), &bytes).unwrap();
        let request = json!({"folder":dir,"files":[{"path":"clock.png","credit":"Lecture 4"},{"data":STANDARD.encode(&bytes)}]});
        let receipt = import(&dir, &request).unwrap();
        assert_eq!(receipt["newBlobs"], 1);
        assert_eq!(receipt["assets"][0]["id"], digest(&bytes));
        assert_eq!(receipt["assets"][0]["sources"][0]["credit"], "Lecture 4");
        assert_eq!(receipt["assets"][0]["width"], 8);
        assert_eq!(receipt["assets"][0]["height"], 5);
        assert_eq!(import(&dir, &request).unwrap()["newBlobs"], 0);
        let hash = digest(&bytes);
        let mut shadow = format!("[NC-{hash}]: fake.png\n\n{{{{asset:clock}}}}");
        assert!(embed_from(&dir, &mut shadow, &json!({"clock":hash})).is_err());
        let mut md = String::from("{{asset:clock}}\n\n{{asset:clock}}\n\n{{asset:diagram}}");
        assert_eq!(
            embed_from(&dir, &mut md, &json!({"clock":hash,"diagram":hash})).unwrap(),
            1
        );
        assert!(!md.contains(dir.to_str().unwrap()));
        assert_eq!(md.matches("data:image/").count(), 1);
        assert_eq!(md.matches(&STANDARD.encode(&bytes)).count(), 1);
        let target = dir.with_extension("md");
        fs::write(dir.join("notes.md"), md).unwrap();
        fs::rename(dir.join("notes.md"), &target).unwrap();
        fs::remove_dir_all(dir).unwrap();
        let html = noteful_core::markdown_html(&fs::read_to_string(&target).unwrap());
        assert_eq!(html.matches("<img ").count(), 3);
        assert_eq!(html.matches(&STANDARD.encode(&bytes)).count(), 3);
        fs::remove_file(target).unwrap();
    }

    #[test]
    fn chunks_resume_verify_offsets_and_reject_invalid_payloads() {
        let (dir, bytes) = fixture("resume");
        let hash = digest(&bytes);
        let send = |data: &[u8], offset: usize| {
            import(
                &dir,
                &json!({"upload":{"sha256":hash,"size":bytes.len(),"offset":offset,"data":STANDARD.encode(data)}}),
            )
        };
        let status =
            || import(&dir, &json!({"upload":{"sha256":hash,"size":bytes.len()}})).unwrap();
        assert_eq!(status()["offset"], 0);
        assert!(send(&vec![0; MAX_CHUNK + 1], 0).is_err());
        assert_eq!(send(&bytes[..18], 0).unwrap()["offset"], 18);
        assert_eq!(status()["offset"], 18);
        assert!(send(&bytes[18..], 17).is_err());
        assert!(send(&vec![1; bytes.len() - 18], 18).is_err());
        assert_eq!(status()["offset"], 0);
        assert!(catalog(&dir).unwrap().is_empty());
        send(&bytes[..18], 0).unwrap();
        assert_eq!(send(&bytes[18..], 18).unwrap()["complete"], true);
        assert_eq!(status()["assets"][0]["id"], hash);
        assert_eq!(fs::read(dir.join(hash)).unwrap(), bytes);
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn invalid_manifests_do_not_publish_valid_prefixes() {
        let (dir, bytes) = fixture("reject");
        let request = |bad: Value| {
            import(
                &dir,
                &json!({"folder":dir,"files":[{"data":STANDARD.encode(&bytes)},bad]}),
            )
        };
        for bad in [
            json!({"path":"../clock.png"}),
            json!({"path":dir}),
            json!({"data":STANDARD.encode(b"PK\x03\x04../x")}),
            json!({"data":STANDARD.encode(&bytes[..30])}),
            json!({"data":"!notbase64"}),
        ] {
            assert!(request(bad).is_err());
        }
        #[cfg(unix)]
        {
            fs::write(dir.join("a.png"), &bytes).unwrap();
            std::os::unix::fs::symlink(dir.join("a.png"), dir.join("link")).unwrap();
            assert!(request(json!({"path":"link"})).is_err());
        }
        let mut wide = Cursor::new(Vec::new());
        image::RgbImage::new(MAX_SIDE + 1, 1)
            .write_to(&mut wide, image::ImageFormat::Png)
            .unwrap();
        assert!(request(json!({"data":STANDARD.encode(wide.into_inner())})).is_err());
        assert!(catalog(&dir).unwrap().is_empty());
        assert!(!dir.join(digest(&bytes)).exists());
        assert!(directory(&json!({"scope":"../x"})).is_err());
        assert!(embed_from(
            &dir,
            &mut "{{asset:clock}}".to_owned(),
            &json!({"clock":"../../x"})
        )
        .is_err());
        fs::remove_dir_all(dir).unwrap();
    }
}
