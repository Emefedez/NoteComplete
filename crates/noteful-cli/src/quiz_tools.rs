//! Produce a standalone native quiz, without writing Markdown or modifying a note.
use super::{library, safe, tool, Res};
use serde_json::{json, Value};
use std::fs::{self, File};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

const MAX_QUESTIONS: usize = 500;
const MAX_OPTIONS: usize = 9;
const MAX_BYTES: usize = 8 << 20;

pub(super) fn tool_spec() -> Value {
    let index = json!({"type":"integer","minimum":0,"maximum":MAX_OPTIONS-1});
    tool("write_quiz", "Write a standalone .ncstudy quiz. Use zero-based answer or answers. Omit out for a new library file. Replacing out requires overwrite:true.",
        json!({
            "title":{"type":"string","maxLength":200},
            "questions":{"type":"array","minItems":1,"maxItems":MAX_QUESTIONS,"items":{
                "type":"object","required":["question","options"],
                "oneOf":[{"required":["answer"]},{"required":["answers"]}],
                "properties":{
                    "question":{"type":"string","maxLength":8192},
                    "options":{"type":"array","minItems":2,"maxItems":MAX_OPTIONS,"uniqueItems":true,"items":{"type":"string","maxLength":2048}},
                    "answer":index,
                    "answers":{"type":"array","minItems":1,"maxItems":MAX_OPTIONS,"uniqueItems":true,"items":index},
                    "explanation":{"type":"string","maxLength":8192},
                    "source":{"type":"object","required":["page"],"properties":{
                        "page":{"type":"integer","minimum":1,"maximum":1000000},
                        "quote":{"type":"string","maxLength":400}}}
                }
            }},
            "out":{"type":"string"},"overwrite":{"type":"boolean"}
        }), &["title","questions"])
}

fn text<'a>(v: &'a Value, field: &str, max: usize) -> Res<&'a str> {
    v.as_str()
        .map(str::trim)
        .filter(|s| !s.is_empty() && s.encode_utf16().count() <= max)
        .ok_or_else(|| format!("{field} must have 1–{max} characters").into())
}

fn question(item: &Value) -> Res<Value> {
    let prompt = text(&item["question"], "question", 8192)?;
    let choices = item["options"]
        .as_array()
        .filter(|v| (2..=MAX_OPTIONS).contains(&v.len()))
        .ok_or("Provide 2–9 options")?;
    let mut options = Vec::with_capacity(choices.len());
    for choice in choices {
        let value = text(choice, "option", 2048)?;
        if options.contains(&value) {
            return Err("Options must be distinct".into());
        }
        options.push(value);
    }
    let indices = match (item.get("answer"), item.get("answers")) {
        (Some(answer), None) => std::slice::from_ref(answer),
        (None, Some(answers)) => answers
            .as_array()
            .filter(|a| !a.is_empty() && a.len() <= options.len())
            .ok_or("Provide at least one answer index, at most one per option")?
            .as_slice(),
        _ => return Err("Provide either answer or answers".into()),
    };
    let mut answers = Vec::with_capacity(indices.len());
    for value in indices {
        let index = value
            .as_u64()
            .filter(|&n| n < options.len() as u64)
            .ok_or("Answer must be a zero-based index into options")?;
        if answers.contains(&index) {
            return Err("Duplicate answer index".into());
        }
        answers.push(index);
    }
    let mut q = json!({"question":prompt,"options":options,"answer":answers[0]});
    if answers.len() > 1 {
        q["answers"] = json!(answers);
        q["multi"] = json!(true);
    }
    if let Some(explanation) = item.get("explanation") {
        q["explanation"] = json!({"text":text(explanation,"explanation",8192)?,"withAnswer":true});
    }
    if let Some(source) = item.get("source") {
        let page = source["page"]
            .as_u64()
            .filter(|n| (1..=1_000_000).contains(n))
            .ok_or("source.page must be a positive page number up to 1000000")?;
        q["source"] = json!({"page":page});
        if let Some(quote) = source.get("quote") {
            q["source"]["quote"] = json!(text(quote, "source.quote", 400)?);
        }
    }
    Ok(q)
}

fn random_id() -> Res<String> {
    let mut bytes = [0; 16];
    getrandom::fill(&mut bytes).map_err(|e| format!("Cannot create quiz ID: {e}"))?;
    Ok(format!("{:032x}", u128::from_le_bytes(bytes)))
}

fn destination(args: &Value, title: &str) -> Res<PathBuf> {
    if let Some(value) = args.get("out") {
        let path = PathBuf::from(value.as_str().ok_or("Invalid out path")?);
        if !path
            .extension()
            .is_some_and(|ext| ext.eq_ignore_ascii_case("ncstudy"))
        {
            return Err("Quiz output must end in .ncstudy".into());
        }
        return Ok(path);
    }
    let stem = safe(title);
    let stem = stem
        .trim_matches([' ', '.'])
        .chars()
        .take(50)
        .collect::<String>();
    let stem = if stem.is_empty() { "Quiz" } else { &stem };
    let dir = library();
    let mut path = dir.join(format!("{stem}.ncstudy"));
    let mut n = 2;
    while path.try_exists()? {
        path = dir.join(format!("{stem} ({n}).ncstudy"));
        n += 1;
    }
    Ok(path)
}

fn publish(path: &Path, bytes: &[u8], overwrite: bool) -> Res<()> {
    if path
        .ancestors()
        .any(|p| super::storage::reject_link(p).is_err())
        || (path.try_exists()? && (!overwrite || !path.is_file()))
    {
        return Err("Choose a new quiz path or set overwrite:true for a regular file".into());
    }
    let dir = path.parent().ok_or("Invalid output path")?;
    fs::create_dir_all(dir)?;
    let tmp = dir.join(format!(".nc-{}.tmp", random_id()?));
    let mut options = File::options();
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    let mut file = options.write(true).create_new(true).open(&tmp)?;
    let result = (|| -> Res<()> {
        file.write_all(bytes)?;
        file.sync_all()?;
        drop(file);
        if overwrite {
            fs::rename(&tmp, path)?;
        } else {
            // Publish atomically even if a different client just created the same path.
            fs::hard_link(&tmp, path)?;
        }
        Ok(())
    })();
    let _ = fs::remove_file(tmp);
    result
}

pub(super) fn write(args: &Value) -> Res<Value> {
    let title = text(&args["title"], "title", 200)?;
    let overwrite = match args.get("overwrite") {
        None => false,
        Some(value) => value.as_bool().ok_or("overwrite must be boolean")?,
    };
    let entries = args["questions"]
        .as_array()
        .filter(|items| (1..=MAX_QUESTIONS).contains(&items.len()))
        .ok_or("Provide 1–500 questions")?;
    let mut questions = Vec::with_capacity(entries.len());
    for (i, entry) in entries.iter().enumerate() {
        questions.push(question(entry).map_err(|e| format!("Question {}: {e}", i + 1))?);
    }
    let created = SystemTime::now().duration_since(UNIX_EPOCH)?.as_millis() as u64;
    let pack = json!({
        "format":"notecomplete-study","version":1,"interactive":true,"title":title,"created":created,
        "quizzes":[{"id":random_id()?,"title":title,"created":created,"questions":Value::Array(questions),
            "answers":{},"at":0}]
    });
    let bytes = serde_json::to_vec(&pack)?;
    if bytes.len() > MAX_BYTES {
        return Err("Quiz exceeds 8 MiB. Split it into smaller quizzes.".into());
    }
    let path = destination(args, title)?;
    publish(&path, &bytes, overwrite && args.get("out").is_some())?;
    Ok(json!({"written":path,"questions":entries.len(),"open":"Open in NoteComplete."}))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn single() -> Value {
        json!({"question":"¿Qué unidad mide el tiempo?","options":["s","V"],"answer":0,
            "source":{"page":2,"quote":"Time in seconds"},"explanation":"Seconds measure time."})
    }

    #[test]
    fn quiz_schema_and_answer_validation_agree() {
        let spec = tool_spec();
        assert_eq!(spec["name"], "write_quiz");
        let schema = &spec["inputSchema"];
        assert_eq!(schema["required"], json!(["title", "questions"]));
        let items = &schema["properties"]["questions"]["items"];
        assert_eq!(items["properties"]["options"]["maxItems"], MAX_OPTIONS);
        assert_eq!(items["oneOf"].as_array().unwrap().len(), 2);

        for bad in [
            json!({"answer":2}),
            json!({"answer":-1}),
            json!({"answer":1.5}),
            json!({"answer":"0"}),
            json!({"answers":[0]}),
            json!({"answer":null}),
            json!({"question":" "}),
            json!({"options":["s"," s"]}),
            json!({"options":["a"]}),
            json!({"options":["a",null]}),
            json!({"source":{"page":0}}),
            json!({"source":{"page":1,"quote":"x".repeat(401)}}),
            json!({"question":"🌏".repeat(4097)}),
        ] {
            let mut item = single();
            item.as_object_mut()
                .unwrap()
                .extend(bad.as_object().unwrap().clone());
            assert!(question(&item).is_err());
        }
        let mut item = single();
        item.as_object_mut().unwrap().remove("answer");
        assert!(question(&item).is_err());
        for bad in [
            json!([]),
            json!([0, 0]),
            json!([0, 2]),
            json!([false]),
            json!(1),
        ] {
            item["answers"] = bad;
            assert!(question(&item).is_err());
        }
        item["answers"] = json!([1]);
        let normalized = question(&item).unwrap();
        assert_eq!(normalized["answer"], 1);
        assert!(normalized.get("multi").is_none());
    }

    #[test]
    fn standalone_interactive_pack_is_clean_and_outputs_are_guarded() {
        let dir = std::env::temp_dir().join(format!("nc-quiz-{}", random_id().unwrap()));
        let path = dir.join("test.ncstudy");
        let multiple = json!({"question":"Select SI base units", "options":["s","m","W"],"answers":[1,0],
            "disputed":true,"correction":{"answer":2},"images":["example.png"]});
        let mut args = json!({"title":"SI units","questions":[single(),multiple],"out":path});
        let report = write(&args).unwrap();
        assert_eq!(report["questions"], 2);
        assert_eq!(report["written"], json!(path));
        assert!(report.get("quizzes").is_none());
        let bytes = fs::read(&path).unwrap();
        let pack: Value = serde_json::from_slice(&bytes).unwrap();
        assert_eq!(pack["format"], "notecomplete-study");
        assert_eq!(pack["version"], 1);
        assert_eq!(pack["interactive"], true);
        let quiz = &pack["quizzes"][0];
        assert_eq!(quiz["id"].as_str().unwrap().len(), 32);
        assert_eq!(quiz["at"], 0);
        assert_eq!(quiz["answers"], json!({}));
        assert_eq!(quiz["created"], pack["created"]);
        let items = &quiz["questions"];
        assert_eq!(items[0]["explanation"]["withAnswer"], true);
        assert_eq!(items[0]["source"]["page"], 2);
        assert_eq!(items[1]["answers"], json!([1, 0]));
        assert_eq!(items[1]["answer"], 1);
        assert_eq!(items[1]["multi"], true);
        for key in ["correction", "images", "disputed"] {
            assert!(items[1].get(key).is_none());
        }

        assert!(write(&args).is_err());
        args["overwrite"] = json!(true);
        args["questions"][1]["answers"] = json!([2, 2]);
        assert!(write(&args).is_err());
        assert_eq!(fs::read(&path).unwrap(), bytes);
        args["questions"] = json!([single()]);
        write(&args).unwrap();
        let updated: Value = serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
        assert_ne!(quiz["id"], updated["quizzes"][0]["id"]);
        assert_eq!(
            updated["quizzes"][0]["questions"].as_array().unwrap().len(),
            1
        );
        let md = dir.join("notes.md");
        args["out"] = json!(md);
        assert!(write(&args).is_err());
        assert!(!md.exists());
        #[cfg(unix)]
        {
            let link = dir.join("link.ncstudy");
            std::os::unix::fs::symlink(&path, &link).unwrap();
            args["out"] = json!(link);
            assert!(write(&args).is_err());
        }
        fs::remove_dir_all(dir).unwrap();
    }
}
