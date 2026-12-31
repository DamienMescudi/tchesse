# Tournoi, classement, examen face aux vrais joueurs, puis le bilan (bilan.json). bash tournoi.sh [parties entre voisins] [graine]
set -e
export PYTHONUTF8=1
[ -d node_modules ] || npm install --silent
[ -f cerveau.mjs ] || bash lier.sh
python tournoi.py plan ${1:-240} ${2:-50000001}
node duel.mjs tournoi.plan.json tournoi
python classer.py tournoi.jsonl
node devine.mjs controle.jsonl > devine.json
python tournoi.py bilan
python juger.py controle.json soi.json
node decrire.mjs controle.jsonl df 8 suivi & node decrire.mjs tournoi.soi.jsonl dt 8 suivi & wait
python detecteur.py df dt instinct.pt
python logique.py df dt
node --max-old-space-size=16000 bilan.mjs bilan.plan.json
rm -f df.* dt.* tournoi.pos.jsonl tournoi.soi.jsonl tournoi.duels.jsonl soi.json *.plan.json
