//! Petits documents JSON rangés à côté de l'exe (`data/*.json`).
use std::{fs, path::PathBuf, sync::Mutex};

pub struct Store {
    dir: PathBuf,
    lock: Mutex<()>,
}

impl Store {
    pub fn new(dir: PathBuf) -> Self {
        Self { dir, lock: Mutex::new(()) }
    }
    fn path(&self, name: &str) -> Result<PathBuf, String> {
        let ok = !name.is_empty()
            && name.len() < 80
            && name.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');
        if !ok {
            return Err("nom de document invalide".into());
        }
        Ok(self.dir.join(format!("{name}.json")))
    }
}

#[tauri::command]
pub fn load_doc(store: tauri::State<'_, Store>, name: String) -> Result<Option<String>, String> {
    let path = store.path(&name)?;
    let _g = store.lock.lock().unwrap();
    match fs::read_to_string(&path) {
        Ok(s) if serde_json::from_str::<serde::de::IgnoredAny>(&s).is_ok() => Ok(Some(s)),
        Ok(_) => {
            // fichier abîmé : on le met de côté plutôt que de l'écraser
            let _ = fs::rename(&path, path.with_extension("json.abime"));
            Ok(None)
        }
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
pub fn delete_doc(store: tauri::State<'_, Store>, name: String) -> Result<(), String> {
    let path = store.path(&name)?;
    let _g = store.lock.lock().unwrap();
    match fs::remove_file(path) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e.to_string()),
        _ => Ok(()),
    }
}

/// Remise à zéro : tous les documents du joueur disparaissent. Les bases de puzzles et de parties restent.
#[tauri::command]
pub fn reset(store: tauri::State<'_, Store>) -> Result<(), String> {
    let _g = store.lock.lock().unwrap();
    for f in fs::read_dir(&store.dir).map_err(|e| e.to_string())?.flatten() {
        let nom = f.file_name().to_string_lossy().into_owned();
        if [".json", ".json.tmp", ".json.abime"].iter().any(|fin| nom.ends_with(fin)) {
            fs::remove_file(f.path()).map_err(|e| format!("{nom} : {e}"))?;
        }
    }
    Ok(())
}

#[tauri::command]
pub fn save_doc(store: tauri::State<'_, Store>, name: String, json: String) -> Result<(), String> {
    let path = store.path(&name)?;
    let _g = store.lock.lock().unwrap();
    fs::create_dir_all(&store.dir).map_err(|e| e.to_string())?;
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, json).map_err(|e| e.to_string())?;
    fs::rename(&tmp, &path).map_err(|e| e.to_string())
}
