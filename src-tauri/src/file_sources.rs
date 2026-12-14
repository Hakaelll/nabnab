use crate::{cloud_storage, public_sources, queue, AppState};
use serde::{Deserialize, Serialize};
use std::{collections::HashMap, sync::{Arc, Mutex}};
use tauri::State;
use tokio::sync::watch;

pub(crate) const SELECTION_CHANGED: &str =
    "The selected source file changed. Inspect it again to create a new local version.";

#[derive(Default)]
pub struct BrowserState {
    active: Mutex<HashMap<u64, watch::Sender<bool>>>,
    pages: Mutex<HashMap<String, public_sources::Page>>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PublicSelection {
    pub source_url: String,
    pub asset_id: String,
    pub filename: String,
    pub sha256: Option<String>,
    pub version: Option<String>,
    pub size: Option<u64>,
    pub author: Option<String>,
    pub license: Option<String>,
    pub attribution: Option<String>,
    pub collection: String,
    pub published_at: Option<String>,
    pub checksum: Option<String>,
    pub audiobook: Option<public_sources::AudiobookChapter>,
}

impl PublicSelection {
    pub fn validate(&self) -> Result<(), String> {
        let url = url::Url::parse(&self.source_url).map_err(|_|"Invalid public source identity.")?;
        let supported = if self.asset_id.starts_with("skillshare:") {
            crate::courses::resources::validate_selection(self)?;
            true
        } else { public_sources::supported(&self.source_url) };
        if !supported || url.query().is_some() || url.fragment().is_some()
            || self.asset_id.is_empty() || self.asset_id.len()>2048
            || self.asset_id.chars().any(char::is_control)
            || self.sha256.as_ref().is_some_and(|hash| hash.len()!=64 || !hash.bytes().all(|v|v.is_ascii_hexdigit()))
            || self.checksum.as_ref().is_some_and(|value| !valid_checksum(value))
        {return Err("The selected public file identity or checksum is invalid.".into());}
        crate::direct::validate_filename(&self.filename)?;
        collection(&self.collection)?;
        Ok(())
    }
    pub fn verify(&self, asset: &public_sources::Asset) -> Result<(), String> {
        self.validate()?;
        let chapter_matches = match (&self.audiobook, &asset.audiobook) {
            (Some(selected), Some(current)) => selected.book_id == current.book_id
                && selected.book_title == current.book_title && selected.chapter == current.chapter
                && selected.reader == current.reader && selected.language == current.language,
            (None, None) => true,
            _ => false,
        };
        if self.asset_id!=asset.id || self.source_url!=asset.source_url || self.filename!=asset.filename
            || self.version!=asset.version || self.size!=asset.size
            || self.sha256.as_ref().is_some_and(|hash|asset.sha256.as_ref()!=Some(hash))
            || self.checksum.as_ref().is_some_and(|checksum|asset.checksum.as_ref()!=Some(checksum))
            || !chapter_matches
        { return Err(SELECTION_CHANGED.into()); }
        Ok(())
    }
}

fn valid_checksum(value: &str) -> bool {
    let Some((algorithm, digest)) = value.split_once(':') else { return false; };
    let length = match algorithm { "md5" => 32, "sha256" => 64, _ => return false };
    digest.len() == length && digest.bytes().all(|byte| byte.is_ascii_hexdigit())
}

pub(crate) fn begin(state: &AppState, request: u64) -> Result<watch::Receiver<bool>, String> {
    let mut active = state.file_sources.active.lock().unwrap();
    if active.contains_key(&request) { return Err("This request identifier is already active.".into()); }
    if active.len() >= 8 { return Err("Finish or cancel an existing file source request first.".into()); }
    let (sender, receiver) = watch::channel(false);
    active.insert(request, sender);
    Ok(receiver)
}
pub(crate) fn finish(state: &AppState, request: u64) { state.file_sources.active.lock().unwrap().remove(&request); }

#[tauri::command]
pub fn cancel_file_source_inspection(state: State<Arc<AppState>>, request_id: u64) {
    if let Some(sender) = state.file_sources.active.lock().unwrap().remove(&request_id) { let _ = sender.send(true); }
}

#[tauri::command]
pub async fn verify_zenodo_copy(
    state: State<'_, Arc<AppState>>,
    library_id: String,
    request_id: u64,
) -> Result<bool, String> {
    verify_copy(&state, library_id, request_id, ChecksumSource::Zenodo).await
}

#[tauri::command]
pub async fn verify_library_copy(
    state: State<'_, Arc<AppState>>,
    library_id: String,
    request_id: u64,
) -> Result<bool, String> {
    verify_copy(&state, library_id, request_id, ChecksumSource::Library).await
}

enum ChecksumSource { Zenodo, Library }

async fn verify_copy(
    state: &AppState,
    library_id: String,
    request_id: u64,
    source: ChecksumSource,
) -> Result<bool, String> {
    let cancel = begin(state, request_id)?;
    let result = async {
        let item = {
            let guard = state.repository.lock().unwrap();
            let repo = guard.as_ref().ok_or("Open nabnab first.")?;
            repo.data.library.iter().find(|item| item.id == library_id).cloned().ok_or("The copy is no longer in Library.")?
        };
        let _permit = queue::processing_permit(state, cancel.clone()).await?;
        tokio::task::spawn_blocking(move || check_copy(&item, source, &cancel)).await.map_err(|error| error.to_string())?
    }.await;
    finish(state, request_id);
    result
}

fn check_copy(item: &crate::library::LibraryItem, source: ChecksumSource, cancel: &watch::Receiver<bool>) -> Result<bool, String> {
    use sha2::Digest;
    let (algorithm, expected) = match source {
        ChecksumSource::Zenodo => {
            if !item.details.content_id.as_deref().is_some_and(|id| id.starts_with("zenodo:")) {
                return Err("Choose a Zenodo file in Library.".into());
            }
            item.details.source_checksum.as_deref().filter(|value| valid_checksum(value))
                .and_then(|value| value.split_once(':'))
                .ok_or("Zenodo did not publish a supported checksum for this copy.")?
        }
        ChecksumSource::Library => {
            let expected = item.content_hash.as_deref()
                .filter(|hash| hash.len() == 64 && hash.bytes().all(|byte| byte.is_ascii_hexdigit()))
                .ok_or("This file has no saved SHA-256 to compare.")?;
            ("sha256", expected)
        }
    };
    if *cancel.borrow() { return Err(crate::engine::CANCELLED.into()); }
    let path = crate::library::authorized_path(&item.path)?;
    let mut options = std::fs::OpenOptions::new();
    options.read(true);
    #[cfg(windows)]
    std::os::windows::fs::OpenOptionsExt::share_mode(&mut options, windows_sys::Win32::Storage::FileSystem::FILE_SHARE_READ);
    let file = options.open(&path).map_err(|e| e.to_string())?;
    let before = file.metadata().map_err(|e| e.to_string())?;
    if !before.is_file() { return Err("Choose a regular local file.".into()); }
    if before.len() != item.size { return Ok(false); }
    let actual = if algorithm == "md5" {
        queue::hash_reader(&file, cancel, md5::Md5::new())?
    } else {
        queue::hash_reader(&file, cancel, sha2::Sha256::new())?
    };
    let after = file.metadata().map_err(|e| e.to_string())?;
    if *cancel.borrow() { return Err(crate::engine::CANCELLED.into()); }
    if before.len() != after.len() || before.modified().ok() != after.modified().ok() {
        return Err("The local file changed during verification. Check it again.".into());
    }
    Ok(actual.eq_ignore_ascii_case(expected))
}

#[tauri::command]
pub async fn librivox_catalog_languages() -> Result<Vec<public_sources::CatalogLanguage>, String> {
    public_sources::librivox_languages().await
}

#[tauri::command]
pub async fn public_source_inspect(state: State<'_, Arc<AppState>>, url: String, cursor: Option<String>, request_id: u64, metadata_only: Option<bool>, reviewed_ids: Option<Vec<String>>) -> Result<public_sources::Page, String> {
    let cancel = begin(&state, request_id)?;
    let result = public_sources::inspect_with_review(&url, cursor.as_deref(), reviewed_ids.as_deref().unwrap_or(&[]), cancel.clone()).await;
    finish(&state, request_id);
    let page = result?;
    if *cancel.borrow() { return Err(crate::engine::CANCELLED.into()); }
    if metadata_only == Some(true) { return Ok(page); }
    let mut pages = state.file_sources.pages.lock().unwrap();
    if pages.len() >= 16 && !pages.contains_key(&page.source_url) { pages.clear(); }
    if cursor.is_some() {
        if let Some(previous) = pages.get_mut(&page.source_url) {
            for asset in &page.assets {
                if !previous.assets.iter().any(|a| a.id == asset.id) { previous.assets.push(asset.clone()); }
            }
            if previous.assets.len() > 2000 { previous.assets.drain(..previous.assets.len()-2000); }
        } else { pages.insert(page.source_url.clone(), page.clone()); }
    } else { pages.insert(page.source_url.clone(), page.clone()); }
    Ok(page)
}

fn collection(value: &str) -> Result<String, String> {
    if value.len() > 120 || value.chars().any(char::is_control) { return Err("Use a collection name up to 120 characters without control characters.".into()); }
    Ok(value.trim().to_owned())
}

#[derive(Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ReviewedZenodoFile {
    filename: String,
    size: Option<u64>,
    version: Option<String>,
    checksum: Option<String>,
}

#[tauri::command]
pub fn queue_public_files(state: State<Arc<AppState>>, source_url: String, asset_ids: Vec<String>, collection: String, client_request: String, reviewed_files: Option<HashMap<String, ReviewedZenodoFile>>) -> Result<Vec<queue::Job>, String> {
    let collection = self::collection(&collection)?;
    if asset_ids.is_empty() || asset_ids.len() > 199 { return Err("Select 1–199 files from the inspected source.".into()); }
    let mut tasks = {
        const ZENODO_REVIEW_CHANGED: &str = "ZENODO_REVIEW_CHANGED";
        let pages = state.file_sources.pages.lock().unwrap();
        let page = pages.get(&source_url).ok_or(if reviewed_files.is_some() {
            ZENODO_REVIEW_CHANGED
        } else {
            "Inspect the source again before downloading its files."
        })?;
        let zenodo = page.provider == public_sources::Provider::Zenodo;
        let mut tasks = Vec::new();
        let mut selected = std::collections::HashSet::new();
        let mut attribution = Vec::new();
        for id in asset_ids {
            if !selected.insert(id.clone()) { continue; }
            let asset = page.assets.iter().find(|a| a.id == id).ok_or(if zenodo {
                ZENODO_REVIEW_CHANGED
            } else {
                "Select only files listed in the inspected source."
            })?;
            if zenodo {
                let reviewed = reviewed_files.as_ref().and_then(|files| files.get(&id));
                let current = ReviewedZenodoFile {
                    filename: asset.filename.clone(), size: asset.size,
                    version: asset.version.clone(), checksum: asset.checksum.clone(),
                };
                if reviewed != Some(&current) {
                    return Err(ZENODO_REVIEW_CHANGED.into());
                }
            }
            crate::direct::validate_filename(&asset.filename)?;
            let selection = PublicSelection {
                source_url: asset.source_url.clone(), asset_id: asset.id.clone(), filename: asset.filename.clone(),
                sha256: asset.sha256.clone(), version: asset.version.clone(), size: asset.size,
                author: asset.author.clone(), license: asset.license.clone(), attribution: asset.attribution.clone(),
                collection: collection.clone(), published_at: asset.published_at.clone(),
                checksum: asset.checksum.clone(), audiobook: asset.audiobook.clone(),
            };
            if matches!(page.provider, public_sources::Provider::Commons) { attribution.push(selection.clone()); }
            tasks.push((queue::Source::PublicFile { selection }, asset.title.clone()));
        }
        if page.provider == public_sources::Provider::Librivox {
            tasks.sort_by_key(|(source, _)| match source {
                queue::Source::PublicFile { selection } => selection.audiobook.as_ref().map(|chapter| chapter.chapter),
                _ => None,
            });
        }
        if !attribution.is_empty() { tasks.push((queue::Source::Attribution { entries: attribution }, "Wikimedia Commons · attribution".into())); }
        tasks
    };
    let mut guard = state.repository.lock().unwrap();
    let repo = guard.as_mut().ok_or("Open nabnab first.")?;
    tasks.retain(|(source, _)| {
        let queue::Source::PublicFile { selection } = source else { return true; };
        if !["arxiv:", "zenodo:", "librivox:"].iter().any(|prefix| selection.asset_id.starts_with(prefix)) {
            return true;
        }
        !repo.data.jobs.iter().any(|job| {
            if job.client_request == client_request || job.folder != repo.data.settings.folder
                || matches!(job.state, queue::JobState::Cancelled | queue::JobState::Error)
                || job.state == queue::JobState::Completed && !job.outputs.iter().any(|path| path.is_file())
            {
                return false;
            }
            matches!(&job.source, queue::Source::PublicFile { selection: queued }
                if queued.source_url == selection.source_url && queued.asset_id == selection.asset_id
                    && queued.version == selection.version && queued.checksum == selection.checksum
                    && queued.size == selection.size)
        })
    });
    if tasks.is_empty() { return Err("The selected files are already queued or saved in this destination.".into()); }
    let jobs = queue::enqueue_tasks(repo, tasks, &client_request)?;
    state.runtime.notify.notify_one();
    Ok(jobs)
}

#[tauri::command]
pub fn cloud_status(state: State<Arc<AppState>>) -> Result<Vec<cloud_storage::ConnectionStatus>, String> { cloud_storage::status(&crate::config_root(&state)?) }

#[tauri::command]
pub fn cloud_configure(state: State<Arc<AppState>>, provider: cloud_storage::Provider, client_id: String, client_secret: Option<String>) -> Result<cloud_storage::ConnectionStatus, String> {
    cloud_storage::configure(&crate::config_root(&state)?, provider, client_id, client_secret)
}

#[tauri::command]
pub async fn cloud_connect(state: State<'_, Arc<AppState>>, provider: cloud_storage::Provider, request_id: u64) -> Result<cloud_storage::ConnectionStatus, String> {
    let root = crate::config_root(&state)?;
    let cancel = begin(&state, request_id)?;
    let result = cloud_storage::connect(root, provider, cancel).await;
    finish(&state, request_id);
    result
}

#[tauri::command]
pub fn cloud_revoke(state: State<Arc<AppState>>, provider: cloud_storage::Provider) -> Result<cloud_storage::ConnectionStatus, String> { cloud_storage::revoke(&crate::config_root(&state)?, provider) }

#[tauri::command]
pub async fn cloud_preview_folder(state: State<'_, Arc<AppState>>, selection: cloud_storage::Selection, request_id: u64) -> Result<cloud_storage::Page, String> {
    let root = crate::config_root(&state)?;
    let cancel = begin(&state, request_id)?;
    let result = cloud_storage::preview_folder(&root, &selection, cancel).await;
    finish(&state, request_id);
    result
}

#[tauri::command]
pub async fn cloud_browse(state: State<'_, Arc<AppState>>, provider: cloud_storage::Provider, folder: Option<String>, cursor: Option<String>, shared_url: Option<String>, request_id: u64) -> Result<cloud_storage::Page, String> {
    let root = crate::config_root(&state)?;
    let cancel = begin(&state, request_id)?;
    let result = cloud_storage::browse(&root, provider, folder, cursor, shared_url, cancel).await;
    finish(&state, request_id);
    result
}

#[tauri::command]
pub fn queue_cloud_files(state: State<Arc<AppState>>, selections: Vec<cloud_storage::Selection>, collection: String, client_request: String) -> Result<Vec<queue::Job>, String> {
    let collection = self::collection(&collection)?;
    if selections.is_empty() || selections.len() > 200 { return Err("Select 1–200 authorized files.".into()); }
    let mut tasks = Vec::new();
    let mut seen = std::collections::HashSet::new();
    for selection in selections {
        cloud_storage::validate_selection(&selection)?;
        if !seen.insert(serde_json::to_string(&selection).map_err(|e|e.to_string())?) { continue; }
        tasks.push((queue::Source::CloudFile { selection, collection: collection.clone() }, "Cloud file".into()));
    }
    let mut guard = state.repository.lock().unwrap();
    let repo = guard.as_mut().ok_or("Open nabnab first.")?;
    let jobs = queue::enqueue_tasks(repo, tasks, &client_request)?;
    state.runtime.notify.notify_one();
    Ok(jobs)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn verification_detects_changes_at_the_same_size_and_respects_cancellation() {
        let path = std::env::temp_dir().join(format!(
            "nabnab-verify-copy-{}-{}.txt", std::process::id(), queue::now(),
        ));
        std::fs::write(&path, b"abc").unwrap();
        let mut item = crate::library::index_file(&path).unwrap();
        let (sender, cancel) = watch::channel(false);
        assert!(check_copy(&item, ChecksumSource::Library, &cancel).is_err());
        item.content_hash = Some("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad".into());
        item.details.content_id = Some("zenodo:sample".into());
        item.details.source_checksum = Some("md5:900150983cd24fb0d6963f7d28e17f72".into());
        assert!(check_copy(&item, ChecksumSource::Library, &cancel).unwrap());
        assert!(check_copy(&item, ChecksumSource::Zenodo, &cancel).unwrap());
        std::fs::write(&path, b"abd").unwrap();
        assert!(!check_copy(&item, ChecksumSource::Library, &cancel).unwrap());
        sender.send(true).unwrap();
        assert_eq!(check_copy(&item, ChecksumSource::Library, &cancel).unwrap_err(), crate::engine::CANCELLED);
        std::fs::remove_file(path).unwrap();
    }
}
