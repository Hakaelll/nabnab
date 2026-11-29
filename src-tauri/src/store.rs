use crate::library::LibraryItem;
use serde::{Deserialize, Serialize};
use std::{
    collections::BTreeMap,
    fs::{self, File, OpenOptions},
    io::{Read, Write},
    path::{Path, PathBuf},
};

const SCHEMA_VERSION: u32 = 2;
const STATE_FILE: &str = "state-v1.json";
const MAX_STATE_BYTES: u64 = 64 * 1024 * 1024;

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub folder: PathBuf,
    pub language: String,
    pub network_limit: usize,
    pub processing_limit: usize,
    pub reduced_motion: bool,
    pub reduced_transparency: bool,
    pub sidebar_expanded: bool,
    pub tray_enabled: bool,
    pub close_to_tray: bool,
    pub start_with_windows: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            folder: PathBuf::new(),
            language: "es".into(),
            network_limit: 3,
            processing_limit: 1,
            reduced_motion: false,
            reduced_transparency: false,
            sidebar_expanded: true,
            tray_enabled: false,
            close_to_tray: false,
            start_with_windows: false,
        }
    }
}

impl Settings {
    pub fn validate(&self) -> Result<(), String> {
        if !self.folder.is_absolute() {
            return Err("Choose an absolute local destination folder.".into());
        }
        if !matches!(self.language.as_str(), "es" | "en") {
            return Err("Choose Spanish or English.".into());
        }
        if !(1..=8).contains(&self.network_limit) || !(1..=4).contains(&self.processing_limit) {
            return Err("Use 1–8 downloads and 1–4 processing jobs.".into());
        }
        if self.close_to_tray && !self.tray_enabled {
            return Err("Enable the tray icon before choosing to close to the tray.".into());
        }
        Ok(())
    }
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Data {
    #[serde(default)]
    pub automation: crate::automation::Data,
    pub schema_version: u32,
    pub settings: Settings,
    #[serde(default)]
    pub jobs: Vec<crate::queue::Job>,
    #[serde(default)]
    pub library: Vec<LibraryItem>,
    #[serde(default)]
    pub collections: Vec<String>,
    #[serde(default, serialize_with = "serialize_live_cooldowns")]
    pub cooldowns: BTreeMap<String, u64>,
    #[serde(default = "crate::options::examples")]
    pub presets: Vec<crate::options::Preset>,
    #[serde(default)]
    pub rules: Vec<crate::options::Rule>,
    #[serde(default)]
    pub drafts: Vec<crate::batch::Draft>,
    #[serde(default)]
    pub sources: Vec<crate::sources::FollowedSource>,
    #[serde(default)]
    pub smart_collections: Vec<crate::library_features::SmartCollection>,
    #[serde(default)]
    pub courses: Vec<crate::courses::Course>,
    #[serde(default)]
    pub audio_playlists: Vec<crate::audio_library::Playlist>,
}

fn serialize_live_cooldowns<S: serde::Serializer>(
    cooldowns: &BTreeMap<String, u64>,
    serializer: S,
) -> Result<S::Ok, S::Error> {
    let now = crate::queue::now();
    let live: BTreeMap<_, _> = cooldowns
        .iter()
        .filter(|(_, until)| **until > now)
        .collect();
    live.serialize(serializer)
}

impl Data {
    fn validate(&self) -> Result<(), String> {
        if self.schema_version != SCHEMA_VERSION {
            return Err(format!(
                "The saved data uses schema {}. Open it with a compatible nabnab version.",
                self.schema_version
            ));
        }
        self.settings.validate()?;
        crate::automation::validate(&self.automation)?;
        if self.courses.len()>1000 {return Err("Course library exceeds its limit.".into());}
        for course in &self.courses {course.validate()?;}
        crate::audio_library::validate_playlists(&self.audio_playlists)?;
        if self.cooldowns.len() > crate::queue::MAX_PROVIDER_COOLDOWNS
            || (self.cooldowns.len() == crate::queue::MAX_PROVIDER_COOLDOWNS
                && !self.cooldowns.contains_key("*"))
            || self
                .cooldowns
                .keys()
                .any(|key| !crate::providers::valid_scope_key(key))
        {
            return Err("The saved provider cooldown map is invalid or exceeds its limit.".into());
        }
        for job in &self.jobs {
            job.validate_public_source()?;
        }
        for source in &self.sources {
            source.validate()?;
        }
        for preset in &self.presets {
            crate::options::validate(&preset.options)?;
        }
        Ok(())
    }
}

pub struct Repository {
    pub data: Data,
    root: PathBuf,
    _lock: File,
}

fn read_data(path: &Path) -> Result<Data, String> {
    let mut file = File::open(path).map_err(|e| format!("Could not read saved data: {e}"))?;
    if file.metadata().map_err(|e| e.to_string())?.len() > MAX_STATE_BYTES {
        return Err("The saved data exceeds the supported size. No data was replaced.".into());
    }
    let mut bytes = Vec::new();
    file.read_to_end(&mut bytes).map_err(|e| e.to_string())?;
    let data: Data = serde_json::from_slice(&bytes)
        .map_err(|e| format!("Saved data is invalid. Keep state-v1.json for recovery: {e}"))?;
    if data.schema_version == 1 {
        data.settings.validate()?;
    } else {
        data.validate()?;
    }
    Ok(data)
}

pub(crate) fn replace_file(from: &Path, to: &Path) -> Result<(), String> {
    #[cfg(windows)]
    {
        use std::os::windows::ffi::OsStrExt;
        use windows_sys::Win32::Storage::FileSystem::{
            MoveFileExW, MOVEFILE_REPLACE_EXISTING, MOVEFILE_WRITE_THROUGH,
        };
        let from: Vec<u16> = from.as_os_str().encode_wide().chain(Some(0)).collect();
        let to: Vec<u16> = to.as_os_str().encode_wide().chain(Some(0)).collect();
        if unsafe {
            MoveFileExW(
                from.as_ptr(),
                to.as_ptr(),
                MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH,
            )
        } == 0
        {
            return Err(format!(
                "Could not commit saved data: {}",
                std::io::Error::last_os_error()
            ));
        }
        Ok(())
    }
    #[cfg(not(windows))]
    fs::rename(from, to).map_err(|e| format!("Could not commit saved data: {e}"))
}

impl Repository {
    pub fn open(root: &Path, default_folder: &Path) -> Result<Self, String> {
        fs::create_dir_all(root).map_err(|e| format!("Could not create the data folder: {e}"))?;
        let mut options = OpenOptions::new();
        options.read(true).write(true).create(true).truncate(false);
        #[cfg(windows)]
        {
            use std::os::windows::fs::OpenOptionsExt;
            options.share_mode(0);
        }
        let lock = options.open(root.join("nabnab.lock")).map_err(|e| {
            format!("Could not lock nabnab data. Close the other nabnab instance and retry: {e}")
        })?;
        #[cfg(not(windows))]
        lock.try_lock()
            .map_err(|e| format!("Close the other nabnab instance: {e}"))?;

        let path = root.join(STATE_FILE);
        let mut data = if path.exists() {
            read_data(&path)?
        } else {
            let legacy = root.join("destination.json");
            let folder = if legacy.exists() {
                let bytes = fs::read(&legacy)
                    .map_err(|e| format!("Could not read the previous destination: {e}"))?;
                let folder: PathBuf = serde_json::from_slice(&bytes).map_err(|e| {
                    format!("The previous destination file is invalid. It was not modified: {e}")
                })?;
                if !folder.is_absolute() {
                    return Err(
                        "The previous destination is not absolute. It was not modified.".into(),
                    );
                }
                let backup = root.join("destination.v0.backup.json");
                if backup.exists() {
                    if fs::read(&backup).map_err(|e| e.to_string())? != bytes {
                        return Err("The migration backup differs from the previous settings. Keep both files and resolve this before retrying.".into());
                    }
                } else {
                    let temporary = temporary_path(root, "destination-v0-backup");
                    write_temporary(&temporary, &bytes)?;
                    replace_file(&temporary, &backup)?;
                }
                folder
            } else {
                default_folder.to_owned()
            };
            Data {
                automation: crate::automation::Data::default(),
                schema_version: SCHEMA_VERSION,
                settings: Settings {
                    folder,
                    ..Settings::default()
                },
                jobs: Vec::new(),
                library: Vec::new(),
                collections: Vec::new(),
                cooldowns: BTreeMap::new(),
                presets: crate::options::examples(),
                rules: Vec::new(),
                drafts: Vec::new(),
                sources: Vec::new(),
                smart_collections: Vec::new(),
                courses: Vec::new(),
                audio_playlists: Vec::new(),
            }
        };
        if data.schema_version == 1 {
            let previous = fs::read(&path)
                .map_err(|_| "Could not read the previous repository for backup.")?;
            crate::sessions::protect_repository_backup(root, &previous)?;
            for job in &mut data.jobs {
                job.protect_source(root)?;
            }
            data.schema_version = SCHEMA_VERSION;
        }
        crate::batch::protect_drafts(root, &mut data.drafts)?;
        for job in &mut data.jobs {
            if let Some(options) = &mut job.options {
                options.context.url = crate::options::display_url(&options.context.url);
                options.context.source_url =
                    crate::options::display_url(&options.context.source_url);
            }
        }
        data.validate()?;
        for job in &mut data.jobs {
            job.recover();
        }
        for source in &mut data.sources {
            source.recover();
        }
        let now = crate::queue::now();
        data.cooldowns.retain(|_, until| *until > now);
        let repository = Self {
            data,
            root: root.to_owned(),
            _lock: lock,
        };
        repository.save()?;
        Ok(repository)
    }

    pub fn root(&self) -> &Path {
        &self.root
    }

    pub fn save(&self) -> Result<(), String> {
        self.data.validate()?;
        let bytes = serde_json::to_vec(&self.data).map_err(|e| e.to_string())?;
        if bytes.len() as u64 > MAX_STATE_BYTES {
            return Err(
                "The data exceeds the supported size. Existing saved data was kept.".into(),
            );
        }
        let temporary = temporary_path(&self.root, "state-v1");
        write_temporary(&temporary, &bytes)?;
        // A migration is committed only after its complete serialized data validates.
        read_data(&temporary)?;
        replace_file(&temporary, &self.root.join(STATE_FILE))
    }
}

pub(crate) fn temporary_path(root: &Path, prefix: &str) -> PathBuf {
    let nonce = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    root.join(format!("{prefix}-{}-{nonce}.new", std::process::id()))
}

pub(crate) fn write_temporary(path: &Path, bytes: &[u8]) -> Result<(), String> {
    let mut file = OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(path)
        .map_err(|e| format!("Could not write saved data: {e}"))?;
    file.write_all(bytes)
        .and_then(|_| file.sync_all())
        .map_err(|e| format!("Could not flush saved data: {e}"))
}
