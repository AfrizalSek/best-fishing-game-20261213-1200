// The 24 local sea species of BAGAN MALAM.
// depth: 0 permukaan, 1 tengah, 2 dalam. bait: preferred bait id.
// fight: 1 (jinak) .. 10 (liar). price: koin per kg.
// body: drawing recipe — len (body length factor), hgt (height factor),
// pattern: 'stripe' | 'spot' | 'band' | 'plain' | 'fin'

export const DEPTHS = [
  { id: 0, name: 'Permukaan', note: 'ikan kecil bergerombol di cahaya' },
  { id: 1, name: 'Tengah', note: 'ikan buruan sedang' },
  { id: 2, name: 'Dalam', note: 'raksasa karang & laut dalam' },
];

export const BAITS = [
  { id: 'teri', name: 'Ikan Teri', price: 0, note: 'umpan dasar, semua ikan mau' },
  { id: 'udang', name: 'Udang Kecil', price: 15, note: 'favorit ikan tengah' },
  { id: 'cumi', name: 'Cumi Potong', price: 30, note: 'menarik ikan dalam' },
  { id: 'kembung', name: 'Kembung Segar', price: 50, note: 'umpan raksasa' },
];

export const GEAR = [
  { id: 'senar', name: 'Senar Kuat', price: 120, note: 'zona aman tegangan +30%' },
  { id: 'reel', name: 'Reel Cepat', price: 180, note: 'gulung 40% lebih cepat' },
  { id: 'lampu', name: 'Lampu Terang', price: 150, note: 'ikan datang lebih cepat' },
  { id: 'joran', name: 'Joran Panjang', price: 220, note: 'ikan dalam lebih sering' },
  { id: 'kail', name: 'Kail Baja', price: 160, note: 'jendela sentak lebih lebar' },
  { id: 'ember', name: 'Ember Besar', price: 90, note: 'target harian +bonus 20%' },
];

export const SPECIES = [
  // --- Permukaan (depth 0) ---
  { name: 'Teri Nasi', depth: 0, bait: 'teri', wMin: 0.02, wMax: 0.08, price: 40, fight: 1, rare: 1, c1: '#cfd8dc', c2: '#78909c', len: 0.7, hgt: 0.16, pattern: 'plain' },
  { name: 'Selar Kuning', depth: 0, bait: 'teri', wMin: 0.1, wMax: 0.35, price: 60, fight: 2, rare: 1, c1: '#ffe082', c2: '#8d9e6b', len: 0.85, hgt: 0.2, pattern: 'stripe' },
  { name: 'Tembang', depth: 0, bait: 'teri', wMin: 0.08, wMax: 0.3, price: 55, fight: 2, rare: 1, c1: '#b0bec5', c2: '#546e7a', len: 0.8, hgt: 0.22, pattern: 'spot' },
  { name: 'Layang', depth: 0, bait: 'teri', wMin: 0.15, wMax: 0.5, price: 70, fight: 3, rare: 1, c1: '#90caf9', c2: '#37474f', len: 0.9, hgt: 0.18, pattern: 'stripe' },
  { name: 'Kembung', depth: 0, bait: 'udang', wMin: 0.2, wMax: 0.6, price: 85, fight: 3, rare: 2, c1: '#80cbc4', c2: '#2e5f5a', len: 0.85, hgt: 0.24, pattern: 'band' },
  { name: 'Julung-Julung', depth: 0, bait: 'teri', wMin: 0.05, wMax: 0.2, price: 65, fight: 2, rare: 2, c1: '#a5d6a7', c2: '#33691e', len: 1.0, hgt: 0.1, pattern: 'plain' },
  { name: 'Cendro', depth: 0, bait: 'udang', wMin: 0.3, wMax: 0.9, price: 95, fight: 4, rare: 2, c1: '#b39ddb', c2: '#4527a0', len: 1.1, hgt: 0.12, pattern: 'plain' },
  { name: 'Belanak', depth: 0, bait: 'teri', wMin: 0.25, wMax: 0.8, price: 75, fight: 3, rare: 2, c1: '#d7ccc8', c2: '#6d4c41', len: 0.85, hgt: 0.2, pattern: 'band' },
  // --- Tengah (depth 1) ---
  { name: 'Tongkol', depth: 1, bait: 'udang', wMin: 0.8, wMax: 2.5, price: 110, fight: 5, rare: 2, c1: '#64b5f6', c2: '#0d2f57', len: 0.95, hgt: 0.26, pattern: 'stripe' },
  { name: 'Baronang', depth: 1, bait: 'udang', wMin: 0.4, wMax: 1.2, price: 130, fight: 4, rare: 3, c1: '#fff59d', c2: '#7a6a1f', len: 0.7, hgt: 0.34, pattern: 'spot' },
  { name: 'Kakap Putih', depth: 1, bait: 'udang', wMin: 1.0, wMax: 3.5, price: 150, fight: 5, rare: 3, c1: '#eceff1', c2: '#607d8b', len: 0.9, hgt: 0.3, pattern: 'plain' },
  { name: 'Kerapu Lumpur', depth: 1, bait: 'cumi', wMin: 0.8, wMax: 2.8, price: 160, fight: 5, rare: 3, c1: '#a1887f', c2: '#4e342e', len: 0.8, hgt: 0.32, pattern: 'spot' },
  { name: 'Ekor Kuning', depth: 1, bait: 'udang', wMin: 0.6, wMax: 1.8, price: 140, fight: 5, rare: 3, c1: '#fff176', c2: '#1565c0', len: 0.85, hgt: 0.28, pattern: 'stripe' },
  { name: 'Kuwe', depth: 1, bait: 'cumi', wMin: 1.2, wMax: 4.0, price: 145, fight: 6, rare: 3, c1: '#b0bec5', c2: '#263238', len: 0.8, hgt: 0.4, pattern: 'plain' },
  { name: 'Tenggiri', depth: 1, bait: 'kembung', wMin: 1.5, wMax: 5.0, price: 170, fight: 7, rare: 4, c1: '#90a4ae', c2: '#102a43', len: 1.05, hgt: 0.22, pattern: 'band' },
  { name: 'Kurisi', depth: 1, bait: 'udang', wMin: 0.3, wMax: 1.0, price: 120, fight: 4, rare: 3, c1: '#ef9a9a', c2: '#8e2434', len: 0.8, hgt: 0.26, pattern: 'stripe' },
  // --- Dalam (depth 2) ---
  { name: 'Kakap Merah', depth: 2, bait: 'cumi', wMin: 2.0, wMax: 6.5, price: 220, fight: 7, rare: 4, c1: '#ef5350', c2: '#7f1010', len: 0.95, hgt: 0.34, pattern: 'plain' },
  { name: 'Kerapu Macan', depth: 2, bait: 'cumi', wMin: 2.5, wMax: 8.0, price: 260, fight: 8, rare: 5, c1: '#ffcc80', c2: '#5d3410', len: 0.9, hgt: 0.36, pattern: 'spot' },
  { name: 'Kerapu Tikus', depth: 2, bait: 'kembung', wMin: 3.0, wMax: 9.0, price: 320, fight: 8, rare: 6, c1: '#d7ccc8', c2: '#3e2723', len: 0.85, hgt: 0.38, pattern: 'spot' },
  { name: 'Tuna Sirip Kuning', depth: 2, bait: 'kembung', wMin: 4.0, wMax: 12.0, price: 240, fight: 9, rare: 5, c1: '#fdd835', c2: '#0d2f57', len: 1.0, hgt: 0.3, pattern: 'fin' },
  { name: 'Pari Kembang', depth: 2, bait: 'cumi', wMin: 3.0, wMax: 10.0, price: 200, fight: 7, rare: 5, c1: '#a1887f', c2: '#37474f', len: 0.75, hgt: 0.5, pattern: 'spot' },
  { name: 'Cakalang', depth: 2, bait: 'kembung', wMin: 2.0, wMax: 6.0, price: 190, fight: 8, rare: 4, c1: '#7986cb', c2: '#1a237e', len: 0.95, hgt: 0.28, pattern: 'band' },
  { name: 'Hiu Karang', depth: 2, bait: 'kembung', wMin: 5.0, wMax: 15.0, price: 280, fight: 10, rare: 7, c1: '#90a4ae', c2: '#263238', len: 1.15, hgt: 0.26, pattern: 'fin' },
  { name: 'Marlin Biru', depth: 2, bait: 'kembung', wMin: 8.0, wMax: 25.0, price: 400, fight: 10, rare: 9, c1: '#42a5f5', c2: '#0a1f44', len: 1.25, hgt: 0.24, pattern: 'fin' },
];

// --- Danau Vulkanik (senja, air tawar) ------------------------------------
export const SPECIES_DANAU = [
  { name: 'Wader Pari', depth: 0, bait: 'teri', wMin: 0.03, wMax: 0.15, price: 45, fight: 1, rare: 1, c1: '#d7e8c8', c2: '#5a7a3a', len: 0.8, hgt: 0.18, pattern: 'stripe' },
  { name: 'Sepat Rawa', depth: 0, bait: 'teri', wMin: 0.02, wMax: 0.1, price: 40, fight: 1, rare: 1, c1: '#cfd8dc', c2: '#546e7a', len: 0.7, hgt: 0.3, pattern: 'band' },
  { name: 'Nilem', depth: 0, bait: 'teri', wMin: 0.1, wMax: 0.4, price: 60, fight: 2, rare: 2, c1: '#e8dcc8', c2: '#8a6d3b', len: 0.85, hgt: 0.24, pattern: 'plain' },
  { name: 'Betok', depth: 0, bait: 'udang', wMin: 0.1, wMax: 0.35, price: 70, fight: 3, rare: 2, c1: '#a5b08a', c2: '#3e4a26', len: 0.75, hgt: 0.32, pattern: 'band' },
  { name: 'Mujair', depth: 1, bait: 'udang', wMin: 0.3, wMax: 1.2, price: 110, fight: 4, rare: 2, c1: '#b8c4c8', c2: '#37474f', len: 0.8, hgt: 0.34, pattern: 'band' },
  { name: 'Nila Merah', depth: 1, bait: 'udang', wMin: 0.4, wMax: 1.6, price: 130, fight: 4, rare: 3, c1: '#ef9a9a', c2: '#8e2434', len: 0.8, hgt: 0.34, pattern: 'plain' },
  { name: 'Gurame', depth: 1, bait: 'cumi', wMin: 1.0, wMax: 3.2, price: 180, fight: 6, rare: 4, c1: '#c8b88a', c2: '#5d4a1f', len: 0.85, hgt: 0.38, pattern: 'band' },
  { name: 'Patin', depth: 1, bait: 'kembung', wMin: 1.5, wMax: 4.5, price: 150, fight: 6, rare: 3, c1: '#b0bec5', c2: '#455a64', len: 1.0, hgt: 0.24, pattern: 'plain' },
  { name: 'Lele Dumbo', depth: 2, bait: 'cumi', wMin: 1.0, wMax: 4.0, price: 140, fight: 7, rare: 3, c1: '#78909c', c2: '#263238', len: 1.05, hgt: 0.2, pattern: 'plain' },
  { name: 'Gabus', depth: 2, bait: 'cumi', wMin: 1.0, wMax: 3.5, price: 200, fight: 7, rare: 4, c1: '#a1887f', c2: '#3e2723', len: 1.1, hgt: 0.18, pattern: 'spot' },
  { name: 'Baung', depth: 2, bait: 'kembung', wMin: 2.0, wMax: 6.0, price: 220, fight: 8, rare: 5, c1: '#90a4ae', c2: '#37474f', len: 1.0, hgt: 0.24, pattern: 'plain' },
  { name: 'Belida', depth: 2, bait: 'kembung', wMin: 3.0, wMax: 8.0, price: 380, fight: 9, rare: 8, c1: '#d7ccc8', c2: '#4e342e', len: 1.15, hgt: 0.16, pattern: 'spot' },
];

// --- Muara Sungai (pagi berkabut, payau) ------------------------------------
export const SPECIES_MUARA = [
  { name: 'Belanak Muara', depth: 0, bait: 'teri', wMin: 0.2, wMax: 0.7, price: 75, fight: 3, rare: 1, c1: '#d7ccc8', c2: '#6d4c41', len: 0.85, hgt: 0.2, pattern: 'band' },
  { name: 'Kiper', depth: 0, bait: 'teri', wMin: 0.08, wMax: 0.3, price: 65, fight: 2, rare: 2, c1: '#b8c8a8', c2: '#4a5d3a', len: 0.7, hgt: 0.36, pattern: 'spot' },
  { name: 'Serinding', depth: 0, bait: 'teri', wMin: 0.05, wMax: 0.2, price: 55, fight: 2, rare: 1, c1: '#efb0a8', c2: '#8e3b30', len: 0.8, hgt: 0.22, pattern: 'plain' },
  { name: 'Lidah Pasir', depth: 0, bait: 'udang', wMin: 0.15, wMax: 0.5, price: 80, fight: 3, rare: 2, c1: '#c8bfa8', c2: '#6d5c3a', len: 1.0, hgt: 0.12, pattern: 'spot' },
  { name: 'Bandeng', depth: 1, bait: 'udang', wMin: 0.5, wMax: 2.0, price: 140, fight: 5, rare: 2, c1: '#eceff1', c2: '#607d8b', len: 0.95, hgt: 0.22, pattern: 'plain' },
  { name: 'Kakap Muara', depth: 1, bait: 'udang', wMin: 1.0, wMax: 3.5, price: 170, fight: 5, rare: 3, c1: '#e8ecec', c2: '#546e7a', len: 0.9, hgt: 0.3, pattern: 'plain' },
  { name: 'Sembilang', depth: 1, bait: 'cumi', wMin: 0.8, wMax: 2.5, price: 150, fight: 6, rare: 3, c1: '#8d6e63', c2: '#3e2723', len: 1.0, hgt: 0.2, pattern: 'plain' },
  { name: 'Manyung Muda', depth: 1, bait: 'cumi', wMin: 1.2, wMax: 3.5, price: 170, fight: 6, rare: 4, c1: '#a1887f', c2: '#4e342e', len: 1.05, hgt: 0.22, pattern: 'plain' },
  { name: 'Manyung', depth: 2, bait: 'kembung', wMin: 2.5, wMax: 7.0, price: 230, fight: 8, rare: 5, c1: '#90a4ae', c2: '#263238', len: 1.1, hgt: 0.24, pattern: 'plain' },
  { name: 'Pari Muara', depth: 2, bait: 'cumi', wMin: 3.0, wMax: 9.0, price: 210, fight: 7, rare: 5, c1: '#a8a29a', c2: '#37474f', len: 0.75, hgt: 0.5, pattern: 'spot' },
  { name: 'Sidat', depth: 2, bait: 'cumi', wMin: 1.5, wMax: 5.0, price: 300, fight: 8, rare: 6, c1: '#6d7a5a', c2: '#2e3620', len: 1.2, hgt: 0.12, pattern: 'plain' },
  { name: 'Kakap Barramundi', depth: 2, bait: 'kembung', wMin: 4.0, wMax: 12.0, price: 360, fight: 9, rare: 7, c1: '#cfd8dc', c2: '#37474f', len: 1.0, hgt: 0.3, pattern: 'plain' },
];

// --- Places: each with its own palette, session clock and species ----------
export const PLACES = [
  {
    id: 'bagan', name: 'BAGAN MALAM', sub: 'Bagan Laut · malam petromaks',
    session: { start: 19 * 60, end: 28 * 60, label: 'Malam' },
    species: SPECIES,
    rareName: 'Marlin Biru',
    theme: {
      sky: ['#040a26', '#0a2140', '#1a5878'], sea: ['#154e74', '#0c3557', '#082a49'],
      bands: [['#175d86', '#114a6e', '#0e4066'], ['#0e3d63', '#0a2f52', '#082a49'], ['#082544', '#051a33', '#041426']],
      celestial: 'moon', silhouette: 'island', stars: true, fog: 0,
      cone: '255,196,80', glitter: '#ffd98a', deck: 'bagan', lamps: 2,
    },
  },
  {
    id: 'danau', name: 'DANAU VULKANIK', sub: 'Danau Vulkanik · senja tenang',
    session: { start: 16 * 60 + 30, end: 21 * 60 + 30, label: 'Senja' },
    species: SPECIES_DANAU,
    rareName: 'Belida',
    theme: {
      sky: ['#2b1b4d', '#7a2e5a', '#e8763a'], sea: ['#8a5570', '#54365e', '#2e2547'],
      bands: [['#5e4470', '#46355e', '#382c52'], ['#3c2f55', '#2c2447', '#221b3a'], ['#241c3d', '#181230', '#100c24']],
      celestial: 'sunset', silhouette: 'volcano', stars: false, fog: 0.12,
      cone: '255,160,90', glitter: '#ffb27a', deck: 'dock', lamps: 1,
    },
  },
  {
    id: 'muara', name: 'MUARA PAGI', sub: 'Muara Sungai · pagi berkabut',
    session: { start: 5 * 60, end: 10 * 60, label: 'Pagi' },
    species: SPECIES_MUARA,
    rareName: 'Kakap Barramundi',
    theme: {
      sky: ['#7e97a6', '#aebfb8', '#d9e4d2'], sea: ['#648276', '#4a665c', '#33504a'],
      bands: [['#51705f', '#3f5c4f', '#354f45'], ['#3a5648', '#2d463c', '#243a32'], ['#263e35', '#1b2f29', '#14241f']],
      celestial: 'palesun', silhouette: 'mangrove', stars: false, fog: 0.55,
      cone: '220,235,200', glitter: '#e6f0d8', deck: 'bank', lamps: 0,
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

export function speciesIndex(sp) {
  return ALL_SPECIES.indexOf(sp);
}
