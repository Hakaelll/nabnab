//! Legacy engine regressions with explicit HTTP fixtures. Native direct HTTP is tested separately.
use crate::{engine, model::Format};
use std::{
    fs,
    path::{Path, PathBuf},
    process::Command,
    sync::Arc,
    time::{SystemTime, UNIX_EPOCH},
};
use tokio::sync::watch;

fn fixture_download_args(
    root: &Path,
    format: Format,
    height: Option<u32>,
    staging: &Path,
    url: &str,
) -> Vec<String> {
    let mut args = engine::download_args(root, format, height, staging, url);
    if crate::providers::identify(url)
        .map_or(true, |p| p.id == crate::providers::ProviderId::Generic)
    {
        let index = args
            .iter()
            .position(|arg| arg == "--")
            .expect("URL argument boundary");
        args.splice(index..index, ["--use-extractors".into(), "default".into()]);
    }
    args
}
fn engines() -> PathBuf {
    std::env::var_os("YTNABBER_TEST_ENGINES")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("engines"))
}
fn probe(root: &Path, file: &Path) -> serde_json::Value {
    let output = Command::new(root.join("ffprobe.exe"))
        .args([
            "-v",
            "error",
            "-show_streams",
            "-show_format",
            "-of",
            "json",
        ])
        .arg(file)
        .output()
        .unwrap();
    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
    serde_json::from_slice(&output.stdout).unwrap()
}


#[tokio::test]
#[ignore = "Requires bundled Windows engines; no Internet needed"]
async fn real_engines_offline_codec_conversion() {
    let root = engines();
    let folder = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../.cache")
        .join(format!("codec test á-{}", std::process::id()));
    fs::create_dir_all(&folder).unwrap();
    let source = folder.join("Vídeo ｜ source.webm");
    let (_sender, cancel) = watch::channel(false);
    let mut args: Vec<String> = [
        "-v",
        "error",
        "-nostdin",
        "-n",
        "-f",
        "lavfi",
        "-i",
        "testsrc2=size=320x180:rate=24",
        "-f",
        "lavfi",
        "-i",
        "sine=frequency=440:sample_rate=48000",
        "-t",
        "2",
        "-c:v",
        "libvpx-vp9",
        "-c:a",
        "libopus",
    ]
    .into_iter()
    .map(str::to_owned)
    .collect();
    args.push(source.to_string_lossy().into_owned());
    engine::tool(&root, "ffmpeg.exe", args, cancel.clone())
        .await
        .unwrap();
    let url = url::Url::from_file_path(fs::canonicalize(&source).unwrap()).unwrap();
    for (format, extension) in [
        (Format::Mp4, "mp4"),
        (Format::Source, "source"),
        (Format::Mp3, "mp3"),
        (Format::M4a, "m4a"),
        (Format::Opus, "opus"),
    ] {
        let staging = folder.join(extension);
        fs::create_dir(&staging).unwrap();
        let mut args = fixture_download_args(&root, format, None, &staging, url.as_str());
        args.insert(0, "--enable-file-urls".into());
        let file = engine::run(&root, args, cancel.clone(), 90, false, |_| {})
            .await
            .unwrap();
        let original_file = PathBuf::from(&file);
        let file = crate::media::prepare(&root, &original_file, format, cancel.clone())
            .await
            .unwrap();
        let info = probe(&root, &file);
        crate::media::validate(&info, format).unwrap();
        if format == Format::Mp4 {
            let modified = file.metadata().unwrap().modified().unwrap();
            assert_eq!(
                crate::media::prepare(&root, &original_file, format, cancel.clone())
                    .await
                    .unwrap(),
                file
            );
            assert_eq!(
                file.metadata().unwrap().modified().unwrap(),
                modified,
                "A valid recovered conversion must be reused"
            );
        }
        if format == Format::Source {
            assert!(info["streams"]
                .as_array()
                .unwrap()
                .iter()
                .any(|s| s["codec_name"] == "vp9"));
        }
        let args = vec![
            "-v".into(),
            "error".into(),
            "-i".into(),
            file.to_string_lossy().into_owned(),
            "-f".into(),
            "null".into(),
            "-".into(),
        ];
        engine::tool(&root, "ffmpeg.exe", args, cancel.clone())
            .await
            .unwrap();
        println!(
            "Verified {format:?}: {} bytes, validated and fully decoded",
            file.metadata().unwrap().len()
        );
    }
    let cover = folder.join("audio with cover.mp3");
    let mut args: Vec<String> = ["-v", "error", "-nostdin", "-n", "-i"]
        .into_iter()
        .map(str::to_owned)
        .collect();
    args.push(source.to_string_lossy().into_owned());
    args.extend(
        [
            "-map",
            "0:a:0",
            "-map",
            "0:v:0",
            "-c:a",
            "libmp3lame",
            "-c:v",
            "mjpeg",
            "-frames:v",
            "1",
            "-disposition:v:0",
            "attached_pic",
        ]
        .into_iter()
        .map(str::to_owned),
    );
    args.push(cover.to_string_lossy().into_owned());
    engine::tool(&root, "ffmpeg.exe", args, cancel.clone())
        .await
        .unwrap();
    assert_eq!(
        crate::media::prepare(&root, &cover, Format::Mp3, cancel)
            .await
            .unwrap(),
        cover
    );
    println!("Verified MP3 cover art is preserved without another transcode");
    fs::remove_dir_all(folder).unwrap();
}






#[tokio::test]
#[ignore = "Requires prepared Windows engines and Internet access; run npm run test:engines"]
async fn real_engines_cancel_during_ffmpeg_conversion() {
    use std::sync::atomic::{AtomicBool, Ordering};
    let root = engines();
    let folder = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../.cache")
        .join(format!(
            "conversion-cancel-{}",
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
    fs::create_dir_all(&folder).unwrap();
    let (sender, receiver) = watch::channel(false);
    let started = Arc::new(AtomicBool::new(false));
    let output_seen = Arc::new(AtomicBool::new(false));
    let checked_output = output_seen.clone();
    let destination = folder.clone();
    let mut args = fixture_download_args(
        &root,
        Format::Mp3,
        None,
        &folder,
        "https://www.w3schools.com/html/mov_bbb.mp4",
    );
    // Read at source speed so the test can cancel a live FFmpeg process rather than a finished conversion.
    args.splice(0..0, ["--postprocessor-args".into(), "ffmpeg_i:-re".into()]);
    let result = engine::run(&root, args, receiver, 40, false, move |progress| {
        if matches!(progress.phase.as_str(), "extracting-audio" | "processing")
            && !started.swap(true, Ordering::SeqCst)
        {
            let sender = sender.clone();
            let destination = destination.clone();
            let checked_output = checked_output.clone();
            tokio::spawn(async move {
                for _ in 0..40 {
                    let writing = fs::read_dir(&destination).unwrap().any(|entry| {
                        entry
                            .unwrap()
                            .path()
                            .extension()
                            .is_some_and(|ext| ext == "mp3")
                    });
                    if writing {
                        checked_output.store(true, Ordering::SeqCst);
                        tokio::time::sleep(std::time::Duration::from_millis(200)).await;
                        let _ = sender.send(true);
                        return;
                    }
                    tokio::time::sleep(std::time::Duration::from_millis(100)).await;
                }
                let _ = sender.send(true);
            });
        }
    })
    .await;
    assert_eq!(result.unwrap_err(), engine::CANCELLED);
    assert!(
        output_seen.load(Ordering::SeqCst),
        "FFmpeg must have started writing the MP3 before cancellation"
    );
    fs::remove_dir_all(folder).unwrap();
    println!("Cancelled a live FFmpeg conversion and removed its unlocked partial files.");
}
