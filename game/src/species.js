// BAGAN MALAM 3D — 48 species across 3 places, rarity tiers,
// scarce-coin economy (Ahmad: koin sulit didapat, toko masuk akal).
//
// tier: 0 Umum · 1 Langka · 2 Super Langka · 3 Legenda.
// Higher tiers spawn far less often and roll heavier weights.
// price: base value per kg before COIN_RATE scaling in state.js.
// body recipe for the 3D fish builder: len/hgt shape factors,
// pattern drives fin/spot/stripe detail, c1 belly / c2 back colors.

export const TIERS = [
  { id: 0, name: 'Umum', stars: 1, color: '#b8c8d0', spawn: 100, weightMul: 1.0 },
  { id: 1, name: 'Langka', stars: 2, color: '#7fd08a', spawn: 16, weightMul: 1.15 },
  { id: 2, name: 'Super Langka', stars: 3, color: '#6ab8ff', spawn: 2.6, weightMul: 1.35 },
  { id: 3, name: 'Legenda', stars: 4, color: '#ffc94d', spawn: 0.3, weightMul: 1.6 },
];

export function tierOf(sp) {
  return TIERS[sp.tier];
}

export const DEPTHS = [
  { id: 0, name: 'Permukaan' },
  { id: 1, name: 'Tengah' },
  { id: 2, name: 'Dalam' },
];

// Bait prices are per pack of 3, shown on the shop buy buttons.
// Coins are scarce: basic bait is cheap but still felt, premium
// bait is a real investment (Ahmad: harga umpan tampil jelas).
export const BAITS = [
  { id: 'teri', name: 'Ikan Teri', price: 3, note: 'umpan dasar' },
  { id: 'udang', name: 'Udang Kecil', price: 8, note: 'favorit ikan tengah' },
  { id: 'cumi', name: 'Cumi Potong', price: 18, note: 'menarik ikan dalam' },
  { id: 'kembung', name: 'Kembung Segar', price: 32, note: 'umpan raksasa' },
];

// Gear prices lowered by 500 each (Ahmad: jangan mahal-mahal).
// The priciest rod still takes several sessions at ~480 coins.
export const GEAR = [
  { id: 'ember', name: 'Ember Besar', price: 200, note: 'target sesi +bonus 20%' },
  { id: 'senar', name: 'Senar Kuat', price: 500, note: 'zona aman tegangan +30%' },
  { id: 'lampu', name: 'Lampu Terang', price: 800, note: 'ikan datang lebih cepat' },
  { id: 'kail', name: 'Kail Baja', price: 1000, note: 'jendela sentak lebih lebar' },
  { id: 'reel', name: 'Reel Cepat', price: 1200, note: 'gulung 40% lebih cepat' },
  { id: 'joran', name: 'Joran Panjang', price: 1700, note: 'ikan langka lebih sering' },
];

function sp(name, depth, bait, wMin, wMax, price, fight, tier, c1, c2, len, hgt, pattern) {
  return { name, depth, bait, wMin, wMax, price, fight, tier, c1, c2, len, hgt, pattern };
}

// --- Bagan Laut (malam) -----------------------------------------------------
export const SPECIES = [
  sp('Teri Nasi', 0, 'teri', 0.02, 0.08, 40, 1, 0, '#cfd8dc', '#78909c', 0.7, 0.16, 'plain'),
  sp('Selar Kuning', 0, 'teri', 0.1, 0.35, 60, 2, 0, '#ffe082', '#8d9e6b', 0.85, 0.2, 'stripe'),
  sp('Tembang', 0, 'teri', 0.08, 0.3, 55, 2, 0, '#b0bec5', '#546e7a', 0.8, 0.22, 'spot'),
  sp('Layang', 0, 'teri', 0.15, 0.5, 70, 3, 0, '#90caf9', '#37474f', 0.9, 0.18, 'stripe'),
  sp('Kembung', 0, 'udang', 0.2, 0.6, 85, 3, 1, '#80cbc4', '#2e5f5a', 0.85, 0.24, 'band'),
  sp('Julung-Julung', 0, 'teri', 0.05, 0.2, 65, 2, 1, '#a5d6a7', '#33691e', 1.0, 0.1, 'plain'),
  sp('Cendro', 0, 'udang', 0.3, 0.9, 95, 4, 1, '#b39ddb', '#4527a0', 1.1, 0.12, 'plain'),
  sp('Belanak', 0, 'teri', 0.25, 0.8, 75, 3, 0, '#d7ccc8', '#6d4c41', 0.85, 0.2, 'band'),
  sp('Tongkol', 1, 'udang', 0.8, 2.5, 110, 5, 0, '#64b5f6', '#0d2f57', 0.95, 0.26, 'stripe'),
  sp('Baronang', 1, 'udang', 0.4, 1.2, 130, 4, 1, '#fff59d', '#7a6a1f', 0.7, 0.34, 'spot'),
  sp('Kakap Putih', 1, 'udang', 1.0, 3.5, 150, 5, 1, '#eceff1', '#607d8b', 0.9, 0.3, 'plain'),
  sp('Kerapu Lumpur', 1, 'cumi', 0.8, 2.8, 160, 5, 1, '#a1887f', '#4e342e', 0.8, 0.32, 'spot'),
  sp('Ekor Kuning', 1, 'udang', 0.6, 1.8, 140, 5, 1, '#fff176', '#1565c0', 0.85, 0.28, 'stripe'),
  sp('Kuwe', 1, 'cumi', 1.2, 4.0, 145, 6, 1, '#b0bec5', '#263238', 0.8, 0.4, 'plain'),
  sp('Tenggiri', 1, 'kembung', 1.5, 5.0, 170, 7, 2, '#90a4ae', '#102a43', 1.05, 0.22, 'band'),
  sp('Kurisi', 1, 'udang', 0.3, 1.0, 120, 4, 0, '#ef9a9a', '#8e2434', 0.8, 0.26, 'stripe'),
  sp('Kakap Merah', 2, 'cumi', 2.0, 6.5, 220, 7, 2, '#ef5350', '#7f1010', 0.95, 0.34, 'plain'),
  sp('Kerapu Macan', 2, 'cumi', 2.5, 8.0, 260, 8, 2, '#ffcc80', '#5d3410', 0.9, 0.36, 'spot'),
  sp('Kerapu Tikus', 2, 'kembung', 3.0, 9.0, 320, 8, 3, '#d7ccc8', '#3e2723', 0.85, 0.38, 'spot'),
  sp('Tuna Sirip Kuning', 2, 'kembung', 4.0, 12.0, 240, 9, 2, '#fdd835', '#0d2f57', 1.0, 0.3, 'fin'),
  sp('Pari Kembang', 2, 'cumi', 3.0, 10.0, 200, 7, 2, '#a1887f', '#37474f', 0.75, 0.5, 'spot'),
  sp('Cakalang', 2, 'kembung', 2.0, 6.0, 190, 8, 2, '#7986cb', '#1a237e', 0.95, 0.28, 'band'),
  sp('Hiu Karang', 2, 'kembung', 5.0, 15.0, 280, 10, 3, '#90a4ae', '#263238', 1.15, 0.26, 'fin'),
  sp('Marlin Biru', 2, 'kembung', 8.0, 25.0, 400, 10, 3, '#42a5f5', '#0a1f44', 1.25, 0.24, 'fin'),
];

// --- Danau Vulkanik (senja) -------------------------------------------------
export const SPECIES_DANAU = [
  sp('Wader Pari', 0, 'teri', 0.03, 0.15, 45, 1, 0, '#d7e8c8', '#5a7a3a', 0.8, 0.18, 'stripe'),
  sp('Sepat Rawa', 0, 'teri', 0.02, 0.1, 40, 1, 0, '#cfd8dc', '#546e7a', 0.7, 0.3, 'band'),
  sp('Nilem', 0, 'teri', 0.1, 0.4, 60, 2, 1, '#e8dcc8', '#8a6d3b', 0.85, 0.24, 'plain'),
  sp('Betok', 0, 'udang', 0.1, 0.35, 70, 3, 1, '#a5b08a', '#3e4a26', 0.75, 0.32, 'band'),
  sp('Mujair', 1, 'udang', 0.3, 1.2, 110, 4, 1, '#b8c4c8', '#37474f', 0.8, 0.34, 'band'),
  sp('Nila Merah', 1, 'udang', 0.4, 1.6, 130, 4, 1, '#ef9a9a', '#8e2434', 0.8, 0.34, 'plain'),
  sp('Gurame', 1, 'cumi', 1.0, 3.2, 180, 6, 2, '#c8b88a', '#5d4a1f', 0.85, 0.38, 'band'),
  sp('Patin', 1, 'kembung', 1.5, 4.5, 150, 6, 1, '#b0bec5', '#455a64', 1.0, 0.24, 'plain'),
  sp('Lele Dumbo', 2, 'cumi', 1.0, 4.0, 140, 7, 1, '#78909c', '#263238', 1.05, 0.2, 'plain'),
  sp('Gabus', 2, 'cumi', 1.0, 3.5, 200, 7, 2, '#a1887f', '#3e2723', 1.1, 0.18, 'spot'),
  sp('Baung', 2, 'kembung', 2.0, 6.0, 220, 8, 2, '#90a4ae', '#37474f', 1.0, 0.24, 'plain'),
  sp('Belida', 2, 'kembung', 3.0, 8.0, 380, 9, 3, '#d7ccc8', '#4e342e', 1.15, 0.16, 'spot'),
];

// --- Muara Sungai (pagi berkabut) -------------------------------------------
export const SPECIES_MUARA = [
  sp('Belanak Muara', 0, 'teri', 0.2, 0.7, 75, 3, 0, '#d7ccc8', '#6d4c41', 0.85, 0.2, 'band'),
  sp('Kiper', 0, 'teri', 0.08, 0.3, 65, 2, 1, '#b8c8a8', '#4a5d3a', 0.7, 0.36, 'spot'),
  sp('Serinding', 0, 'teri', 0.05, 0.2, 55, 2, 0, '#efb0a8', '#8e3b30', 0.8, 0.22, 'plain'),
  sp('Lidah Pasir', 0, 'udang', 0.15, 0.5, 80, 3, 1, '#c8bfa8', '#6d5c3a', 1.0, 0.12, 'spot'),
  sp('Bandeng', 1, 'udang', 0.5, 2.0, 140, 5, 1, '#eceff1', '#607d8b', 0.95, 0.22, 'plain'),
  sp('Kakap Muara', 1, 'udang', 1.0, 3.5, 170, 5, 1, '#e8ecec', '#546e7a', 0.9, 0.3, 'plain'),
  sp('Sembilang', 1, 'cumi', 0.8, 2.5, 150, 6, 1, '#8d6e63', '#3e2723', 1.0, 0.2, 'plain'),
  sp('Manyung Muda', 1, 'cumi', 1.2, 3.5, 170, 6, 2, '#a1887f', '#4e342e', 1.05, 0.22, 'plain'),
  sp('Manyung', 2, 'kembung', 2.5, 7.0, 230, 8, 2, '#90a4ae', '#263238', 1.1, 0.24, 'plain'),
  sp('Pari Muara', 2, 'cumi', 3.0, 9.0, 210, 7, 2, '#a8a29a', '#37474f', 0.75, 0.5, 'spot'),
  sp('Sidat', 2, 'cumi', 1.5, 5.0, 300, 8, 3, '#6d7a5a', '#2e3620', 1.2, 0.12, 'plain'),
  sp('Kakap Barramundi', 2, 'kembung', 4.0, 12.0, 360, 9, 3, '#cfd8dc', '#37474f', 1.0, 0.3, 'plain'),
];

// --- Places: palette + light rig for the 3D scene ---------------------------
export const PLACES = [
  {
    id: 'bagan', name: 'BAGAN MALAM', sub: 'Bagan Laut · malam',
    session: { start: 19 * 60, end: 28 * 60, label: 'Malam' },
    species: SPECIES,
    scene: {
      skyTop: '#04102e', skyMid: '#0a2a52', skyBot: '#1c5a80',
      water: '#0d3d63', waterDeep: '#06223d', fog: '#0a2c4e', fogNear: 30, fogFar: 160,
      sunColor: '#bcd8ff', sunIntensity: 0.9, sunPos: [-28, 34, -80],
      hemiSky: '#33507a', hemiGround: '#0a1a2c', hemiIntensity: 0.55,
      lampColor: '#ffc46b', lampIntensity: 2.2, stars: true, celestial: 'moon',
      silhouette: 'island', silhouetteColor: '#081a30',
    },
  },
  {
    id: 'danau', name: 'DANAU VULKANIK', sub: 'Danau Vulkanik · senja',
    session: { start: 16 * 60 + 30, end: 21 * 60 + 30, label: 'Senja' },
    species: SPECIES_DANAU,
    scene: {
      skyTop: '#2b1b4d', skyMid: '#8a3560', skyBot: '#f08a44',
      water: '#4a3560', waterDeep: '#241a3d', fog: '#6a4258', fogNear: 26, fogFar: 150,
      sunColor: '#ffb27a', sunIntensity: 1.5, sunPos: [-14, 7, -90],
      hemiSky: '#7a5a8a', hemiGround: '#241a33', hemiIntensity: 0.5,
      lampColor: '#ffa05a', lampIntensity: 0.7, stars: false, celestial: 'sunset',
      silhouette: 'volcano', silhouetteColor: '#241433',
    },
  },
  {
    id: 'muara', name: 'MUARA PAGI', sub: 'Muara Sungai · pagi berkabut',
    session: { start: 5 * 60, end: 10 * 60, label: 'Pagi' },
    species: SPECIES_MUARA,
    scene: {
      skyTop: '#7e97a6', skyMid: '#aebfb8', skyBot: '#e2ecd6',
      water: '#4a665c', waterDeep: '#243a32', fog: '#b9cabd', fogNear: 10, fogFar: 80,
      sunColor: '#fff3d0', sunIntensity: 1.1, sunPos: [20, 16, -80],
      hemiSky: '#c8d8c8', hemiGround: '#33504a', hemiIntensity: 0.75,
      lampColor: '#e8f0d0', lampIntensity: 0.0, stars: false, celestial: 'palesun',
      silhouette: 'mangrove', silhouetteColor: '#4a6355',
    },
  },
];

export const ALL_SPECIES = [...SPECIES, ...SPECIES_DANAU, ...SPECIES_MUARA];

export function placeById(id) {
  return PLACES.find((p) => p.id === id) || PLACES[0];
}

export function speciesOfPlace(placeId) {
  return placeById(placeId).species;
}

export function speciesByDepth(depth, placeId = 'bagan') {
  return speciesOfPlace(placeId).filter((s) => s.depth === depth);
}

export function speciesByName(name) {
  return ALL_SPECIES.find((s) => s.name === name) || null;
}

// Book completion: a place is finished when every species in it
// has been caught at least once; all three finished = game TAMAT.
export function placeProgress(profile, placeId) {
  const list = speciesOfPlace(placeId);
  const caught = list.filter((s) => profile.caughtAll.includes(s.name)).length;
  return { caught, total: list.length, done: caught === list.length };
}

export function gameComplete(profile) {
  return PLACES.every((p) => placeProgress(profile, p.id).done);
}
