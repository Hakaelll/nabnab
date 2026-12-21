use crate::model::Format;
use serde_json::Value;

fn compatible_h264(stream: &Value) -> bool {
    stream["codec_name"] == "h264"
        && matches!(stream["pix_fmt"].as_str(), Some("yuv420p" | "yuvj420p"))
}
fn video_track(stream: &Value) -> bool {
    stream["codec_type"] == "video" && stream["disposition"]["attached_pic"] != 1
}
fn subtitle_tracks(info: &Value) -> impl Iterator<Item = &Value> {
    info["streams"]
        .as_array()
        .into_iter()
        .flatten()
        .filter(|stream| {
            stream["codec_type"] == "subtitle"
                && stream["codec_name"]
                    .as_str()
                    .is_some_and(|codec| !codec.is_empty() && !matches!(codec, "none" | "unknown"))
        })
}
fn subtitle_count(info: &Value) -> usize {
    subtitle_tracks(info).count()
}
fn subtitle_language_counts(info: &Value) -> std::collections::BTreeMap<&'static str, usize> {
    let mut counts = std::collections::BTreeMap::new();
    for language in subtitle_tracks(info)
        .filter_map(|stream| stream["tags"]["language"].as_str())
        .filter_map(crate::model::normalized_subtitle_language)
    {
        *counts.entry(language).or_insert(0) += 1;
    }
    counts
}

pub fn validate_subtitle(info: &Value, language: &str) -> Result<(), String> {
    let expected = crate::model::normalized_subtitle_language(language)
        .ok_or("Choose one available manual subtitle language with a recognized ISO code.")?;
    if !subtitle_language_counts(info).contains_key(expected) {
        return Err("The selected subtitles were not found with the requested language in the finished media. Choose another manual language or download without subtitles. The verified media was kept for recovery.".into());
    }
    Ok(())
}
fn validate_preserved_subtitles(source: &Value, output: &Value) -> Result<(), String> {
    let required = subtitle_language_counts(source);
    let actual = subtitle_language_counts(output);
    if subtitle_count(output) < subtitle_count(source)
        || required
            .iter()
            .any(|(language, count)| actual.get(language).copied().unwrap_or(0) < *count)
    {
        return Err("The MP4 conversion did not preserve the embedded subtitles. Choose original quality or download without subtitles. The original media was kept.".into());
    }
    Ok(())
}

pub fn validate(info: &Value, format: Format) -> Result<(), String> {
    let streams = info["streams"]
        .as_array()
        .ok_or("FFprobe found no streams.")?;
    let audio = streams.iter().find(|s| s["codec_type"] == "audio");
    let video = streams.iter().find(|s| video_track(s));
    let container = info["format"]["format_name"].as_str().unwrap_or_default();
    let number = |name: &str| {
        info["format"][name]
            .as_str()
            .and_then(|s| s.parse::<f64>().ok())
            .unwrap_or(0.0)
    };
    if number("duration") <= 0.0
        || !number("duration").is_finite()
        || number("size") <= 0.0
        || !number("size").is_finite()
    {
        return Err("FFprobe found an empty file or invalid duration.".into());
    }
    let codec = audio
        .and_then(|s| s["codec_name"].as_str())
        .unwrap_or_default();
    let valid = match format {
        Format::Mp3 => codec == "mp3" && container == "mp3" && video.is_none(),
        Format::M4a => {
            codec == "aac" && container.split(',').any(|c| c == "m4a") && video.is_none()
        }
        Format::Mp4 => {
            video.is_some_and(compatible_h264)
                && (audio.is_none() || codec == "aac")
                && container.split(',').any(|c| c == "mp4")
                && info["format"]["tags"]["major_brand"] != "qt  "
        }
        Format::Source => video.is_some() && !container.is_empty(),
        Format::Opus => codec == "opus" && container == "ogg" && video.is_none(),
        Format::AudioOriginal => {
            audio.is_some() && !codec.is_empty() && !container.is_empty() && video.is_none()
        }
    };
    if !valid {
        return Err("The generated codecs or container do not match the requested format. The recoverable file was kept.".into());
    }
    Ok(())
}

use std::path::{Path, PathBuf};
use tokio::sync::watch;

pub async fn probe(
    root: &Path,
    file: &Path,
    cancel: watch::Receiver<bool>,
) -> Result<Value, String> {
    let file = crate::library::authorized_path(file)?;
    if !file.is_file() {
        return Err("Choose an existing local media file.".into());
    }
    let mut args: Vec<String> = [
        "-v",
        "error",
        "-protocol_whitelist",
        "file",
        "-format_whitelist",
        "gif,image2,png_pipe,jpeg_pipe,webp_pipe,bmp_pipe,tiff_pipe,mov,matroska,webm,mp3,ogg,wav,flac,aac,avi,asf,flv,mpeg,mpegts,nut,ac3,eac3,aiff,ape",
        "-show_streams",
        "-show_chapters",
        "-show_format",
        "-of",
        "json",
    ]
    .into_iter()
    .map(str::to_owned)
    .collect();
    let demuxer = match file.extension().and_then(|e| e.to_str()).unwrap_or("").to_ascii_lowercase().as_str() {
        "png" => Some("png_pipe"), "jpg" | "jpeg" => Some("jpeg_pipe"), "webp" => Some("webp_pipe"), "bmp" => Some("bmp_pipe"), "tif" | "tiff" => Some("tiff_pipe"), "gif" => Some("gif"), _ => None,
    };
    if let Some(demuxer) = demuxer { args.extend(["-f".into(), demuxer.into()]); }
    args.push(file.to_string_lossy().into_owned());
    let raw = crate::engine::tool(root, "ffprobe.exe", args, cancel).await?;
    serde_json::from_str(&raw).map_err(|_| "FFprobe returned invalid media information.".into())
}

#[cfg(test)]
pub async fn prepare(
    root: &Path,
    file: &Path,
    format: Format,
    cancel: watch::Receiver<bool>,
) -> Result<PathBuf, String> {
    prepare_with_progress(root, file, format, cancel, 0, |_| {}).await
}

pub async fn prepare_with_progress(
    root: &Path,
    file: &Path,
    format: Format,
    cancel: watch::Receiver<bool>,
    request_id: u64,
    emit: impl Fn(crate::model::Progress) + Send + Sync + Clone + 'static,
) -> Result<PathBuf, String> {
    let info = probe(root, file, cancel.clone()).await?;
    if format != Format::Mp4 || validate(&info, format).is_ok() {
        validate(&info, format)?;
        return Ok(file.to_owned());
    }
    let streams = info["streams"]
        .as_array()
        .ok_or("FFprobe found no streams.")?;
    let video = streams
        .iter()
        .find(|s| video_track(s))
        .ok_or("The downloaded file has no video.")?;
    let audio = streams.iter().find(|s| s["codec_type"] == "audio");
    let output = file.with_file_name(format!(
        "{}.compatible.mp4",
        file.file_stem().unwrap_or_default().to_string_lossy()
    ));
    if output.is_file() {
        if probe(root, &output, cancel.clone())
            .await
            .is_ok_and(|output| {
                validate(&output, format).is_ok()
                    && validate_preserved_subtitles(&info, &output).is_ok()
            })
        {
            return Ok(output);
        }
        if *cancel.borrow() {
            return Err(crate::engine::CANCELLED.into());
        }
        std::fs::remove_file(&output)
            .map_err(|e| format!("Could not replace an incomplete conversion: {e}"))?;
    }
    let partial = output.with_extension("mp4.part");
    match std::fs::remove_file(&partial) {
        Ok(()) => {}
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
        Err(error) => return Err(format!("Could not replace an incomplete conversion: {error}")),
    }
    let mut args: Vec<String> = ["-hide_banner", "-loglevel", "error", "-nostdin", "-n", "-protocol_whitelist", "file", "-format_whitelist", "mov,matroska,webm,avi,mp3,aac,ogg,wav,flac,asf,mpeg,mpegts,aiff,flv,mp3,wv,ape,amr,ac3,eac3,dts,tta,alac", "-i"]
        .into_iter()
        .map(str::to_owned)
        .collect();
    args.push(file.to_string_lossy().into_owned());
    let video_index = video["index"]
        .as_u64()
        .ok_or("FFprobe returned an invalid video stream index.")?;
    args.extend(["-map".into(), format!("0:{video_index}")]);
    args.extend(["-map", "0:a:0?", "-c:v"].into_iter().map(str::to_owned));
    args.push(
        if compatible_h264(video) {
            "copy"
        } else {
            "libopenh264"
        }
        .into(),
    );
    if !compatible_h264(video) {
        // Keep source dimensions; use a generous bitrate only when video conversion is unavoidable.
        args.extend(
            ["-b:v", "12M", "-pix_fmt", "yuv420p"]
                .into_iter()
                .map(str::to_owned),
        );
    }
    args.push("-c:a".into());
    args.push(
        if audio.is_none_or(|s| s["codec_name"] == "aac") {
            "copy"
        } else {
            "aac"
        }
        .into(),
    );
    if audio.is_some_and(|s| s["codec_name"] != "aac") {
        args.extend(["-b:a".into(), "192k".into()]);
    }
    args.extend([
        "-map".into(),
        "0:s?".into(),
        "-c:s".into(),
        "mov_text".into(),
    ]);
    args.extend([
        "-movflags".into(),
        "+faststart".into(),
        "-f".into(),
        "mp4".into(),
        partial.to_string_lossy().into_owned(),
    ]);
    let duration = info["format"]["duration"].as_str()
        .and_then(|duration| duration.parse::<f64>().ok())
        .filter(|duration| duration.is_finite() && *duration > 0.0);
    let result = async {
        crate::engine::convert_video(root, args, cancel.clone(), duration, request_id, emit).await?;
        let result = probe(root, &partial, cancel).await?;
        validate(&result, format)?;
        validate_preserved_subtitles(&info, &result)?;
        std::fs::rename(&partial, &output)
            .map_err(|error| format!("Could not finalize the converted file: {error}"))?;
        Ok(output)
    }
    .await;
    if result.is_err() {
        let _ = std::fs::remove_file(&partial);
    }
    result
}
