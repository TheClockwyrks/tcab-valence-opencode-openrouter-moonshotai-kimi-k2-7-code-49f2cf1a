export const W = 1280;
export const H = 720;
export const STATUS_H = 56;
export const BOARD_W = 1000;
export const BOARD_H = H - STATUS_H;
export const PANEL_X = BOARD_W;
export const PANEL_W = W - BOARD_W;

export const COLORS = {
  bg: '#090d13',
  board: '#10171f',
  path: '#22303e',
  flow: '#3d6b8c',
  energy: '#ffcf4a',
  integrity: '#46d6e6',
  atomI: '#7fe0a0',
  atomII: '#6cb6ff',
  shell: '#eaf3ff',
  bond: '#93a6ba',
  inert: '#c4cbd6',
  heavy: '#c7e14a',
  boss: '#a45cff',
  energyDmg: '#4aa6ff',
  emitter: '#8fb9ff',
  kinetic: '#ff8646',
  nuclear: '#ff5470',
  beam: '#c9f24a',
  catalyst: '#e267c8',
  moderator: '#46d6c2',
  alert: '#ff5a52',
  panels: '#121821',
  text: '#e8eef5',
  secondary: '#93a2b2',
  tertiary: '#5d6b7a',
};

export const PATH_RADIUS = 13;
export const TOWER_RADIUS = 14;
export const PLACEMENT_CLEARANCE = 8;

export const TOWER_TYPES = [
  { id: 'emitter',  name: 'Emitter',  dmgType: 'energy',  cost: 70,  range: 100, rate: 1.8, damage: 1, support: false, desc: 'Cheap rapid energy stripper.' },
  { id: 'ionizer',  name: 'Ionizer',  dmgType: 'energy',  cost: 105, range: 110, rate: 3.0, damage: 1, support: false, desc: 'Fast energy fire; great against swarms.' },
  { id: 'cleaver',  name: 'Cleaver',  dmgType: 'kinetic', cost: 150, range: 88,  rate: 1.2, damage: 2, support: false, desc: 'Kinetic opener. x2 vs bonds. Cracks heavies.' },
  { id: 'reactor',  name: 'Reactor',  dmgType: 'nuclear', cost: 240, range: 118, rate: 0.6, damage: 2, support: false, splash: 40, desc: 'Nuclear area blast; hits everything.' },
  { id: 'beam',     name: 'Beam',     dmgType: 'energy',  cost: 300, range: 200, rate: 0.85, damage: 4, support: false, desc: 'Long-range lance. Sees inert natively.' },
  { id: 'catalyst', name: 'Catalyst', dmgType: null,    cost: 165, range: 120, support: true, desc: 'Reveals inert matter and excites (+1 dmg/hit).' },
  { id: 'moderator',name: 'Moderator',dmgType: null,    cost: 150, range: 120, support: true, desc: 'Slows matter in its field. Heavies resist.' },
];

export const BRANCHES = {
  emitter:  { a: { name: 'CHARGED', text: '+2 dmg, energy splash R30' }, b: { name: 'SPREAD', text: '3 targets, +25 range' } },
  ionizer:  { a: { name: 'ARRAY', text: 'x1.5 fire rate, +20 range, detects inert' }, b: { name: 'OVERCHARGE', text: '+1 dmg, arc to nearby atom' } },
  cleaver:  { a: { name: 'REND', text: 'Pierce 2 more, x3 bond bonus' }, b: { name: 'IMPACTOR', text: '+3 vs heavies, splash, slow' } },
  reactor:  { a: { name: 'CHAIN', text: 'Blast radius +34' }, b: { name: 'FALLOUT', text: 'Irradiated zone 3s: 3 dmg/s, reveals' } },
  beam:     { a: { name: 'LANCE', text: 'Pierce lane, +1 dmg' }, b: { name: 'DISRUPTOR', text: 'Heavy dmg +2, marks (+1 dmg)' } },
  catalyst: { a: { name: 'BROAD', text: '+30 range, reveal lingers 4s' }, b: { name: 'REAGENT', text: 'Excite +2 dmg/hit' } },
  moderator:{ a: { name: 'CRYOSTAT', text: 'x0.40 slow, grips heavies x0.60' }, b: { name: 'CONTAINMENT', text: 'x0.48 slow, brittle +1 dmg' } },
};

export const MATTER_TYPES = {
  atom:    { id: 'atom',    traits: [],            baseElectrons: 0, minE: 1, maxE: 6, speedMin: 44, speedMax: 112, energyFactor: 1, leakAlways: false },
  dimer:   { id: 'dimer',   traits: ['bonded'],    atoms: 2, bond: 4,  speed: 50, energy: 5, leak: 1 },
  polymer: { id: 'polymer', traits: ['bonded'],    atoms: 4, bond: 10, speed: 40, energy: 10, leak: 2 },
  noble:   { id: 'noble',   traits: ['inert'],     electrons: 3, speed: 60, energy: 6, leakElectrons: true },
  isotope: { id: 'isotope', traits: ['heavy'],     shells: 5, speed: 36, energy: 12, leak: 3, chain: ['alpha','beta'] },
  chelate: { id: 'chelate', traits: ['inert','bonded'], atoms: 3, bond: 8, speed: 48, energy: 12, leak: 2 },
  shroud:  { id: 'shroud',  traits: ['inert','heavy'], shells: 5, speed: 40, energy: 16, leak: 3, chain: ['alpha','beta'] },
  macromass:{id: 'macromass',traits:['heavy'],     shells: 26, speed: 28, energy: 140, leak: 12, chain: ['beta','alpha','beta','alpha','beta','alpha'], boss: true },
};

export const ATOM_BOUNTY = [0, 2, 3, 5, 6, 7, 8]; // electrons -> energy
export const ATOM_LEAK =   [0, 1, 1, 2, 2, 3, 3];

export const SPEEDS = [1, 2, 3];
