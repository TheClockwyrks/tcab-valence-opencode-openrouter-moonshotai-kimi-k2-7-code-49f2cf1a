import { TOWER_TYPES, BOARD_W, BOARD_H, STATUS_H, PATH_RADIUS, TOWER_RADIUS, PLACEMENT_CLEARANCE, MATTER_TYPES } from './config.js';
import { Tower } from './tower.js';
import { makeUnit, atomForRound, isHeavy, isInert, isBonded, updateUnitStatus, applyCatalyst, applyModerator, applyHitSlow, unitCenter, damageUnit, visibleTo, canDamageUnit } from './unit.js';
import { FxPool } from './fx.js';

const OPENING_BUILD = 'opening';
const BUILDING = 'building';
const WAVE = 'wave';
const CLEARED = 'cleared';
const WON = 'won';
const LOST = 'lost';

function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

class Projectile {
  constructor(world, tower, target) {
    this.world = world;
    this.tower = tower;
    this.target = target;
    this.x = tower.x;
    this.y = tower.y;
    this.speed = tower.dmgType === 'nuclear' ? 260 : 420;
    this.dead = false;
  }

  update(dt) {
    if (this.target.dead || this.target.leaked) { this.dead = true; return; }
    unitCenter(this.target, (pi, t) => this.world.pathAt(pi, t));
    const tx = this.target._x, ty = this.target._y;
    const dx = tx - this.x, dy = ty - this.y;
    const d = Math.hypot(dx, dy);
    const step = this.speed * dt;
    if (d <= step + 6) {
      this.x = tx; this.y = ty;
      this.hit(this.target);
      this.dead = true;
    } else {
      this.x += (dx / d) * step;
      this.y += (dy / d) * step;
    }
  }

  hit(target) {
    const t = this.tower;
    this.world.dealDamageSingle(target, t.damage, t.dmgType, t);

    // Splash / branch effects placed at target location.
    const pos = unitCenter(target, (pi, p) => this.world.pathAt(pi, p));
    if ((t.type === 'reactor') || (t.type === 'emitter' && t.branch === 'charged') || (t.type === 'cleaver' && t.branch === 'impactor' && isHeavy(target))) {
      const r = (t.type === 'reactor') ? t.splashRadius : (t.type === 'cleaver' ? 46 : 30);
      for (const u of this.world.units) {
        if (u.dead || u.leaked) continue;
        unitCenter(u, (pi, p) => this.world.pathAt(pi, p));
        if (Math.hypot(u._x - pos.x, u._y - pos.y) <= r && u !== target) {
          this.world.dealDamageSingle(u, t.damage, t.dmgType, t);
        }
      }
      if (t.type === 'cleaver' && t.branch === 'impactor') {
        this.world.spawnFx('split_flash', pos.x, pos.y);
      }
    }
    if (t.type === 'reactor' && t.branch === 'fallout') {
      this.world.spawnZone(pos.x, pos.y, 46, 3.0, 3);
      this.world.spawnFx('reveal_pulse', pos.x, pos.y);
    }

    if (t.type === 'ionizer' && t.branch === 'overcharge') {
      let nearest = null, best = 70 * 70;
      for (const u of this.world.units) {
        if (u.dead || u.leaked || u === target) continue;
        if (!visibleTo(u, t) || !canDamageUnit(u, t.dmgType)) continue;
        unitCenter(u, (pi, p) => this.world.pathAt(pi, p));
        const dx = u._x - pos.x, dy = u._y - pos.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < best) { best = d2; nearest = u; }
      }
      if (nearest) {
        this.world.dealDamageSingle(nearest, 1, t.dmgType, t);
        this.world.spawnFx('spark_energy', nearest._x, nearest._y);
      }
    }

    if (t.type === 'beam' && t.branch === 'lance') {
      // Pierce: hit additional units within narrow corridor behind.
      let count = 0;
      for (const u of this.world.units) {
        if (count >= 3) break;
        if (u.dead || u.leaked || u === target) continue;
        if (!visibleTo(u, t) || !canDamageUnit(u, t.dmgType)) continue;
        unitCenter(u, (pi, p) => this.world.pathAt(pi, p));
        const dx = u._x - pos.x, dy = u._y - pos.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 160 * 160 && dx * Math.cos(t.headAngle) + dy * Math.sin(t.headAngle) > 0) {
          this.world.dealDamageSingle(u, t.damage, t.dmgType, t);
          count++;
        }
      }
    }

    if (t.type === 'beam' && t.branch === 'disruptor') {
      target.markedTimer = 2.0;
      target.markedBy = t;
    }

    if (t.type === 'cleaver') {
      applyHitSlow(target, 0.80, 1.0);
    }
  }
}

export class World {
  constructor(map, audio, assets) {
    this.map = map;
    this.paths = map.makePaths();
    this.audio = audio;
    this.assets = assets;
    this.fx = new FxPool(assets);
    this.towers = [];
    this.units = [];
    this.projectiles = [];
    this.zones = [];
    this.energy = 500;
    this.integrity = 100;
    this.score = 0;
    this.round = 0;
    this.totalRounds = 20;
    this.phase = OPENING_BUILD;
    this.buildTimer = 0;
    this.spawnQueue = [];
    this.nextSpawn = 0;
    this.pathDistIndex = 0;
    this.speed = 1;
    this.paused = false;
    this.selectedTower = null;
    this.heldType = null;
    this.roundPhaseStarted = false;
    this.interestEnabled = true;
    this.gameOver = false;
  }

  pathAt(pathIndex, t) {
    return this.paths[pathIndex].at(t);
  }

  canPlace(x, y, typeId) {
    const r = TOWER_RADIUS;
    if (x - r < 0 || x + r > BOARD_W || y - r < STATUS_H || y + r > STATUS_H + BOARD_H) return false;
    for (const p of this.paths) {
      if (p.distToPoint(x, y) < PATH_RADIUS + r + PLACEMENT_CLEARANCE) return false;
    }
    for (const t of this.towers) {
      if (Math.hypot(t.x - x, t.y - y) < t.radius + r) return false;
    }
    const cost = TOWER_TYPES.find(t => t.id === typeId).cost;
    return this.energy >= cost;
  }

    placeTower(typeId, x, y) {
    const def = TOWER_TYPES.find(t => t.id === typeId);
    if (this.energy < def.cost) return null;
    this.energy -= def.cost;
    const t = new Tower(typeId, x, y);
    t.radius = TOWER_RADIUS;
    t.totalSpent = def.cost;
    t.fullRefund = true;
    if (t.type === 'catalyst') { t.auraReveal = 2.0; t.auraExcite = 1; }
    if (t.type === 'moderator') { t.slowFactor = 0.55; t.slowHeavy = 0.78; }
    if (t.type === 'cleaver') t.bondMultiplier = 2;
    if (t.type === 'reactor') t.splashRadius = 40;
    this.towers.push(t);
    this.audio?.play('audio/build.wav', 0.7);
    return t;
  }

  sellTower(t) {
    const idx = this.towers.indexOf(t);
    if (idx < 0) return;
    const refund = t.fullRefund ? t.totalSpent : Math.floor(t.totalSpent * 0.7);
    this.energy += refund;
    this.towers.splice(idx, 1);
    this.selectedTower = null;
  }

  upgradeTower(t, branchChoice) {
    if (t.tier === 3 && t.branch === null && branchChoice) {
      t.upgrade(3, branchChoice, this);
      this.audio?.play('audio/build.wav', 0.8);
      return true;
    }
    const nextTier = t.tier + 1;
    const cost = Tower.getUpgradeCost(t.type, nextTier);
    if (this.energy < cost) return false;
    this.energy -= cost;
    t.totalSpent += cost;
    t.upgrade(nextTier, branchChoice, this);
    t.applyTierStats();
    this.audio?.play('audio/build.wav', 0.8);
    return true;
  }

  startRound() {
    if (this.phase === WAVE) return;
    if (this.phase === BUILDING || this.phase === OPENING_BUILD) {
      this.round++;
    }
    if (this.phase === BUILDING && this.buildTimer > 0) {
      this.energy += Math.floor(this.buildTimer);
      this.score += Math.floor(this.buildTimer * 10);
    }
    for (const t of this.towers) t.fullRefund = false;
    this.phase = WAVE;
    this.spawnQueue = this.buildWave(this.round);
    this.nextSpawn = 0;
    this.pathDistIndex = 0;
    this.buildTimer = 0;
  }

  endRound() {
    const bonus = 20 + this.round * 5;
    this.energy += bonus;
    this.score += this.round * 100;
    if (this.round >= this.totalRounds) {
      this.phase = WON;
      this.gameOver = true;
    } else {
      this.phase = BUILDING;
      this.buildTimer = 15;
      if (this.interestEnabled) {
        const interest = Math.min(50, Math.floor(this.energy * 0.05));
        this.energy += interest;
      }
    }
  }

  buildWave(r) {
    const wave = [];
    let count = Math.round(8 + 2 * r);
    if (r >= 15) count += 6;
    const spacing = 0.5 + Math.max(0.1, 0.55 - r * 0.015);
    // Electron ramp: heavy weight toward top of window.
    const atomSizes = {
      1: [1, 2],
      2: [1, 2],
      3: [1, 2, 3],
      4: [2, 3, 4],
      5: [2, 3, 4, 5],
      6: [3, 4, 5],
      7: [3, 4, 5, 6],
      8: [3, 4, 5, 6],
      9: [4, 5, 6],
      10: [4, 5, 6],
      11: [4, 5, 6],
      12: [5, 6],
      13: [5, 6],
      14: [5, 6],
      15: [5, 6],
      16: [6],
    }[r] || [6];
    const pickAtom = () => atomSizes[Math.floor(Math.random() * atomSizes.length)];

    const add = (kind, t) => wave.push({ kind, t });

    // basic atom stream
    for (let i = 0; i < count; i++) {
      const e = pickAtom();
      // Later rounds include tougher atoms more often by shifting weight
      const kind = (r >= 18 && i % 4 === 0) ? 'polymer' : ((r >= 12 && i % 5 === 0) ? 'dimer' : 'atom');
      add(kind === 'atom' ? { kind: 'atom', electrons: e } : { kind }, i * spacing);
    }

    // Introduce special types.
    if (r >= 3) {
      const nNoble = 1 + Math.floor(r / 6);
      for (let i = 0; i < nNoble; i++) add({ kind: 'noble' }, 3 + i * 4 + Math.random() * 3);
    }
    if (r >= 4) {
      const nIso = Math.min(4, 1 + Math.floor(r / 4));
      for (let i = 0; i < nIso; i++) add({ kind: 'isotope' }, 4 + i * 5 + Math.random() * 3);
    }
    if (r >= 10) {
      const n = Math.min(3, Math.floor(r / 5));
      for (let i = 0; i < n; i++) add({ kind: 'chelate' }, 6 + i * 6);
    }
    if (r >= 14) {
      const n = Math.min(3, Math.floor((r - 10) / 4));
      for (let i = 0; i < n; i++) add({ kind: 'shroud' }, 8 + i * 7);
    }

    if (r === 10 || r === 20) {
      add({ kind: 'macromass', bonus: r === 20 ? 12 : 4, alt: 'alpha' }, spacing * count * 0.5);
    }

    wave.sort((a, b) => a.t - b.t);
    return wave;
  }

  update(dtRaw) {
    if (this.paused || this.gameOver) return;
    const dt = dtRaw * this.speed;

    if (this.phase === BUILDING && this.buildTimer > 0) {
      this.buildTimer -= dt;
      if (this.buildTimer <= 0) this.startRound();
    }

    if (this.phase === WAVE) {
      this.nextSpawn -= dt;
      while (this.spawnQueue.length && this.nextSpawn <= 0) {
        const next = this.spawnQueue.shift();
        const pathIndex = this.pathDistIndex % this.paths.length;
        this.pathDistIndex++;
        const weight = next.kind.kind === 'macromass' ? 1 : 1; // weighting unused here
        const u = makeOrReuseUnit(next.kind, this.round, { pathIndex, progress: 0 });
        this.units.push(u);
        this.nextSpawn = Math.max(0.08, 0.45 - this.round * 0.015);
      }
      if (!this.spawnQueue.length && this.units.length === 0) {
        this.endRound();
      }
    }

    // Update units
    for (const u of this.units) {
      updateUnitStatus(u, dt);
      unitCenter(u, (pi, t) => this.pathAt(pi, t));
    }

    // Support auras
    this.applyAuras(dt);

    // Zones
    for (const z of this.zones) z.ttl -= dt;
    this.zones = this.zones.filter(z => z.ttl > 0);
    this.applyZones(dt);

    // Projectiles
    for (const p of this.projectiles) p.update(dt);
    this.projectiles = this.projectiles.filter(p => !p.dead);

    // Movement / leaks
    for (const u of this.units) {
      if (u.dead || u.leaked) continue;
      const path = this.paths[u.pathIndex];
      if (!path || !Number.isFinite(u.speed) || !Number.isFinite(path.totalLength) || path.totalLength <= 0) continue;
      const speed = u.speed * u.slowFactor * dt;
      u.progress += speed / path.totalLength;
      if (u.progress >= 1) {
        u.progress = 1;
        u.leaked = true;
        this.integrity -= u.leak;
        this.score = Math.max(0, this.score - u.leak * 5);
        this.audio?.play('audio/leak_alarm.wav', 0.7);
        this.spawnFx('split_flash', u._x, u._y);
        if (this.integrity <= 0) {
          this.integrity = 0;
          this.phase = LOST;
          this.gameOver = true;
        }
      }
    }
    this.units = this.units.filter(u => !u.dead && !u.leaked);

    // Towers
    for (const t of this.towers) t.update(dt, this);

    // Effects
    this.fx.update(dt);

    if (this.integrity <= 0 && !this.gameOver) {
      this.integrity = 0;
      this.phase = LOST;
      this.gameOver = true;
    }
  }

  applyAuras(dt) {
    for (const t of this.towers) {
      if (!t.def.support) continue;
      for (const u of this.units) {
        if (u.dead || u.leaked) continue;
        const d2 = (u._x - t.x) ** 2 + (u._y - t.y) ** 2;
        if (d2 > t.range * t.range) continue;
        if (t.type === 'catalyst') {
          applyCatalyst(u, t.auraReveal, t.auraExcite);
        } else if (t.type === 'moderator') {
          applyModerator(u, t.slowFactor, t);
        }
      }
    }
  }

  applyZones(dt) {
    for (const z of this.zones) {
      for (const u of this.units) {
        if (u.dead || u.leaked) continue;
        const d2 = (u._x - z.x) ** 2 + (u._y - z.y) ** 2;
        if (d2 <= z.radius * z.radius) {
          u.revealedTimer = Math.max(u.revealedTimer, 0.2);
          if (z.damageRate) {
            this.dealDamageSingle(u, z.damageRate * dt, 'nuclear', null, false);
          }
        }
      }
    }
  }

  spawnProjectile(tower, target) {
    this.projectiles.push(new Projectile(this, tower, target));
  }

  dealDamageSingle(u, amount, dmgType, sourceTower, spark = true) {
    if (u.dead || u.leaked) return;
    unitCenter(u, (pi, t) => this.pathAt(pi, t));
    const result = damageUnit(u, amount, dmgType, sourceTower);

    // Spawn visual effect per hit
    if (spark) {
      const fxName = dmgType === 'kinetic' ? 'spark_kinetic' : (dmgType === 'nuclear' ? 'spark_nuclear' : 'spark_energy');
      this.spawnFx(fxName, u._x, u._y);
    }

    for (const ev of result.events) {
      if (ev.type === 'bond') this.spawnFx('bond_snap', ev.x, ev.y);
      if (ev.type === 'split') this.spawnFx('split_flash', ev.x, ev.y);
      if (ev.type === 'neutralize') {
        this.spawnFx('neutralize_burst', ev.x, ev.y);
        this.audio?.play('audio/neutralize.wav', 0.5);
      }
    }

    // Fragments
    for (const frag of result.fragments) {
      let newUnit;
      if (frag.kind === 'alpha') newUnit = atomForRound(this.round, { pathIndex: u.pathIndex, progress: u.progress, electrons: 6, traits: frag.inert ? ['inert'] : [], speed: 50 });
      else if (frag.kind === 'beta') newUnit = atomForRound(this.round, { pathIndex: u.pathIndex, progress: u.progress, electrons: 2, traits: frag.inert ? ['inert'] : [], speed: 80 });
      else if (frag.kind === 'shred') newUnit = atomForRound(this.round, { pathIndex: u.pathIndex, progress: u.progress + 0.005, traits: frag.inert ? ['inert'] : [] });
      else if (frag.kind === 'final') newUnit = atomForRound(this.round, { pathIndex: u.pathIndex, progress: u.progress, traits: frag.inert ? ['inert'] : [] });
      if (newUnit) {
        newUnit.revealedTimer = frag.inert ? 0 : 0; // inert atoms start unrevealed
        this.units.push(newUnit);
      }
    }

    if (result.neutralized) {
      this.energy += u.energy;
      this.score += u.energy;
    }
  }

  spawnFx(name, x, y) {
    this.fx.spawn(name, x, y);
  }

  spawnZone(x, y, radius, ttl, damageRate) {
    this.zones.push({ x, y, radius, ttl, damageRate });
  }

  get hoveredTower() { return this._hovered; }
  setHovered(t) { this._hovered = t; }
}

function makeOrReuseUnit(spec, r, opts) {
  if (spec.kind === 'atom') return atomForRound(r, { ...opts, electrons: spec.electrons });
  return makeUnit(spec.kind, r, { ...opts, ...spec });
}

export const PHASE = { OPENING_BUILD, BUILDING, WAVE, CLEARED, WON, LOST };
