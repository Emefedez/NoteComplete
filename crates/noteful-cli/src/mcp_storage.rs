//! Shared private storage primitives for local MCP tools.
use super::*;
use sha2::{Digest, Sha256};
use std::fs::{self, File};
use std::io::Read;

pub(super) fn digest(bytes: &[u8]) -> String {
    format!("{:x}", Sha256::digest(bytes))
}
pub(super) fn key(s: &str) -> bool {
    (1..=64).contains(&s.len())
        && s.bytes()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'-' | b'_'))
}
pub(super) fn directory(name: &str) -> Res<PathBuf> {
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
        .ok_or("Set NOTECOMPLETE_CONFIG for local MCP storage")?;
    let root = base.join(name);

    let mut builder = fs::DirBuilder::new();
    builder.recursive(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::DirBuilderExt;
        builder.mode(0o700);
    }
    let path = &root;

    reject_link(path)?;
    builder.create(path)?;
    Ok(root)
}

pub(super) fn reject_link(path: &Path) -> Res<()> {
    #[cfg(target_os = "macos")]
    if matches!(path.to_str(), Some("/var" | "/tmp" | "/etc")) {
        return Ok(());
    }
    if path.is_symlink() {
        return Err("Symlinks are not supported".into());
    }
    Ok(())
}

pub(super) fn read_file(path: &Path, max: usize) -> Res<Vec<u8>> {
    reject_link(path)?;
    if !path.is_file() {
        return Err(format!("Expected a regular file: {}", path.display()).into());
    }
    let mut bytes = Vec::new();
    File::open(path)?
        .take((max + 1) as u64)
        .read_to_end(&mut bytes)?;
    if bytes.len() > max {
        return Err(format!("File exceeds {max} bytes").into());
    }
    Ok(bytes)
}

pub(super) fn replace(path: &Path, bytes: &[u8]) -> Res<()> {
    let tmp = path.with_extension("tmp");
    reject_link(path)?;
    reject_link(&tmp)?;
    // The caller's file lock serializes writers, including crash recovery.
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
