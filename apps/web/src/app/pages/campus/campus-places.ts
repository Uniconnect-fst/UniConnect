/**
 * Lieux du plan du campus (`public/campus/fst-plan.png`, fond OpenStreetMap, 1792 × 1536 px).
 *
 * Pour ajouter un lieu : une ligne ci-dessous. `x` et `y` sont la position du centre du bâtiment sur l'image,
 * en pixels ; `aliases` sont les écritures qu'on trouve dans le lieu d'un événement (« Amphi A », « Salle S… »),
 * sans tenir compte des accents ni de la casse, pour lister ici les événements qui s'y tiennent.
 */
export const PLAN_SIZE = { width: 1792, height: 1536 } as const;

export interface CampusPlace {
  id: string;
  name: string;
  kind: string;
  /** Centre du bâtiment sur l'image (pixels). */
  x: number;
  y: number;
  aliases: readonly string[];
}

export const CAMPUS_PLACES: readonly CampusPlace[] = [
  { id: 'nouveau-departement', name: 'Nouveau département', kind: 'Département', x: 277, y: 157, aliases: ['nouveau departement'] },
  { id: 'centre-micro', name: 'Centre micro', kind: 'Informatique', x: 216, y: 508, aliases: ['centre micro'] },
  { id: 'cycle-preparatoire', name: 'Salles de cycle préparatoire', kind: 'Salles de cours', x: 402, y: 515, aliases: ['cycle preparatoire', 'salles cp'] },
  { id: 'salles-me', name: 'Salles d’enseignement « ME »', kind: 'Salles de cours', x: 690, y: 500, aliases: ['salle me', 'salles me'] },
  { id: 'amphi-math-1', name: 'Amphi math 1', kind: 'Amphithéâtre', x: 828, y: 513, aliases: ['amphi math 1', 'amphi math1'] },
  { id: 'amphi-math-2', name: 'Amphi math 2', kind: 'Amphithéâtre', x: 828, y: 683, aliases: ['amphi math 2', 'amphi math2'] },
  { id: 'salles-s', name: 'Salles d’enseignement « S »', kind: 'Salles de cours', x: 698, y: 710, aliases: ['salle s ', 'salles s '] },
  { id: 'place-rouge', name: 'Place rouge', kind: 'Espace extérieur', x: 560, y: 535, aliases: ['place rouge'] },
  { id: 'amphi-abc', name: 'Amphis A, B et C', kind: 'Amphithéâtre', x: 210, y: 695, aliases: ['amphi a', 'amphi b', 'amphi c'] },
  { id: 'administration', name: 'Administration centrale', kind: 'Administration', x: 404, y: 698, aliases: ['administration'] },
  { id: 'espace-clubs', name: 'Espace des clubs', kind: 'Vie étudiante', x: 357, y: 1030, aliases: ['espace des clubs', 'salle des clubs'] },
];
