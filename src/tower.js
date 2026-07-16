import { TOWER_TYPES, BRANCHES, BOARD_W, STATUS_H } from './config.js';
import { visibleTo, canDamageUnit, isHeavy } from './unit.js';

export class Tower {
  constructor(typeId, x, y) {
    const def = TOWER_TYPES.find(t => t.id === typeId);
    this.id = Math.random().toString(36).slice(2);
    this.type = typeId;
    this.x = x;
    this.y = y;
    this.tier = 1;
    this.branch = null;
    this.def = def;
    this.dmgType = def.dmgType;
    this.range = def.range;
    this.fireRate = def.rate;
    this.damage = def.damage;
    this.cd = 0;
    this.angle = 0;
    this.targetPriority = 'first';
    this.inertPriority = false;
    this.headAngle = 0;
    this.placedRound = 0;
    this.placedOnBuildPhase = true;
    this.totalSpent = def.cost;
    this.support = def.support;
    this.brittleAura = false;

    // Branch-driven fields
    this.bondMultiplier = 1;
    this.heavyBonus = 0;
    this.excites = true; // all damage towers add excite
    this.auraReveal = 0;
    this.auraExcite = 0;
    this.slowFactor = 1;
    this.slowHeavy = 1;
    this.seeInert = typeId === 'beam';
    this.splashRadius = def.splash || 0;

    this.applyTierStats();
  }

  static getUpgradeCost(typeId, toTier) {
    const base = TOWER_TYPES.find(t => t.id === typeId).cost;
    if (toTier === 2) return base;
    return Math.floor(base * 1.7);
  }

  get sellValue() {
    if (this.placedOnBuildPhase && !this.placedRoundStarted) return this.totalSpent;
    return Math.floor(this.totalSpent * 0.7);
  }

  get placedRoundStarted() { return this.placedRound > 0 && this.baseWorld && this.baseWorld.roundPhase; }
  // baseWorld set by world when adding.

  upgrade(toTier, branchChoice = null, world) {
    this.tier = toTier;
    if (branchChoice) this.branch = branchChoice;
    this.applyTierStats();
    if (this.type === 'catalyst') {
      this.auraReveal = this.branch === 'broad' ? 4.0 : 2.0;
      this.auraExcite = this.branch === 'reagent' ? 2 : 1;
    }
    if (this.type === 'moderator') {
      if (this.branch === 'cryostat') { this.slowFactor = 0.40; this.slowHeavy = 0.60; }
      else if (this.branch === 'containment') { this.slowFactor = 0.48; this.slowHeavy = 0.78; this.brittleAura = true; }
      else { this.slowFactor = 0.55; this.slowHeavy = 0.78; }
    }
    if (this.type === 'ionizer' && this.branch === 'array') this.seeInert = true;
    if (this.type === 'cleaver' && this.branch === 'rend') this.bondMultiplier = 3;
    else if (this.type === 'cleaver') this.bondMultiplier = 2;
    if (this.type === 'cleaver' && this.branch === 'impactor') this.heavyBonus = 3;
    if (this.type === 'beam' && this.branch === 'disruptor') this.dmgType = 'energy'; // still energy but +heavy damage handled in damageUnit via heavyBonus
    if (this.type === 'beam' && this.branch === 'lance') this.pierce = true;
    if (this.type === 'beam') this.seeInert = true;
    if (this.type === 'reactor' && this.branch === 'chain') this.splashRadius = 74;
    else if (this.type === 'reactor') this.splashRadius = 40;
  }

  applyTierStats() {
    const def = this.def;
    if (def.support) {
      this.range = def.range + (this.tier >= 2 ? 14 : 0);
      return;
    }
    this.range = def.range + (this.tier >= 2 ? 12 : 0);
    this.fireRate = def.rate * (this.tier >= 2 ? 1.15 : 1);
    this.damage = def.damage + (this.tier >= 2 ? 1 : 0);
    if (this.type === 'emitter' && this.branch === 'charged') this.damage += 2;
    if (this.type === 'emitter' && this.branch === 'spread') this.range += 25;
    if (this.type === 'ionizer' && this.branch === 'overcharge') this.damage += 1;
    if (this.type === 'beam' && this.branch === 'lance') this.damage += 1;
    if (this.type === 'ionizer' && this.branch === 'array') this.range += 20;
  }

  get name() { return this.def.name; }
  get cost() { return this.def.cost; }
  get info() { return this.def.desc; }
  get branchInfo() { return this.branch ? BRANCHES[this.type][this.branch] : null; }

  update(dt, world) {
    if (this.cd > 0) this.cd -= dt;
    if (this.support) return; // auras handled separately

    const targets = this.pickTargets(world);
    if (targets.length && this.cd <= 0) {
      this.fire(targets, world);
    }
    if (targets.length) {
      const t = targets[0];
      const angle = Math.atan2(t.y - this.y, t.x - this.x);
      this.headAngle = angle;
    }
  }

  pickTargets(world) {
    const candidates = [];
    for (const u of world.units) {
      if (u.dead || u.leaked) continue;
      const dx = u._x - this.x, dy = u._y - this.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > this.range * this.range) continue;
      if (!visibleTo(u, this)) continue;
      const disruptorBeam = this.type === 'beam' && this.branch === 'disruptor';
      if (!canDamageUnit(u, this.dmgType) && !(disruptorBeam && isHeavy(u))) continue;
      candidates.push({ u, d2, dx, dy });
    }
    return this.order(candidates);
  }

  order(candidates) {
    if (!candidates.length) return [];
    // Sort by priority. Ties toward furthest along path.
    const seen = this.inertPriority;
    let list = candidates.map(o => ({ ...o, inert: o.u.traits.includes('inert') }));
    if (seen) list = [list.filter(o => o.inert), list.filter(o => !o.inert)].flat();
    list.sort((a, b) => this.priorityCompare(a, b));
    const count = (this.type === 'emitter' && this.branch === 'spread') ? 3 : 1;
    return list.slice(0, count).map(o => o.u);
  }

  priorityCompare(a, b) {
    switch (this.targetPriority) {
      case 'first':
      default:
        return b.u.progress - a.u.progress;
      case 'last':
        return a.u.progress - b.u.progress;
      case 'nearest':
        return a.d2 - b.d2;
      case 'farthest':
        return b.d2 - a.d2;
      case 'strongest': {
        const sa = a.u.hp + (a.u.bondPool || 0);
        const sb = b.u.hp + (b.u.bondPool || 0);
        return sb - sa;
      }
      case 'weakest': {
        const sa = a.u.hp + (a.u.bondPool || 0);
        const sb = b.u.hp + (b.u.bondPool || 0);
        return sa - sb;
      }
    }
  }

  fire(targets, world) {
    this.cd = 1 / this.fireRate;
    for (const t of targets) {
      world.spawnProjectile(this, t);
    }
    world.audio?.play('audio/shot.wav', 0.5, 0.1);
  }
}
