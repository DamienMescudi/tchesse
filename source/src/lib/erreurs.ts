// Les pannes, en clair. Rust n'envoie qu'un code (« chesscom.404 ») ; tout autre texte passe tel quel.
import { t } from './langue.svelte';

const DITS: Record<string, () => string> = {
  'chesscom.404': () => t('This username doesn’t exist on Chess.com.', 'Ce pseudo n’existe pas sur Chess.com.', 'Este usuario no existe en Chess.com.'),
  'chesscom.429': () => t('Chess.com is asking for a break. Try again in a minute.', 'Chess.com demande une pause. Réessaie dans une minute.', 'Chess.com pide una pausa. Inténtalo de nuevo en un minuto.'),
  'chesscom.reseau': () => t('Can’t reach Chess.com. Check your connection.', 'Impossible de joindre Chess.com. Vérifie ta connexion.', 'No se puede conectar con Chess.com. Revisa tu conexión.'),
  'chesscom.illisible': () => t('Chess.com sent an answer that can’t be read.', 'La réponse de Chess.com est illisible.', 'La respuesta de Chess.com no se puede leer.'),
  'chesscom.pseudo': () => t('This doesn’t look like a Chess.com username.', 'Ce pseudo ne ressemble pas à un pseudo Chess.com.', 'Esto no parece un usuario de Chess.com.'),
  'moteur.absent': () => t('Stockfish is missing. Open Settings to download it.', 'Stockfish est introuvable. Va dans Réglages pour le télécharger.', 'Falta Stockfish. Ve a Ajustes para descargarlo.'),
  'moteur.demarrage': () => t('Stockfish stopped while starting.', 'Stockfish s’est arrêté au démarrage.', 'Stockfish se cerró al arrancar.'),
  'moteur.arret': () => t('Stockfish stopped before finishing. Try again.', 'Stockfish s’est arrêté avant la fin. Relance.', 'Stockfish se cerró antes de terminar. Inténtalo de nuevo.'),
  'moteur.position': () => t('This position is not valid.', 'Cette position n’est pas valide.', 'Esta posición no es válida.'),
  'parties.absentes': () => t('The tournament games are missing (data/parties.db).', 'Les parties de tournois sont introuvables (data/parties.db).', 'Faltan las partidas de torneo (data/parties.db).'),
  'puzzles.absents': () => t('The puzzle database is missing (data/puzzles.db).', 'La base de puzzles est introuvable (data/puzzles.db).', 'Falta la base de problemas (data/puzzles.db).'),
  'github.pause': () => t('GitHub is asking for a break. Try again in an hour.', 'GitHub demande une pause. Réessaie dans une heure.', 'GitHub pide una pausa. Inténtalo de nuevo en una hora.'),
  'github.reseau': () => t('Can’t reach GitHub. Check your connection.', 'Impossible de joindre GitHub. Vérifie ta connexion.', 'No se puede conectar con GitHub. Revisa tu conexión.'),
  'github.illisible': () => t('GitHub sent an answer that can’t be read.', 'La réponse de GitHub est illisible.', 'La respuesta de GitHub no se puede leer.'),
  'stockfish.rien': () => t('The latest Stockfish has no file for this PC.', 'La dernière version de Stockfish n’a pas de fichier pour ce PC.', 'La última versión de Stockfish no tiene archivo para este PC.'),
  'github.empreinte': () => t('GitHub gives no fingerprint for this file, so it was not installed.', 'GitHub ne donne pas l’empreinte du fichier : je préfère ne pas l’installer.', 'GitHub no da la huella del archivo, así que no se ha instalado.'),
  'github.coupe': () => t('The download was cut off. Try again.', 'Le téléchargement s’est interrompu. Réessaie.', 'La descarga se ha interrumpido. Inténtalo de nuevo.'),
  'github.faux': () => t('The file received is not the one that was published. Nothing was installed.', 'Le fichier reçu n’est pas celui qui a été publié. Rien n’a été installé.', 'El archivo recibido no es el que se publicó. No se ha instalado nada.'),
  'github.archive': () => t('The downloaded file can’t be read. Nothing was installed.', 'Le fichier téléchargé est illisible. Rien n’a été installé.', 'El archivo descargado no se puede leer. No se ha instalado nada.'),
  'maj.rien': () => t('This update is no longer available.', 'Cette mise à jour n’est plus disponible.', 'Esta actualización ya no está disponible.'),
  'maj.range': () => t('The update couldn’t be saved in the app folder. Check that it isn’t read-only.', 'La mise à jour n’a pas pu être rangée dans le dossier du logiciel. Vérifie qu’il n’est pas en lecture seule.', 'No se ha podido guardar la actualización en la carpeta del programa. Comprueba que no sea de solo lectura.'),
  'stockfish.demarre': () => t('The new Stockfish doesn’t start on this PC. Nothing was changed.', 'Le nouveau Stockfish ne démarre pas sur ce PC. Rien n’a changé.', 'El nuevo Stockfish no arranca en este PC. No se ha cambiado nada.'),
  'stockfish.range': () => t('Stockfish couldn’t be saved in the app folder. Check that it isn’t read-only.', 'Stockfish n’a pas pu être rangé dans le dossier du logiciel. Vérifie qu’il n’est pas en lecture seule.', 'No se ha podido guardar Stockfish en la carpeta del programa. Comprueba que no sea de solo lectura.'),
};

/** Le message à montrer pour une erreur attrapée, quelle qu'en soit l'origine. */
export function lireErreur(e: unknown): string {
  const s = e instanceof Error ? e.message : String(e);
  const http = /^(chesscom|github)\.http:(\d+)$/.exec(s);
  if (http) {
    const qui = http[1] === 'github' ? 'GitHub' : 'Chess.com';
    return t(`${qui} answered with error ${http[2]}.`, `${qui} a répondu avec une erreur ${http[2]}.`, `${qui} respondió con el error ${http[2]}.`);
  }
  return DITS[s.split('|')[0]]?.() ?? s;
}
