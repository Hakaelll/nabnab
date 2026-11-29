use crate::{
    captions::{self, Segment},
    library::LibraryItem,
};
use serde::{Deserialize, Serialize};
use std::{
    fs::{self, OpenOptions},
    io::Write,
    path::{Path, PathBuf},
};

const MAX_SEGMENTS: usize = 100_000;
const MAX_TEXT: usize = 2 * 1024 * 1024;

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase",
    deny_unknown_fields
)]
pub enum CaptionEditOptions {
    Segment {
        index: usize,
        start: f64,
        end: f64,
        text: String,
    },
    Replace {
        find: String,
        replace: String,
    },
    Shift {
        seconds: f64,
    },
    Sync {
        source_start: f64,
        target_start: f64,
        source_end: f64,
        target_end: f64,
    },
}

fn valid_text(text: &str) -> bool {
    !text.trim().is_empty()
        && !text
            .chars()
            .any(|character| character.is_control() && character != '\n' && character != '\t')
        && !text.lines().any(|line| line.trim().is_empty())
}
fn validate_segments(segments: &[Segment]) -> Result<(), String> {
    if segments.is_empty() || segments.len() > MAX_SEGMENTS {
        return Err("Edit 1–100,000 subtitle segments.".into());
    }
    let mut size = 0usize;
    for segment in segments {
        if !segment.start.is_finite()
            || !segment.end.is_finite()
            || segment.start < 0.0
            || segment.end <= segment.start
            || segment.end > 365.0 * 24.0 * 60.0 * 60.0
        {
            return Err("Subtitle times must be finite, non-negative, within one year, and end after their start.".into());
        }
        if !valid_text(&segment.text) {
            return Err(
                "Use non-empty plain subtitle text without blank lines or control characters."
                    .into(),
            );
        }
        size = size
            .checked_add(segment.text.len())
            .ok_or("The subtitle text is too large.")?;
        if size > MAX_TEXT {
            return Err("Edit at most 2 MiB of subtitle text per track.".into());
        }
    }
    Ok(())
}

pub fn transform_segments(
    segments: &[Segment],
    options: &CaptionEditOptions,
) -> Result<Vec<Segment>, String> {
    validate_segments(segments)?;
    let mut result = segments.to_vec();
    match options {
        CaptionEditOptions::Segment {
            index,
            start,
            end,
            text,
        } => {
            let cue = result
                .get_mut(*index)
                .ok_or("Choose an existing subtitle segment.")?;
            if text.len() > MAX_TEXT {
                return Err("Edit at most 2 MiB of subtitle text.".into());
            }
            *cue = Segment {
                start: *start,
                end: *end,
                text: text.replace("\r\n", "\n").replace('\r', "\n"),
            };
        }
        CaptionEditOptions::Replace { find, replace } => {
            if find.is_empty() || find.len() > 4096 || replace.len() > 4096 {
                return Err("Enter a literal search value of 1–4096 bytes and a replacement up to 4096 bytes.".into());
            }
            let mut total = 0usize;
            for cue in &mut result {
                let matches = cue.text.matches(find).count();
                let size = cue
                    .text
                    .len()
                    .checked_sub(
                        matches
                            .checked_mul(find.len())
                            .ok_or("The replacement is too large.")?,
                    )
                    .and_then(|size| size.checked_add(matches.checked_mul(replace.len())?))
                    .ok_or("The replacement is too large.")?;
                total = total
                    .checked_add(size)
                    .ok_or("The replacement is too large.")?;
                if total > MAX_TEXT {
                    return Err("This replacement would exceed the 2 MiB track limit.".into());
                }
                cue.text = cue.text.replace(find, replace);
            }
        }
        CaptionEditOptions::Shift { seconds } => {
            if !seconds.is_finite() {
                return Err("Choose a finite time offset in seconds.".into());
            }
            for cue in &mut result {
                cue.start += seconds;
                cue.end += seconds;
            }
        }
        CaptionEditOptions::Sync {
            source_start,
            target_start,
            source_end,
            target_end,
        } => {
            if ![source_start, target_start, source_end, target_end]
                .iter()
                .all(|value| value.is_finite() && **value >= 0.0)
                || source_end <= source_start
                || target_end <= target_start
            {
                return Err("Choose two increasing source points and two increasing target points, in seconds.".into());
            }
            let scale = (target_end - target_start) / (source_end - source_start);
            for cue in &mut result {
                cue.start = target_start + (cue.start - source_start) * scale;
                cue.end = target_start + (cue.end - source_start) * scale;
            }
        }
    }
    validate_segments(&result)?;
    Ok(result)
}

pub fn execute(
    input: &LibraryItem,
    track_id: &str,
    options: &CaptionEditOptions,
    staging: &Path,
) -> Result<PathBuf, String> {
    let track = input
        .details
        .tracks
        .iter()
        .find(|track| track.id == track_id)
        .ok_or("Choose an imported or generated subtitle track.")?;
    let segments = transform_segments(&track.segments, options)?;
    let staging = crate::library::authorized_path(staging)?;
    if !staging.is_dir() {
        return Err("The subtitle job staging folder is unavailable.".into());
    }
    let stem = crate::options::safe_segment(
        Path::new(&input.name)
            .file_stem()
            .unwrap_or_default()
            .to_string_lossy()
            .as_ref(),
    );
    let nonce = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_err(|e| e.to_string())?
        .as_nanos();
    let output = staging.join(format!("{stem}.edited-{nonce}.srt"));
    let escaped: Vec<_> = segments
        .iter()
        .map(|segment| Segment {
            start: segment.start,
            end: segment.end,
            text: segment
                .text
                .replace('&', "&amp;")
                .replace('<', "&lt;")
                .replace('>', "&gt;"),
        })
        .collect();
    let text = captions::to_srt(&escaped);
    let parsed = captions::parse(&text)?;
    if parsed.len() != segments.len()
        || parsed.iter().zip(&segments).any(|(actual, expected)| {
            (actual.start - expected.start).abs() > 0.00051
                || (actual.end - expected.end).abs() > 0.00051
                || actual.text
                    != expected
                        .text
                        .split_whitespace()
                        .collect::<Vec<_>>()
                        .join(" ")
        })
    {
        return Err(
            "The edited track could not be represented safely as SRT. No output was published."
                .into(),
        );
    }
    let mut file=OpenOptions::new().create_new(true).write(true).open(&output).map_err(|_|"The edited subtitle output already exists or cannot be created. No original was replaced.")?;
    file.write_all(text.as_bytes())
        .and_then(|_| file.sync_all())
        .map_err(|e| e.to_string())?;
    drop(file);
    let output = crate::checked_output(&staging, &output.to_string_lossy())?;
    if fs::metadata(&output).map_err(|e| e.to_string())?.len() == 0 {
        return Err("The edited subtitle output is empty.".into());
    }
    Ok(output)
}
