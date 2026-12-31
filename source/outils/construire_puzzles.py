"""Convertit lichess_db_puzzle.csv.zst en base SQLite triée par niveau.

usage : python -I construire_puzzles.py <lichess_db_puzzle.csv.zst> <puzzles.db>
(dépendance : pip install zstandard)

L'astuce : les puzzles sont insérés du plus facile au plus dur, mélangés à
niveau égal. Un niveau = une plage d'identifiants, donc aucun index lourd.
"""
import collections, io, os, random, sqlite3, sys, time
import zstandard

src, dst = sys.argv[1], sys.argv[2]
t0 = time.time()
rnd = random.Random(64)
theme_ids, theme_count = {}, collections.Counter()
stats = collections.Counter()
rows = []

with open(src, "rb") as f:
    text = io.TextIOWrapper(io.BufferedReader(zstandard.ZstdDecompressor().stream_reader(f), 1 << 20), "utf-8", newline="")
    head = text.readline().rstrip("\r\n").split(",")
    assert head[:8] == ["PuzzleId", "FEN", "Moves", "Rating", "RatingDeviation", "Popularity", "NbPlays", "Themes"], head
    for line in text:
        c = line.split(",", 8)
        rating = int(c[3])
        masks = [0, 0]
        for t in c[7].split():
            i = theme_ids.setdefault(t, len(theme_ids))
            masks[i // 62] |= 1 << (i % 62)
            theme_count[t] += 1
            stats[(rating // 100 * 100, i)] += 1
        stats[(rating // 100 * 100, -1)] += 1
        fen = " ".join(c[1].split(" ")[:4])
        rows.append(f"{rating:05d}{rnd.getrandbits(32):08x}\t{c[0]}\t{fen}\t{c[2]}\t{c[5]}\t{c[6]}\t{masks[0]}\t{masks[1]}")
print(len(rows), "puzzles lus", round(time.time() - t0), "s", flush=True)
rows.sort()
print("triés", round(time.time() - t0), "s", flush=True)

tmp = dst + ".tmp"
if os.path.exists(tmp):
    os.remove(tmp)
db = sqlite3.connect(tmp)
db.executescript("""
PRAGMA page_size=8192; PRAGMA journal_mode=OFF; PRAGMA synchronous=OFF;
CREATE TABLE puzzles(id INTEGER PRIMARY KEY, lid TEXT, fen TEXT, moves TEXT, rating INTEGER, pop INTEGER, plays INTEGER, t0 INTEGER, t1 INTEGER);
CREATE TABLE themes(id INTEGER PRIMARY KEY, key TEXT, n INTEGER);
CREATE TABLE bands(rating INTEGER PRIMARY KEY, first_id INTEGER, last_id INTEGER);
CREATE TABLE stats(bucket INTEGER, theme INTEGER, n INTEGER, PRIMARY KEY(bucket, theme)) WITHOUT ROWID;
""")
bands = {}
def gen():
    for i, r in enumerate(rows, 1):
        k, lid, fen, moves, pop, plays, a, b = r.split("\t")
        rating = int(k[:5])
        if rating in bands: bands[rating][1] = i
        else: bands[rating] = [i, i]
        yield i, lid, fen, moves, rating, int(pop), int(plays), int(a), int(b)
db.executemany("INSERT INTO puzzles VALUES(?,?,?,?,?,?,?,?,?)", gen())
db.executemany("INSERT INTO themes VALUES(?,?,?)", [(i, t, theme_count[t]) for t, i in theme_ids.items()])
db.executemany("INSERT INTO bands VALUES(?,?,?)", [(r, a, b) for r, (a, b) in sorted(bands.items())])
db.executemany("INSERT INTO stats VALUES(?,?,?)", [(b, t, n) for (b, t), n in stats.items()])
db.commit(); db.close()
os.replace(tmp, dst)
print("fini", len(rows), "puzzles", len(theme_ids), "thèmes", round(os.path.getsize(dst) / 1e6), "Mo", round(time.time() - t0), "s")
