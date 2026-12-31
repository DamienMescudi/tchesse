//! API publique de Chess.com (lecture seule, sans compte ni clé).
use serde::{Deserialize, Serialize};
use std::time::Duration;

#[derive(Deserialize)]
struct Archives {
    archives: Vec<String>,
}
#[derive(Deserialize)]
struct Month {
    games: Vec<RawGame>,
}
#[derive(Deserialize)]
struct RawGame {
    #[serde(default)]
    url: String,
    #[serde(default)]
    pgn: String,
    #[serde(default)]
    end_time: i64,
    #[serde(default)]
    rules: String,
    #[serde(default)]
    time_class: String,
    white: Side,
    black: Side,
}
#[derive(Deserialize, Serialize, Clone)]
pub struct Side {
    username: String,
    #[serde(default)]
    rating: i32,
    #[serde(default)]
    result: String,
}
/// L'Elo du moment, par cadence. Une cadence jamais jouée est absente.
#[derive(Deserialize)]
struct Stats {
    chess_blitz: Option<Cadence>,
    chess_rapid: Option<Cadence>,
}
#[derive(Deserialize)]
struct Cadence {
    last: Option<Cote>,
}
#[derive(Deserialize)]
struct Cote {
    rating: i32,
}
#[derive(Serialize)]
pub struct Elos {
    blitz: Option<i32>,
    rapid: Option<i32>,
}
#[derive(Serialize)]
pub struct Game {
    url: String,
    pgn: String,
    end_time: i64,
    time_class: String,
    white: Side,
    black: Side,
}

fn get<T: serde::de::DeserializeOwned>(url: &str) -> Result<T, String> {
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .timeout_global(Some(Duration::from_secs(20)))
        .build()
        .into();
    let mut res = agent
        .get(url)
        .header("User-Agent", "TCHESSE/1.0")
        .call()
        .map_err(|e| match e {
            ureq::Error::StatusCode(404) => "chesscom.404".to_string(),
            ureq::Error::StatusCode(429) => "chesscom.429".to_string(),
            ureq::Error::StatusCode(c) => format!("chesscom.http:{c}"),
            _ => "chesscom.reseau".to_string(),
        })?;
    res.body_mut()
        .with_config()
        .limit(60 * 1024 * 1024)
        .read_json()
        .map_err(|_| "chesscom.illisible".to_string())
}

fn pseudo(username: &str) -> Result<String, String> {
    let user = username.trim().to_lowercase();
    if user.is_empty() || !user.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') {
        return Err("chesscom.pseudo".into());
    }
    Ok(user)
}

#[tauri::command]
pub async fn chesscom_elos(username: String) -> Result<Elos, String> {
    let user = pseudo(&username)?;
    tauri::async_runtime::spawn_blocking(move || {
        let s: Stats = get(&format!("https://api.chess.com/pub/player/{user}/stats"))?;
        let v = |c: Option<Cadence>| c.and_then(|c| c.last).map(|l| l.rating);
        Ok(Elos { blitz: v(s.chess_blitz), rapid: v(s.chess_rapid) })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn chesscom_recent(username: String, limit: usize) -> Result<Vec<Game>, String> {
    let user = pseudo(&username)?;
    tauri::async_runtime::spawn_blocking(move || {
        let base = format!("https://api.chess.com/pub/player/{user}/games/");
        let list: Archives = get(&format!("{base}archives"))?;
        let mut out = Vec::new();
        for url in list.archives.iter().rev().take(4) {
            // on ne garde que la fin AAAA/MM et on reconstruit l'adresse nous-mêmes
            let tail: Vec<&str> = url.rsplitn(3, '/').collect();
            let (mm, yyyy) = (tail.first().copied().unwrap_or(""), tail.get(1).copied().unwrap_or(""));
            if !mm.chars().chain(yyyy.chars()).all(|c| c.is_ascii_digit()) {
                continue;
            }
            let month: Month = get(&format!("{base}{yyyy}/{mm}"))?;
            for g in month.games.into_iter().rev() {
                if g.rules == "chess" && !g.pgn.is_empty() {
                    out.push(Game {
                        url: g.url,
                        pgn: g.pgn,
                        end_time: g.end_time,
                        time_class: g.time_class,
                        white: g.white,
                        black: g.black,
                    });
                }
                if out.len() >= limit {
                    return Ok(out);
                }
            }
        }
        Ok(out)
    })
    .await
    .map_err(|e| e.to_string())?
}
