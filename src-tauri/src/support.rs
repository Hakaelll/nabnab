use crate::{dependencies, engine, failure, library, AppState};
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{
    fs,
    io::{ErrorKind, Read, Seek, SeekFrom, Write},
    path::{Path, PathBuf},
    sync::{Arc, OnceLock},
};
use tauri::AppHandle;
use tokio::sync::{watch, Semaphore};

static THUMBNAILS: OnceLock<Semaphore> = OnceLock::new();
const CACHE_FILES: usize = 512;
const CACHE_BYTES: u64 = 128 * 1024 * 1024;
const CACHE_MARKER: &str = ".nabnab-cache-v1";
const CACHE_SIGNATURE: &[u8] = b"nabnab thumbnails v1";
const PENDING_SUFFIX: &str = ".pending.jpg";

fn slots() -> &'static Semaphore {
    THUMBNAILS.get_or_init(|| Semaphore::new(1))
}
fn cache_root(state: &AppState) -> Result<PathBuf, String> {
    let guard = state.repository.lock().unwrap();
    Ok(guard
        .as_ref()
        .ok_or("Open the app first.")?
        .root()
        .join("thumbnail-cache"))
}
fn cache_file(name: &str) -> bool {
    let Some(stem) = name.strip_suffix(PENDING_SUFFIX).or_else(|| name.strip_suffix(".jpg"))
        .filter(|_| name.len() < 180) else {
        return false;
    };
    let mut fields = stem.strip_suffix("-stored").or_else(|| stem.strip_suffix("-scene"))
        .unwrap_or(stem).rsplit('-');
    let last = fields.next().unwrap_or_default();
    let decimal = |value: &str| !value.is_empty() && value.bytes().all(|b| b.is_ascii_digit());
    if !decimal(last) {
        if last.len() != 16 || !last.bytes().all(|b| b.is_ascii_hexdigit())
            || !fields.next().is_some_and(decimal)
        {
            return false;
        }
    }
    fields.next().is_some_and(decimal)
        && fields.clone().next().is_some()
        && fields.all(|field| !field.is_empty() && field.bytes().all(|b| b.is_ascii_hexdigit()))
}
pub fn thumbnail_path(root: &Path, item: &library::LibraryItem, stored: bool) -> Result<PathBuf, String> {
    if stored && item.kind != "image" {
        return Err("Choose an image to view its stored pixels.".into());
    }
    let cover_path = if stored { None } else { item.details.audio_cover.as_deref() };
    let selected = cover_path.map(library::authorized_path).transpose()?;
    let input = selected.as_deref().unwrap_or(&item.path);
    let metadata = fs::metadata(input)
        .map_err(|_| "The file was not found. Locate it in the library.")?;
    let stamp = metadata
        .modified()
        .ok()
        .and_then(|v| v.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|v| v.as_nanos())
        .unwrap_or(0);
    if !item.id.bytes().all(|b| b.is_ascii_hexdigit() || b == b'-') {
        return Err("Invalid media identifier.".into());
    }
    let cover = item.details.audio_cover.as_ref().map(|path| {
        let hash = format!("{:x}", Sha256::digest(path.to_string_lossy().as_bytes()));
        format!("-{}", &hash[..16])
    }).unwrap_or_default();
    let variant = if stored {
        "-stored"
    } else if item.kind == "video" && cover.is_empty() {
        "-scene"
    } else {
        &cover
    };
    Ok(root.join(format!("{}-{}-{stamp}{variant}.jpg", item.id, metadata.len())))
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CacheStatus {
    pub bytes: u64,
    pub files: usize,
    pub max_bytes: u64,
    pub max_files: usize,
}
fn checked_cache(root: &Path) -> Result<Option<PathBuf>, String> {
    match fs::symlink_metadata(root) {
        Err(e) if e.kind() == ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(e.to_string()),
        Ok(_) => {}
    }
    let root = library::authorized_path(root)?;
    let marker = library::authorized_path(&root.join(CACHE_MARKER)).ok();
    if marker
        .filter(|path| fs::metadata(path).is_ok_and(|meta| meta.is_file() && meta.len() == CACHE_SIGNATURE.len() as u64))
        .and_then(|path| fs::read(path).ok())
        .as_deref() != Some(CACHE_SIGNATURE)
    {
        return Err("The thumbnail cache ownership marker could not be verified.".into());
    }
    Ok(Some(root))
}

fn files(root: &Path) -> Result<Vec<(PathBuf, fs::Metadata)>, String> {
    let mut result = vec![];
    for entry in fs::read_dir(root).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        if cache_file(&entry.file_name().to_string_lossy()) {
            match fs::symlink_metadata(entry.path()) {
                Ok(meta) if meta.is_file() && !library::is_link(&meta) => result.push((entry.path(), meta)),
                Ok(_) => {}
                Err(e) if e.kind() == ErrorKind::NotFound => {}
                Err(e) => return Err(e.to_string()),
            }
        }
    }
    Ok(result)
}
pub fn cache_status(state: &AppState) -> Result<CacheStatus, String> {
    let entries = match checked_cache(&cache_root(state)?)? {
        Some(root) => files(&root)?,
        None => Vec::new(),
    };
    Ok(CacheStatus {
        bytes: entries.iter().map(|(_, m)| m.len()).sum(),
        files: entries.len(),
        max_bytes: CACHE_BYTES,
        max_files: CACHE_FILES,
    })
}
pub async fn clear_cache(state: &AppState) -> Result<CacheStatus, String> {
    let _permit = slots().acquire().await.map_err(|e| e.to_string())?;
    if let Some(root) = checked_cache(&cache_root(state)?)? {
        for (path, _) in files(&root)? {
            remove_thumbnail(&path).map_err(|e| format!("Could not remove a thumbnail: {e}"))?;
        }
    }
    cache_status(state)
}

fn remove_thumbnail(path: &Path) -> std::io::Result<()> {
    match fs::remove_file(path) {
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(()),
        result => result,
    }
}

pub fn trim_thumbnail_cache(root: &Path) -> Result<(), String> {
    if let Some(root) = checked_cache(&root.join("thumbnail-cache"))? {
        trim(&root, None, CACHE_FILES, CACHE_BYTES)?;
    }
    Ok(())
}

fn trim(root: &Path, keep: Option<&Path>, max_files: usize, max_bytes: u64) -> Result<(), String> {
    let (pending, mut entries): (Vec<_>, Vec<_>) = files(root)?.into_iter().partition(|(path, _)| {
        path.file_name().is_some_and(|name| name.to_string_lossy().ends_with(PENDING_SUFFIX))
    });
    for (path, _) in pending {
        remove_thumbnail(&path).map_err(|error| format!("Could not remove an unfinished thumbnail: {error}"))?;
    }
    let mut count = entries.len();
    let mut total = entries.iter().map(|(_, meta)| meta.len()).sum::<u64>();
    if count <= max_files && total <= max_bytes {
        return Ok(());
    }
    entries.sort_unstable_by(|(a_path, a), (b_path, b)| {
        a.modified().ok().cmp(&b.modified().ok()).then_with(|| a_path.cmp(b_path))
    });
    for (path, meta) in entries {
        if keep == Some(path.as_path()) || remove_thumbnail(&path).is_err() {
            continue;
        }
        count -= 1;
        total -= meta.len();
        if count <= max_files && total <= max_bytes {
            return Ok(());
        }
    }
    Err("The thumbnail cache could not be brought within its limits.".into())
}

fn complete_jpeg(path: &Path, size: u64) -> std::io::Result<bool> {
    if !(4..=CACHE_BYTES).contains(&size) {
        return Ok(false);
    }
    let mut file = fs::File::open(path)?;
    let mut marker = [0; 2];
    file.read_exact(&mut marker)?;
    if marker != [0xff, 0xd8] {
        return Ok(false);
    }
    file.seek(SeekFrom::End(-2))?;
    file.read_exact(&mut marker)?;
    Ok(marker == [0xff, 0xd9])
}

fn preview_offset(duration: Option<f64>) -> Option<f64> {
    duration.filter(|s| s.is_finite() && *s >= 0.5).map(|s| (s * 0.15).min(2.0))
}

async fn render_thumbnail(
    engines: &Path,
    input: &Path,
    pending: &Path,
    stored: bool,
    sample: bool,
    duration: Option<f64>,
) -> Result<(), String> {
    let mut args = ["-hide_banner", "-v", "error", "-nostdin", "-n", "-protocol_whitelist", "file",
        "-format_whitelist", "mov,matroska,webm,avi,mp3,aac,ogg,wav,flac,asf,mpeg,mpegts,image2,jpeg_pipe,png_pipe,webp_pipe,bmp_pipe,gif"]
        .map(str::to_owned).to_vec();
    if stored {
        args.push("-noautorotate".into());
    }
    if let Some(offset) = preview_offset(duration).filter(|_| sample) {
        args.extend(["-ss".into(), format!("{offset:.3}")]);
    }
    args.extend(["-i".into(), input.to_string_lossy().into_owned()]);
    let mut filter = String::from("scale=320:180:force_original_aspect_ratio=decrease");
    if sample {
        // Skip attached artwork and buffer only scaled frames, even for 4K sources.
        args.extend(["-map".into(), "0:V:0".into()]);
        filter.push_str(",thumbnail=8");
    }
    args.extend(["-vf".into(), filter, "-frames:v".into(), "1".into()]);
    if stored {
        args.extend(["-map_metadata".into(), "-1".into()]);
    }
    args.extend(["-q:v".into(), "5".into(), pending.to_string_lossy().into_owned()]);
    let (_sender, cancel) = watch::channel(false);
    let result = engine::tool(engines, "ffmpeg.exe", args, cancel).await;
    let size = fs::metadata(pending).map(|meta| meta.len()).unwrap_or(0);
    if result.is_ok() && complete_jpeg(pending, size).unwrap_or(false) {
        return Ok(());
    }
    remove_thumbnail(pending).map_err(|e| e.to_string())?;
    result.map_err(|e| failure::sanitize(&e))?;
    Err("The thumbnail could not be generated.".into())
}

pub async fn thumbnail(app: &AppHandle, state: &Arc<AppState>, id: &str, stored: bool) -> Result<String, String> {
    let item = {
        let guard = state.repository.lock().unwrap();
        guard
            .as_ref()
            .ok_or("Open the app first.")?
            .data
            .library
            .iter()
            .find(|i| i.id == id)
            .cloned()
            .ok_or("Library item not found.")?
    };
    if item.kind == "audio" && item.details.audio_cover.is_none()
        && !item.details.audio.as_ref().is_some_and(|tags| tags.embedded_cover) {
        return Err("This audio file has no indexed embedded cover.".into());
    }
    let root = cache_root(state)?;
    let source = if stored { &item.path } else { item.details.audio_cover.as_ref().unwrap_or(&item.path) };
    let input = library::authorized_path(source)?;
    let _permit = slots().acquire().await.map_err(|e| e.to_string())?;
    let cache = match checked_cache(&root)? {
        Some(cache) => cache,
        None => {
            library::authorized_path(root.parent().ok_or("Invalid thumbnail cache path.")?)?;
            fs::create_dir(&root).map_err(|e| e.to_string())?;
            fs::OpenOptions::new()
                .write(true)
                .create_new(true)
                .open(root.join(CACHE_MARKER))
                .and_then(|mut marker| marker.write_all(CACHE_SIGNATURE))
                .map_err(|e| e.to_string())?;
            checked_cache(&root)?.ok_or("The thumbnail cache is unavailable.")?
        }
    };
    let output = thumbnail_path(&root, &item, stored)?;
    let exists = match fs::symlink_metadata(&output) {
        Ok(meta) if meta.is_file() && !library::is_link(&meta) => {
            let complete = complete_jpeg(&output, meta.len()).map_err(|e| e.to_string())?;
            if !complete {
                remove_thumbnail(&output).map_err(|e| e.to_string())?;
            }
            complete
        }
        Ok(_) => return Err("The thumbnail path is not a regular cache file.".into()),
        Err(e) if e.kind() == ErrorKind::NotFound => false,
        Err(e) => return Err(e.to_string()),
    };
    if !exists {
        let published = cache.join(output.file_name().ok_or("Invalid thumbnail path.")?);
        let pending = published.with_extension(PENDING_SUFFIX.trim_start_matches('.'));
        remove_thumbnail(&pending).map_err(|e| e.to_string())?;
        let engines = dependencies::engine_root(app)?;
        let sample = item.kind == "video" && item.details.audio_cover.is_none();
        let generate = |sample| render_thumbnail(&engines, &input, &pending, stored, sample, item.duration);
        // A clip with an incorrect duration can yield no frame at the requested offset.
        if !sample || generate(true).await.is_err() {
            generate(false).await?;
        }
        if let Err(error) = fs::rename(&pending, &published) {
            let _ = remove_thumbnail(&pending);
            return Err(format!("Could not publish the thumbnail: {error}"));
        }
        if let Some(old_stem) = published.file_name().and_then(|v| v.to_str())
            .and_then(|s| s.strip_suffix("-scene.jpg")) {
            let old = cache.join(format!("{old_stem}.jpg"));
            if fs::symlink_metadata(&old).is_ok_and(|m| m.is_file() && !library::is_link(&m)) {
                let _ = remove_thumbnail(&old);
            }
        }
        if let Err(error) = trim(&cache, Some(&published), CACHE_FILES, CACHE_BYTES) {
            let _ = remove_thumbnail(&published);
            return Err(error);
        }
    }
    let mode = if stored { "stored/" } else { "" };
    Ok(format!("http://nabmedia.localhost/thumbnail/{mode}{id}"))
}
pub fn diagnostics(
    state: &AppState,
    engines: Vec<dependencies::EngineStatus>,
) -> Result<Vec<u8>, String> {
    let guard = state.repository.lock().unwrap();
    let repo = guard.as_ref().ok_or("Open the app first.")?;
    let jobs:Vec<_>=repo.data.jobs.iter().map(|j|serde_json::json!({"state":j.state,"attempt":j.attempt,"error":j.error.as_ref().map(|e|serde_json::json!({"code":e.code,"technical":failure::sanitize(&e.technical)}))})).collect();
    let engines:Vec<_>=engines.into_iter().map(|e|serde_json::json!({"name":e.name,"version":e.version,"status":e.status,"source":e.source,"bytes":e.size})).collect();
    serde_json::to_vec_pretty(&serde_json::json!({"product":"nabnab","version":env!("CARGO_PKG_VERSION"),"os":std::env::consts::OS,"engines":engines,"jobs":jobs,"libraryCount":repo.data.library.len(),"collectionCount":repo.data.collections.len()})).map_err(|e|e.to_string())
}
pub fn write_diagnostics(path: &Path, bytes: &[u8]) -> Result<(), String> {
    let mut file = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(path)
        .map_err(|e| format!("Choose a new diagnostic filename: {e}"))?;
    file.write_all(bytes)
        .and_then(|_| file.sync_all())
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn startup_removes_interrupted_thumbnail_writes() {
        assert!(cache_file("a-b-10-25-scene.jpg"));
        assert!(cache_file("a-b-10-25-scene.pending.jpg"));
        assert!(!cache_file("unrelated-scene.jpg"));
        assert_eq!(preview_offset(Some(4.0)), Some(0.6));
        assert_eq!(preview_offset(Some(3600.0)), Some(2.0));
        assert_eq!(preview_offset(Some(0.04)), None);
        assert_eq!(preview_offset(None), None);
        let root = std::env::temp_dir().join(format!("nabnab-thumbnails-{}", std::process::id()));
        let cache = root.join("thumbnail-cache");
        fs::create_dir(&root).unwrap();
        fs::create_dir(&cache).unwrap();
        let marker = cache.join(CACHE_MARKER);
        let partial = cache.join("a-b-10-25.pending.jpg");
        let valid = cache.join("a-b-20-35.jpg");
        let unrelated = cache.join("unrelated.pending.jpg");
        fs::write(&marker, CACHE_SIGNATURE).unwrap();
        fs::write(&partial, [0xff, 0xd8, 0x00, 0x00]).unwrap();
        fs::write(&valid, [0xff, 0xd8, 0x00, 0xff, 0xd9]).unwrap();
        fs::write(&unrelated, b"unmanaged").unwrap();

        let completeness = (complete_jpeg(&partial, 4), complete_jpeg(&valid, 5));
        let outcome = trim_thumbnail_cache(&root);
        let state = (partial.exists(), valid.exists(), unrelated.exists());
        for path in [marker, partial, valid, unrelated] {
            remove_thumbnail(&path).unwrap();
        }
        fs::remove_dir(&cache).unwrap();
        fs::remove_dir(&root).unwrap();

        outcome.unwrap();
        assert_eq!(state, (false, true, true));
        assert!(!completeness.0.unwrap());
        assert!(completeness.1.unwrap());
    }
}
