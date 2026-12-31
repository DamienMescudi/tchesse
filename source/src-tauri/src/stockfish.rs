//! Va chercher Stockfish sur sa page officielle, le contrôle, puis le met en place.
use crate::engine::{nom_de, Engine};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    fs,
    io::{Cursor, Read},
    path::Path,
    time::Duration,
};
use tauri::ipc::Channel;

const DERNIERE: &str = "https://api.github.com/repos/official-stockfish/Stockfish/releases/latest";
const DEPOT: &str = "https://github.com/official-stockfish/Stockfish/releases/download/";
const FICHIER: &str = "stockfish-windows-x86-64-universal.zip";
const LICENCE: &str = "LICENCE-Stockfish-GPL3.txt";
const MAX: u64 = 400 * 1024 * 1024;

#[derive(Deserialize)]
struct Sortie {
    name: String,
    assets: Vec<Piece>,
}
#[derive(Deserialize)]
struct Piece {
    name: String,
    size: u64,
    digest: Option<String>,
    browser_download_url: String,
}
#[derive(Serialize)]
pub struct Version {
    nom: String,
    octets: u64,
}

fn demander(url: &str) -> Result<ureq::Body, String> {
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .https_only(true)
        .timeout_connect(Some(Duration::from_secs(15)))
        .timeout_recv_response(Some(Duration::from_secs(30)))
        .timeout_recv_body(Some(Duration::from_secs(3600)))
        .build()
        .into();
    agent
        .get(url)
        .header("User-Agent", "TCHESSE/1.0")
        .call()
        .map(|r| r.into_body())
        .map_err(|e| match e {
            ureq::Error::StatusCode(403 | 429) => "github.pause".to_string(),
            ureq::Error::StatusCode(c) => format!("github.http:{c}"),
            _ => "github.reseau".to_string(),
        })
}

fn derniere() -> Result<(String, Piece), String> {
    let s: Sortie = demander(DERNIERE)?.read_json().map_err(|_| "github.illisible".to_string())?;
    let p = s
        .assets
        .into_iter()
        .find(|p| p.name == FICHIER && p.browser_download_url.starts_with(DEPOT))
        .ok_or("stockfish.rien")?;
    Ok((s.name, p))
}

/// Le fichier de l'archive dont le nom convient, en entier.
fn extraire(zip: &mut zip::ZipArchive<Cursor<&[u8]>>, convient: impl Fn(&str) -> bool) -> Option<Vec<u8>> {
    let i = (0..zip.len()).find(|&i| {
        zip.by_index(i).is_ok_and(|f| f.is_file() && f.name().is_ok_and(|n| convient(n.rsplit('/').next().unwrap_or(""))))
    })?;
    let mut b = Vec::new();
    zip.by_index(i).ok()?.take(MAX).read_to_end(&mut b).ok()?;
    Some(b)
}

fn installer(engine: &Engine, avance: &Channel<f64>) -> Result<String, String> {
    let (_, piece) = derniere()?;
    let attendue = piece.digest.as_deref().and_then(|d| d.strip_prefix("sha256:")).ok_or("stockfish.empreinte")?;
    let mut lu = Vec::with_capacity(piece.size.min(MAX) as usize);
    let mut corps = demander(&piece.browser_download_url)?.into_with_config().limit(MAX).reader();
    let mut bloc = vec![0u8; 256 * 1024];
    let mut dit = 0;
    loop {
        let n = corps.read(&mut bloc).map_err(|_| "stockfish.coupe".to_string())?;
        if n == 0 {
            break;
        }
        lu.extend_from_slice(&bloc[..n]);
        if lu.len() - dit > 800_000 {
            dit = lu.len();
            let _ = avance.send(dit as f64 / piece.size.max(1) as f64);
        }
    }
    let _ = avance.send(1.0);
    let empreinte: String = Sha256::digest(&lu).iter().map(|o| format!("{o:02x}")).collect();
    if !empreinte.eq_ignore_ascii_case(attendue) {
        return Err("stockfish.faux".into());
    }
    let illisible = || "stockfish.archive".to_string();
    let mut zip = zip::ZipArchive::new(Cursor::new(&lu[..])).map_err(|_| illisible())?;
    let exe = extraire(&mut zip, |n| n.starts_with("stockfish") && n.ends_with(".exe")).ok_or_else(illisible)?;
    let licence = extraire(&mut zip, |n| n == "Copying.txt");

    let dossier = engine.path.parent().ok_or_else(illisible)?;
    let nouveau = dossier.join("stockfish.nouveau.exe");
    let range = |e: std::io::Error| format!("stockfish.range|{e}");
    fs::create_dir_all(dossier).map_err(range)?;
    fs::write(&nouveau, exe).map_err(range)?;
    // il doit répondre avant de prendre la place de l'ancien
    let Some(nom) = nom_de(&nouveau) else {
        let _ = fs::remove_file(&nouveau);
        return Err("stockfish.demarre".into());
    };
    engine.liberer();
    let ancien = ancien(dossier);
    let remplace = engine.path.exists();
    if remplace {
        let _ = fs::remove_file(&ancien);
        fs::rename(&engine.path, &ancien).map_err(range)?;
    }
    if let Err(e) = fs::rename(&nouveau, &engine.path) {
        if remplace {
            let _ = fs::rename(&ancien, &engine.path);
        }
        return Err(range(e));
    }
    if let Some(l) = licence {
        let _ = fs::write(dossier.join(LICENCE), l);
    }
    let _ = fs::remove_file(&ancien);
    Ok(nom)
}

fn ancien(dossier: &Path) -> std::path::PathBuf {
    dossier.join("stockfish.ancien.exe")
}
/// Au démarrage : l'ancien moteur, s'il servait encore au moment de la mise à jour.
pub fn ranger(dossier: &Path) {
    let _ = fs::remove_file(ancien(dossier));
}

/// « Stockfish 19 », ou rien s'il n'est pas là.
#[tauri::command]
pub async fn stockfish_nom(engine: tauri::State<'_, Engine>) -> Result<Option<String>, String> {
    Ok(nom_de(&engine.path))
}

#[tauri::command]
pub async fn stockfish_derniere() -> Result<Version, String> {
    tauri::async_runtime::spawn_blocking(|| derniere().map(|(nom, p)| Version { nom, octets: p.size })).await.map_err(|e| e.to_string())?
}

/// Télécharge, contrôle et installe. Rend le nom de la version installée.
#[tauri::command]
pub async fn stockfish_installer(engine: tauri::State<'_, Engine>, avance: Channel<f64>) -> Result<String, String> {
    let e = engine.inner().clone();
    tauri::async_runtime::spawn_blocking(move || installer(&e, &avance)).await.map_err(|e| e.to_string())?
}
