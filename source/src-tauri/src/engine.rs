//! Pilotage de Stockfish (protocole UCI).
use serde::Serialize;
use std::{
    collections::HashMap,
    io::{BufRead, BufReader, Write},
    path::{Path, PathBuf},
    process::{Child, ChildStdin, ChildStdout, Command, Stdio},
    sync::{
        atomic::{AtomicU64, AtomicUsize, Ordering},
        Arc, Mutex,
    },
};
use tauri::ipc::Channel;

#[derive(Serialize, Clone, Debug, Default)]
pub struct Line {
    depth: u32,
    /// centipions, du point de vue du camp au trait
    cp: Option<i32>,
    /// mat en N coups, signé, du point de vue du camp au trait
    mate: Option<i32>,
    pv: Vec<String>,
}

#[derive(Serialize, Clone)]
pub struct Done {
    index: usize,
    lines: Vec<Line>,
}

#[derive(Serialize, Clone)]
pub struct LiveUpdate {
    depth: u32,
    lines: Vec<Line>,
}

#[derive(Clone)]
pub struct Engine {
    pub path: PathBuf,
    /// identifiant de l'analyse en cours ; en changer arrête les ouvriers
    current: Arc<AtomicU64>,
    live: Arc<Mutex<Option<Live>>>,
    bot: Arc<Mutex<Option<Proc>>>,
}

impl Engine {
    pub fn new(path: PathBuf) -> Self {
        Self { path, current: Arc::new(AtomicU64::new(0)), live: Default::default(), bot: Default::default() }
    }
    /// Arrête tout ce qui tourne, pour pouvoir remplacer le moteur.
    pub fn liberer(&self) {
        self.current.store(0, Ordering::SeqCst);
        *self.live.lock().unwrap() = None;
        *self.bot.lock().unwrap() = None;
    }
}

/// Pas de console, et priorité basse pour que le PC reste fluide.
fn commande(path: &Path) -> Command {
    let mut cmd = Command::new(path);
    cmd.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000 | 0x0000_4000);
    }
    cmd
}

/// Le nom que se donne le moteur (« Stockfish 19 »), s'il répond.
pub fn nom_de(path: &Path) -> Option<String> {
    let mut p = commande(path).spawn().ok()?;
    p.stdin.take()?.write_all(b"uci\nquit\n").ok()?;
    let out = String::from_utf8(p.wait_with_output().ok()?.stdout).ok()?;
    let nom = out.lines().find_map(|l| l.strip_prefix("id name "))?.trim().to_string();
    (nom.starts_with("Stockfish") && out.contains("uciok")).then_some(nom)
}

struct Proc {
    child: Child,
    stdin: ChildStdin,
    out: Option<BufReader<ChildStdout>>,
}

impl Drop for Proc {
    fn drop(&mut self) {
        let _ = self.stdin.write_all(b"quit\n");
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

impl Proc {
    fn spawn(path: &PathBuf, threads: usize, hash: usize, multipv: usize) -> Result<Self, String> {
        let mut child = commande(path)
            .spawn()
            .map_err(|_| "moteur.absent".to_string())?;
        let stdin = child.stdin.take().unwrap();
        let out = Some(BufReader::new(child.stdout.take().unwrap()));
        let mut p = Proc { child, stdin, out };
        p.send(&format!(
            "uci\nsetoption name Threads value {threads}\nsetoption name Hash value {hash}\nsetoption name MultiPV value {multipv}\nisready"
        ))?;
        let mut line = String::new();
        let out = p.out.as_mut().unwrap();
        loop {
            line.clear();
            if out.read_line(&mut line).map_err(|e| e.to_string())? == 0 {
                return Err("moteur.demarrage".into());
            }
            if line.trim() == "readyok" {
                return Ok(p);
            }
        }
    }
    fn send(&mut self, s: &str) -> Result<(), String> {
        self.stdin
            .write_all(s.as_bytes())
            .and_then(|_| self.stdin.write_all(b"\n"))
            .and_then(|_| self.stdin.flush())
            .map_err(|e| e.to_string())
    }
}

/// `info depth 20 … multipv 2 score cp 34 … pv e2e4 …` -> (rang, ligne)
fn parse_info(line: &str) -> Option<(usize, Line)> {
    let mut it = line.split_whitespace();
    if it.next()? != "info" {
        return None;
    }
    let (mut l, mut rank, mut scored) = (Line::default(), 1usize, false);
    while let Some(tok) = it.next() {
        match tok {
            "string" => return None,
            "depth" => l.depth = it.next()?.parse().ok()?,
            "multipv" => rank = it.next()?.parse().ok()?,
            "score" => {
                let kind = it.next()?;
                let v: i32 = it.next()?.parse().ok()?;
                if kind == "mate" {
                    l.mate = Some(v)
                } else {
                    l.cp = Some(v)
                }
                scored = true;
            }
            "lowerbound" | "upperbound" => return None,
            "pv" => {
                l.pv = it.by_ref().take(16).map(str::to_string).collect();
                break;
            }
            _ => {}
        }
    }
    (scored && !l.pv.is_empty()).then_some((rank, l))
}

fn valid_fen(fen: &str) -> bool {
    fen.len() < 120 && fen.chars().all(|c| c.is_ascii_alphanumeric() || "/ -".contains(c))
}
fn valid_coup(c: &str) -> bool {
    c.len() < 6 && c.chars().all(|x| x.is_ascii_alphanumeric())
}

#[tauri::command]
pub async fn analyze(
    engine: tauri::State<'_, Engine>,
    id: u64,
    fens: Vec<String>,
    depth: u32,
    multipv: usize,
    exclusive: bool,
    on_done: Channel<Done>,
) -> Result<bool, String> {
    if !fens.iter().all(|f| valid_fen(f)) {
        return Err("moteur.position".into());
    }
    let path = engine.path.clone();
    let current = engine.current.clone();
    if exclusive {
        current.store(id, Ordering::SeqCst);
    }
    tauri::async_runtime::spawn_blocking(move || {
        let cpus = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(4);
        let workers = (cpus / 2).clamp(1, 10).min(fens.len().max(1));
        let next = AtomicUsize::new(0);
        let failure = Mutex::new(None::<String>);
        let alive = || !exclusive || current.load(Ordering::SeqCst) == id;
        std::thread::scope(|s| {
            for _ in 0..workers {
                s.spawn(|| {
                    let run = || -> Result<(), String> {
                        let mut p = Proc::spawn(&path, 1, 64, multipv.clamp(1, 5))?;
                        loop {
                            let i = next.fetch_add(1, Ordering::SeqCst);
                            if i >= fens.len() || !alive() {
                                return Ok(());
                            }
                            p.send(&format!("position fen {}\ngo depth {}", fens[i], depth.clamp(6, 30)))?;
                            let mut best: HashMap<usize, Line> = HashMap::new();
                            let mut line = String::new();
                            loop {
                                line.clear();
                                let n = p.out.as_mut().unwrap().read_line(&mut line).map_err(|e| e.to_string())?;
                                if n == 0 {
                                    return Err("moteur.arret".into());
                                }
                                if line.starts_with("bestmove") {
                                    break;
                                }
                                if let Some((rank, l)) = parse_info(&line) {
                                    best.insert(rank, l);
                                    if !alive() {
                                        return Ok(());
                                    }
                                }
                            }
                            let mut ranks: Vec<_> = best.into_iter().collect();
                            ranks.sort_by_key(|r| r.0);
                            let _ = on_done.send(Done { index: i, lines: ranks.into_iter().map(|r| r.1).collect() });
                        }
                    };
                    if let Err(e) = run() {
                        *failure.lock().unwrap() = Some(e);
                    }
                });
            }
        });
        match failure.into_inner().unwrap() {
            Some(e) => Err(e),
            None => Ok(alive()),
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn cancel_analysis(engine: tauri::State<'_, Engine>) {
    engine.current.store(0, Ordering::SeqCst);
}

// ---------- analyse en direct, pour explorer « et si… » ----------

struct Live {
    proc: Proc,
    started: u64,
    sinks: Arc<Mutex<HashMap<u64, Channel<LiveUpdate>>>>,
}

fn start_live(path: &PathBuf) -> Result<Live, String> {
    let cpus = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(4);
    let mut proc = Proc::spawn(path, (cpus / 3).clamp(1, 8), 256, 3)?;
    let mut out = proc.out.take().unwrap();
    let sinks: Arc<Mutex<HashMap<u64, Channel<LiveUpdate>>>> = Default::default();
    let shared = sinks.clone();
    std::thread::spawn(move || {
        // chaque « go » produit exactement un « bestmove » : on compte pour savoir à qui parler
        let mut finished = 0u64;
        let mut lines: HashMap<usize, Line> = HashMap::new();
        let mut buf = String::new();
        loop {
            buf.clear();
            if out.read_line(&mut buf).unwrap_or(0) == 0 {
                return;
            }
            if buf.starts_with("bestmove") {
                finished += 1;
                lines.clear();
                shared.lock().unwrap().remove(&finished);
            } else if let Some((rank, l)) = parse_info(&buf) {
                let depth = l.depth;
                lines.insert(rank, l);
                if depth >= 8 {
                    if let Some(ch) = shared.lock().unwrap().get(&(finished + 1)) {
                        let mut v: Vec<_> = lines.iter().map(|(k, l)| (*k, l.clone())).collect();
                        v.sort_by_key(|x| x.0);
                        let _ = ch.send(LiveUpdate { depth, lines: v.into_iter().map(|x| x.1).collect() });
                    }
                }
            }
        }
    });
    Ok(Live { proc, started: 0, sinks })
}

#[tauri::command]
pub async fn live_start(engine: tauri::State<'_, Engine>, fen: String, on_info: Channel<LiveUpdate>) -> Result<(), String> {
    if !valid_fen(&fen) {
        return Err("moteur.position".into());
    }
    let mut g = engine.live.lock().unwrap();
    if g.is_none() {
        *g = Some(start_live(&engine.path)?);
    }
    let live = g.as_mut().unwrap();
    live.started += 1;
    {
        let mut sinks = live.sinks.lock().unwrap();
        sinks.clear();
        sinks.insert(live.started, on_info);
    }
    let r = live.proc.send(&format!("stop\nposition fen {fen}\ngo depth 26"));
    if r.is_err() {
        *g = None; // moteur tombé : il sera relancé au prochain appel
    }
    r
}

#[tauri::command]
pub async fn live_stop(engine: tauri::State<'_, Engine>) -> Result<(), String> {
    if let Some(live) = engine.live.lock().unwrap().as_mut() {
        live.sinks.lock().unwrap().clear();
        let _ = live.proc.send("stop");
    }
    Ok(())
}

// ---------- les yeux des bots ----------

/// Tous les coups d'une position (ou seulement ceux de `coups`), notés profondeur par profondeur, en centipions pour celui qui joue.
/// Un fil, 2 Mo de mémoire, 256 lignes : les réglages avec lesquels les bots ont été mesurés. Les changer changerait leur niveau.
#[tauri::command]
pub async fn noter_coups(engine: tauri::State<'_, Engine>, fen: String, depth: u32, coups: Vec<String>) -> Result<Vec<(String, u32, i32)>, String> {
    if !valid_fen(&fen) || !coups.iter().all(|c| valid_coup(c)) {
        return Err("moteur.position".into());
    }
    let (path, bot) = (engine.path.clone(), engine.bot.clone());
    tauri::async_runtime::spawn_blocking(move || {
        let mut g = bot.lock().unwrap();
        // sorti de sa place le temps du calcul : s'il tombe, le prochain appel en relance un
        let mut p = match g.take() {
            Some(p) => p,
            None => Proc::spawn(&path, 1, 2, 256)?,
        };
        let depth = depth.clamp(1, 20);
        p.send(&if coups.is_empty() {
            format!("ucinewgame\nposition fen {fen}\ngo depth {depth}")
        } else {
            format!("position fen {fen}\ngo depth {depth} searchmoves {}", coups.join(" "))
        })?;
        let mut notes = Vec::new();
        let mut line = String::new();
        loop {
            line.clear();
            if p.out.as_mut().unwrap().read_line(&mut line).map_err(|e| e.to_string())? == 0 {
                return Err("moteur.arret".into());
            }
            if line.starts_with("bestmove") {
                break;
            }
            if let Some((_, l)) = parse_info(&line) {
                let note = match l.mate {
                    Some(n) if n > 0 => 20000 - n * 10,
                    Some(n) => -20000 - n * 10,
                    None => l.cp.unwrap_or(0).clamp(-9999, 9999),
                };
                notes.push((l.pv[0].clone(), l.depth, note));
            }
        }
        *g = Some(p);
        Ok(notes)
    })
    .await
    .map_err(|e| e.to_string())?
}

// ---------- Stockfish lui-même, comme adversaire ----------

/// Son coup, sans aucun bridage : la moitié des processeurs, et trois secondes au plus. `coups` : la partie depuis `depart`, pour qu'il voie venir les répétitions.
/// `pendule` : secondes restantes aux blancs, aux noirs, et l'ajout par coup.
#[tauri::command]
pub async fn stockfish_joue(engine: tauri::State<'_, Engine>, depart: String, coups: Vec<String>, pendule: Option<(f64, f64, f64)>) -> Result<String, String> {
    if !valid_fen(&depart) || !coups.iter().all(|c| valid_coup(c)) {
        return Err("moteur.position".into());
    }
    let path = engine.path.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let cpus = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(4);
        let mut p = Proc::spawn(&path, (cpus / 2).clamp(1, 12), 256, 1)?;
        let ms = |s: f64| (s.max(0.05) * 1000.0) as u64;
        let horloge = pendule.map(|(b, n, i)| format!(" wtime {} btime {} winc {i} binc {i}", ms(b), ms(n), i = (i * 1000.0) as u64)).unwrap_or_default();
        p.send(&format!("position fen {depart} moves {}\ngo movetime 3000{horloge}", coups.join(" ")))?;
        let mut line = String::new();
        loop {
            line.clear();
            if p.out.as_mut().unwrap().read_line(&mut line).map_err(|e| e.to_string())? == 0 {
                return Err("moteur.arret".into());
            }
            if let Some(c) = line.strip_prefix("bestmove ") {
                return Ok(c.split_whitespace().next().unwrap_or("").to_string());
            }
        }
    })
    .await
    .map_err(|e| e.to_string())?
}
