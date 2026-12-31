//! Prendre un fichier dans la dernière version publiée d'un projet GitHub, et le contrôler.
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    io::{Cursor, Read},
    time::Duration,
};
use tauri::ipc::Channel;

const MAX: u64 = 400 * 1024 * 1024;
pub type Archive<'a> = zip::ZipArchive<Cursor<&'a [u8]>>;

#[derive(Deserialize)]
pub struct Sortie {
    pub name: String,
    pub tag_name: String,
    assets: Vec<Piece>,
}
#[derive(Deserialize)]
pub struct Piece {
    name: String,
    pub size: u64,
    digest: Option<String>,
    browser_download_url: String,
}
/// Ce que l'écran montre avant de télécharger.
#[derive(Serialize)]
pub struct Version {
    pub nom: String,
    pub octets: u64,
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
        .header("User-Agent", concat!("TCHESSE/", env!("CARGO_PKG_VERSION")))
        .call()
        .map(|r| r.into_body())
        .map_err(|e| match e {
            ureq::Error::StatusCode(403 | 429) => "github.pause".to_string(),
            ureq::Error::StatusCode(c) => format!("github.http:{c}"),
            _ => "github.reseau".to_string(),
        })
}

/// La dernière version publiée de `depot` (« auteur/projet »).
pub fn derniere(depot: &str) -> Result<Sortie, String> {
    demander(&format!("https://api.github.com/repos/{depot}/releases/latest"))?.read_json().map_err(|_| "github.illisible".to_string())
}

impl Sortie {
    /// Son fichier `nom`, s'il est bien rangé chez `depot`.
    pub fn piece(self, depot: &str, nom: &str) -> Option<Piece> {
        let chez = format!("https://github.com/{depot}/releases/download/");
        self.assets.into_iter().find(|p| p.name == nom && p.browser_download_url.starts_with(&chez))
    }
}

impl Piece {
    /// Le fichier entier, une fois son empreinte comparée à celle que GitHub publie.
    pub fn telecharger(&self, avance: &Channel<f64>) -> Result<Vec<u8>, String> {
        let attendue = self.digest.as_deref().and_then(|d| d.strip_prefix("sha256:")).ok_or("github.empreinte")?;
        let mut lu = Vec::with_capacity(self.size.min(MAX) as usize);
        let mut corps = demander(&self.browser_download_url)?.into_with_config().limit(MAX).reader();
        let mut bloc = vec![0u8; 256 * 1024];
        let mut dit = 0;
        loop {
            let n = corps.read(&mut bloc).map_err(|_| "github.coupe".to_string())?;
            if n == 0 {
                break;
            }
            lu.extend_from_slice(&bloc[..n]);
            if lu.len() - dit > 400_000 {
                dit = lu.len();
                let _ = avance.send(dit as f64 / self.size.max(1) as f64);
            }
        }
        let _ = avance.send(1.0);
        let empreinte: String = Sha256::digest(&lu).iter().map(|o| format!("{o:02x}")).collect();
        if !empreinte.eq_ignore_ascii_case(attendue) {
            return Err("github.faux".into());
        }
        Ok(lu)
    }
}

pub fn ouvrir(lu: &[u8]) -> Result<Archive<'_>, String> {
    zip::ZipArchive::new(Cursor::new(lu)).map_err(|_| "github.archive".to_string())
}

/// Le fichier de l'archive dont le nom convient, en entier.
pub fn extraire(zip: &mut Archive, convient: impl Fn(&str) -> bool) -> Option<Vec<u8>> {
    let i = (0..zip.len()).find(|&i| {
        zip.by_index(i).is_ok_and(|f| f.is_file() && f.name().is_ok_and(|n| convient(n.rsplit('/').next().unwrap_or(""))))
    })?;
    let mut b = Vec::new();
    zip.by_index(i).ok()?.take(MAX).read_to_end(&mut b).ok()?;
    Some(b)
}
