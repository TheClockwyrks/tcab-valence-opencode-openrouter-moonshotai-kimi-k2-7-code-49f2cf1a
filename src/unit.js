import { MATTER_TYPES, ATOM_BOUNTY, ATOM_LEAK } from './config.js';

let UID = 1;

export function resetUID() { UID = 1; }

function roundE(r) {
  // atom electron window ramps from 1-2 to 1-6 across rounds.
  if (r <= 2) return 1 + Math.floor(Math.random() * 2);
  if (r <= 5) return 1 + Math.floor(Math.random() * 3);
  if (r <= 9) return 2 + Math.floor(Math.random() * 3);
  if (r <= 14) return 2 + Math.floor(Math.random() * 4);
  return 2 + Math.floor(Math.random() * 5);
}

export function atomForRound(r, opts = {}) {
  const electrons = opts.electrons || roundE(r);
  const kind = 'atom';
  return {
    id: UID++,
    kind,
    traits: opts.traits || [],
    pathIndex: opts.pathIndex,
    progress: opts.progress,
    speed: opts.speed || (44 + (electrons - 1) * 12 + Math.random() * 6),
    hp: electrons,
    maxHp: electrons,
    electrons,
    energy: ATOM_BOUNTY[electrons],
    leak: opts.leak !== undefined ? opts.leak : ATOM_LEAK[electrons],
    color: opts.color || (Math.random() < 0.5 ? 'I' : 'II'),
    revealedTimer: 0,
  };
}

export function makeUnit(kind, round, opts) {
  const def = MATTER_TYPES[kind];
  const u = {
    id: UID++,
    kind,
    traits: [...def.traits],
    pathIndex: opts.pathIndex,
    progress: opts.progress,
    speed: def.speed,
    revealedTimer: 0,
    markedTimer: 0,
    markedBy: null,
    excite: 0,
    slowFactor: 1,
    slowSource: null,
    brittle: false,
    hitSlowTimer: 0,
    hitSlowFactor: 1,
  };

  if (kind === 'atom') {
    const electrons = opts.electrons || roundE(round);
    u.hp = electrons; u.maxHp = electrons; u.electrons = electrons;
    u.energy = ATOM_BOUNTY[electrons]; u.leak = ATOM_LEAK[electrons];
    u.color = opts.color || (Math.random() < 0.5 ? 'I' : 'II');
  } else if (def.traits.includes('bonded')) {
    const baseBond = def.bond + Math.floor((round - 1) / 3);
    const extraAtoms = Math.floor(round / 7);
    u.atomsTotal = Math.max(def.atoms, def.atoms + extraAtoms);
    u.bondMax = Math.max(1, baseBond + extraAtoms * 2);
    u.bondPool = u.bondMax;
    u.atomsRemaining = u.atomsTotal;
    u.energy = def.energy;
    u.leak = def.leak;
  } else if (def.traits.includes('heavy')) {
    const bonus = Math.floor((round - 1) / 3);
    u.hp = def.shells + bonus;
    u.maxHp = u.hp;
    u.decayChain = [...def.chain];
    u.decayIndex = 0;
    u.energy = def.energy;
    u.leak = def.leak;
    u.boss = !!def.boss;
    if (u.boss && opts.bonus) {
      u.hp += opts.bonus;
      u.maxHp = u.hp;
      u.decayChain = u.decayChain.concat(Array(opts.bonus).fill(opts.alt || 'alpha'));
    }
  } else if (kind === 'noble') {
    u.hp = def.electrons; u.maxHp = u.hp; u.electrons = u.hp;
    u.energy = def.energy; u.leak = u.hp;
    u.color = 'I';
  }

  return u;
}

export function isInert(u) { return u.traits.includes('inert'); }
export function isHeavy(u) { return u.traits.includes('heavy'); }
export function isBonded(u) { return u.traits.includes('bonded'); }

export function canDamageUnit(u, dmgType) {
  if (isHeavy(u)) return dmgType === 'kinetic' || dmgType === 'nuclear';
  return true;
}

export function visibleTo(u, tower) {
  if (!isInert(u)) return true;
  if (u.revealedTimer > 0) return true;
  if (tower.type === 'beam') return true;
  if (tower.branch === 'array') return true;
  return false; // Catalyst/Fallout handled by setting revealedTimer on unit.
}

export function applyHitSlow(u, factor, duration) {
  if (u.boss || isHeavy(u)) return;
  u.hitSlowTimer = Math.max(u.hitSlowTimer, duration);
  u.hitSlowFactor = Math.min(u.hitSlowFactor, factor);
}

export function updateUnitStatus(u, dt) {
  if (u.revealedTimer > 0) u.revealedTimer -= dt;
  if (u.markedTimer > 0) u.markedTimer -= dt;
  u.slowFactor = 1;
  u.excite = 0;
  u.brittle = false;
  if (u.hitSlowTimer > 0) {
    u.hitSlowTimer -= dt;
    u.slowFactor = Math.min(u.slowFactor, u.hitSlowFactor);
  } else {
    u.hitSlowFactor = 1;
  }
}

export function applyCatalyst(u, linger, excite) {
  u.revealedTimer = Math.max(u.revealedTimer, linger);
  u.excite = Math.max(u.excite, excite);
}

export function applyModerator(u, factor, source) {
  if (u.boss) return;
  if (isHeavy(u)) {
    const heavyLimit = (source && source.slowHeavy) || 0.78;
    const heavyFactor = Math.min(u.slowFactor, Math.max(heavyLimit, factor));
    if (heavyFactor < u.slowFactor) { u.slowFactor = heavyFactor; u.slowSource = source; }
    return;
  }
  if (factor < u.slowFactor) { u.slowFactor = factor; u.slowSource = source; }
  if (source && source.brittleAura) u.brittle = true;
}

export function damageUnit(u, amount, dmgType, sourceTower, callbacks) {
  if (u.dead || u.leaked) return { neutralized: false, fragments: [], events: [] };
  const disruptorBeam = sourceTower && sourceTower.type === 'beam' && sourceTower.branch === 'disruptor';
  if (isHeavy(u) && dmgType !== 'kinetic' && dmgType !== 'nuclear' && !disruptorBeam) return { neutralized: false, fragments: [], events: [] };

  let dmg = amount;
  if (u.brittle) dmg += 1;
  if (sourceTower) {
    if (sourceTower.excites && u.excite) dmg += u.excite;
    if (u.markedTimer > 0) dmg += 1;
    if (sourceTower.branch === 'disruptor' && isHeavy(u)) dmg += sourceTower.heavyBonus || 0;
  }
  const events = [];
  let fragments = [];

  if (isBonded(u)) {
    let bondDmg = dmg;
    if (dmgType === 'kinetic') bondDmg *= (sourceTower ? sourceTower.bondMultiplier : 2);
    u.bondPool -= bondDmg;
    events.push({ type: 'bond', x: getUnitX(u), y: getUnitY(u) });
    while (u.atomsRemaining > 1 && u.bondPool <= u.bondMax * (u.atomsRemaining - 1) / u.atomsTotal) {
      u.atomsRemaining--;
      fragments.push({ kind: 'shred', inert: isInert(u) });
    }
    if (u.bondPool <= 0) {
      fragments.push({ kind: 'final', inert: isInert(u) });
      u.dead = true;
    }
  } else {
    u.hp -= dmg;
    if (u.hp <= 0) u.dead = true;
  }

  if (!u.dead && isHeavy(u)) {
    const totalSteps = u.decayChain.length + 1;
    while (u.decayIndex < u.decayChain.length) {
      const threshold = u.maxHp * (u.decayChain.length - u.decayIndex) / totalSteps;
      if (u.hp <= threshold) {
        const part = u.decayChain[u.decayIndex++];
        fragments.push({ kind: part, inert: isInert(u) });
        events.push({ type: 'split', x: getUnitX(u), y: getUnitY(u) });
      } else break;
    }
  }

  if (u.dead) {
    // remaining heavy chain particles burst out
    if (isHeavy(u)) {
      while (u.decayIndex < u.decayChain.length) {
        fragments.push({ kind: u.decayChain[u.decayIndex++], inert: isInert(u) });
        events.push({ type: 'split', x: getUnitX(u), y: getUnitY(u) });
      }
    }
    events.push({ type: 'neutralize', x: getUnitX(u), y: getUnitY(u) });
  }

  return { neutralized: u.dead, fragments, events };
}

// Helpers referenced before definition? functions below.
function getUnitX(u) { return u._x || 0; }
function getUnitY(u) { return u._y || 0; }

export function unitCenter(u, pathAtFn) {
  // pathAtFn returns {x,y,angle}; store on u for effects
  const p = pathAtFn(u.pathIndex, u.progress);
  u._x = p.x; u._y = p.y; u._angle = p.angle;
  return p;
}
