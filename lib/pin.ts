/**
 * Com es comporten els dos elements de la cantonada dreta (cercle DUBTES i
 * botó A+ LLETRA GRAN).
 *
 * `true`  → van en el flux de la pàgina (position: absolute), a la mateixa
 *           posició de sempre, i es desplacen amb el contingut en fer scroll.
 * `false` → queden clavats a la finestra (position: fixed).
 *
 * És l'únic interruptor: el fan servir la portada i el botó A+, i tots dos
 * elements es mouen sempre junts perquè no es desalineïn.
 */
export const PINS_FOLLOW_SCROLL = true;
