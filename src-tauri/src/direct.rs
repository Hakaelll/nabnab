use crate::{
    model::{Media, Progress, RESUMABLE_TRANSFER_PHASE},
    providers::{self, Capabilities},
};
use reqwest::{header, redirect::Policy, Response, StatusCode};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    fs::{self, File, OpenOptions},
    io::{self, Read, Write},
    net::SocketAddr,
    path::{Path, PathBuf},
    time::{Duration, Instant},
};
use tokio::sync::watch;

const MAX_BYTES: u64 = 128 * 1024 * 1024 * 1024;
const PART: &str = ".direct-source.part";
const RESUME: &str = ".direct-source.resume.json";
const COMPLETED: &str = ".direct-source.completed.json";
const PREFIX_LIMIT: usize = 4096;
pub(crate) const PUBLISHED_SIZE_MISMATCH: &str =
    "The downloaded file does not match its published size. It was not added to the library.";
pub(crate) const INSUFFICIENT_TRANSFER_SPACE: &str = "The download folder has insufficient free space.";

fn write_error(error: io::Error, context: &str) -> String {
    match error.kind() {
        io::ErrorKind::StorageFull | io::ErrorKind::QuotaExceeded => {
            format!("{INSUFFICIENT_TRANSFER_SPACE} {context}")
        }
        io::ErrorKind::PermissionDenied | io::ErrorKind::ReadOnlyFilesystem => {
            format!("Permission denied. {context}")
        }
        _ => context.into(),
    }
}

struct TransferRate {
    bytes: u64,
    elapsed: Duration,
    current: Option<f64>,
}

impl TransferRate {
    fn new(offset: u64) -> Self {
        Self { bytes: offset, elapsed: Duration::ZERO, current: None }
    }

    fn sample(&mut self, downloaded: u64, elapsed: Duration) -> Option<f64> {
        let interval = elapsed.saturating_sub(self.elapsed);
        if interval >= Duration::from_secs(1) {
            self.current = downloaded.checked_sub(self.bytes)
                .map(|bytes| bytes as f64 / interval.as_secs_f64());
            self.bytes = downloaded;
            self.elapsed = elapsed;
        }
        self.current
    }
}

#[derive(Clone, Copy)]
enum Network {
    Public,
    Pixiv,
    Skillshare,
    #[cfg(test)]
    Fixture { address: SocketAddr, free_bytes: Option<u64> },
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Resume {
    url_hash: String,
    etag: String,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Completed {
    url_hash: String,
    filename: String,
    bytes: u64,
    sha256: String,
}

struct MediaType {
    extension: &'static str,
    video: bool,
}

fn parsed_url(input: &str, network: Network) -> Result<url::Url, String> {
    if input.len() > 8192 || input.chars().any(char::is_control) {
        return Err("The direct URL exceeds its size limit or contains control characters.".into());
    }
    if matches!(network, Network::Skillshare) { return crate::courses::resources::parse(input).map(|resource| resource.url); }
    #[cfg(test)]
    if let Network::Fixture { address, .. } = network {
        let parsed = url::Url::parse(input).map_err(|_| "Invalid fixture URL.")?;
        if parsed.scheme() == "http"
            && parsed.host_str() == Some("fixture.invalid")
            && parsed.port() == Some(address.port())
            && parsed.username().is_empty()
            && parsed.password().is_none()
        {
            reject_manifest_path(&parsed)?;
            return Ok(parsed);
        }
    }
    let _ = network;
    let normalized = crate::model::validate_url(input)?;
    let parsed = url::Url::parse(&normalized).map_err(|_| "Invalid direct URL.")?;
    reject_manifest_path(&parsed)?;
    Ok(parsed)
}

fn reject_manifest_path(url: &url::Url) -> Result<(), String> {
    let path = url.path().to_ascii_lowercase().replace("%2e", ".");
    if [".m3u8", ".m3u", ".mpd", ".ism", ".isml", ".smil", ".pls"]
        .iter()
        .any(|extension| path.ends_with(extension))
    {
        return Err(
            "Remote HLS/DASH and playlist manifests are not supported by the safe direct provider."
                .into(),
        );
    }
    Ok(())
}

async fn cancellation(mut cancel: watch::Receiver<bool>) {
    loop {
        if *cancel.borrow_and_update() {
            return;
        }
        if cancel.changed().await.is_err() {
            std::future::pending::<()>().await;
        }
    }
}

async fn addresses(url: &url::Url, network: Network) -> Result<Vec<SocketAddr>, String> {
    #[cfg(test)]
    if let Network::Fixture { address, .. } = network {
        if url.host_str() == Some("fixture.invalid") {
            return Ok(vec![address]);
        }
    }
    let _ = network;
    let port = url
        .port_or_known_default()
        .ok_or("Unsupported direct URL scheme.")?;
    let addresses = match url.host().ok_or("The direct URL has no host.")? {
        url::Host::Ipv4(ip) => vec![SocketAddr::new(ip.into(), port)],
        url::Host::Ipv6(ip) => vec![SocketAddr::new(ip.into(), port)],
        url::Host::Domain(host) => tokio::time::timeout(
            Duration::from_secs(8),
            tokio::net::lookup_host((host, port)),
        )
        .await
        .map_err(|_| "Direct source DNS lookup timed out.")?
        .map_err(|_| "Direct source hostname could not be resolved.")?
        .collect(),
    };
    if addresses.is_empty()
        || addresses
            .iter()
            .any(|address| !providers::is_public_ip(address.ip()))
    {
        return Err("Local or reserved direct network destinations are not supported.".into());
    }
    Ok(addresses)
}

async fn fetch(
    input: &str,
    range: Option<&str>,
    etag: Option<&str>,
    inspect: bool,
    cancel: watch::Receiver<bool>,
    network: Network,
) -> Result<Response, String> {
    let operation = async {
        let mut url = parsed_url(input, network)?;
        for hop in 0..=5 {
            let approved = addresses(&url, network).await?;
            let host = url.host_str().ok_or("The direct URL has no host.")?;
            let client = reqwest::Client::builder()
                .no_proxy()
                .redirect(Policy::none())
                .connect_timeout(Duration::from_secs(10))
                .read_timeout(Duration::from_secs(20))
                .timeout(Duration::from_secs(if inspect { 30 } else { 24 * 60 * 60 }))
                .resolve_to_addrs(host, &approved)
                .user_agent(concat!(
                    env!("CARGO_PKG_NAME"),
                    "/",
                    env!("CARGO_PKG_VERSION")
                ))
                .build()
                .map_err(|_| "Could not prepare the direct HTTP client.")?;
            let mut request = client
                .get(url.clone())
                .header(header::ACCEPT_ENCODING, "identity");
            if let Some(range) = range.filter(|_| etag.is_none() || hop == 0) {
                request = request.header(header::RANGE, range);
            }
            if matches!(network,Network::Pixiv){request=request.header(header::REFERER,"https://www.pixiv.net/");}
            if let Some(etag) = etag.filter(|_| hop == 0) {
                request = request.header(header::IF_RANGE, etag);
            }
            let response = request
                .send()
                .await
                .map_err(|_| "The direct HTTP request failed. Check the connection and retry.")?;
            if response.status().is_redirection() {
                if matches!(network, Network::Skillshare) {
                    return Err("Skillshare redirected this attachment. Copy its current download link from the class.".into());
                }
                if hop == 5 {
                    return Err("The direct source exceeded the five-redirect limit.".into());
                }
                let location = response
                    .headers()
                    .get(header::LOCATION)
                    .and_then(|v| v.to_str().ok())
                    .ok_or("The source returned an invalid redirect.")?;
                let redirected = url
                    .join(location)
                    .map_err(|_| "The source returned an invalid redirect URL.")?;
                if url.scheme() == "https" && redirected.scheme() == "http" {
                    return Err("An HTTPS direct source cannot redirect to plaintext HTTP.".into());
                }
                url = parsed_url(redirected.as_str(), network)?;
                continue;
            }
            return Ok(response);
        }
        Err("The direct source exceeded its redirect limit.".into())
    };
    tokio::select! { _ = cancellation(cancel) => Err(crate::engine::CANCELLED.into()), result = operation => result }
}

pub fn engine_fallback(error:&str)->bool{error.starts_with("The direct source is not a supported media file.")||error=="Binary direct responses require a supported media extension."||error=="Remote HLS/DASH and playlist manifests are not supported by the safe direct provider."}

pub async fn image_preview(input:&str)->Result<(String,Vec<u8>),String>{image_preview_with_referer(input,None).await}
pub async fn image_preview_with_referer(input: &str,referer:Option<&str>) -> Result<(String,Vec<u8>),String> {
    let (_sender,cancel)=watch::channel(false);
    let network=match referer{None=>Network::Public,Some("https://www.pixiv.net/")=>Network::Pixiv,_=>return Err("Unsupported gallery preview context.".into())};
    let mut response=fetch(input,None,None,true,cancel,network).await?;
    successful(&response)?;
    let kind=media_type(&response)?;
    let mime=match kind.extension {"jpg"=>"image/jpeg","png"=>"image/png","gif"=>"image/gif","webp"=>"image/webp","avif"=>"image/avif",_=>return Err("No image preview is available.".into())};
    if content_length(&response)?.is_some_and(|size|size>2*1024*1024){return Err("This original is too large for a preview.".into());}
    let mut bytes=Vec::new();while let Some(chunk)=response.chunk().await.map_err(|_|"Preview transfer interrupted.")?{if bytes.len()+chunk.len()>2*1024*1024{return Err("Preview exceeds its size limit.".into());}bytes.extend_from_slice(&chunk);}
    prefix_ready(&bytes,true)?;
    Ok((mime.into(),bytes))
}

fn content_length(response: &Response) -> Result<Option<u64>, String> {
    if response.headers().contains_key(header::TRANSFER_ENCODING)
        && response.headers().contains_key(header::CONTENT_LENGTH)
    {
        return Err("The source returned contradictory HTTP length headers.".into());
    }
    if response
        .headers()
        .get(header::CONTENT_ENCODING)
        .is_some_and(|value| value != "identity")
    {
        return Err("The direct source ignored the request for uncompressed transfer data.".into());
    }
    let mut length = None;
    for value in response.headers().get_all(header::CONTENT_LENGTH) {
        let value = value
            .to_str()
            .ok()
            .and_then(|value| digits(value).ok())
            .ok_or("The direct source returned an invalid Content-Length.")?;
        if length.is_some_and(|old| old != value) {
            return Err("The source returned contradictory HTTP lengths.".into());
        }
        if value > MAX_BYTES {
            return Err("The direct file exceeds the 128 GiB limit.".into());
        }
        length = Some(value);
    }
    Ok(length)
}

fn digits(value: &str) -> Result<u64, String> {
    if value.is_empty() || !value.bytes().all(|byte| byte.is_ascii_digit()) {
        return Err("Invalid HTTP range number.".into());
    }
    value
        .parse()
        .map_err(|_| "HTTP range number exceeds its limit.".into())
}

pub(crate) fn content_range(value: &str) -> Result<(u64, u64, Option<u64>), String> {
    let (range, total) = value
        .strip_prefix("bytes ")
        .ok_or("Invalid Content-Range unit.")?
        .split_once('/')
        .ok_or("Invalid Content-Range.")?;
    let (start, end) = range
        .split_once('-')
        .ok_or("Invalid Content-Range bounds.")?;
    let start = digits(start)?;
    let end = digits(end)?;
    let total = if total == "*" {
        None
    } else {
        Some(digits(total)?)
    };
    if start > end
        || end >= MAX_BYTES
        || total.is_some_and(|total| total > MAX_BYTES || total <= end)
    {
        return Err("The source returned an invalid or excessive Content-Range.".into());
    }
    Ok((start, end, total))
}

fn range_header(response: &Response) -> Result<(u64, u64, Option<u64>), String> {
    let value = response
        .headers()
        .get(header::CONTENT_RANGE)
        .and_then(|value| value.to_str().ok())
        .ok_or("A partial response omitted Content-Range.")?;
    content_range(value)
}

fn media_type(response: &Response) -> Result<MediaType, String> {
    let mime = response
        .headers()
        .get(header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .unwrap_or("")
        .split(';')
        .next()
        .unwrap_or("")
        .trim()
        .to_ascii_lowercase();
    let (extension, video) = match mime.as_str() {
        "application/pdf" => ("pdf", false), "application/epub+zip" => ("epub", false), "application/zip" | "application/x-zip-compressed" => ("zip",false), "application/x-subrip" => ("srt",false), "text/vtt" => ("vtt",false),
        "image/jpeg" => ("jpg", false), "image/png" => ("png", false), "image/webp" => ("webp", false), "image/gif" => ("gif", false), "image/avif" => ("avif", false),
        "video/mp4" => ("mp4", true), "video/webm" => ("webm", true), "video/quicktime" => ("mov", true),
        "video/x-matroska" => ("mkv", true), "video/x-msvideo" => ("avi", true), "video/mpeg" => ("mpg", true), "video/mp2t" => ("ts", true),
        "audio/mpeg" | "audio/mp3" => ("mp3", false), "audio/mp4" | "audio/x-m4a" => ("m4a", false),
        "audio/ogg" | "application/ogg" => ("ogg", false), "audio/opus" => ("opus", false),
        "audio/wav" | "audio/x-wav" | "audio/wave" => ("wav", false), "audio/flac" | "audio/x-flac" => ("flac", false),
        "audio/aac" | "audio/aacp" => ("aac", false), "audio/webm" => ("webm", false),
        "application/octet-stream" => {
            let extension = response.url().path().rsplit('.').next().unwrap_or("").to_ascii_lowercase();
            match extension.as_str() {
                "mp4" => ("mp4", true), "m4v" => ("m4v", true), "webm" => ("webm", true), "mkv" => ("mkv", true), "mov" => ("mov", true), "avi" => ("avi", true), "mpg" | "mpeg" => ("mpg", true), "ts" => ("ts", true),
                "pdf" => ("pdf",false), "epub" => ("epub",false), "zip" => ("zip",false), "srt" => ("srt",false), "vtt" => ("vtt",false),
                "jpg" | "jpeg" => ("jpg", false), "png" => ("png", false), "webp" => ("webp", false), "gif" => ("gif", false), "avif" => ("avif", false),
                "mp3" => ("mp3", false), "m4a" => ("m4a", false), "ogg" => ("ogg", false), "opus" => ("opus", false), "wav" => ("wav", false), "flac" => ("flac", false), "aac" => ("aac", false),
                _ => return Err("Binary direct responses require a supported media extension.".into()),
            }
        }
        _ => return Err("The direct source is not a supported media file. HTML and HLS/DASH playlists are not supported here.".into()),
    };
    Ok(MediaType { extension, video })
}

fn successful(response: &Response) -> Result<(), String> {
    if response.status() == StatusCode::OK || response.status() == StatusCode::PARTIAL_CONTENT {
        return Ok(());
    }
    let code = response.status().as_u16();
    if matches!(code, 401 | 403) {
        return Err(format!("HTTP Error {code}: the direct source requires authorized access. Sign in at the source or obtain a fresh authorized link."));
    }
    if code == 429 {
        let retry = response
            .headers()
            .get(header::RETRY_AFTER)
            .and_then(|value| value.to_str().ok())
            .and_then(|value| {
                digits(value).ok().or_else(|| {
                    httpdate::parse_http_date(value)
                        .ok()
                        .and_then(|date| date.duration_since(std::time::SystemTime::now()).ok())
                        .map(|wait| wait.as_secs() + 1)
                })
            })
            .unwrap_or(60)
            .clamp(1, 86400);
        return Err(format!(
            "HTTP Error 429: the direct server is limiting requests.\nRetry-After: {retry}"
        ));
    }
    Err(format!("HTTP Error {code}: the direct source rejected the request. Check access and retry when appropriate."))
}

pub async fn inspect(
    url: &str,
    request_id: u64,
    cancel: watch::Receiver<bool>,
) -> Result<Media, String> {
    inspect_with_network(url, request_id, cancel, Network::Public).await
}

async fn inspect_with_network(
    url: &str,
    request_id: u64,
    cancel: watch::Receiver<bool>,
    network: Network,
) -> Result<Media, String> {
    let response = fetch(url, Some("bytes=0-0"), None, true, cancel, network).await?;
    successful(&response)?;
    let kind = media_type(&response)?;
    let length = content_length(&response)?;
    if length == Some(0) { return Err("The direct source is empty.".into()); }
    if response.status() == StatusCode::PARTIAL_CONTENT {
        let (start, end, _) = range_header(&response)?;
        if start != 0 || end != 0 || length.is_some_and(|length| length != 1) {
            return Err("The direct source returned a contradictory inspection range.".into());
        }
    } else if response.headers().contains_key(header::CONTENT_RANGE) {
        return Err("A full response unexpectedly included Content-Range.".into());
    }
    let title = format!(
        "HTTP media · {}",
        response.url().host_str().unwrap_or("source")
    );
    Ok(Media {
        request_id,
        title,
        duration: None,
        thumbnail: None,
        uploader: response.url().host_str().map(str::to_owned),
        heights: Vec::new(),
        has_audio: !matches!(kind.extension, "jpg" | "png" | "gif" | "webp" | "avif" | "pdf" | "epub" | "zip" | "srt" | "vtt"),
        has_video: kind.video,
        entries: Vec::new(),
        subtitle_languages: Vec::new(),
        chapters: Vec::new(),
        subtitle_tracks: Vec::new(),
        capabilities: Capabilities {
            video: kind.video,
            audio: !matches!(kind.extension, "jpg" | "png" | "gif" | "webp" | "avif"),
            images: matches!(kind.extension, "jpg" | "png" | "gif" | "webp" | "avif"),
            batches: false,
            subtitles: false,
            verified: false,
        },
    })
}

fn url_hash(url: &str) -> String {
    format!("{:x}", Sha256::digest(url.as_bytes()))
}
fn strong_etag(value: &str) -> bool {
    value.len() >= 2
        && value.len() <= 512
        && value.starts_with('"')
        && value.ends_with('"')
        && value.as_bytes()[1..value.len() - 1]
            .iter()
            .all(|byte| *byte == 0x21 || (0x23..=0x7e).contains(byte))
}
fn etag(response: &Response) -> Option<String> {
    response
        .headers()
        .get(header::ETAG)
        .and_then(|value| value.to_str().ok())
        .filter(|value| strong_etag(value))
        .map(str::to_owned)
}

fn regular(path: &Path) -> Result<Option<fs::Metadata>, String> {
    let metadata = match fs::symlink_metadata(path) {
        Ok(metadata) => metadata,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(_) => return Err("Could not inspect the owned direct temporary file.".into()),
    };
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        if metadata.file_attributes()
            & windows_sys::Win32::Storage::FileSystem::FILE_ATTRIBUTE_REPARSE_POINT
            != 0
        {
            return Err("Direct temporary paths cannot be reparse points.".into());
        }
    }
    if !metadata.is_file() || metadata.file_type().is_symlink() {
        return Err("Direct temporary paths must be regular owned files.".into());
    }
    Ok(Some(metadata))
}

pub(crate) fn partial_file(path: &Path, offset: u64) -> Result<File, String> {
    let existing = regular(path)?.is_some();
    let mut options = OpenOptions::new();
    options.write(true);
    if existing {
        options.append(offset > 0).truncate(offset == 0);
    } else {
        options.create_new(true);
    }
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        options
            .custom_flags(windows_sys::Win32::Storage::FileSystem::FILE_FLAG_OPEN_REPARSE_POINT)
            .share_mode(0);
    }
    let file = options
        .open(path)
        .map_err(|error| write_error(error, "Could not open the direct partial file for writing."))?;
    if file
        .metadata()
        .map_err(|_| "Could not inspect the direct temporary file.")?
        .len()
        != offset
    {
        return Err("The owned direct partial changed unexpectedly.".into());
    }
    Ok(file)
}

pub(crate) fn partial_len(path: &Path) -> Result<Option<u64>, String> {
    Ok(regular(path)?.map(|metadata| metadata.len()))
}

pub(crate) fn unfinished_bytes(staging: &Path) -> Result<u64, String> {
    if regular(&staging.join(COMPLETED))?.is_some() {
        return Ok(0);
    }
    Ok(partial_len(&staging.join(PART))?.unwrap_or(0))
}

pub(crate) fn discard_unfinished(staging: &Path) -> Result<(), String> {
    if unfinished_bytes(staging)? > 0 {
        fs::remove_file(staging.join(PART))
            .map_err(|error| write_error(error, "Could not discard the direct partial."))?;
    }
    Ok(())
}

fn read_resume(staging: &Path, hash: &str) -> Result<Option<Resume>, String> {
    let path = staging.join(RESUME);
    let Some(metadata) = regular(&path)? else {
        return Ok(None);
    };
    if metadata.len() > 4096 {
        return Err("The owned resume state exceeds its limit.".into());
    }
    let state: Resume =
        serde_json::from_slice(&fs::read(path).map_err(|_| "Could not read direct resume state.")?)
            .map_err(|_| "The owned direct resume state is invalid.")?;
    if state.url_hash != hash || !strong_etag(&state.etag) {
        return Err(
            "The owned partial belongs to a different URL or has no valid strong ETag.".into(),
        );
    }
    Ok(Some(state))
}

fn save_resume(staging: &Path, hash: &str, tag: Option<&str>) -> Result<(), String> {
    let path = staging.join(RESUME);
    regular(&path)?;
    let Some(tag) = tag else {
        if path.exists() {
            fs::remove_file(path).map_err(|_| "Could not reset owned resume state.")?;
        }
        return Ok(());
    };
    write_receipt(
        staging,
        RESUME,
        &Resume {
            url_hash: hash.into(),
            etag: tag.into(),
        },
    )
}

fn write_receipt(staging: &Path, name: &str, state: &impl Serialize) -> Result<(), String> {
    let path = staging.join(name);
    regular(&path)?;
    let bytes = serde_json::to_vec(state).map_err(|_| "Could not encode direct receipt.")?;
    let temp = staging.join(format!(
        "{name}-{}-{}.tmp",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_nanos()
    ));
    let mut file = OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&temp)
        .map_err(|error| write_error(error, "Could not create the direct receipt."))?;
    let saved = file.write_all(&bytes).and_then(|_| file.sync_all());
    drop(file);
    let result = saved
        .map_err(|error| write_error(error, "Could not save the direct receipt."))
        .and_then(|()| fs::rename(&temp, &path)
            .map_err(|error| write_error(error, "Could not activate the direct receipt.")));
    if result.is_err() {
        let _ = fs::remove_file(&temp);
    }
    result
}

async fn file_hash(path: &Path, cancel: watch::Receiver<bool>) -> Result<String, String> {
    let metadata = regular(path)?.ok_or("The completed direct input is missing.")?;
    if metadata.len() > MAX_BYTES {
        return Err("The completed direct input exceeds its size limit.".into());
    }
    let mut options = OpenOptions::new();
    options.read(true);
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        options
            .custom_flags(windows_sys::Win32::Storage::FileSystem::FILE_FLAG_OPEN_REPARSE_POINT)
            .share_mode(windows_sys::Win32::Storage::FileSystem::FILE_SHARE_READ);
    }
    let mut file = options
        .open(path)
        .map_err(|_| "Could not verify the completed direct input.")?;
    let mut hash = Sha256::new();
    let mut buffer = [0; 64 * 1024];
    let mut bytes = 0u64;
    loop {
        if *cancel.borrow() {
            return Err(crate::engine::CANCELLED.into());
        }
        let count = file
            .read(&mut buffer)
            .map_err(|_| "Could not verify the completed direct input.")?;
        if count == 0 {
            break;
        }
        bytes += count as u64;
        if bytes > MAX_BYTES {
            return Err("The direct input changed while being verified.".into());
        }
        hash.update(&buffer[..count]);
        tokio::task::yield_now().await;
    }
    if bytes != metadata.len() {
        return Err("The direct input changed while being verified.".into());
    }
    Ok(format!("{:x}", hash.finalize()))
}

async fn completed_input(
    staging: &Path,
    hash: &str,
    filename: Option<&str>,
    expected_size: Option<u64>,
    max_bytes: u64,
    cancel: watch::Receiver<bool>,
) -> Result<Option<PathBuf>, String> {
    let path = staging.join(COMPLETED);
    let Some(metadata) = regular(&path)? else {
        return Ok(None);
    };
    if metadata.len() > 4096 {
        return Err("The completed direct receipt exceeds its limit.".into());
    }
    let receipt: Completed = serde_json::from_slice(
        &fs::read(path).map_err(|_| "Could not read the completed direct receipt.")?,
    )
    .map_err(|_| "The completed direct receipt is invalid.")?;
    let name_matches = match filename {
        Some(filename) => receipt.filename == filename,
        None => receipt.filename.strip_prefix("direct-source.").is_some_and(|extension| {
            ["pdf", "epub", "zip", "srt", "vtt", "jpg", "png", "webp", "gif", "avif", "mp4", "m4v",
                "webm", "mkv", "mov", "avi", "mpg", "ts", "mp3", "m4a", "ogg", "opus", "wav", "flac", "aac"]
                .contains(&extension)
        }),
    };
    if receipt.url_hash != hash
        || !name_matches
        || (receipt.bytes == 0 && expected_size != Some(0))
        || receipt.bytes > max_bytes
        || receipt.sha256.len() != 64
        || !receipt.sha256.bytes().all(|byte| byte.is_ascii_hexdigit())
    {
        return Err("The completed direct receipt does not match this immutable source.".into());
    }
    if expected_size.is_some_and(|size| size != receipt.bytes) {
        return Err(PUBLISHED_SIZE_MISMATCH.into());
    }
    let output = staging.join(&receipt.filename);
    let source = if regular(&output)?.is_some() {
        output.clone()
    } else {
        staging.join(PART)
    };
    if regular(&source)?.is_none_or(|metadata| metadata.len() != receipt.bytes)
        || file_hash(&source, cancel).await? != receipt.sha256
    {
        return Err("The completed direct input was changed or is incomplete. It was not reused or overwritten.".into());
    }
    if source != output {
        move_completed(&source, &output)?;
    }
    Ok(Some(output))
}

fn prefix_ready(prefix: &[u8], complete: bool) -> Result<bool, String> {
    let mut value = prefix;
    if b"\xef\xbb\xbf".starts_with(value) && value.len() < 3 && !complete {
        return Ok(false);
    }
    if value.starts_with(b"\xef\xbb\xbf") {
        value = &value[3..];
    }
    while value.first().is_some_and(u8::is_ascii_whitespace) {
        value = &value[1..];
    }
    if value.is_empty() {
        return if complete {
            Err("The direct source contains no media data.".into())
        } else {
            Ok(false)
        };
    }
    if matches!(value[0], b'#' | b'<' | b'[') {
        return Err(
            "The direct body is a playlist, XML or HTML document, not a safe media input.".into(),
        );
    }
    let lower: Vec<u8> = value.iter().take(8).map(u8::to_ascii_lowercase).collect();
    if b"ffconcat".starts_with(&lower) && lower.len() < 8 && !complete {
        return Ok(false);
    }
    if lower.starts_with(b"ffconcat") {
        return Err("Remote concatenation manifests are not supported.".into());
    }
    Ok(true)
}

pub(crate) fn move_completed(part: &Path, output: &Path) -> Result<(), String> {
    #[cfg(windows)]
    {
        use std::os::windows::ffi::OsStrExt;
        let from: Vec<u16> = part.as_os_str().encode_wide().chain(Some(0)).collect();
        let to: Vec<u16> = output.as_os_str().encode_wide().chain(Some(0)).collect();
        if unsafe {
            windows_sys::Win32::Storage::FileSystem::MoveFileExW(from.as_ptr(), to.as_ptr(), 0)
        } == 0
        {
            return Err("The direct input already exists or could not be published. Existing files were preserved.".into());
        }
    }
    #[cfg(not(windows))]
    {
        fs::hard_link(part, output).map_err(|_| "The direct input already exists or could not be published. Existing files were preserved.")?;
        fs::remove_file(part).map_err(|_| "Could not remove the completed owned partial.")?;
    }
    Ok(())
}

pub async fn download(
    url: &str,
    staging: &Path,
    cancel: watch::Receiver<bool>,
    run_id: u64,
    emit: impl Fn(Progress) + Send + Sync + Clone + 'static,
) -> Result<PathBuf, String> {
    download_with_network(url, staging, cancel, run_id, emit, Network::Public).await
}

#[cfg(test)]
pub(crate) async fn download_fixture(
    url: &str,
    staging: &Path,
    cancel: watch::Receiver<bool>,
    run_id: u64,
    emit: impl Fn(Progress) + Send + Sync + Clone + 'static,
    address: SocketAddr,
) -> Result<PathBuf, String> {
    download_with_network(
        url,
        staging,
        cancel,
        run_id,
        emit,
        Network::Fixture { address, free_bytes: None },
    )
    .await
}

pub async fn download_with_referer(url:&str,staging:&Path,referer:Option<&str>,cancel:watch::Receiver<bool>,run_id:u64,emit:impl Fn(Progress)+Send+Sync+Clone+'static)->Result<PathBuf,String>{
    let network=match referer{None=>Network::Public,Some("https://www.pixiv.net/")=>Network::Pixiv,_=>return Err("This gallery requests an unsupported download context.".into())};
    download_with_network(url,staging,cancel,run_id,emit,network).await
}

async fn download_with_network(
    url: &str,
    staging: &Path,
    cancel: watch::Receiver<bool>,
    run_id: u64,
    emit: impl Fn(Progress) + Send + Sync + Clone + 'static,
    network: Network,
) -> Result<PathBuf, String> {
    download_named_with_network(url, staging, None, None, cancel, run_id, emit, network).await
}

pub fn validate_filename(filename: &str) -> Result<(), String> {
    let stem = filename.split('.').next().unwrap_or("").to_ascii_uppercase();
    if filename.is_empty() || filename.len() > 240
        || filename.chars().any(|c| c.is_control() || "<>:\"/\\|?*".contains(c))
        || filename.ends_with(['.', ' ']) || filename.to_ascii_lowercase().starts_with(".direct-source.")
        || matches!(filename.to_ascii_lowercase().as_str(), "." | ".." | "owner.json" | "publication.json" | "publication.new" | ".cloud-source.part")
        || matches!(stem.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || (stem.len() == 4 && (stem.starts_with("COM") || stem.starts_with("LPT"))
            && matches!(stem.as_bytes()[3], b'1'..=b'9'))
    { return Err("Choose a safe single filename without paths or reserved Windows names.".into()); }
    Ok(())
}

/// Files explicitly selected from an adapter keep their real name and type.
pub async fn download_file(
    url: &str, staging: &Path, filename: &str, expected_size: Option<u64>,
    cancel: watch::Receiver<bool>, run_id: u64,
    emit: impl Fn(Progress) + Send + Sync + Clone + 'static,
) -> Result<PathBuf, String> {
    download_named_with_network(url, staging, Some(filename), expected_size, cancel, run_id, emit, Network::Public).await
}

pub async fn download_skillshare_resource(
    url: &str, staging: &Path, filename: &str, cancel: watch::Receiver<bool>, run_id: u64,
    emit: impl Fn(Progress) + Send + Sync + Clone + 'static,
) -> Result<PathBuf, String> {
    download_named_with_network(url, staging, Some(filename), None, cancel, run_id, emit, Network::Skillshare).await
}

fn available_transfer_space(staging: &Path, network: Network) -> Option<u64> {
    #[cfg(test)]
    if let Network::Fixture { free_bytes: Some(bytes), .. } = network {
        return Some(bytes);
    }
    let _ = network;
    #[cfg(windows)]
    {
        use std::os::windows::ffi::OsStrExt;
        use windows_sys::Win32::Storage::FileSystem::GetDiskFreeSpaceExW;

        let mut directory: Vec<u16> = staging.as_os_str().encode_wide().collect();
        if directory.last() != Some(&(b'\\' as u16)) && directory.last() != Some(&(b'/' as u16)) {
            directory.push(b'\\' as u16);
        }
        directory.push(0);
        let mut free = 0;
        let ok = unsafe { GetDiskFreeSpaceExW(directory.as_ptr(), &mut free, std::ptr::null_mut(), std::ptr::null_mut()) };
        (ok != 0).then_some(free)
    }
    #[cfg(not(windows))]
    {
        let _ = staging;
        None
    }
}

async fn download_named_with_network(
    url: &str, staging: &Path, filename: Option<&str>, expected_size: Option<u64>,
    cancel: watch::Receiver<bool>, run_id: u64,
    emit: impl Fn(Progress) + Send + Sync + Clone + 'static, network: Network,
) -> Result<PathBuf, String> {
    let max_bytes = if matches!(network, Network::Skillshare) { crate::courses::resources::SKILLSHARE_LIMIT } else { MAX_BYTES };
    if expected_size.is_some_and(|size| size > max_bytes) {
        return Err("The selected file exceeds its download size limit.".into());
    }
    if let Some(filename) = filename { validate_filename(filename)?; }
    let requested_resource = parsed_url(url, network)?;
    let metadata = fs::symlink_metadata(staging)
        .map_err(|_| "The owned download staging folder is unavailable.")?;
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        if metadata.file_attributes()
            & windows_sys::Win32::Storage::FileSystem::FILE_ATTRIBUTE_REPARSE_POINT
            != 0
        {
            return Err("Direct staging cannot be a reparse point.".into());
        }
    }
    if !metadata.is_dir() || metadata.file_type().is_symlink() {
        return Err("Direct staging must be an owned regular directory.".into());
    }
    let hash = filename.map_or_else(||url_hash(url), |name|url_hash(&format!("{url}\n{name}")));
    if regular(&staging.join(COMPLETED))?.is_some() {
        emit(Progress {
            request_id: run_id,
            phase: "verifying".into(),
            percent: None,
            speed: None,
            downloaded: None,
            total: None,
        });
        if let Some(output) = completed_input(staging, &hash, filename, expected_size, max_bytes, cancel.clone()).await? {
            return Ok(output);
        }
    }
    let part = staging.join(PART);
    let mut offset = regular(&part)?.map_or(0, |metadata| metadata.len());
    if offset > max_bytes {
        return Err("The owned direct partial exceeds its size limit.".into());
    }
    let saved = if offset > 0 { read_resume(staging, &hash)? } else { None };
    if saved.is_none() || expected_size.is_some_and(|size| offset > size) {
        offset = 0;
    }
    let range = (offset > 0).then(|| format!("bytes={offset}-"));
    let mut response = fetch(
        url,
        range.as_deref(),
        saved
            .as_ref()
            .filter(|_| offset > 0)
            .map(|state| state.etag.as_str()),
        false,
        cancel.clone(),
        network,
    )
    .await?;
    // A 416 can confirm that every byte of the same published file is already on disk.
    let complete_partial = offset > 0
        && response.status() == StatusCode::RANGE_NOT_SATISFIABLE
        && filename.is_some()
        && expected_size == Some(offset)
        && response.url() == &requested_resource
        && saved.as_ref().map(|state| &state.etag) == etag(&response).as_ref()
        && response.headers().get(header::CONTENT_RANGE)
            .and_then(|value| value.to_str().ok())
            .and_then(|value| value.strip_prefix("bytes */"))
            .and_then(|value| value.parse::<u64>().ok()) == Some(offset);
    if offset > 0 && response.status() == StatusCode::RANGE_NOT_SATISFIABLE && !complete_partial {
        offset = 0;
        response = fetch(url, None, None, false, cancel.clone(), network).await?;
    }
    let tag = etag(&response);
    let (extension, total) = if complete_partial {
        (None, Some(offset))
    } else {
        successful(&response)?;
        let extension = if let Some(filename) = filename {
            let content_type = response.headers().get(header::CONTENT_TYPE).and_then(|v|v.to_str().ok()).unwrap_or("").split(';').next().unwrap_or("").trim();
            if content_type.eq_ignore_ascii_case("text/html") && !filename.to_ascii_lowercase().ends_with(".html") && !filename.to_ascii_lowercase().ends_with(".htm") {
                return Err("The source returned an HTML page instead of the selected file.".into());
            }
            None
        } else { Some(media_type(&response)?.extension) };
        let length = content_length(&response)?;
        let total = if response.status() == StatusCode::PARTIAL_CONTENT {
            let (start, end, total) = range_header(&response)?;
            if offset == 0
                || start != offset
                || total != end.checked_add(1)
                || length.is_some_and(|length| length != end - start + 1)
                || saved.as_ref().map(|state| &state.etag) != tag.as_ref()
            {
                return Err("The resumed response has an invalid Content-Range or changed strong ETag. The partial was preserved.".into());
            }
            total
        } else {
            if response.headers().contains_key(header::CONTENT_RANGE) {
                return Err("A full response unexpectedly included Content-Range.".into());
            }
            offset = 0;
            length
        };
        (extension, total)
    };
    if matches!((expected_size, total), (Some(expected), Some(declared)) if expected != declared) {
        return Err(PUBLISHED_SIZE_MISMATCH.into());
    }
    let total = expected_size.or(total);
    let same_resource = response.url() == &requested_resource;
    if total.is_some_and(|length| length > max_bytes) { return Err("The selected file exceeds its download size limit.".into()); }
    if offset > 0 && !same_resource {
        return Err("The resumed resource changed its URL. The partial was preserved.".into());
    }
    if let Some(remaining) = total.and_then(|total| total.checked_sub(offset)).filter(|remaining| *remaining > 0) {
        if let Some(free) = available_transfer_space(staging, network).filter(|free| *free < remaining) {
            return Err(format!("{INSUFFICIENT_TRANSFER_SPACE} {remaining} bytes needed, {free} bytes available."));
        }
    }
    // Strong validators belong to one resource URI, not a different redirect target.
    let mut prefix = Vec::new();
    let mut checked_prefix = offset > 0 || filename.is_some();
    if offset > 0 && filename.is_none() {
        let mut first = File::open(&part)
            .map_err(|_| "Could not inspect the resumed partial.")?
            .take(PREFIX_LIMIT as u64);
        first
            .read_to_end(&mut prefix)
            .map_err(|_| "Could not inspect the resumed partial.")?;
        prefix_ready(&prefix, true)?;
        prefix.clear();
    }
    let mut file = partial_file(&part, offset)?;
    // Truncate an ignored-Range partial before installing the replacement validator.
    if !complete_partial {
        save_resume(staging, &hash, tag.as_deref().filter(|_| same_resource))?;
    }
    let resumable = same_resource && tag.is_some()
        && (response.status() == StatusCode::PARTIAL_CONTENT
            || response.headers().get(header::ACCEPT_RANGES).and_then(|value| value.to_str().ok())
                .is_some_and(|value| value.trim().eq_ignore_ascii_case("bytes")));
    let start = Instant::now();
    let mut last_emit = Instant::now() - Duration::from_secs(1);
    let mut downloaded = offset;
    let mut rate = TransferRate::new(offset);
    let mut report = |downloaded: u64| {
        emit(Progress {
            request_id: run_id,
            phase: if resumable && downloaded > 0 && total.is_none_or(|total| downloaded < total) {
                RESUMABLE_TRANSFER_PHASE.into()
            } else {
                "downloading".into()
            },
            percent: total
                .filter(|total| *total > 0)
                .map(|total| 100.0 * downloaded as f64 / total as f64),
            speed: rate.sample(downloaded, start.elapsed()),
            downloaded: Some(downloaded as f64),
            total: total.map(|total| total as f64),
        })
    };
    report(downloaded);
    loop {
        let chunk = if complete_partial { None } else {
            tokio::select! { _ = cancellation(cancel.clone()) => return Err(crate::engine::CANCELLED.into()), chunk = response.chunk() => chunk.map_err(|_| "The direct transfer was interrupted. Its owned partial was kept for retry.")? }
        };
        let Some(chunk) = chunk else {
            break;
        };
        downloaded = downloaded
            .checked_add(chunk.len() as u64)
            .filter(|value| *value <= max_bytes && total.is_none_or(|total| *value <= total))
            .ok_or(if expected_size.is_some() { PUBLISHED_SIZE_MISMATCH }
                else { "The direct response exceeded its declared size or download limit." })?;
        if !checked_prefix {
            let take = (PREFIX_LIMIT - prefix.len()).min(chunk.len());
            prefix.extend_from_slice(&chunk[..take]);
            if !prefix_ready(&prefix, prefix.len() == PREFIX_LIMIT)? {
                continue;
            }
            file.write_all(&prefix)
                .and_then(|_| file.write_all(&chunk[take..]))
                .map_err(|error| write_error(error, "Could not write direct media."))?;
            prefix.clear();
            checked_prefix = true;
        } else {
            file.write_all(&chunk)
                .map_err(|error| write_error(error, "Could not write direct media."))?;
        }
        if last_emit.elapsed() >= Duration::from_millis(250) {
            report(downloaded);
            last_emit = Instant::now();
        }
    }
    if !checked_prefix {
        prefix_ready(&prefix, true)?;
        file.write_all(&prefix)
            .map_err(|error| write_error(error, "Could not finish the owned direct partial."))?;
    }
    if expected_size.is_some_and(|size| size != downloaded) {
        return Err(PUBLISHED_SIZE_MISMATCH.into());
    }
    if (downloaded == 0 && expected_size != Some(0)) || total.is_some_and(|total| total != downloaded) {
        return Err("The direct file is empty or shorter than its declared size. Its partial was preserved.".into());
    }
    if *cancel.borrow() {
        return Err(crate::engine::CANCELLED.into());
    }
    file.sync_all()
        .map_err(|error| write_error(error, "Could not flush the completed direct file."))?;
    drop(file);
    let output = staging.join(filename.map(str::to_owned).unwrap_or_else(||format!("direct-source.{}", extension.unwrap_or("bin"))));
    if regular(&output)?.is_some() {
        return Err("The direct input already exists. Existing files were preserved.".into());
    }
    report(downloaded);
    emit(Progress {
        request_id: run_id,
        phase: "verifying".into(),
        percent: None,
        speed: None,
        downloaded: None,
        total: None,
    });
    let sha256 = file_hash(&part, cancel).await?;
    write_receipt(
        staging,
        COMPLETED,
        &Completed {
            url_hash: hash,
            filename: output
                .file_name()
                .ok_or("Invalid direct output filename.")?
                .to_string_lossy()
                .into_owned(),
            bytes: downloaded,
            sha256,
        },
    )?;
    move_completed(&part, &output)?;
    Ok(output)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[cfg(windows)]
    #[test]
    fn direct_write_failures_preserve_the_windows_storage_reason() {
        use windows_sys::Win32::Foundation::{
            ERROR_ACCESS_DENIED, ERROR_DISK_FULL, ERROR_DISK_QUOTA_EXCEEDED, ERROR_HANDLE_DISK_FULL,
        };

        for (code, expected) in [
            (ERROR_DISK_FULL, "disk_full"),
            (ERROR_HANDLE_DISK_FULL, "disk_full"),
            (ERROR_DISK_QUOTA_EXCEEDED, "disk_full"),
            (ERROR_ACCESS_DENIED, "permission"),
        ] {
            let error = write_error(io::Error::from_raw_os_error(code as i32), "Could not write direct media.");
            let failure = crate::failure::Failure::classify(&error, "download");
            assert_eq!(failure.code, expected);
            assert!(!failure.retryable);
            assert!(failure.technical.ends_with("Could not write direct media."));
        }
    }

    #[cfg(windows)]
    #[test]
    fn a_failed_receipt_replacement_keeps_the_previous_receipt_and_removes_the_temporary_file() {
        use std::os::windows::fs::OpenOptionsExt;
        use windows_sys::Win32::Storage::FileSystem::FILE_SHARE_READ;

        let dir = stage();
        write_receipt(&dir, RESUME, &"previous").unwrap();
        let old = OpenOptions::new().read(true).share_mode(FILE_SHARE_READ).open(dir.join(RESUME)).unwrap();
        assert!(write_receipt(&dir, RESUME, &"replacement").is_err());
        drop(old);
        assert_eq!(fs::read(dir.join(RESUME)).unwrap(), br#""previous""#);
        assert_eq!(fs::read_dir(&dir).unwrap().count(), 1);
        cleanup(&dir);
    }

    #[test]
    fn transfer_rate_tracks_recent_bytes_and_excludes_resumed_data() {
        let mut rate = TransferRate::new(1_000_000);
        assert_eq!(rate.sample(1_000_000, Duration::ZERO), None);
        assert_eq!(rate.sample(1_000_100, Duration::from_secs(1)), Some(100.0));
        assert_eq!(rate.sample(1_001_100, Duration::from_secs(2)), Some(1_000.0));
        assert_eq!(rate.sample(1_001_200, Duration::from_millis(2_500)), Some(1_000.0));
        assert_eq!(rate.sample(1_001_200, Duration::from_secs(3)), Some(100.0));
        assert_eq!(rate.sample(1_001_200, Duration::from_secs(4)), Some(0.0));
        assert_eq!(rate.sample(1_001_200, Duration::from_secs(4)), Some(0.0));
    }


    use std::{
        net::TcpListener,
        sync::{Arc, Mutex},
        thread,
    };

    struct Reply {
        head: String,
        body: Vec<u8>,
        slow: bool,
    }
    fn reply(status: &str, headers: &[(&str, &str)], body: &[u8]) -> Reply {
        Reply {
            head: format!(
                "HTTP/1.1 {status}\r\nConnection: close\r\n{}\r\n",
                headers
                    .iter()
                    .map(|(name, value)| format!("{name}: {value}\r\n"))
                    .collect::<String>()
            ),
            body: body.to_vec(),
            slow: false,
        }
    }
    struct Fixture {
        url: String,
        network: Network,
        requests: Arc<Mutex<Vec<String>>>,
        server: thread::JoinHandle<()>,
    }
    impl Fixture {
        fn start(replies: Vec<Reply>) -> Self {
            let listener = TcpListener::bind("127.0.0.1:0").unwrap();
            let address = listener.local_addr().unwrap();
            listener.set_nonblocking(true).unwrap();
            let requests = Arc::new(Mutex::new(Vec::new()));
            let recorded = requests.clone();
            let server = thread::spawn(move || {
                for reply in replies {
                    let deadline = Instant::now() + Duration::from_secs(8);
                    let (mut socket, _) = loop {
                        match listener.accept() {
                            Ok(socket) => break socket,
                            Err(error) if error.kind() == std::io::ErrorKind::WouldBlock => {
                                assert!(Instant::now() < deadline, "fixture request timed out");
                                thread::sleep(Duration::from_millis(5));
                            }
                            Err(error) => panic!("{error}"),
                        }
                    };
                    socket.set_nonblocking(false).unwrap();
                    socket
                        .set_read_timeout(Some(Duration::from_secs(3)))
                        .unwrap();
                    let mut request = Vec::new();
                    let mut buffer = [0; 1024];
                    while !request.windows(4).any(|window| window == b"\r\n\r\n") {
                        let count = socket.read(&mut buffer).unwrap();
                        if count == 0 {
                            break;
                        }
                        request.extend_from_slice(&buffer[..count]);
                        assert!(request.len() < 16 * 1024);
                    }
                    recorded
                        .lock()
                        .unwrap()
                        .push(String::from_utf8(request).unwrap());
                    socket.write_all(reply.head.as_bytes()).unwrap();
                    if reply.slow {
                        let _ = socket.write_all(&reply.body[..3]);
                        let _ = socket.flush();
                        thread::sleep(Duration::from_millis(300));
                        let _ = socket.write_all(&reply.body[3..]);
                    } else {
                        let _ = socket.write_all(&reply.body);
                    }
                }
            });
            Self {
                url: format!(
                    "http://fixture.invalid:{}/private-token/media.mp4?signature=secret",
                    address.port()
                ),
                network: Network::Fixture { address, free_bytes: None },
                requests,
                server,
            }
        }
        fn finish(self) -> Vec<String> {
            self.server.join().unwrap();
            self.requests.lock().unwrap().clone()
        }
    }
    fn stage() -> PathBuf {
        use std::sync::atomic::{AtomicUsize, Ordering};
        static SEQUENCE: AtomicUsize = AtomicUsize::new(0);
        let path = std::env::temp_dir().join(format!(
            "nabnab-direct-test-{}-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos(),
            SEQUENCE.fetch_add(1, Ordering::Relaxed)
        ));
        fs::create_dir(&path).unwrap();
        path
    }
    fn cleanup(path: &Path) {
        let root = fs::canonicalize(std::env::temp_dir()).unwrap();
        let path = fs::canonicalize(path).unwrap();
        assert_eq!(path.parent(), Some(root.as_path()));
        assert!(path
            .file_name()
            .unwrap()
            .to_string_lossy()
            .starts_with("nabnab-direct-test-"));
        fs::remove_dir_all(path).unwrap();
    }

    #[tokio::test]
    async fn named_transfer_enforces_the_published_size_before_finalizing() {
        for (declared, bytes, expected, succeeds) in [
            (Some("3"), b"abc".as_slice(), 2, false),
            (None, b"abc", 2, false),
            (None, b"abc", 4, false),
            (None, b"abc", 3, true),
            (Some("0"), b"", 0, true),
        ] {
            let mut headers = vec![("Content-Type", "text/csv")];
            if let Some(length) = declared { headers.push(("Content-Length", length)); }
            let fixture = Fixture::start(vec![reply("200 OK", &headers, bytes)]);
            let path = stage();
            let (_sender, cancel) = watch::channel(false);
            let download = || download_named_with_network(
                &fixture.url, &path, Some("dataset.csv"), Some(expected), cancel.clone(),
                1, |_| {}, fixture.network,
            );
            let result = download().await;
            if succeeds {
                let downloaded = result.unwrap();
                assert_eq!(fs::read(&downloaded).unwrap(), bytes);
                assert_eq!(download().await.unwrap(), downloaded);
            } else {
                assert_eq!(result.unwrap_err(), PUBLISHED_SIZE_MISMATCH);
                assert!(!path.join("dataset.csv").exists());
                assert!(!path.join(COMPLETED).exists());
                if declared.is_some() { assert!(!path.join(PART).exists()); }
            }
            assert_eq!(fixture.finish().len(), 1);
            cleanup(&path);
        }
    }

    #[tokio::test]
    async fn a_direct_transfer_checks_remaining_space_before_touching_the_partial() {
        let headers = [
            ("Content-Type", "text/csv"),
            ("Content-Length", "3"),
            ("Content-Range", "bytes 3-5/6"),
            ("ETag", "\"stable\""),
        ];
        let fixture = Fixture::start(vec![
            reply("206 Partial Content", &headers, b"def"),
            reply("206 Partial Content", &headers, b"def"),
        ]);
        let Network::Fixture { address, .. } = fixture.network else { unreachable!() };
        let path = stage();
        #[cfg(windows)]
        assert!(available_transfer_space(&path, fixture.network).is_some());
        let hash = url_hash(&format!("{}\ndataset.csv", fixture.url));
        fs::write(path.join(PART), b"abc").unwrap();
        save_resume(&path, &hash, Some("\"stable\"")).unwrap();
        let original_resume = fs::read(path.join(RESUME)).unwrap();
        let (_sender, cancel) = watch::channel(false);
        let download = |free_bytes| download_named_with_network(
            &fixture.url, &path, Some("dataset.csv"), Some(6), cancel.clone(),
            1, |_| {}, Network::Fixture { address, free_bytes: Some(free_bytes) },
        );
        let error = download(2).await.unwrap_err();
        let failure = crate::failure::Failure::classify(&error, "download");
        assert_eq!(failure.code, "disk_full");
        assert!(failure.technical.contains("3 bytes needed, 2 bytes available"));
        assert_eq!(fs::read(path.join(PART)).unwrap(), b"abc");
        assert_eq!(fs::read(path.join(RESUME)).unwrap(), original_resume);
        assert!(!path.join("dataset.csv").exists());
        let output = download(3).await.unwrap();
        assert_eq!(fs::read(output).unwrap(), b"abcdef");
        let requests = fixture.finish();
        assert_eq!(requests.len(), 2);
        assert!(requests.iter().all(|request| request.to_ascii_lowercase().contains("range: bytes=3-")));
        cleanup(&path);
    }

    #[tokio::test]
    async fn a_complete_published_partial_requires_matching_version_and_length() {
        for (tag, range, reuse) in [
            ("\"stable\"", "bytes */6", true),
            ("\"different\"", "bytes */6", false),
            ("W/\"stable\"", "bytes */6", false),
            ("\"stable\"", "bytes */7", false),
        ] {
            let mut replies = vec![reply(
                "416 Range Not Satisfiable",
                &[("Content-Range", range), ("ETag", tag), ("Content-Type", "text/html")],
                b"range error",
            )];
            if !reuse {
                replies.push(reply("200 OK", &[("Content-Length", "6"), ("Content-Type", "text/csv")], b"ABCDEF"));
            }
            let fixture = Fixture::start(replies);
            let path = stage();
            fs::write(path.join(PART), b"abcdef").unwrap();
            let hash = url_hash(&format!("{}\ndataset.csv", fixture.url));
            save_resume(&path, &hash, Some("\"stable\"")).unwrap();
            let (_sender, cancel) = watch::channel(false);
            let output = download_named_with_network(
                &fixture.url, &path, Some("dataset.csv"), Some(6), cancel,
                1, |_| {}, fixture.network,
            ).await.unwrap();
            assert_eq!(fs::read(output).unwrap(), if reuse { b"abcdef" } else { b"ABCDEF" });
            assert!(path.join(COMPLETED).is_file());
            assert!(!path.join(PART).exists());
            let requests = fixture.finish();
            assert_eq!(requests.len(), if reuse { 1 } else { 2 });
            assert!(requests[0].to_ascii_lowercase().contains("range: bytes=6-"));
            if !reuse {
                assert!(!requests[1].to_ascii_lowercase().contains("range:"));
            }
            cleanup(&path);
        }
    }

    #[tokio::test]
    async fn pausing_a_resumable_direct_transfer_keeps_the_written_bytes() {
        let mut streaming = reply(
            "200 OK",
            &[("Content-Type", "video/mp4"), ("Content-Length", "6"),
                ("ETag", "\"stable\""), ("Accept-Ranges", "bytes")],
            b"abcdef",
        );
        streaming.slow = true;
        let fixture = Fixture::start(vec![streaming, reply(
            "206 Partial Content",
            &[("Content-Type", "video/mp4"), ("Content-Length", "3"),
                ("Content-Range", "bytes 3-5/6"), ("ETag", "\"stable\"")],
            b"def",
        )]);
        let path = stage();
        let (pause, cancel) = watch::channel(false);
        let result = download_with_network(&fixture.url, &path, cancel, 1, move |update| {
            if update.phase == RESUMABLE_TRANSFER_PHASE && update.downloaded == Some(3.0) {
                pause.send(true).unwrap();
            }
        }, fixture.network).await;
        assert_eq!(result.unwrap_err(), crate::engine::CANCELLED);
        assert_eq!(fs::read(path.join(PART)).unwrap(), b"abc");
        let (_sender, cancel) = watch::channel(false);
        let output = download_with_network(
            &fixture.url, &path, cancel, 2, |_| {}, fixture.network,
        ).await.unwrap();
        assert_eq!(fs::read(output).unwrap(), b"abcdef");
        let requests = fixture.finish();
        assert!(requests[1].to_ascii_lowercase().contains("range: bytes=3-"));
        cleanup(&path);
    }

    #[tokio::test]
    async fn direct_network_failure_resumes_only_with_matching_strong_etag_and_range() {
        let fixture = Fixture::start(vec![
            reply(
                "200 OK",
                &[
                    ("Content-Type", "video/mp4"),
                    ("Content-Length", "6"),
                    ("ETag", "\"stable\""),
                ],
                b"abc",
            ),
            reply(
                "206 Partial Content",
                &[
                    ("Content-Type", "video/mp4"),
                    ("Content-Length", "3"),
                    ("Content-Range", "bytes 3-5/6"),
                    ("ETag", "\"stable\""),
                ],
                b"def",
            ),
        ]);
        let path = stage();
        let (_sender, cancel) = watch::channel(false);
        assert!(download_with_network(
            &fixture.url,
            &path,
            cancel.clone(),
            1,
            |_| {},
            fixture.network
        )
        .await
        .is_err());
        assert_eq!(fs::read(path.join(PART)).unwrap(), b"abc");
        let receipt = fs::read_to_string(path.join(RESUME)).unwrap();
        assert!(!receipt.contains("secret") && !receipt.contains("http"));
        let output = download_with_network(
            &fixture.url,
            &path,
            cancel.clone(),
            2,
            |_| {},
            fixture.network,
        )
        .await
        .unwrap();
        assert_eq!(fs::read(&output).unwrap(), b"abcdef");
        let url = fixture.url.clone();
        let network = fixture.network;
        let requests = fixture.finish();
        assert!(requests[1].to_ascii_lowercase().contains("range: bytes=3-"));
        assert!(requests[1]
            .to_ascii_lowercase()
            .contains("if-range: \"stable\""));
        // The fixture listener is gone: downstream retries reuse verified local input offline.
        assert_eq!(
            download_with_network(&url, &path, cancel.clone(), 3, |_| {}, network)
                .await
                .unwrap(),
            output
        );
        fs::write(&output, b"ABCDEF").unwrap();
        assert!(
            download_with_network(&url, &path, cancel, 4, |_| {}, network)
                .await
                .unwrap_err()
                .contains("changed")
        );
        assert_eq!(fs::read(output).unwrap(), b"ABCDEF");
        cleanup(&path);
    }
}
