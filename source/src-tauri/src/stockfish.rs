//! Va chercher Stockfish sur sa page officielle, le contrôle, puis le met en place.
use crate::{
    engine::{nom_de, Engine},
    github::{extraire, ouvrir, Piece, Version},
};
use std::{fs, path::Path};
use tauri::ipc::Channel;

const DEPOT: &str = "official-stockfish/Stockfish";
const FICHIER: &str = "stockfish-windows-x86-64-universal.zip";
const LICENCE: &str = "LICENCE-Stockfish-GPL3.txt";

fn derniere() -> Result<(String, Piece), String> {
    let s = crate::github::derniere(DEPOT)?;
    let nom = s.name.clone();
    Ok((nom, s.piece(DEPOT, FICHIER).ok_or("stockfish.rien")?))
}

fn installer(engine: &Engine, avance: &Channel<f64>) -> Result<String, String> {
    let (_, piece) = derniere()?;
    let lu = piece.telecharger(avance)?;
    let illisible = || "github.archive".to_string();
    let mut zip = ouvrir(&lu)?;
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
