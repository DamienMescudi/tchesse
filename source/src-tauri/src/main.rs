#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod chesscom;
mod engine;
mod github;
mod maj;
mod parties;
mod puzzles;
mod stockfish;
mod store;

use std::path::PathBuf;
use tauri::{WebviewUrl, WebviewWindowBuilder};

/// Dossier racine : le premier parent de l'exe qui contient Stockfish ou les puzzles.
fn find_home() -> PathBuf {
    let exe = std::env::current_exe().unwrap_or_default();
    let mut dir = exe.parent();
    while let Some(d) = dir {
        if d.join("engine/stockfish.exe").exists() || d.join("data/puzzles.db").exists() {
            return d.to_path_buf();
        }
        dir = d.parent();
    }
    exe.parent().map(|p| p.to_path_buf()).unwrap_or_default()
}

#[derive(serde::Serialize)]
struct Health {
    engine: bool,
    puzzles: bool,
    home: String,
}

#[tauri::command]
fn health(home: tauri::State<'_, Home>) -> Health {
    Health {
        engine: home.0.join("engine/stockfish.exe").exists(),
        puzzles: home.0.join("data/puzzles.db").exists(),
        home: home.0.display().to_string(),
    }
}

#[tauri::command]
fn read_clipboard() -> String {
    arboard::Clipboard::new()
        .and_then(|mut c| c.get_text())
        .unwrap_or_default()
}

pub struct Home(pub PathBuf);

fn main() {
    let home = find_home();
    stockfish::ranger(&home.join("engine"));
    let webview_dir = home.join("data").join("webview");
    tauri::Builder::default()
        .manage(puzzles::Db::new(home.join("data/puzzles.db")))
        .manage(parties::Parties::new(home.join("data/parties.db")))
        .manage(engine::Engine::new(home.join("engine/stockfish.exe")))
        .manage(store::Store::new(home.join("data")))
        .manage(maj::ranger())
        .manage(Home(home))
        .setup(move |app| {
            WebviewWindowBuilder::new(app, "main", WebviewUrl::default())
                .title("TCHESSE")
                .icon(tauri::include_image!("icons/fenetre.png"))?
                .inner_size(1380.0, 880.0)
                .min_inner_size(1120.0, 720.0)
                .center()
                .decorations(false)
                .shadow(true)
                .data_directory(webview_dir)
                .build()?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            health,
            read_clipboard,
            store::load_doc,
            store::save_doc,
            store::delete_doc,
            store::reset,
            engine::analyze,
            engine::cancel_analysis,
            engine::live_start,
            engine::live_stop,
            engine::noter_coups,
            engine::stockfish_joue,
            stockfish::stockfish_nom,
            stockfish::stockfish_derniere,
            stockfish::stockfish_installer,
            maj::maj_ici,
            maj::maj_chercher,
            maj::maj_installer,
            maj::maj_relancer,
            puzzles::puzzles,
            puzzles::puzzle_stats,
            parties::parties_infos,
            parties::parties_tirer,
            chesscom::chesscom_recent,
            chesscom::chesscom_elos,
        ])
        .run(tauri::generate_context!())
        .expect("impossible de lancer TCHESSE");
}
