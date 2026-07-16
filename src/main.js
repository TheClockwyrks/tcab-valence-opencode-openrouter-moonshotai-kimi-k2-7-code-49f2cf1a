import { W, H, STATUS_H, BOARD_W, BOARD_H, PANEL_W, TOWER_TYPES, BRANCHES, COLORS } from './config.js';
import { MAPS } from './maps.js';
import { Assets } from './assets.js';
import { AudioManager } from './audio.js';
import { World, PHASE } from './world.js';
import { render, Tower } from './renderer.js';
import { makeUnit } from './unit.js';

const BASE_URL = (import.meta.env.BASE_URL || '/').replace(/\/$/, '') + '/';

class Game {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.assets = new Assets(BASE_URL);
    this.audio = new AudioManager(BASE_URL);
    this.maps = MAPS;
    this.state = 'title';
    this.world = null;
    this.mouse = { x: 0, y: 0 };
    this.menuSelection = 0;
    this.menuItems = [
      { label: 'CONTAINMENT', action: 'mapselect' },
      { label: 'HOW TO PLAY', action: 'howtoplay' }
    ];
    this.mapSelection = 0;
    this.pauseSelection = 0;
    this.endSelection = 0;
    this.hoverShop = null;
    this.heldType = null;
    this.lastTime = 0;
    this.scale = 1;

    // background demonstration world (title screen)
    this.demoWorld = null;

    this.bindInput();
    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  async init() {
    await this.assets.load();
    await this.audio.init();
    // build a demo world for the title screen using first map
    this.demoWorld = new World(MAPS[0], this.audio, this.assets);
    for (let i = 0; i < 8; i++) {
      const x = 120 + i * 80;
      const y = STATUS_H + 150 + Math.sin(i) * 60;
      if (this.demoWorld.canPlace(x, y, 'emitter')) this.demoWorld.placeTower('emitter', x, y);
    }
    this.demoWorld.phase = 'wave';
    this.demoWorld.round = 5;
    this.demoWorld.speed = 0.4;
    this.world = this.demoWorld;
    this.loop(0);
  }

  resize() {
    const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
    this.scale = scale;
    this.canvas.width = W * scale;
    this.canvas.height = H * scale;
    this.canvas.style.width = `${W * scale}px`;
    this.canvas.style.height = `${H * scale}px`;
  }

  toLogic(ex, ey) {
    const rect = this.canvas.getBoundingClientRect();
    return { x: (ex - rect.left) / this.scale, y: (ey - rect.top) / this.scale };
  }

  bindInput() {
    const c = this.canvas;
    c.addEventListener('mousemove', e => {
      const p = this.toLogic(e.clientX, e.clientY);
      this.mouse.x = p.x; this.mouse.y = p.y;
      this.handleHover();
    });
    c.addEventListener('mousedown', e => {
      const p = this.toLogic(e.clientX, e.clientY);
      this.handleClick(p.x, p.y, e.button);
    });
    c.addEventListener('contextmenu', e => { e.preventDefault(); this.cancelHeld(); });
    window.addEventListener('keydown', e => this.handleKey(e));
  }

  handleHover() {
    this.hoverShop = null;
    const mx = this.mouse.x, my = this.mouse.y;
    if (this.state === 'play' && mx >= BOARD_W && my >= STATUS_H) {
      let y = STATUS_H + 38;
      for (const t of TOWER_TYPES) {
        if (my >= y - 14 && my <= y + 8) { this.hoverShop = t.id; break; }
        y += 26;
      }
    }
  }

  handleClick(x, y, button) {
    if (button !== 0) { this.cancelHeld(); return; }

    if (this.state === 'title') {
      this.activateMenu();
      return;
    }
    if (this.state === 'mapselect') {
      this.pickMap();
      return;
    }
    if (this.state === 'howtoplay') {
      this.state = 'title';
      return;
    }
    if (this.state === 'paused') {
      this.pickPause();
      return;
    }
    if (this.state === 'victory' || this.state === 'gameover') {
      this.pickEnd();
      return;
    }
    if (this.state !== 'play') return;

    this.audio.resume();

    // status bar controls
    const btnX = W - 280;
    if (y < STATUS_H) {
      if (x >= btnX && x <= btnX + 60) {
        this.toggleSpeed();
        return;
      }
      if (x >= btnX + 80 && x <= btnX + 150) {
        this.world.paused = !this.world.paused;
        return;
      }
      if (x >= btnX + 170 && x <= btnX + 240) {
        this.audio.setMuted(!this.audio.muted);
        return;
      }
    }

    // build panel shop
    if (x >= BOARD_W && y >= STATUS_H) {
      if (x < BOARD_W + PANEL_W) {
        // check shop entries
        let sy = STATUS_H + 38;
        for (const t of TOWER_TYPES) {
          if (y >= sy - 14 && y <= sy + 8) {
            this.heldType = t.id;
            this.world.selectedTower = null;
            return;
          }
          sy += 26;
        }
        // inspector buttons
        const t = this.world.selectedTower;
        if (t) {
          const panelTop = sy + 10;
          if (y >= panelTop + 74 && y <= panelTop + 96) {
            if (t.tier < 3) {
              this.world.upgradeTower(t);
            } else if (t.tier === 3 && t.branch === null) {
              if (x < BOARD_W + PANEL_W / 2) this.upgradeBranch(t, 'a');
              else this.upgradeBranch(t, 'b');
            }
          }
          if (y >= panelTop + 140 && y <= panelTop + 162) {
            this.world.sellTower(t);
          }
          if (!t.def.support && y >= panelTop + 168 && y <= panelTop + 186) {
            this.cyclePriority(t);
          }
          if (!t.def.support && y >= panelTop + 186 && y <= panelTop + 204) {
            t.inertPriority = !t.inertPriority;
          }
        }
        // round button
        if (y >= H - 58 && y <= H - 14) {
          this.world.startRound();
        }
      }
      return;
    }

    // Board interactions
    if (this.heldType) {
      if (this.canBuildAt(x, y)) {
        const t = this.world.placeTower(this.heldType, x, y);
        if (t) {
          t.fullRefund = true;
          // stay in build mode
        }
      }
      return;
    }

    let clicked = null;
    for (const t of this.world.towers) {
      if (Math.hypot(t.x - x, t.y - y) <= TOWER_RADIUS + 4) { clicked = t; break; }
    }
    if (clicked) {
      this.world.selectedTower = clicked;
    } else {
      this.world.selectedTower = null;
    }
  }

  canBuildAt(x, y) {
    return this.world.canPlace(x, y, this.heldType);
  }

  cancelHeld() {
    this.heldType = null;
  }

  handleKey(e) {
    if (e.key === 'Escape') {
      if (this.heldType) { this.heldType = null; return; }
      if (this.world && this.world.selectedTower) { this.world.selectedTower = null; return; }
      if (this.state === 'play') { this.state = 'paused'; this.pauseSelection = 0; return; }
      if (this.state === 'paused') { this.state = 'play'; return; }
      if (this.state === 'mapselect') { this.state = 'title'; return; }
      if (this.state === 'howtoplay') { this.state = 'title'; return; }
      return;
    }

    if (this.state === 'title') {
      if (e.key === 'ArrowDown' || e.key === 's') this.menuSelection = (this.menuSelection + 1) % this.menuItems.length;
      if (e.key === 'ArrowUp' || e.key === 'w') this.menuSelection = (this.menuSelection - 1 + this.menuItems.length) % this.menuItems.length;
      if (e.key === 'Enter' || e.key === ' ') this.activateMenu();
      return;
    }
    if (this.state === 'mapselect') {
      if (e.key === 'ArrowDown' || e.key === 's') this.mapSelection = (this.mapSelection + 1) % (MAPS.length + 1);
      if (e.key === 'ArrowUp' || e.key === 'w') this.mapSelection = (this.mapSelection - 1 + MAPS.length + 1) % (MAPS.length + 1);
      if (e.key === 'Enter' || e.key === ' ') this.pickMap();
      if (e.key === 'Escape') this.state = 'title';
      return;
    }
    if (this.state === 'howtoplay') {
      if (e.key === 'Enter' || e.key === 'Escape' || e.key === ' ') this.state = 'title';
      return;
    }
    if (this.state === 'paused') {
      if (e.key === 'ArrowDown' || e.key === 's') this.pauseSelection = (this.pauseSelection + 1) % 3;
      if (e.key === 'ArrowUp' || e.key === 'w') this.pauseSelection = (this.pauseSelection - 1 + 3) % 3;
      if (e.key === 'Enter' || e.key === ' ') this.pickPause();
      return;
    }
    if (this.state === 'victory' || this.state === 'gameover') {
      if (e.key === 'ArrowDown' || e.key === 's') this.endSelection = (this.endSelection + 1) % 2;
      if (e.key === 'ArrowUp' || e.key === 'w') this.endSelection = (this.endSelection - 1 + 2) % 2;
      if (e.key === 'Enter' || e.key === ' ') this.pickEnd();
      return;
    }
    if (this.state !== 'play') return;

    if (e.key === ' ') {
      if (this.world.phase === 'building' || this.world.phase === 'opening') this.world.startRound();
      else if (this.world.phase === 'wave') this.world.paused = !this.world.paused;
      return;
    }

    if (e.key.toLowerCase() === 'm') { this.audio.setMuted(!this.audio.muted); e.preventDefault(); }
    if (e.key === 'f') this.toggleSpeed();
    if (e.key === 'u' && this.world.selectedTower) this.world.upgradeTower(this.world.selectedTower);
    if (e.key === 's' && this.world.selectedTower) this.world.sellTower(this.world.selectedTower);
    if (e.key.toLowerCase() === 't' && this.world.selectedTower && !this.world.selectedTower.def.support) this.cyclePriority(this.world.selectedTower);
    if (e.key.toLowerCase() === 'i' && this.world.selectedTower && !this.world.selectedTower.def.support) this.world.selectedTower.inertPriority = !this.world.selectedTower.inertPriority;

    // Hotkeys 1-7 shop
    const num = parseInt(e.key);
    if (num >= 1 && num <= 7) {
      this.heldType = TOWER_TYPES[num - 1].id;
      this.world.selectedTower = null;
    }
  }

  toggleSpeed() {
    if (!this.world) return;
    const s = this.world.speed;
    this.world.speed = s === 1 ? 2 : (s === 2 ? 3 : 1);
  }

  cyclePriority(t) {
    const list = ['first', 'last', 'nearest', 'farthest', 'strongest', 'weakest'];
    const idx = list.indexOf(t.targetPriority);
    t.targetPriority = list[(idx + 1) % list.length];
  }

  upgradeBranch(t, branch) {
    if (t.tier === 3 && t.branch === null) {
      this.world.upgradeTower(t, branch);
    }
  }

  activateMenu() {
    const item = this.menuItems[this.menuSelection];
    if (!item) return;
    if (item.action === 'mapselect') { this.state = 'mapselect'; this.mapSelection = 0; }
    if (item.action === 'howtoplay') this.state = 'howtoplay';
  }

  pickMap() {
    if (this.mapSelection === MAPS.length) {
      this.state = 'title';
    } else {
      this.startGame(MAPS[this.mapSelection]);
    }
  }

  pickPause() {
    if (this.pauseSelection === 0) this.state = 'play';
    if (this.pauseSelection === 1) this.startGame(this.world.map);
    if (this.pauseSelection === 2) this.state = 'title';
  }

  pickEnd() {
    if (this.endSelection === 0) this.startGame(this.world.map);
    else this.state = 'title';
  }

  startGame(map) {
    this.world = new World(map, this.audio, this.assets);
    this.state = 'play';
    this.heldType = null;
    this.menuSelection = 0;
    this.pauseSelection = 0;
    this.endSelection = 0;
  }

  get nextRoundTypes() {
    if (!this.world) return [];
    const r = this.world.round + 1;
    return [
      { name: 'Atoms', note: 'strip shells (Moderator slows fast ones)' },
      { name: r >= 3 ? 'Nobles' : '', note: r >= 3 ? 'needs detection' : '' },
      { name: r >= 4 ? 'Isotopes' : '', note: r >= 4 ? 'kinetic/nuclear only' : '' },
      { name: r >= 10 ? 'Chelates' : '', note: r >= 10 ? 'detect, then chip bonds' : '' },
      { name: r >= 14 ? 'Shrouds' : '', note: r >= 14 ? 'detect + kinetic/nuclear' : '' },
      { name: r === 10 || r === 20 ? 'Macromass' : '', note: r === 10 || r === 20 ? 'boss fragments' : '' },
    ].filter(x => x.name);
  }

  loop(timestamp) {
    const dt = Math.min(0.05, (timestamp - this.lastTime) / 1000);
    this.lastTime = timestamp;

    this.ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);

    if (this.state === 'title' && this.demoWorld) {
      this.demoWorld.update(dt);
    }

    if (this.world && (this.state === 'play' || this.state === 'paused')) {
      this.world.update(dt);
      if (this.world.phase === 'lost') this.state = 'gameover';
      if (this.world.phase === 'won') {
        this.world.score += Math.floor(this.world.integrity * 250);
        this.state = 'victory';
      }
    }

    render(this.ctx, this);
    requestAnimationFrame(ts => this.loop(ts));
  }
}

const game = new Game();
game.init().catch(console.error);

// Expose for proof capture and debugging.
window.valence = game;
window.valence.cheat = {
  energy(n) { game.world && (game.world.energy = n); },
  integrity(n) { game.world && (game.world.integrity = n); },
  speed(n) { game.world && (game.world.speed = n); },
  spawn(kind, options = {}) { return game.world && game.world.units.push(makeUnit(kind, game.world.round, { pathIndex: 0, progress: 0, ...options })); },
  revealAll() { if (!game.world) return; for (const u of game.world.units) u.revealedTimer = 999; },
  select(i) { if (!game.world) return; game.world.selectedTower = game.world.towers[i] || null; },
  upgrade(branch) { if (!game.world || !game.world.selectedTower) return; game.world.upgradeTower(game.world.selectedTower, branch); }
};

// First user gesture resumes audio context.
window.addEventListener('pointerdown', () => game.audio.resume(), { once: true });
window.addEventListener('keydown', () => game.audio.resume(), { once: true });
