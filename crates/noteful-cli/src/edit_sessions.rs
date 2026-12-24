//! One local journal per document edit session. Only a text delta crosses devices.
//! Checkpoints never come from the imported bundle and never contain chat messages.
use super::storage::{digest, key, read_file, reject_link, replace};
use super::*;
use std::fs::{self, File};

const MAX_FILE: usize = 128 << 20;
const MAX_TEXT: usize = 8 << 20;
const MAX_BUNDLE: usize = 16 << 20;
const MAX_OPS: usize = 64;

pub(super) fn tool_spec() -> Value {
    tool("edit_session","Inspect or control a staged create_markdown/write_notes session. Preview first. Reject, apply, undo and redo require the current revision. Export/import a .ncsession bundle using bundle and an explicit path for import. Import only stages.",
        json!({"action":{"type":"string","enum":["list","status","preview","reject","apply","undo","redo","export","import"]},
        "session":{"type":"string"},"revision":{"type":"string"},"path":{"type":"string"},"bundle":{"type":"string"},
        "offset":{"type":"integer","minimum":0,"description":"Preview offset in Unicode characters"}}), &["action"])
}

pub(super) fn stage(args: &Value, path: &Path, md: Option<String>) -> Res<Value> {
    dispatch(&storage::directory("mcp-sessions")?, args, Some((path, md)))
}
pub(super) fn manage(args: &Value) -> Res<Value> {
    dispatch(&storage::directory("mcp-sessions")?, args, None)
}

fn field<'a>(v: &'a Value, name: &str) -> Res<&'a str> {
    v[name]
        .as_str()
        .filter(|s| !s.is_empty())
        .ok_or_else(|| format!("Missing or invalid {name}").into())
}

fn check_path(path: &Path) -> Res<PathBuf> {
    let absolute = std::env::current_dir()?.join(path);
    for part in absolute.ancestors() {
        reject_link(part)?;
    }
    if path
        .components()
        .any(|c| c == std::path::Component::ParentDir)
        || absolute.to_str().is_none()
    {
        return Err("Use a UTF-8 path without parent traversal".into());
    }
    Ok(absolute)
}

fn kind(path: &Path) -> Res<&'static str> {
    match path
        .extension()
        .and_then(|v| v.to_str())
        .unwrap_or_default()
        .to_ascii_lowercase()
        .as_str()
    {
        "md" | "markdown" => Ok("markdown"),
        "notecomp" | "notepart" | "nfedit" => Ok("notes"),
        _ => Err("Sessions support .md, .markdown, .notecomp, .notepart and .nfedit".into()),
    }
}

fn current(path: &Path) -> Res<Option<Vec<u8>>> {
    check_path(path)?;
    if path.try_exists()? {
        Ok(Some(read_file(path, MAX_FILE)?))
    } else {
        Ok(None)
    }
}
fn revision(bytes: Option<&[u8]>) -> Value {
    json!(bytes.map(digest))
}

fn original(path: &Path, bytes: Option<&[u8]>) -> Res<String> {
    let text = match (kind(path)?, bytes) {
        ("markdown", data) => std::str::from_utf8(data.unwrap_or_default())?.to_owned(),
        (_, Some(data)) => notes_of(path, data)?,
        _ => return Err("A notebook session needs an existing notebook".into()),
    };
    if text.len() > MAX_TEXT {
        return Err("Original Markdown exceeds 8 MiB".into());
    }
    Ok(text)
}

// Longest common prefix and non-overlapping suffix, rounded to UTF-8 boundaries.
// One splice also handles arbitrary replacements and preserves byte-exact whitespace.
fn delta(before: &str, after: &str) -> Value {
    let mut head = before
        .bytes()
        .zip(after.bytes())
        .take_while(|(a, b)| a == b)
        .count();
    while !before.is_char_boundary(head) {
        head -= 1;
    }
    let mut tail = before[head..]
        .bytes()
        .rev()
        .zip(after[head..].bytes().rev())
        .take_while(|(a, b)| a == b)
        .count();
    while !before.is_char_boundary(before.len() - tail) {
        tail -= 1;
    }
    json!({"head":head,"tail":tail,"insert":&after[head..after.len()-tail]})
}
fn splice(before: &str, change: &Value) -> Res<(String, usize, usize)> {
    let number = |k: &str| {
        change[k]
            .as_u64()
            .filter(|n| *n <= before.len() as u64)
            .map(|n| n as usize)
            .ok_or("Invalid splice range")
    };
    let head = number("head")?;
    let tail = number("tail")?;
    let insert = change["insert"]
        .as_str()
        .ok_or("Missing replacement text")?;
    if head + tail > before.len()
        || !before.is_char_boundary(head)
        || !before.is_char_boundary(before.len() - tail)
        || head + tail + insert.len() > MAX_TEXT
    {
        return Err("Invalid UTF-8 splice or resulting Markdown exceeds 8 MiB".into());
    }
    Ok((
        format!(
            "{}{}{}",
            &before[..head],
            insert,
            &before[before.len() - tail..]
        ),
        head,
        tail,
    ))
}

// Atomic publication in the destination directory. Never follow a pre-existing
// temporary file or silently replace a new document created after staging.
fn publish(
    path: &Path,
    bytes: &[u8],
    expected: Option<&Value>,
    permissions: Option<fs::Permissions>,
) -> Res<()> {
    let parent = path.parent().ok_or("Missing target directory")?;
    fs::create_dir_all(parent)?;
    let mut random = [0u8; 16];
    getrandom::fill(&mut random).map_err(|e| format!("Cannot choose temporary filename: {e}"))?;
    let tmp = parent.join(format!(".nc-{:032x}.tmp", u128::from_le_bytes(random)));
    let mut opts = File::options();
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        opts.mode(0o600);
    }
    let mut f = opts.write(true).create_new(true).open(&tmp)?;
    let result = (|| -> Res<()> {
        f.write_all(bytes)?;
        if let Some(p) = permissions {
            f.set_permissions(p)?;
        }
        f.sync_all()?;
        drop(f);
        check_path(path)?;
        if let Some(hash) = expected {
            if revision(current(path)?.as_deref()) != *hash {
                return Err("Document changed before commit. No changes applied.".into());
            }
            fs::rename(&tmp, path)?;
        } else {
            fs::hard_link(&tmp, path)?;
        }
        Ok(())
    })();
    let _ = fs::remove_file(tmp);
    result
}

fn summary(record: &Value) -> Value {
    json!({"session":record["session"],"state":record["state"],"path":record["path"],"actor":record["actor"],
        "operations":record["ops"].as_object().map(|m|m.keys().collect::<Vec<_>>()),
        "base":record["base"],"revision":record["revision"],"pending":record["pending"],"imported":record["imported"]})
}

fn checkpoint(dir: &Path, file: &str, hash: &Value) -> Res<Option<Vec<u8>>> {
    if hash.is_null() {
        return Ok(None);
    }
    let data = read_file(&dir.join(file), MAX_FILE)?;
    if digest(&data) != hash.as_str().ok_or("Invalid checkpoint")? {
        return Err("Checkpoint checksum mismatch".into());
    }
    Ok(Some(data))
}

fn read_record(path: &Path) -> Res<Value> {
    Ok(serde_json::from_slice(&read_file(path, 128 << 10)?)?)
}
fn save(dir: &Path, record: &Value) -> Res<()> {
    replace(&dir.join("journal.json"), &serde_json::to_vec(record)?)
}

fn bundle_path(args: &Value) -> Res<PathBuf> {
    let path = check_path(Path::new(field(args, "bundle")?))?;
    if !path
        .extension()
        .is_some_and(|ext| ext.eq_ignore_ascii_case("ncsession"))
    {
        return Err("Use a .ncsession file".into());
    }
    Ok(path)
}

fn dispatch(root: &Path, args: &Value, staging: Option<(&Path, Option<String>)>) -> Res<Value> {
    // Serialize sessions that might target the same document, even across MCP clients.
    let lock = root.join("journal.lock");
    reject_link(&lock)?;
    let guard = File::options()
        .read(true)
        .write(true)
        .create(true)
        .truncate(false)
        .open(lock)?;
    guard.lock()?;
    let action = if staging.is_some() {
        "stage"
    } else {
        let action = field(args, "action")?;
        if action == "stage" {
            return Err("Use create_markdown or write_notes to stage changes".into());
        }
        action
    };
    if action == "list" {
        let mut entries = Vec::new();
        for entry in fs::read_dir(root)?.flatten() {
            if !entry.file_type()?.is_dir() {
                continue;
            }
            if let Ok(record) = read_record(&entry.path().join("journal.json")) {
                entries.push(summary(&record));
            }
        }
        return Ok(json!({"sessions":entries}));
    }
    let name = field(args, "session")?;
    if !key(name) {
        return Err("Use 1-64 letters, digits, - or _ for session".into());
    }
    let dir = root.join(digest(name.as_bytes()));
    reject_link(&dir)?;
    let journal = dir.join("journal.json");
    let existing = journal.try_exists()?;
    if existing && action == "import" {
        return Err("Choose an unused session ID for import".into());
    }
    if !existing && staging.is_none() && action != "import" {
        return Err("Unknown session".into());
    }
    let mut record = if existing {
        read_record(&journal)?
    } else {
        let target = match &staging {
            Some((path, _)) => check_path(path)?,
            None => check_path(Path::new(field(args, "path")?))?,
        };
        let actor = if action == "import" {
            "import"
        } else {
            args.get("actor")
                .map_or(Some("MCP"), Value::as_str)
                .filter(|s| key(s))
                .ok_or("Invalid actor")?
        };
        json!({"session":name,"path":target,"actor":actor,"state":"staged","ops":{},"imported":action=="import"})
    };
    let path = check_path(Path::new(field(&record, "path")?))?;
    let format = kind(&path)?;
    if let Some((target, md)) = &staging {
        if check_path(target)? != path || md.is_some() != (format == "markdown") {
            return Err("Use one document and matching tool per session".into());
        }
    }
    if record["state"] == "rejected" {
        return match action {
            "reject" | "status" => Ok(summary(&record)),
            _ => Err("Session was rejected".into()),
        };
    }
    let live = current(&path)?;
    let now = revision(live.as_deref());
    // A crash between publishing the file and recording completion is safe.
    // If unchanged, leave the prior state ready for explicit retry.
    if !record["pending"].is_null() {
        let finished = now == record["pending"]["expected"];
        if finished || now == record["pending"]["from"] {
            if finished {
                record["state"] = record["pending"]["state"].take();
            }
            record["pending"] = Value::Null;
            save(&dir, &record)?;
        } else if !matches!(action, "preview" | "status" | "export") {
            return Err("Interrupted session conflicts with a later edit. Preview or export the proposal. Target untouched.".into());
        }
    }
    let expected = if record["state"] == "applied" {
        &record["applied"]
    } else {
        &record["base"]
    };
    if action == "status" {
        let mut status = summary(&record);
        status["conflict"] = json!(now != *expected);
        return Ok(status);
    }
    if action == "reject" && record["state"] == "staged" {
        if args["revision"] != record["revision"] {
            return Err("Pass the reviewed session revision".into());
        }
        record["state"] = json!("rejected");
        save(&dir, &record)?;
        return Ok(summary(&record));
    }
    if existing && now != *expected && !matches!(action, "preview" | "export") {
        return Err(
            "Target changed. Review or export the session. No document was modified.".into(),
        );
    }
    if action == "stage" || action == "import" {
        let before = original(&path, live.as_deref())?;
        let (op, request, after) = if let Some((_, md)) = staging {
            let op = field(args, "operation_id")?;
            if !key(op) {
                return Err("Invalid operation_id".into());
            }
            let signature = digest(&serde_json::to_vec(args)?);
            if let Some(prev) = record["ops"].get(op) {
                if prev != &signature {
                    return Err("Operation ID already used for a different request".into());
                }
                return Ok(summary(&record));
            }
            if record["state"] != "staged" {
                return Err("Only staged sessions accept changes".into());
            }
            if record["ops"]
                .as_object()
                .ok_or("Invalid operation journal")?
                .len()
                >= MAX_OPS
            {
                return Err("Session has 64 operations".into());
            }
            let after = if let Some(md) = md {
                if live.is_some() && args["overwrite"] != true {
                    return Err("Specify overwrite:true to stage a replacement".into());
                }
                md
            } else {
                let prior = if existing {
                    splice(&before, &read_delta(&dir, &record)?)?.0
                } else {
                    before.clone()
                };
                merge_request(&prior, args)?
            };
            (op, signature, after)
        } else {
            let bytes = read_file(&bundle_path(args)?, MAX_BUNDLE)?;
            let bundle: Value = serde_json::from_slice(&bytes)?;
            let body = &bundle["payload"];
            if body["version"] != 1
                || body["kind"] != format
                || body.get("base") != Some(&now)
                || digest(&serde_json::to_vec(body)?) != field(&bundle, "sha256")?
            {
                return Err("Invalid bundle, version or base revision".into());
            }
            (
                "import",
                digest(&bytes),
                splice(&before, &body["change"])?.0,
            )
        };
        if after.len() > MAX_TEXT || after.trim().is_empty() || after == before {
            return Err("Expected changed non-empty Markdown within 8 MiB".into());
        }
        let payload = json!({"version":1,"kind":format,"base":now,"change":delta(&before,&after)});
        let encoded = serde_json::to_vec(&payload)?;
        if encoded.len() + 128 > MAX_BUNDLE {
            return Err("Session bundle exceeds 16 MiB".into());
        }
        let token = digest(&encoded);
        fs::create_dir_all(&dir)?;
        if !existing {
            if let Some(bytes) = live {
                replace(&dir.join("original"), &bytes)?;
            }
            record["base"] = now;
        }
        replace(&dir.join(&token), &encoded)?;
        let prior = record["revision"].take();
        record["revision"] = json!(token);
        record["ops"][op] = json!(request);
        save(&dir, &record)?;
        if let Some(old) = prior.as_str().filter(|s| *s != token && key(s)) {
            let _ = fs::remove_file(dir.join(old));
        }
        return Ok(summary(&record));
    }
    let change = read_delta(&dir, &record)?;
    let saved = checkpoint(&dir, "original", &record["base"])?;
    let before = original(&path, saved.as_deref())?;
    let (after, head, tail) = splice(&before, &change)?;
    if action == "preview" {
        let offset = args["offset"].as_u64().unwrap_or(0) as usize;
        let excerpt = |s: &str| s.chars().skip(offset).take(2048).collect::<String>();
        let mut report = summary(&record);
        report["preview"] = json!({"head_bytes":head,"tail_bytes":tail,"offset":offset,
            "before":excerpt(&before[head..before.len()-tail]),"after":excerpt(&after[head..after.len()-tail]),
            "removed_bytes":before.len()-head-tail,"inserted_bytes":after.len()-head-tail});
        return Ok(report);
    }
    if action == "export" {
        let out = bundle_path(args)?;
        let payload = json!({"version":1,"kind":format,"base":record["base"],"change":change});
        let bundle = json!({"sha256":record["revision"],"payload":payload});
        publish(&out, &serde_json::to_vec(&bundle)?, None, None)?;
        return Ok(json!({"written":out,"revision":record["revision"]}));
    }
    if args["revision"] != record["revision"] {
        return Err("Pass the reviewed session revision".into());
    }
    let state = field(&record, "state")?;
    let undo = match (action, state) {
        ("undo", "applied") => true,
        ("apply", "staged") | ("redo", "undone") => false,
        ("apply" | "redo", "applied") | ("undo", "undone") => return Ok(summary(&record)),
        _ => return Err("Action is not valid in this session state".into()),
    };
    let bytes = if undo {
        saved
    } else if action == "redo" {
        checkpoint(&dir, "applied", &record["applied"])?
    } else {
        let bytes = if format == "markdown" {
            after.into_bytes()
        } else {
            updated_notebook(&path, saved.as_deref().ok_or("Missing notebook")?, &after)?
        };
        if bytes.len() > MAX_FILE {
            return Err("Edited file exceeds 128 MiB".into());
        }
        replace(&dir.join("applied"), &bytes)?;
        record["applied"] = revision(Some(&bytes));
        Some(bytes)
    };
    record["pending"] = json!({"state":if undo{"undone"}else{"applied"},"expected":revision(bytes.as_deref()),"from":now});
    save(&dir, &record)?;
    let backup = PathBuf::from(format!("{}.bak", path.display()));
    let permissions = if live.is_some() {
        Some(fs::metadata(&path)?.permissions())
    } else {
        None
    };
    let commit = (|| -> Res<()> {
        // Never overwrite an unrelated sibling backup. Exact snapshots also live
        // inside this session, independently of any later edits to that sibling.
        if let Some(old) = &live {
            if !backup.try_exists()? {
                publish(&backup, old, None, permissions.clone())?;
            }
        }
        if let Some(content) = bytes {
            publish(&path, &content, live.as_ref().map(|_| &now), permissions)?;
        } else {
            // Only undoing a file created by this session reaches this arm.
            if revision(current(&path)?.as_deref()) != now {
                return Err("Document changed before undo. Target untouched.".into());
            }
            fs::remove_file(&path)?;
        }
        Ok(())
    })();
    if let Err(error) = commit {
        record["pending"] = Value::Null;
        save(&dir, &record)?;
        return Err(error);
    }
    record["state"] = record["pending"]["state"].take();
    record["pending"] = Value::Null;
    save(&dir, &record)?;
    Ok(summary(&record))
}

fn read_delta(dir: &Path, record: &Value) -> Res<Value> {
    let token = field(record, "revision")?;
    if !key(token) {
        return Err("Invalid revision".into());
    }
    let bytes = read_file(&dir.join(token), MAX_BUNDLE)?;
    if digest(&bytes) != token {
        return Err("Staged change checksum mismatch".into());
    }
    let mut body: Value = serde_json::from_slice(&bytes)?;
    Ok(body["change"].take())
}

#[cfg(test)]
mod tests {
    use super::*;
    fn fixture(name: &str) -> PathBuf {
        let mut random = [0u8; 8];
        getrandom::fill(&mut random).unwrap();
        let root =
            std::env::temp_dir().join(format!("nc-session-{name}-{}", u64::from_le_bytes(random)));
        fs::create_dir(&root).unwrap();
        root
    }
    fn edit(root: &Path, op: &str, path: &Path, text: &str) -> Res<Value> {
        dispatch(
            root,
            &json!({"session":"draft","operation_id":op,"overwrite":true,"actor":"local","markdown":text}),
            Some((path, Some(text.to_owned()))),
        )
    }
    fn act(root: &Path, action: &str, token: &Value) -> Res<Value> {
        dispatch(
            root,
            &json!({"action":action,"session":"draft","revision":token}),
            None,
        )
    }

    #[test]
    fn staged_retries_conflicts_and_byte_exact_history() {
        let root = fixture("history");
        let target = root.join("draft.md");
        let prior = "Résumé\r\n☀\n";
        let after = "Résumé\r\n☁\n";
        fs::write(&target, prior).unwrap();
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            fs::set_permissions(&target, fs::Permissions::from_mode(0o640)).unwrap();
        }
        fs::write(root.join("draft.tmp"), "user data").unwrap();
        fs::write(root.join("draft.md.tmp"), "user data").unwrap();
        let first = edit(&root, "first", &target, "Hello").unwrap();
        assert_eq!(first, edit(&root, "first", &target, "Hello").unwrap());
        assert!(edit(&root, "first", &target, "Oops").is_err());
        let next = edit(&root, "second", &target, after).unwrap();
        let token = &next["revision"];
        assert_ne!(token, &first["revision"]);
        assert!(act(&root, "apply", &first["revision"]).is_err());
        assert!(act(&root, "reject", &first["revision"]).is_err());
        assert!(act(&root, "stage", &first["revision"]).is_err());
        let preview = act(&root, "preview", token).unwrap();
        assert_eq!(preview["preview"]["before"], "☀");
        assert_eq!(preview["preview"]["after"], "☁");
        assert_eq!(fs::read_to_string(&target).unwrap(), prior);
        fs::write(&target, "manual change").unwrap();
        assert_eq!(act(&root, "status", token).unwrap()["conflict"], true);
        assert!(act(&root, "apply", token).is_err());
        assert_eq!(fs::read_to_string(&target).unwrap(), "manual change");
        fs::write(&target, prior).unwrap();
        for action in ["apply", "apply"] {
            assert_eq!(act(&root, action, token).unwrap()["state"], "applied");
        }
        assert_eq!(fs::read_to_string(&target).unwrap(), after);
        assert_eq!(
            fs::read_to_string(root.join("draft.md.bak")).unwrap(),
            prior
        );
        assert_eq!(
            edit(&root, "second", &target, after).unwrap()["state"],
            "applied"
        );
        fs::write(root.join("draft.md.bak"), "existing backup").unwrap();
        fs::write(&target, "another edit").unwrap();
        assert!(act(&root, "undo", token).is_err());
        assert_eq!(fs::read_to_string(&target).unwrap(), "another edit");
        fs::write(&target, after).unwrap();
        assert_eq!(act(&root, "undo", token).unwrap()["state"], "undone");
        assert_eq!(fs::read_to_string(&target).unwrap(), prior);
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            assert_eq!(
                fs::metadata(&target).unwrap().permissions().mode() & 0o777,
                0o640
            );
        }
        assert_eq!(act(&root, "redo", token).unwrap()["state"], "applied");
        assert_eq!(fs::read_to_string(&target).unwrap(), after);
        assert_eq!(
            fs::read_to_string(root.join("draft.md.bak")).unwrap(),
            "existing backup"
        );
        for temp in ["draft.tmp", "draft.md.tmp"] {
            assert_eq!(fs::read_to_string(root.join(temp)).unwrap(), "user data");
        }
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn imported_deltas_require_integrity_matching_base_and_explicit_apply() {
        let root = fixture("portable");
        let source = root.join("source.md");
        let target = root.join("restore.md");
        let bundle = root.join("session.ncsession");
        fs::write(root.join("session.tmp"), "other work").unwrap();
        let staged = edit(&root, "1", &source, "new").unwrap();
        let token = &staged["revision"];
        let export = json!({"action":"export","session":"draft","bundle":bundle});
        dispatch(&root, &export, None).unwrap();
        assert!(dispatch(&root, &export, None).is_err());
        assert_eq!(
            fs::read_to_string(root.join("session.tmp")).unwrap(),
            "other work"
        );
        let data = fs::read_to_string(&bundle).unwrap();
        assert!(!data.contains("source.md") && !data.contains("local"));
        let import = json!({"action":"import","session":"restored","bundle":bundle,"path":target});
        fs::write(&bundle, data.replace("new", "bad")).unwrap();
        assert!(dispatch(&root, &import, None).is_err());
        fs::write(&bundle, data).unwrap();
        fs::write(&target, "user data").unwrap();
        assert!(dispatch(&root, &import, None).is_err());
        fs::remove_file(&target).unwrap();
        let restored = dispatch(&root, &import, None).unwrap();
        assert_eq!(restored["state"], "staged");
        assert!(!target.exists());
        assert_eq!(restored["revision"], *token);
        assert_eq!(act(&root, "reject", token).unwrap()["state"], "rejected");
        assert!(act(&root, "apply", token).is_err());
        assert!(!source.exists());
        for action in ["apply", "undo", "redo"] {
            dispatch(
                &root,
                &json!({"session":"restored","action":action,"revision":token}),
                None,
            )
            .unwrap();
            assert_eq!(target.exists(), action != "undo");
        }
        assert_eq!(fs::read_to_string(target).unwrap(), "new");
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn interruption_before_and_after_publish_recovers_without_replaying() {
        let root = fixture("crash");
        let path = root.join("doc.md");
        let token = edit(&root, "1", &path, "saved").unwrap()["revision"].clone();
        let dir = root.join(digest(b"draft"));
        let mut pending = read_record(&dir.join("journal.json")).unwrap();
        pending["applied"] = json!(digest(b"saved"));
        pending["pending"] = json!({"state":"applied","expected":pending["applied"],"from":null});
        save(&dir, &pending).unwrap();
        assert_eq!(act(&root, "status", &token).unwrap()["state"], "staged");
        assert!(!path.exists());
        save(&dir, &pending).unwrap();
        fs::write(&path, "manual change").unwrap();
        assert_eq!(act(&root, "status", &token).unwrap()["conflict"], true);
        assert_eq!(
            act(&root, "preview", &token).unwrap()["preview"]["after"],
            "saved"
        );
        fs::write(&path, "saved").unwrap();
        assert_eq!(act(&root, "status", &token).unwrap()["state"], "applied");
        assert_eq!(act(&root, "apply", &token).unwrap()["state"], "applied");
        assert!(!root.join("doc.md.bak").exists());
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn notebook_session_appends_twice_and_undo_restores_exact_archive() {
        let root = fixture("notes");
        let target = root.join("draft.notecomp");
        let paper = fs::read(concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../../samples/1pag (noteful).noteful"
        ))
        .unwrap();
        let before = pack_notecomplete_with(&paper, "original", "Study", &[]).unwrap();
        fs::write(&target, &before).unwrap();
        let append = |text: &str| {
            dispatch(
                &root,
                &json!({"session":"draft","operation_id":text,"page":1,"text":text}),
                Some((&target, None)),
            )
        };
        append("one").unwrap();
        let staged = append("two").unwrap();
        let token = &staged["revision"];
        assert_eq!(fs::read(&target).unwrap(), before);
        act(&root, "apply", token).unwrap();
        let bytes = fs::read(&target).unwrap();
        let (note, markdown) = unpack_notecomplete(&bytes).unwrap();
        assert_eq!(note, paper);
        assert_eq!(
            markdown,
            "original\n\n<!-- page 1 -->\none\n\n<!-- page 1 -->\ntwo\n"
        );
        act(&root, "undo", token).unwrap();
        assert_eq!(fs::read(&target).unwrap(), before);
        act(&root, "redo", token).unwrap();
        assert_eq!(fs::read(&target).unwrap(), bytes);
        fs::remove_dir_all(root).unwrap();
    }
}
