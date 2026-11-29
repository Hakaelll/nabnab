use crate::{
    engine,
    model::{Format, Progress},
};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    fs,
    io::Read,
    path::{Path, PathBuf},
};
use tokio::sync::watch;

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub enum ToolOptions {
    Convert {
        container: String,
        video_codec: String,
        audio_codec: String,
    },
    ExtractAudio {
        format: String,
    },
    Trim {
        start: f64,
        end: f64,
        precise: bool,
    },
    Compress {
        target_mb: Option<f64>,
        quality: String,
    },
    Animate {
        format: String,
        start: f64,
        end: f64,
        width: u32,
        fps: u32,
    },
    Frame {
        at: f64,
        width: u32,
    },
    ContactSheet {
        columns: u32,
        rows: u32,
        width: u32,
    },
    Rotate {
        degrees: u16,
    },
    Crop {
        x: u32,
        y: u32,
        width: u32,
        height: u32,
    },
    Mute,
    AudioProcess {
        operation: String,
        profile: String,
    },
    ImageConvert {
        format: String,
        width: u32,
        quality: u32,
        strip_metadata: bool,
    },
    Transcribe {
        model: String,
        language: String,
        threads: u8,
    },
}

// Local media must not turn into an HLS, DASH, concat or network input after probing.
const LOCAL_FORMATS: &str =
    "mov,matroska,webm,mp3,ogg,wav,flac,aac,avi,asf,flv,mpeg,mpegts,nut,ac3,eac3,aiff,ape,gif,image2,png_pipe,jpeg_pipe,webp_pipe,webp_anim,bmp_pipe,tiff_pipe";

fn number(value: &Value) -> Option<f64> {
    value
        .as_f64()
        .or_else(|| value.as_str().and_then(|s| s.parse().ok()))
        .filter(|n: &f64| n.is_finite())
}
fn track<'a>(info: &'a Value, kind: &str) -> Option<&'a Value> {
    info["streams"].as_array()?.iter().find(|s| {
        s["codec_type"] == kind && (kind != "video" || s["disposition"]["attached_pic"] != 1)
    })
}
fn codec<'a>(stream: Option<&'a Value>) -> Option<&'a str> {
    stream
        .and_then(|s| s["codec_name"].as_str())
        .filter(|s| !s.is_empty())
}
fn duration(info: &Value) -> Result<f64, String> {
    number(&info["format"]["duration"])
        .filter(|n| *n > 0.0)
        .ok_or_else(|| {
            "The file has no valid duration. Choose a finished audio or video file.".into()
        })
}
fn copied_video_fits(container: &str, codec: &str) -> bool {
    match container {
        "mp4" => matches!(codec, "h264" | "hevc" | "mpeg4" | "av1"),
        "webm" => matches!(codec, "vp8" | "vp9" | "av1"),
        "mkv" => true,
        _ => false,
    }
}
fn copied_audio_fits(container: &str, codec: &str) -> bool {
    match container {
        "mp4" => matches!(codec, "aac" | "mp3"),
        "webm" => matches!(codec, "opus" | "vorbis"),
        "mkv" => true,
        _ => false,
    }
}
fn original_audio(codec: &str) -> Result<(&'static str, &'static str), String> {
    match codec {
        "mp3" => Ok(("mp3", "mp3")),
        "aac" | "alac" => Ok(("m4a", "mp4")),
        "opus" => Ok(("opus", "ogg")),
        "vorbis" => Ok(("ogg", "ogg")),
        "flac" => Ok(("flac", "flac")),
        "pcm_s16le" | "pcm_s24le" | "pcm_s32le" | "pcm_f32le" | "pcm_f64le" => Ok(("wav", "wav")),
        _ => Err(
            "Original audio cannot be saved in a supported container. Choose MP3 or M4A instead."
                .into(),
        ),
    }
}

pub fn validate_options(options: &ToolOptions, info: &Value) -> Result<(), String> {
    let length = if matches!(
        options,
        ToolOptions::ImageConvert { .. } | ToolOptions::Rotate { .. } | ToolOptions::Crop { .. }
    ) {
        duration(info).unwrap_or(0.0)
    } else {
        duration(info)?
    };
    let video = codec(track(info, "video"));
    let audio = codec(track(info, "audio"));
    if video.is_none() && audio.is_none() {
        return Err("Choose a file with a supported video or audio track.".into());
    }
    match options {
        ToolOptions::Transcribe { .. } => {
            return Err("Transcription uses the optional whisper.cpp component.".into())
        }
        ToolOptions::Convert {
            container,
            video_codec,
            audio_codec,
        } => {
            let video = video.ok_or(
                "Convert video requires a video track. Use Extract audio for an audio file.",
            )?;
            if !matches!(container.as_str(), "mp4" | "mkv" | "webm") {
                return Err("Choose MP4, MKV or WebM as the output container.".into());
            }
            if !matches!(video_codec.as_str(), "copy" | "h264" | "vp9")
                || !matches!(audio_codec.as_str(), "copy" | "aac" | "opus" | "mp3")
            {
                return Err("Choose one of the supported video and audio codecs.".into());
            }
            let effective_video = if video_codec == "copy" {
                video
            } else {
                video_codec
            };
            if !copied_video_fits(container, effective_video) {
                return Err("This video codec does not fit the selected container. Choose MKV or another codec.".into());
            }
            if let Some(audio) = audio {
                let effective_audio = if audio_codec == "copy" {
                    audio
                } else {
                    audio_codec
                };
                if !copied_audio_fits(container, effective_audio) {
                    return Err("This audio codec does not fit the selected container. Choose MKV or another codec.".into());
                }
            }
        }
        ToolOptions::ExtractAudio { format } => {
            let audio = audio.ok_or("The selected file has no audio track.")?;
            match format.as_str() {
                "original" => {
                    original_audio(audio)?;
                }
                "mp3" | "m4a" => {}
                _ => return Err("Choose original audio, MP3 or M4A.".into()),
            }
        }
        ToolOptions::Trim { start, end, .. } => {
            if !start.is_finite()
                || !end.is_finite()
                || *start < 0.0
                || *end <= *start
                || *end > length + 0.05
            {
                return Err(
                    "Choose a start and end inside the file, with the end after the start.".into(),
                );
            }
            if video.is_none() {
                original_audio(audio.unwrap_or_default())?;
            }
        }
        ToolOptions::Compress { target_mb, quality } => {
            if video.is_none() {
                return Err("Video compression requires a video track.".into());
            }
            if !matches!(quality.as_str(), "balanced" | "small" | "high") {
                return Err("Choose balanced, small or high quality.".into());
            }
            if let Some(target) = target_mb {
                if !target.is_finite() || *target <= 0.0 || *target > 1_000_000.0 {
                    return Err("Choose a positive target size up to 1,000,000 MiB.".into());
                }
                compression_bitrate(info, *target, audio.is_some())?;
            }
        }
        ToolOptions::Animate {
            format,
            start,
            end,
            width,
            fps,
        } => {
            if video.is_none()
                || !matches!(format.as_str(), "gif" | "webp")
                || !start.is_finite()
                || !end.is_finite()
                || *start < 0.0
                || *end <= *start
                || *end > length + 0.05
                || end - start > 300.0
                || !(16..=1920).contains(width)
                || !(1..=60).contains(fps)
            {
                return Err("Choose a video range up to 300 seconds, a width of 16–1920 pixels and 1–60 FPS.".into());
            }
        }
        ToolOptions::Frame { at, width } => {
            if video.is_none()
                || !at.is_finite()
                || *at < 0.0
                || *at >= length
                || !(16..=8192).contains(width)
            {
                return Err("Choose a time inside the video and a width of 16–8192 pixels.".into());
            }
        }
        ToolOptions::ContactSheet {
            columns,
            rows,
            width,
        } => {
            if video.is_none()
                || !(1..=10).contains(columns)
                || !(1..=10).contains(rows)
                || !(64..=640).contains(width)
                || columns * width > 8192
            {
                return Err("Choose a grid up to 10 × 10 with thumbnails of 64–640 pixels.".into());
            }
        }
        ToolOptions::Rotate { degrees } => {
            if video.is_none() || !matches!(degrees, 90 | 180 | 270) {
                return Err(
                    "Choose a video or image and a rotation of 90, 180 or 270 degrees.".into(),
                );
            }
        }
        ToolOptions::Crop {
            x,
            y,
            width,
            height,
        } => {
            let stream = track(info, "video").ok_or("Cropping requires a video or image.")?;
            if *width < 2
                || *height < 2
                || width % 2 != 0
                || height % 2 != 0
                || u64::from(*x) + u64::from(*width) > stream["width"].as_u64().unwrap_or(0)
                || u64::from(*y) + u64::from(*height) > stream["height"].as_u64().unwrap_or(0)
            {
                return Err("Choose an even crop size inside the original frame.".into());
            }
        }
        ToolOptions::Mute => {
            if video.is_none() {
                return Err("Removing audio requires a video track.".into());
            }
        }
        ToolOptions::AudioProcess { operation, profile } => {
            if audio.is_none()
                || !matches!(operation.as_str(), "normalize" | "silence" | "denoise")
                || !matches!(profile.as_str(), "podcast" | "broadcast" | "music")
            {
                return Err("Choose an audio track, a supported processing operation and a loudness profile.".into());
            }
        }
        ToolOptions::ImageConvert {
            format,
            width,
            quality,
            ..
        } => {
            let stream = track(info, "video").ok_or("Image conversion requires an image.")?;
            if !matches!(
                video,
                Some("png" | "mjpeg" | "webp" | "webp_anim" | "bmp" | "tiff" | "gif" | "apng")
            ) || audio.is_some()
            {
                return Err("Choose a PNG, JPEG, WebP, BMP, TIFF or GIF image.".into());
            }
            // Animated sources must never silently become a still image.
            if matches!(video, Some("gif" | "apng" | "webp_anim"))
                && stream["nb_frames"].as_str() != Some("1")
            {
                return Err("This image may be animated. Static conversion would lose animation; choose a still image.".into());
            }
            if !matches!(format.as_str(), "jpg" | "png" | "webp")
                || (*width != 0 && !(16..=8192).contains(width))
                || !(1..=100).contains(quality)
            {
                return Err("Choose JPEG, PNG or WebP, a width of 16–8192 pixels or 0 for original, and quality 1–100.".into());
            }
            if format == "jpg"
                && stream["pix_fmt"]
                    .as_str()
                    .is_none_or(|pix| pix.contains('a') && !pix.starts_with("gray"))
            {
                return Err(
                    "JPEG removes transparency. Convert this image to PNG or WebP instead.".into(),
                );
            }
        }
    }
    Ok(())
}

fn compression_bitrate(info: &Value, target_mb: f64, has_audio: bool) -> Result<u64, String> {
    let rate = target_mb * 1024.0 * 1024.0 * 8.0 * 0.95 / duration(info)?
        - if has_audio { 128_000.0 } else { 0.0 };
    if !(100_000.0..=200_000_000.0).contains(&rate) {
        return Err("The target size is outside the supported bitrate range for this duration. Choose another target size.".into());
    }
    Ok(rate.round() as u64)
}

struct Plan {
    args: Vec<String>,
    extension: &'static str,
    container: &'static str,
    suffix: &'static str,
    video: Option<String>,
    audio: Option<String>,
    expected_duration: Option<f64>,
}
fn add(args: &mut Vec<String>, values: &[&str]) {
    args.extend(values.iter().map(|s| (*s).to_owned()));
}
fn map_track(args: &mut Vec<String>, stream: &Value) -> Result<(), String> {
    let index = stream["index"]
        .as_u64()
        .ok_or("FFprobe returned an invalid stream index.")?;
    args.extend(["-map".into(), format!("0:{index}")]);
    Ok(())
}
fn encode_video(args: &mut Vec<String>, codec: &str) {
    add(
        args,
        &[
            "-c:v",
            match codec {
                "h264" => "libopenh264",
                "vp9" => "libvpx-vp9",
                _ => "copy",
            },
        ],
    );
    if codec != "copy" {
        add(args, &["-pix_fmt", "yuv420p", "-b:v", "8M"]);
    }
}
fn encode_audio(args: &mut Vec<String>, codec: &str) {
    add(
        args,
        &[
            "-c:a",
            match codec {
                "mp3" => "libmp3lame",
                "opus" => "libopus",
                "aac" => "aac",
                _ => "copy",
            },
        ],
    );
    if codec != "copy" {
        add(args, &["-b:a", "192k"]);
    }
}

fn initial_plan(info: &Value) -> Result<Plan, String> {
    Ok(Plan {
        args: Vec::new(),
        extension: "mp4",
        container: "mp4",
        suffix: "converted",
        video: codec(track(info, "video")).map(str::to_owned),
        audio: codec(track(info, "audio")).map(str::to_owned),
        expected_duration: duration(info).ok(),
    })
}

fn configure_audio(p: &mut Plan, format: &str, stream: &Value) -> Result<(), String> {
    p.suffix = "audio";
    p.video = None;
    map_track(&mut p.args, stream)?;
    let source = stream["codec_name"]
        .as_str()
        .ok_or("FFprobe did not identify the audio codec.")?;
    let encoder = match format {
        "mp3" => {
            p.extension = "mp3";
            p.container = "mp3";
            p.audio = Some("mp3".into());
            if source == "mp3" {
                "copy"
            } else {
                "mp3"
            }
        }
        "m4a" => {
            p.extension = "m4a";
            p.container = "mp4";
            p.audio = Some("aac".into());
            if source == "aac" {
                "copy"
            } else {
                "aac"
            }
        }
        "opus" => {
            p.extension = "opus";
            p.container = "ogg";
            p.audio = Some("opus".into());
            if source == "opus" {
                "copy"
            } else {
                "opus"
            }
        }
        "original" => {
            let (extension, container) = original_audio(source)?;
            p.extension = extension;
            p.container = container;
            "copy"
        }
        _ => return Err("Unsupported audio output profile.".into()),
    };
    add(&mut p.args, &["-vn"]);
    encode_audio(&mut p.args, encoder);
    Ok(())
}

fn finish_plan(p: &mut Plan) {
    add(&mut p.args, &["-sn", "-dn", "-map_metadata", "-1"]);
    if p.container == "mp4" {
        add(&mut p.args, &["-movflags", "+faststart"]);
    }
}

fn still_output(p: &mut Plan, format: &str) {
    (p.extension, p.video) = match format {
        "jpg" => ("jpg", Some("mjpeg".into())),
        "webp" => ("webp", Some("webp".into())),
        _ => ("png", Some("png".into())),
    };
    p.container = "image2";
    p.audio = None;
    p.expected_duration = None;
    add(&mut p.args, &["-an", "-frames:v", "1", "-update", "1"]);
    add(
        &mut p.args,
        &[
            "-c:v",
            if format == "webp" {
                "libwebp"
            } else if format == "jpg" {
                "mjpeg"
            } else {
                "png"
            },
        ],
    );
}

fn video_filter(p: &mut Plan, info: &Value, filter: String) -> Result<(), String> {
    map_track(
        &mut p.args,
        track(info, "video").ok_or("A video or image track is required.")?,
    )?;
    add(&mut p.args, &["-vf"]);
    p.args.push(filter);
    if duration(info).is_err() {
        still_output(p, "png");
    } else {
        encode_video(&mut p.args, "h264");
        p.video = Some("h264".into());
        if let Some(audio) = track(info, "audio") {
            map_track(&mut p.args, audio)?;
            encode_audio(&mut p.args, "aac");
            p.audio = Some("aac".into());
        }
    }
    Ok(())
}

fn plan(options: &ToolOptions, info: &Value) -> Result<Plan, String> {
    validate_options(options, info)?;
    let video_track = track(info, "video");
    let audio_track = track(info, "audio");
    let video = codec(video_track);
    let audio = codec(audio_track);
    let mut p = initial_plan(info)?;
    match options {
        ToolOptions::Transcribe { .. } => {
            return Err("Transcription uses the optional whisper.cpp component.".into())
        }
        ToolOptions::Convert {
            container,
            video_codec,
            audio_codec,
        } => {
            match container.as_str() {
                "mkv" => {
                    p.extension = "mkv";
                    p.container = "matroska";
                }
                "webm" => {
                    p.extension = "webm";
                    p.container = "webm";
                }
                _ => {}
            }
            if let Some(stream) = video_track {
                map_track(&mut p.args, stream)?;
            }
            if let Some(stream) = audio_track {
                map_track(&mut p.args, stream)?;
            }
            encode_video(&mut p.args, video_codec);
            if audio.is_some() {
                encode_audio(&mut p.args, audio_codec);
            }
            if video_codec != "copy" {
                p.video = Some(video_codec.clone());
            }
            if audio.is_some() && audio_codec != "copy" {
                p.audio = Some(audio_codec.clone());
            }
        }
        ToolOptions::ExtractAudio { format } => {
            configure_audio(
                &mut p,
                format,
                audio_track.ok_or("The selected file has no audio track.")?,
            )?;
        }
        ToolOptions::Trim {
            start,
            end,
            precise,
        } => {
            p.suffix = "trimmed";
            if let Some(stream) = video_track {
                map_track(&mut p.args, stream)?;
            }
            if let Some(stream) = audio_track {
                map_track(&mut p.args, stream)?;
            }
            p.args.extend(["-t".into(), format!("{:.6}", end - start)]);
            if *precise {
                if video.is_some() {
                    encode_video(&mut p.args, "h264");
                    p.video = Some("h264".into());
                }
                if audio.is_some() {
                    encode_audio(&mut p.args, "aac");
                    p.audio = Some("aac".into());
                }
                if video.is_none() {
                    p.extension = "m4a";
                }
                p.expected_duration = Some(end - start);
            } else {
                add(
                    &mut p.args,
                    &["-c", "copy", "-avoid_negative_ts", "make_zero"],
                );
                if video.is_some() {
                    p.extension = "mkv";
                    p.container = "matroska";
                } else {
                    let (extension, container) = original_audio(audio.unwrap_or_default())?;
                    p.extension = extension;
                    p.container = container;
                }
                p.expected_duration = None;
            }
        }
        ToolOptions::Compress { target_mb, quality } => {
            p.suffix = "compressed";
            if let Some(stream) = video_track {
                map_track(&mut p.args, stream)?;
            }
            if let Some(stream) = audio_track {
                map_track(&mut p.args, stream)?;
            }
            let bitrate = if let Some(target) = target_mb {
                compression_bitrate(info, *target, audio.is_some())?
            } else {
                let factor = match quality.as_str() {
                    "high" => 0.75,
                    "small" => 0.35,
                    _ => 0.55,
                };
                let rate = number(&info["format"]["bit_rate"])
                    .or_else(|| {
                        number(&info["format"]["size"])
                            .map(|size| size * 8.0 / duration(info).unwrap_or(1.0))
                    })
                    .unwrap_or(8_000_000.0);
                (rate * factor).clamp(100_000.0, 200_000_000.0).round() as u64
            };
            add(
                &mut p.args,
                &["-c:v", "libopenh264", "-pix_fmt", "yuv420p", "-b:v"],
            );
            p.args.push(bitrate.to_string());
            p.video = Some("h264".into());
            if audio.is_some() {
                add(&mut p.args, &["-c:a", "aac", "-b:a", "128k"]);
                p.audio = Some("aac".into());
            }
        }
        ToolOptions::Animate {
            format,
            start,
            end,
            width,
            fps,
        } => {
            p.suffix = "animation";
            p.audio = None;
            p.expected_duration = Some(end - start);
            p.args.extend(["-t".into(), format!("{:.6}", end - start)]);
            let scale = format!("fps={fps},scale={width}:-1:flags=lanczos");
            if format == "gif" {
                p.extension = "gif";
                p.container = "gif";
                p.video = Some("gif".into());
                add(&mut p.args, &["-filter_complex"]);
                p.args.push(format!("[0:v:0]{scale},split[a][b];[a]palettegen=reserve_transparent=1[p];[b][p]paletteuse"));
                add(&mut p.args, &["-an", "-loop", "0"]);
            } else {
                p.extension = "webp";
                p.container = "webp";
                p.video = Some("webp".into());
                add(&mut p.args, &["-vf"]);
                p.args.push(scale);
                add(
                    &mut p.args,
                    &[
                        "-an",
                        "-c:v",
                        "libwebp_anim",
                        "-quality",
                        "80",
                        "-loop",
                        "0",
                    ],
                );
                // FFprobe cannot validate animated WebP duration across engine versions.
                p.expected_duration = None;
            }
        }
        ToolOptions::Frame { width, .. } => {
            p.suffix = "frame";
            add(&mut p.args, &["-vf"]);
            p.args.push(format!("scale={width}:-1:flags=lanczos"));
            still_output(&mut p, "png");
        }
        ToolOptions::ContactSheet {
            columns,
            rows,
            width,
        } => {
            p.suffix = "contact-sheet";
            let count = columns * rows;
            add(&mut p.args, &["-vf"]);
            p.args.push(format!("fps={count}/{:.6},scale={width}:-1:flags=lanczos,tile={columns}x{rows}:padding=4:margin=4", duration(info)?));
            still_output(&mut p, "png");
        }
        ToolOptions::Rotate { degrees } => {
            p.suffix = "rotated";
            video_filter(
                &mut p,
                info,
                match degrees {
                    90 => "transpose=clock",
                    180 => "hflip,vflip",
                    _ => "transpose=cclock",
                }
                .into(),
            )?;
        }
        ToolOptions::Crop {
            x,
            y,
            width,
            height,
        } => {
            p.suffix = "cropped";
            video_filter(&mut p, info, format!("crop={width}:{height}:{x}:{y}"))?;
        }
        ToolOptions::Mute => {
            p.suffix = "muted";
            p.extension = "mkv";
            p.container = "matroska";
            p.audio = None;
            map_track(
                &mut p.args,
                video_track.ok_or("A video track is required.")?,
            )?;
            add(&mut p.args, &["-an", "-c:v", "copy"]);
        }
        ToolOptions::AudioProcess { operation, profile } => {
            p.suffix = match operation.as_str() {
                "silence" => "silence-removed",
                "denoise" => "denoised",
                _ => "normalized",
            };
            p.extension = "m4a";
            p.container = "mp4";
            p.video = None;
            p.audio = Some("aac".into());
            map_track(
                &mut p.args,
                audio_track.ok_or("An audio track is required.")?,
            )?;
            let filter = match operation.as_str() {
                "silence" => {
                    p.expected_duration = None;
                    "silenceremove=start_periods=1:start_duration=0.1:start_threshold=-45dB:stop_periods=-1:stop_duration=0.5:stop_threshold=-45dB".into()
                }
                "denoise" => "afftdn=nr=12:nf=-50".into(),
                _ => format!(
                    "loudnorm=I={}:TP=-1.5:LRA=11",
                    match profile.as_str() {
                        "broadcast" => -23,
                        "music" => -14,
                        _ => -16,
                    }
                ),
            };
            add(&mut p.args, &["-vn", "-af"]);
            p.args.push(filter);
            add(
                &mut p.args,
                &["-ar", "48000", "-c:a", "aac", "-b:a", "192k"],
            );
        }
        ToolOptions::ImageConvert {
            format,
            width,
            quality,
            ..
        } => {
            p.suffix = "image";
            if *width > 0 {
                add(&mut p.args, &["-vf"]);
                p.args.push(format!("scale={width}:-1:flags=lanczos"));
            }
            still_output(&mut p, format);
            if format == "jpg" {
                add(&mut p.args, &["-q:v"]);
                p.args.push((2 + (100 - quality) * 29 / 99).to_string());
            } else if format == "webp" {
                add(&mut p.args, &["-quality"]);
                p.args.push(quality.to_string());
            } else {
                add(&mut p.args, &["-compression_level"]);
                p.args.push(((100 - quality) * 9 / 99).to_string());
            }
        }
    }
    finish_plan(&mut p);
    if matches!(
        options,
        ToolOptions::ImageConvert {
            strip_metadata: false,
            ..
        }
    ) || (p.container == "image2"
        && matches!(
            options,
            ToolOptions::Rotate { .. } | ToolOptions::Crop { .. }
        ))
    {
        if let Some(index) = p.args.iter().position(|arg| arg == "-map_metadata") {
            p.args[index + 1] = "0".into();
        }
    }
    Ok(p)
}

fn download_audio_plan(format: Format, bitrate: Option<u16>, info: &Value) -> Result<Plan, String> {
    duration(info)?;
    let requested = match format {
        Format::Mp3 => "mp3",
        Format::M4a => "m4a",
        Format::Opus => "opus",
        Format::AudioOriginal => "original",
        Format::Mp4 | Format::Source => return Err("Choose an audio output profile.".into()),
    };
    if bitrate
        .is_some_and(|bitrate| format != Format::Mp3 || !matches!(bitrate, 128 | 192 | 256 | 320))
    {
        return Err("Choose a supported MP3 bitrate.".into());
    }
    let mut p = initial_plan(info)?;
    configure_audio(
        &mut p,
        requested,
        track(info, "audio").ok_or("The selected file has no audio track.")?,
    )?;
    if format == Format::Mp3 {
        if let Some(index) = p.args.iter().position(|argument| argument == "-b:a") {
            p.args[index + 1] = format!("{}k", bitrate.unwrap_or(192));
        }
    }
    finish_plan(&mut p);
    Ok(p)
}

fn safe_stem(input: &Path) -> String {
    let raw = input.file_stem().unwrap_or_default().to_string_lossy();
    let value: String = raw
        .chars()
        .filter(|c| !c.is_control() && !"<>:\"/\\|?*".contains(*c))
        .take(100)
        .collect();
    let value = value.trim_matches([' ', '.']);
    if value.is_empty() {
        "media".into()
    } else {
        value.into()
    }
}
fn checked_paths(input: &Path, staging: &Path) -> Result<(PathBuf, PathBuf), String> {
    let text = input.to_string_lossy();
    let network_path = text.starts_with("\\\\") && !text.starts_with("\\\\?\\");
    let extended_network_path = text.to_ascii_lowercase().starts_with("\\\\?\\unc\\");
    if text.contains("://") || network_path || extended_network_path {
        return Err("Choose an authorized local media file.".into());
    }
    if !input.is_absolute()
        || !staging.is_absolute()
        || fs::symlink_metadata(input)
            .map_err(|_| "The input file was not found. Locate it in the library.")?
            .file_type()
            .is_symlink()
        || fs::symlink_metadata(staging)
            .map_err(|_| "The job staging folder is unavailable.")?
            .file_type()
            .is_symlink()
    {
        return Err(
            "The input and staging folder must be absolute local paths without symbolic links."
                .into(),
        );
    }
    let input =
        fs::canonicalize(input).map_err(|e| format!("Could not open the input file: {e}"))?;
    let staging =
        fs::canonicalize(staging).map_err(|e| format!("Could not open the staging folder: {e}"))?;
    if !input.is_file() || !staging.is_dir() {
        return Err("Choose an existing file and a valid job staging folder.".into());
    }
    Ok((input, staging))
}
async fn probe_local(
    root: &Path,
    file: &Path,
    cancel: watch::Receiver<bool>,
) -> Result<Value, String> {
    let mut args = Vec::new();
    add(
        &mut args,
        &[
            "-v",
            "error",
            "-protocol_whitelist",
            "file,pipe",
            "-format_whitelist",
            LOCAL_FORMATS,
            "-show_streams",
            "-show_format",
            "-of",
            "json",
        ],
    );
    if let Some(format) = image_demuxer(file) {
        args.extend(["-f".into(), format.into()]);
    }
    args.push(file.to_string_lossy().into_owned());
    let raw = engine::tool(root, "ffprobe.exe", args, cancel).await?;
    serde_json::from_str(&raw)
        .map_err(|_| "FFprobe returned invalid local media information.".into())
}
fn image_demuxer(file: &Path) -> Option<&'static str> {
    match file.extension()?.to_str()?.to_ascii_lowercase().as_str() {
        "png" => Some("png_pipe"),
        "jpg" | "jpeg" => Some("jpeg_pipe"),
        "webp" => {
            let mut header = [0u8; 21];
            let animated = fs::File::open(file).and_then(|mut input| input.read_exact(&mut header)).is_ok()
                && &header[..4] == b"RIFF" && &header[8..16] == b"WEBPVP8X" && header[20] & 2 != 0;
            Some(if animated { "webp_anim" } else { "webp_pipe" })
        },
        "bmp" => Some("bmp_pipe"),
        "tif" | "tiff" => Some("tiff_pipe"),
        _ => None,
    }
}
fn phase(emit: &impl Fn(Progress), run_id: u64, phase: &str) {
    emit(Progress {
        request_id: run_id,
        phase: phase.into(),
        percent: None,
        speed: None,
        downloaded: None,
        total: None,
    });
}
fn verify(info: &Value, p: &Plan) -> Result<(), String> {
    if number(&info["format"]["size"]).is_none_or(|n| n <= 0.0) {
        return Err("FFprobe found an empty output. The file was not published.".into());
    }
    if (codec(track(info, "video")) != p.video.as_deref() && !(p.video.as_deref() == Some("webp") && codec(track(info, "video")) == Some("webp_anim")))
        || codec(track(info, "audio")) != p.audio.as_deref()
    {
        return Err(
            "The output codecs do not match the selected operation. The file was not published."
                .into(),
        );
    }
    if !info["format"]["format_name"]
        .as_str()
        .unwrap_or_default()
        .split(',')
        .any(|c| {
            c == p.container || (p.container == "webp" && matches!(c, "webp_pipe" | "webp_anim"))
                || (p.container == "image2"
                    && matches!(
                        (p.extension, c),
                        ("png", "png_pipe") | ("jpg", "jpeg_pipe") | ("webp", "webp_pipe")
                    ))
        })
    {
        return Err(
            "The output container does not match its extension. The file was not published.".into(),
        );
    }
    if let Some(expected) = p.expected_duration {
        let actual_duration = duration(info)?;
        let tolerance = (expected * 0.02).max(0.25);
        if (actual_duration - expected).abs() > tolerance {
            return Err("The output duration does not match the selected operation. The file was not published.".into());
        }
    }
    Ok(())
}

pub async fn execute(
    root: &Path,
    input: &Path,
    staging: &Path,
    options: &ToolOptions,
    cancel: watch::Receiver<bool>,
    run_id: u64,
    emit: impl Fn(Progress) + Send + Sync + Clone + 'static,
) -> Result<PathBuf, String> {
    if *cancel.borrow() {
        return Err(engine::CANCELLED.into());
    }
    let (input, staging) = checked_paths(input, staging)?;
    if matches!(options, ToolOptions::Animate { format, .. } | ToolOptions::ImageConvert { format, .. } if format == "webp")
    {
        let encoders = engine::run_process(
            root.join("ffmpeg.exe"),
            vec!["-hide_banner".into(), "-encoders".into()],
            cancel.clone(),
            run_id,
            true,
            |_| {},
        )
        .await?;
        let required = if matches!(options, ToolOptions::Animate { .. }) {
            "libwebp_anim"
        } else {
            "libwebp"
        };
        if !encoders.split_whitespace().any(|word| word == required) {
            return Err("The installed FFmpeg component has no WebP encoder. Use GIF for animation or PNG/JPEG for images; WebP requires an FFmpeg build with libwebp.".into());
        }
    }
    let info = probe_local(root, &input, cancel.clone()).await?;
    let p = plan(options, &info)?;
    let seek = match options {
        ToolOptions::Trim { start, precise, .. } => Some((*start, *precise)),
        ToolOptions::Animate { start, .. } => Some((*start, true)),
        ToolOptions::Frame { at, .. } => Some((*at, true)),
        _ => None,
    };
    execute_plan(root, input, staging, p, seek, cancel, run_id, emit).await
}

pub async fn execute_download_audio(
    root: &Path,
    input: &Path,
    staging: &Path,
    format: Format,
    bitrate: Option<u16>,
    cancel: watch::Receiver<bool>,
    run_id: u64,
    emit: impl Fn(Progress) + Send + Sync + Clone + 'static,
) -> Result<PathBuf, String> {
    if *cancel.borrow() {
        return Err(engine::CANCELLED.into());
    }
    let (input, staging) = checked_paths(input, staging)?;
    let info = probe_local(root, &input, cancel.clone()).await?;
    let p = download_audio_plan(format, bitrate, &info)?;
    let output = planned_output(&input, &staging, &p);
    if output == input {
        return Err("The audio output cannot replace its original input.".into());
    }
    if fs::symlink_metadata(&output).is_ok() {
        let existing = crate::library::authorized_path(&output)?;
        if existing.parent() != Some(staging.as_path()) {
            return Err("The audio output escaped its job folder.".into());
        }
        phase(&emit, run_id, "verifying");
        if probe_local(root, &existing, cancel.clone())
            .await
            .is_ok_and(|info| verify(&info, &p).is_ok())
        {
            if *cancel.borrow() {
                return Err(engine::CANCELLED.into());
            }
            return Ok(existing);
        }
        if *cancel.borrow() {
            return Err(engine::CANCELLED.into());
        }
        let archive = output.with_file_name(format!(
            "{}.interrupted-{run_id}",
            output.file_name().unwrap_or_default().to_string_lossy()
        ));
        if fs::symlink_metadata(&archive).is_ok() {
            return Err(
                "An interrupted audio archive already exists. No file was replaced.".into(),
            );
        }
        fs::rename(&output, &archive).map_err(|_| {
            "Could not preserve the interrupted audio result. No original file was replaced."
        })?;
    }
    execute_plan(root, input, staging, p, None, cancel, run_id, emit).await
}

fn planned_output(input: &Path, staging: &Path, p: &Plan) -> PathBuf {
    staging.join(format!("{}.{}.{}", safe_stem(input), p.suffix, p.extension))
}

async fn execute_plan(
    root: &Path,
    input: PathBuf,
    staging: PathBuf,
    p: Plan,
    seek: Option<(f64, bool)>,
    cancel: watch::Receiver<bool>,
    run_id: u64,
    emit: impl Fn(Progress) + Send + Sync + Clone + 'static,
) -> Result<PathBuf, String> {
    let output = planned_output(&input, &staging, &p);
    if output == input || fs::symlink_metadata(&output).is_ok() {
        return Err(
            "The output already exists. Start a new job to preserve the original file.".into(),
        );
    }
    let mut args = Vec::new();
    add(
        &mut args,
        &[
            "-hide_banner",
            "-loglevel",
            "error",
            "-nostdin",
            "-n",
            "-protocol_whitelist",
            "file,pipe",
            "-format_whitelist",
            LOCAL_FORMATS,
        ],
    );
    if let Some((start, false)) = seek {
        args.extend(["-ss".into(), format!("{start:.6}")]);
    }
    if let Some(format) = image_demuxer(&input) {
        args.extend(["-f".into(), format.into()]);
    }
    args.extend(["-i".into(), input.to_string_lossy().into_owned()]);
    if let Some((start, true)) = seek {
        args.extend(["-ss".into(), format!("{start:.6}")]);
    }
    args.extend(p.args.iter().cloned());
    args.push(output.to_string_lossy().into_owned());
    phase(&emit, run_id, "processing");
    engine::run_process(
        root.join("ffmpeg.exe"),
        args,
        cancel.clone(),
        run_id,
        false,
        emit.clone(),
    )
    .await?;
    if *cancel.borrow() {
        return Err(engine::CANCELLED.into());
    }
    phase(&emit, run_id, "verifying");
    let output =
        fs::canonicalize(output).map_err(|_| "FFmpeg did not create the expected output.")?;
    if output.parent() != Some(staging.as_path())
        || !output.is_file()
        || fs::metadata(&output).map_err(|e| e.to_string())?.len() == 0
    {
        return Err("The output is empty or outside the job staging folder.".into());
    }
    verify(&probe_local(root, &output, cancel.clone()).await?, &p)?;
    if *cancel.borrow() {
        return Err(engine::CANCELLED.into());
    }
    Ok(output)
}
