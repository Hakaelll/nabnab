use crate::{
    engine,
    library::{self, LibraryItem},
    model::Progress,
    AppState,
};
use std::{
    collections::BTreeMap,
    fs::{self, OpenOptions},
    io::Write,
    path::{Path, PathBuf},
    sync::Arc,
};
use tauri::State;
use tokio::sync::watch;

const MAX_PIXELS: usize = 128 * 128;
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct Color {
    rgb: [u8; 3],
    weight: u64,
}
#[derive(Clone, Copy, Default)]
struct Accumulator {
    weight: u64,
    sums: [u64; 3],
}
impl Accumulator {
    fn add(&mut self, rgb: [u8; 3], weight: u64) {
        self.weight += weight;
        for (channel, sum) in self.sums.iter_mut().enumerate() {
            *sum += rgb[channel] as u64 * weight;
        }
    }
    fn color(self) -> Color {
        Color {
            rgb: self
                .sums
                .map(|sum| ((sum + self.weight / 2) / self.weight) as u8),
            weight: self.weight,
        }
    }
}
fn distance(a: [u8; 3], b: [u8; 3]) -> u64 {
    a.into_iter()
        .zip(b)
        .map(|(a, b)| {
            let delta = a as i32 - b as i32;
            (delta * delta) as u64
        })
        .sum()
}
fn add_rgba(histogram: &mut BTreeMap<u16, Accumulator>, pixels: &[u8]) -> Result<(), String> {
    if pixels.is_empty() || pixels.len() % 4 != 0 || pixels.len() > MAX_PIXELS * 4 {
        return Err("The image sampler returned invalid or oversized RGBA data.".into());
    }
    for pixel in pixels.chunks_exact(4) {
        let alpha = pixel[3] as u64;
        if alpha == 0 {
            continue;
        }
        let rgb = [pixel[0], pixel[1], pixel[2]];
        let key = ((rgb[0] as u16 >> 3) << 10) | ((rgb[1] as u16 >> 3) << 5) | (rgb[2] as u16 >> 3);
        histogram.entry(key).or_default().add(rgb, alpha);
    }
    Ok(())
}
fn representative_colors(
    histogram: &BTreeMap<u16, Accumulator>,
    count: u8,
) -> Result<Vec<[u8; 3]>, String> {
    if !(2..=16).contains(&count) {
        return Err("Choose a maximum of 2–16 palette colors.".into());
    }
    let mut bins: Vec<_> = histogram
        .values()
        .copied()
        .filter(|bin| bin.weight > 0)
        .map(Accumulator::color)
        .collect();
    if bins.is_empty() {
        return Err("The selected images contain no visible sampled pixels.".into());
    }
    bins.sort_by(|a, b| b.weight.cmp(&a.weight).then(a.rgb.cmp(&b.rgb)));
    let mut centers = vec![bins[0].rgb];
    while centers.len() < (count as usize).min(bins.len()) {
        let next = bins
            .iter()
            .max_by_key(|bin| {
                centers
                    .iter()
                    .map(|center| distance(*center, bin.rgb))
                    .min()
                    .unwrap_or(0)
                    * bin.weight
            })
            .unwrap();
        if centers.contains(&next.rgb) {
            break;
        }
        centers.push(next.rgb);
    }
    let mut clusters = vec![Accumulator::default(); centers.len()];
    for _ in 0..12 {
        clusters.fill(Accumulator::default());
        for bin in &bins {
            let index = centers
                .iter()
                .enumerate()
                .min_by_key(|(_, center)| distance(**center, bin.rgb))
                .unwrap()
                .0;
            clusters[index].add(bin.rgb, bin.weight);
        }
        let updated: Vec<_> = clusters
            .iter()
            .enumerate()
            .map(|(index, cluster)| {
                if cluster.weight > 0 {
                    cluster.color().rgb
                } else {
                    centers[index]
                }
            })
            .collect();
        if updated == centers {
            break;
        }
        centers = updated;
    }
    let mut result: Vec<_> = clusters
        .into_iter()
        .filter(|cluster| cluster.weight > 0)
        .map(Accumulator::color)
        .collect();
    result.sort_by(|a, b| b.weight.cmp(&a.weight).then(a.rgb.cmp(&b.rgb)));
    let mut colors = Vec::new();
    for color in result {
        if !colors.contains(&color.rgb) {
            colors.push(color.rgb);
        }
    }
    Ok(colors)
}
fn hex(rgb: [u8; 3]) -> String {
    format!("#{:02x}{:02x}{:02x}", rgb[0], rgb[1], rgb[2])
}
fn encode(colors: &[[u8; 3]], format: &str) -> Result<String, String> {
    match format {
        "hex" => Ok(colors
            .iter()
            .copied()
            .map(hex)
            .collect::<Vec<_>>()
            .join("\n")
            + "\n"),
        "css" => {
            let mut text = String::from(":root {\n");
            for (index, color) in colors.iter().enumerate() {
                text.push_str(&format!("  --palette-{}: {};\n", index + 1, hex(*color)));
            }
            text.push_str("}\n");
            Ok(text)
        }
        _ => Err("Choose HEX text or CSS variables.".into()),
    }
}
fn image_format(path: &Path) -> Result<&'static str, String> {
    match path
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or_default()
        .to_ascii_lowercase()
        .as_str()
    {
        "png" => Ok("png_pipe"),
        "jpg" | "jpeg" => Ok("jpeg_pipe"),
        "gif" => Ok("gif"),
        "webp" => Ok("webp_pipe"),
        "bmp" => Ok("bmp_pipe"),
        "tif" | "tiff" => Ok("tiff_pipe"),
        "avif" | "heif" | "heic" => Ok("mov"),
        _ => Err("Choose JPEG, PNG, WebP, GIF, BMP, TIFF or a supported AVIF/HEIF image.".into()),
    }
}

pub async fn execute(
    engines: &Path,
    inputs: &[LibraryItem],
    staging: &Path,
    colors: u8,
    format: &str,
    cancel: watch::Receiver<bool>,
    run_id: u64,
    emit: impl Fn(Progress) + Send + Sync + Clone + 'static,
) -> Result<PathBuf, String> {
    if inputs.is_empty()
        || inputs.len() > 200
        || !(2..=16).contains(&colors)
        || !matches!(format, "hex" | "css")
    {
        return Err("Choose 1–200 images, 2–16 colors and HEX or CSS output.".into());
    }
    if inputs.iter().any(|input| input.kind != "image") {
        return Err("Palette extraction accepts library images only.".into());
    }
    let staging = library::authorized_path(staging)?;
    let mut histogram = BTreeMap::new();
    for (index, item) in inputs.iter().enumerate() {
        if *cancel.borrow() {
            return Err(engine::CANCELLED.into());
        }
        let input = library::authorized_path(&item.path)?;
        let input_format = image_format(&input)?;
        if fs::metadata(&input).map_err(|e| e.to_string())?.len() > 256 * 1024 * 1024 {
            return Err("Palette inputs are limited to 256 MiB per image.".into());
        }
        let sample = staging.join(format!("palette-sample-{run_id}-{index}.rgba"));
        let args = vec![
            "-nostdin".into(),
            "-v".into(),
            "error".into(),
            "-n".into(),
            "-protocol_whitelist".into(),
            "file,pipe".into(),
            "-format_whitelist".into(),
            input_format.into(),
            "-f".into(),
            input_format.into(),
            "-i".into(),
            input.to_string_lossy().into_owned(),
            "-frames:v".into(),
            "1".into(),
            "-vf".into(),
            "scale=128:128:force_original_aspect_ratio=decrease:flags=area,format=rgba".into(),
            "-pix_fmt".into(),
            "rgba".into(),
            "-f".into(),
            "rawvideo".into(),
            sample.to_string_lossy().into_owned(),
        ];
        engine::run_process(
            engines.join("ffmpeg.exe"),
            args,
            cancel.clone(),
            run_id,
            false,
            emit.clone(),
        )
        .await?;
        let sample = crate::checked_output(&staging, &sample.to_string_lossy())?;
        if fs::metadata(&sample).map_err(|e| e.to_string())?.len() as usize > MAX_PIXELS * 4 {
            return Err("The palette image sample exceeds its pixel limit.".into());
        }
        add_rgba(
            &mut histogram,
            &fs::read(&sample).map_err(|e| e.to_string())?,
        )?;
        let _ = fs::remove_file(sample);
        emit(Progress {
            request_id: run_id,
            phase: "processing".into(),
            percent: Some((index + 1) as f64 / inputs.len() as f64 * 90.0),
            speed: None,
            downloaded: None,
            total: None,
        });
    }
    let colors = representative_colors(&histogram, colors)?;
    let text = encode(&colors, format)?;
    let output = staging.join(format!(
        "palette-{run_id}.{}",
        if format == "css" { "css" } else { "txt" }
    ));
    let mut file = OpenOptions::new()
        .create_new(true)
        .write(true)
        .open(&output)
        .map_err(|_| {
            "The palette output already exists or cannot be created. No file was replaced."
        })?;
    file.write_all(text.as_bytes())
        .and_then(|_| file.sync_all())
        .map_err(|e| e.to_string())?;
    drop(file);
    if *cancel.borrow() {
        return Err(engine::CANCELLED.into());
    }
    crate::checked_output(&staging, &output.to_string_lossy())
}

fn parse_colors(text: &str) -> Vec<String> {
    let mut colors = Vec::new();
    for token in text.split(|character: char| !character.is_ascii_hexdigit() && character != '#') {
        if token.len() == 7
            && token.starts_with('#')
            && token[1..].bytes().all(|byte| byte.is_ascii_hexdigit())
        {
            let color = token.to_ascii_lowercase();
            if !colors.contains(&color) {
                colors.push(color);
                if colors.len() == 16 {
                    break;
                }
            }
        }
    }
    colors
}
#[tauri::command]
pub fn palette_preview(state: State<'_, Arc<AppState>>, id: String) -> Result<Vec<String>, String> {
    let path = {
        let guard = state.repository.lock().unwrap();
        let repo = guard.as_ref().ok_or("Open the app first.")?;
        repo.data
            .library
            .iter()
            .find(|item| item.id == id)
            .ok_or("Choose a saved palette file.")?
            .path
            .clone()
    };
    let path = library::authorized_path(&path)?;
    if !path
        .extension()
        .and_then(|extension| extension.to_str())
        .is_some_and(|extension| matches!(extension.to_ascii_lowercase().as_str(), "txt" | "css"))
        || fs::metadata(&path).map_err(|e| e.to_string())?.len() > 64 * 1024
    {
        return Err("Choose a palette TXT or CSS file up to 64 KiB.".into());
    }
    let colors = parse_colors(
        &fs::read_to_string(path).map_err(|_| "The palette is not readable UTF-8 text.")?,
    );
    if colors.is_empty() {
        return Err("This file contains no six-digit HEX colors.".into());
    }
    Ok(colors)
}
