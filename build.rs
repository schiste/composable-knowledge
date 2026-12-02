use std::{
    env, fs,
    path::{Path, PathBuf},
};

// Embed reviewed pack files so the same binary runs offline and on Toolforge.
fn main() {
    println!("cargo:rerun-if-changed=data/packs");
    let root = Path::new("data/packs").canonicalize().unwrap();
    let mut packs = Vec::new();
    let mut scenes = Vec::new();
    let mut discovery = Vec::new();
    for dir in fs::read_dir(root).unwrap() {
        let dir = dir.unwrap().path();
        if !dir.is_dir() {
            continue;
        }
        for file in fs::read_dir(&dir).unwrap() {
            let path = file.unwrap().path();
            let name = path.file_name().unwrap().to_string_lossy();
            if let Some(version) = name
                .strip_prefix('v')
                .and_then(|n| n.strip_suffix(".json"))
                .and_then(|n| n.parse::<u32>().ok())
            {
                packs.push((dir.clone(), std::cmp::Reverse(version), path));
            } else if name.starts_with("scenes-v") && name.ends_with(".json") {
                scenes.push(path);
            } else if name == "discovery.json" {
                discovery.push(path);
            }
        }
    }
    packs.sort();
    scenes.sort();
    discovery.sort();
    let mut output = String::new();
    for (name, paths) in [
        ("PACKS", packs.into_iter().map(|(_, _, p)| p).collect()),
        ("SCENES", scenes),
        ("DISCOVERY", discovery),
    ] {
        output.push_str(&format!("pub const {name}: &[&str] = &[\n"));
        for path in paths {
            output.push_str(&format!("include_str!({:?}),\n", path));
        }
        output.push_str("];\n");
    }
    println!("cargo:rerun-if-changed=data/assets");
    let mut assets = Vec::new();
    for entry in fs::read_dir("data/assets").unwrap() {
        let entry = entry.unwrap();
        if !entry.file_type().unwrap().is_file() {
            continue;
        }
        let path = entry.path();
        let mime = match path.extension().and_then(|ext| ext.to_str()) {
            Some("jpg" | "jpeg") => "image/jpeg",
            Some("png") => "image/png",
            Some("webp") => "image/webp",
            _ => continue,
        };
        assets.push((path, mime));
    }
    assets.sort();
    output.push_str("pub const ASSETS: &[(&str, &str, &[u8])] = &[\n");
    for (path, mime) in assets {
        let key = format!(
            "data/assets/{}",
            path.file_name().unwrap().to_str().unwrap()
        );
        output.push_str(&format!(
            "({key:?}, {mime:?}, include_bytes!({:?})),\n",
            path.canonicalize().unwrap()
        ));
    }
    output.push_str("];\n");
    fs::write(
        PathBuf::from(env::var_os("OUT_DIR").unwrap()).join("embedded_packs.rs"),
        output,
    )
    .unwrap();
}
