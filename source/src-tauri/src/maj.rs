//! La mise à jour du logiciel. Chaque version publiée porte, à côté du zip complet, un petit zip avec seulement le programme et ses licences :
//! les bases de puzzles et de parties ne bougent pas, inutile de les reprendre.
use crate::github::{derniere, extraire, ouvrir, Piece, Version};
use std::{
    fs,
    path::{Path, PathBuf},
    time::Duration,
};
use tauri::ipc::Channel;

const DEPOT: &str = "DamienMescudi/tchesse";
const ICI: &str = env!("CARGO_PKG_VERSION");

fn numero(v: &str) -> Option<[u32; 3]> {
    let mut n = v.trim_start_matches('v').split('.').map(|x| x.parse().ok());
    Some([n.next()??, n.next()??, n.next()??])
}

/// La version publiée et son petit zip, si elle est plus récente que celle-ci.
fn neuve() -> Result<Option<(String, Piece)>, String> {
    let s = match derniere(DEPOT) {
        Err(e) if e == "github.http:404" => return Ok(None), // rien n'est publié
        s => s?,
    };
    let v = s.tag_name.trim_start_matches('v').to_string();
    if numero(&v) <= numero(ICI) {
        return Ok(None);
    }
    let fichier = format!("TCHESSE-{v}-update.zip");
    Ok(s.piece(DEPOT, &fichier).map(|p| (v, p)))
}

fn installer(exe: &Path, avance: &Channel<f64>) -> Result<String, String> {
    let (version, piece) = neuve()?.ok_or("maj.rien")?;
    let lu = piece.telecharger(avance)?;
    let mut zip = ouvrir(&lu)?;
    let programme = extraire(&mut zip, |n| n == "TCHESSE.exe").filter(|b| b.starts_with(b"MZ")).ok_or("github.archive")?;
    let range = |e: std::io::Error| format!("maj.range|{e}");
    let (nouveau, ancien) = (exe.with_extension("nouveau.exe"), ancien(exe));
    fs::write(&nouveau, programme).map_err(range)?;
    // Windows laisse renommer un programme ouvert, mais pas l'écraser
    let _ = fs::remove_file(&ancien);
    fs::rename(exe, &ancien).map_err(range)?;
    if let Err(e) = fs::rename(&nouveau, exe) {
        let _ = fs::rename(&ancien, exe);
        return Err(range(e));
    }
    let licences = exe.with_file_name("licences");
    if licences.is_dir() {
        let noms: Vec<String> = zip.file_names().filter_map(|n| n.ok()).filter_map(|n| Some(n.split_once("licences/")?.1.to_string())).filter(|n| n.ends_with(".txt") && !n.contains(['/', '\\'])).collect();
        for n in noms {
            if let Some(b) = extraire(&mut zip, |x| x == n) {
                let _ = fs::write(licences.join(&n), b);
            }
        }
    }
    Ok(version)
}

fn ancien(exe: &Path) -> PathBuf {
    exe.with_extension("ancien.exe")
}

/// Vrai au premier lancement qui suit une mise à jour. L'ancien programme met un instant à se fermer : il est effacé en coulisse.
pub struct Fraiche(pub bool);
pub fn ranger() -> Fraiche {
    let Ok(exe) = std::env::current_exe() else { return Fraiche(false) };
    let _ = fs::remove_file(exe.with_extension("nouveau.exe"));
    let vieux = ancien(&exe);
    let la = vieux.exists();
    if la {
        std::thread::spawn(move || {
            for _ in 0..60 {
                if fs::remove_file(&vieux).is_ok() {
                    return;
                }
                std::thread::sleep(Duration::from_millis(500));
            }
        });
    }
    Fraiche(la)
}

/// La version de ce programme, et si elle vient d'être installée.
#[tauri::command]
pub fn maj_ici(fraiche: tauri::State<'_, Fraiche>) -> (&'static str, bool) {
    (ICI, fraiche.0)
}

#[tauri::command]
pub async fn maj_chercher() -> Result<Option<Version>, String> {
    tauri::async_runtime::spawn_blocking(|| Ok(neuve()?.map(|(nom, p)| Version { nom, octets: p.size }))).await.map_err(|e| e.to_string())?
}

/// Télécharge, contrôle et met en place. La nouvelle version s'ouvre au prochain lancement.
#[tauri::command]
pub async fn maj_installer(avance: Channel<f64>) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || installer(&std::env::current_exe().map_err(|e| format!("maj.range|{e}"))?, &avance)).await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn maj_relancer(app: tauri::AppHandle) {
    app.restart()
}
