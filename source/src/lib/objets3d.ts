// Quel petit objet pour quelle idée. Uniquement dans les tuiles de choix et sur le résultat d'un puzzle.
import type { Motif } from './mesure';

export const OBJET_MOTIF: Record<Motif, string> = { mat: 'o-roi', fourchette: 'o-fourchette', enprise: 'o-cible', clouage: 'o-punaise', enfilade: 'o-brochette', decouverte: 'o-eclair', piegee: 'o-cadenas', defenseur: 'o-bouclier', pion: 'o-couronne', finale: 'o-drapeau' };
const EXACT: Record<string, string> = { fork: 'o-fourchette', pin: 'o-punaise', skewer: 'o-brochette', xRayAttack: 'o-brochette', hangingPiece: 'o-cible', trappedPiece: 'o-cadenas', capturingDefender: 'o-bouclier', deflection: 'o-bouclier', defensiveMove: 'o-bouclier', discoveredAttack: 'o-eclair', discoveredCheck: 'o-eclair', doubleCheck: 'o-eclair', advancedPawn: 'o-couronne', promotion: 'o-couronne', underPromotion: 'o-couronne', sacrifice: 'o-jetons' };
export const objetDe = (theme: string): string | undefined => EXACT[theme] ?? (/mate/i.test(theme) ? 'o-roi' : /endgame/i.test(theme) ? 'o-drapeau' : undefined);
