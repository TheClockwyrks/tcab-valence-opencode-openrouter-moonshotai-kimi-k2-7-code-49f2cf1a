import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';

const ROOT = process.cwd();
const OUT = join(ROOT, 'public', 'assets');
const TMP = join(ROOT, '.tmpassets');

mkdirSync(OUT, { recursive: true });
mkdirSync(TMP, { recursive: true });

const PALETTE = {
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

function run(cmd, args, cwd = TMP) {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf-8' });
  if (r.status !== 0) {
    throw new Error(`${cmd} ${args.join(' ')}\n${r.stderr || r.stdout || ''}`);
  }
}

function drawSprite(name, w, h, actions, background = 'transparent') {
  const outPath = join(OUT, name);
  mkdirSync(dirname(outPath), { recursive: true });
  const cfgPath = join(TMP, 'draw.config.json');
  const actionsPath = join(TMP, 'actions.json');
  writeFileSync(cfgPath, JSON.stringify({ width: w, height: h, background, actions: 'actions.json', preview: 'preview.png' }));
  writeFileSync(actionsPath, JSON.stringify(actions));
  run('draw', ['render', '--actions', actionsPath, '--out', outPath, '--width', String(w), '--height', String(h), '--background', background], TMP);
  return outPath;
}

function drawAnim(prefix, w, h, frameActionsList, background = 'transparent') {
  const outPaths = [];
  const cfgPath = join(TMP, 'sheet.config.json');
  const actionsPath = join(TMP, 'sheet_actions.json');
  writeFileSync(cfgPath, JSON.stringify({ width: w, height: h, background, frames: [...Array(frameActionsList.length).keys()], actions: 'sheet_actions.json', preview: 'sheet_preview.png' }));
  writeFileSync(actionsPath, JSON.stringify([]));
  run('draw-sheet', ['--config', cfgPath, 'init'], TMP);
  for (let i = 0; i < frameActionsList.length; i++) {
    // To append per frame, we must run ops individually since frameActionsList overwrites? Simpler: build full actions with frame field.
  }
  // Actually draw-sheet init creates empty log, then each op with --frame appends. Let's loop.
  for (let i = 0; i < frameActionsList.length; i++) {
    const actions = frameActionsList[i];
    for (const op of actions) {
      const args = ['--config', cfgPath, '--frame', String(i), op.op.replace(/_/g, '-')];
      for (const [k, v] of Object.entries(op)) if (k !== 'op') args.push(`--${k.replace(/_/g, '-')}`, String(v));
      run('draw-sheet', args, TMP);
    }
  }
  for (let i = 0; i < frameActionsList.length; i++) {
    const outPath = join(OUT, `${prefix}${i}.png`);
    mkdirSync(dirname(outPath), { recursive: true });
    run('draw-sheet', ['--config', cfgPath, 'render', '--frame', String(i), '--actions', actionsPath, '--out', outPath, '--width', String(w), '--height', String(h), '--background', background], TMP);
    outPaths.push(outPath);
  }
  return outPaths;
}

// Helpers for drawing ops.
const bg = (c) => ({ op: 'fill_background', color: c });
const circ = (cx, cy, r, c) => ({ op: 'fill_circle', cx, cy, r, color: c });
const sc = (cx, cy, r, c) => ({ op: 'stroke_circle', cx, cy, r, color: c });
const rect = (x, y, w, h, c) => ({ op: 'fill_rect', x, y, width: w, height: h, color: c });
const line = (x0, y0, x1, y1, c) => ({ op: 'line', x0, y0, x1, y1, color: c });
const pixel = (x, y, c) => ({ op: 'set_pixel', x, y, color: c });
const mirror = (ax) => ({ op: 'mirror_horizontal', axis_x: ax });

function box(cx, cy, r, c) {
  // diamond/lozenge
  const pts = [];
  for (let i = 0; i <= r; i++) {
    const j = Math.round((r - i) * 0.6);
    pts.push([cx + i, cy + j], [cx + i, cy - j], [cx - i, cy + j], [cx - i, cy - j]);
  }
  return pts.map(([x, y]) => pixel(x, y, c));
}

// ========== BOARD ==========
// Horizontal track segment, 32x16.
drawSprite('board/track_h.png', 32, 16, [
  rect(0, 0, 32, 16, PALETTE.path),
  rect(2, 2, 28, 12, '#1a2633'),
  rect(4, 5, 24, 6, PALETTE.flow),
  // flow chevrons
  line(10, 8, 14, 6, PALETTE.text),
  line(10, 8, 14, 10, PALETTE.text),
  line(20, 8, 24, 6, PALETTE.text),
  line(20, 8, 24, 10, PALETTE.text),
]);

// Corner quarter tile for right-angle paths: 16x16.
drawSprite('board/corner.png', 16, 16, [
  rect(0, 0, 16, 16, PALETTE.path),
  circ(0, 0, 15, '#1a2633'),
  circ(0, 0, 10, PALETTE.flow),
]);

// Inlet: a square portal.
drawSprite('board/inlet.png', 32, 32, [
  rect(0, 0, 32, 32, PALETTE.path),
  rect(4, 4, 24, 24, '#1a2633'),
  rect(10, 10, 12, 12, PALETTE.flow),
  sc(16, 16, 14, PALETTE.flow),
]);

// Collector: a glowing circle well.
drawSprite('board/collector.png', 32, 32, [
  rect(0, 0, 32, 32, PALETTE.path),
  circ(16, 16, 14, '#1a2633'),
  circ(16, 16, 10, PALETTE.alert),
  sc(16, 16, 14, PALETTE.alert),
]);

// ========== MATTER ORBS ==========
function nucleus(name, base, glow, details) {
  const actions = [circ(12, 12, 11, glow), circ(12, 12, 9, base)];
  for (const [cx, cy, r, c] of details) actions.push(circ(cx, cy, r, c));
  drawSprite(name, 24, 24, actions);
}

nucleus('matter/atom1.png', PALETTE.atomI, '#3a5e4a', [[12, 12, 5, '#b8f5cb'], [9, 9, 2, '#ffffffaa']]);
nucleus('matter/atom2.png', PALETTE.atomII, '#2f5a99', [[12, 12, 5, '#a8d6ff'], [9, 9, 2, '#ffffffaa']]);
nucleus('matter/heavy.png', PALETTE.heavy, '#5e6e1a', [[12, 12, 6, '#e6ff75'], [12, 12, 3, '#ffffffaa']]);
nucleus('matter/inert.png', PALETTE.inert, '#555b66', [[12, 12, 9, '#8e98a3'], [12, 12, 6, PALETTE.inert], [12, 12, 2, '#ffffffaa']]);

// Bond stick.
drawSprite('matter/bond.png', 16, 8, [
  rect(0, 2, 16, 4, PALETTE.bond),
  rect(2, 3, 12, 2, '#c9d6e5'),
]);

// Electron pulse animation.
drawAnim('matter/electron_', 8, 8, [
  [circ(4, 4, 3, '#ffffff88'), circ(4, 4, 1, PALETTE.shell)],
  [circ(4, 4, 2, '#ffffffcc'), circ(4, 4, 1, PALETTE.shell)],
  [circ(4, 4, 1, '#ffffffff'), circ(4, 4, 0, PALETTE.shell)],
  [circ(4, 4, 2, '#ffffffcc'), circ(4, 4, 1, PALETTE.shell)],
]);

// Boss wobble animation.
for (let f = 0; f < 6; f++) {
  const r = 10 + (f % 3);
  const r2 = 15 - (f % 4);
  drawSprite(`matter/boss_${f}.png`, 32, 32, [
    circ(16, 16, 16, PALETTE.boss + '88'),
    circ(16, 16, 12, PALETTE.boss),
    circ(16, 16, r, '#e2b8ff'),
    circ(16 + (f % 2), 16 - (f % 2), 4, '#ffffffaa'),
    circ(16 - (f % 2), 16 + (f % 2), 3, '#ffffffaa'),
  ]);
}

// ========== PROJECTILES ==========
drawSprite('projectiles/energy.png', 12, 6, [
  rect(0, 1, 12, 4, PALETTE.energyDmg),
  rect(2, 2, 8, 2, '#bfe4ff'),
  rect(9, 1, 3, 4, '#ffffffaa'),
]);
drawSprite('projectiles/kinetic.png', 12, 6, [
  rect(0, 2, 10, 2, PALETTE.kinetic),
  line(10, 3, 12, 1, PALETTE.kinetic),
  line(10, 3, 12, 5, PALETTE.kinetic),
]);
drawSprite('projectiles/nuclear.png', 12, 6, [
  rect(0, 2, 10, 2, PALETTE.nuclear),
  circ(11, 3, 2, '#ff9eb0'),
]);

// ========== TOWER GENERATION ==========
const TOWER_DEFS = {
  emitter: { body: PALETTE.emitter, detail: PALETTE.energyDmg },
  ionizer: { body: '#5c8ed6', detail: PALETTE.energyDmg },
  cleaver: { body: PALETTE.kinetic, detail: '#b35a2e' },
  reactor: { body: PALETTE.nuclear, detail: '#9e2236' },
  beam: { body: PALETTE.beam, detail: '#7ca02a' },
  catalyst: { body: PALETTE.catalyst, detail: '#9e3d7f' },
  moderator: { body: PALETTE.moderator, detail: '#2a9e8c' },
};

function damageHead(id, w, h, color, detail, tierBranch) {
  // canonical east-facing head centered in canvas.
  const cx = w / 2, cy = h / 2;
  const actions = [];
  actions.push(circ(cx, cy, 13, color + 'cc'));
  actions.push(circ(cx, cy, 10, color));
  // muzzle / cannon pointing east
  actions.push(rect(cx + 4, cy - 3, 12, 6, detail));
  actions.push(circ(cx + 15, cy, 2, '#ffffffcc'));
  if (tierBranch === 'ii') {
    actions.push(sc(cx, cy, 14, '#ffffff55'));
  } else if (tierBranch === 'a' || tierBranch === 'b') {
    actions.push(rect(cx - 10, cy - 10, 6, 6, tierBranch === 'a' ? '#ffffff' : PALETTE.text));
  }
  return actions;
}

function damageBase(id, w, h, color, detail, tier) {
  const cx = w / 2, cy = h / 2;
  const actions = [circ(cx, cy, 14, '#1f2b38'), circ(cx, cy, 12, color), circ(cx, cy, 6, detail)];
  if (tier >= 2) actions.push(sc(cx, cy, 14, '#ffffff33'));
  if (tier >= 3) actions.push(sc(cx, cy, 15, color));
  return actions;
}

function supportSprite(id, w, h, color, detail, tierBranch) {
  const cx = w / 2, cy = h / 2;
  const actions = [circ(cx, cy, 15, color + '66'), circ(cx, cy, 12, color), circ(cx, cy, 5, detail)];
  if (tierBranch === 'ii') actions.push(sc(cx, cy, 14, '#ffffff55'));
  if (tierBranch === 'a') actions.push(rect(cx - 6, cy - 6, 12, 12, '#ffffffaa'));
  if (tierBranch === 'b') actions.push(circ(cx, cy, 8, '#ffffff55'));
  return actions;
}

for (const [id, { body, detail }] of Object.entries(TOWER_DEFS)) {
  const isSupport = id === 'catalyst' || id === 'moderator';
  if (isSupport) {
    drawSprite(`towers/${id}/i.png`, 32, 32, supportSprite(id, 32, 32, body, detail, 'i'));
    drawSprite(`towers/${id}/ii.png`, 32, 32, supportSprite(id, 32, 32, body, detail, 'ii'));
    drawSprite(`towers/${id}/a.png`, 32, 32, supportSprite(id, 32, 32, body, detail, 'a'));
    drawSprite(`towers/${id}/b.png`, 32, 32, supportSprite(id, 32, 32, body, detail, 'b'));
  } else {
    drawSprite(`towers/${id}/base_i.png`, 32, 32, damageBase(id, 32, 32, body, detail, 1));
    drawSprite(`towers/${id}/base_ii.png`, 32, 32, damageBase(id, 32, 32, body, detail, 2));
    drawSprite(`towers/${id}/base_iii.png`, 32, 32, damageBase(id, 32, 32, body, detail, 3));
    drawSprite(`towers/${id}/head_i.png`, 32, 32, damageHead(id, 32, 32, body, detail, 'i'));
    drawSprite(`towers/${id}/head_ii.png`, 32, 32, damageHead(id, 32, 32, body, detail, 'ii'));
    drawSprite(`towers/${id}/head_a.png`, 32, 32, damageHead(id, 32, 32, body, detail, 'a'));
    drawSprite(`towers/${id}/head_b.png`, 32, 32, damageHead(id, 32, 32, body, detail, 'b'));
  }

  // Icons 16x16.
  if (isSupport) {
    drawSprite(`icons/tower_${id}.png`, 16, 16, supportSprite(id, 16, 16, body, detail, 'i'));
  } else {
    drawSprite(`icons/tower_${id}.png`, 16, 16, damageHead(id, 16, 16, body, detail, 'i'));
  }
}

// Tier/branch accent overlays to make branch choice visible.
drawSprite('towers/accents/charged.png', 12, 12, [
  rect(2, 5, 8, 2, PALETTE.energyDmg), rect(5, 2, 2, 8, PALETTE.energyDmg),
]);
drawSprite('towers/accents/spread.png', 12, 12, [
  pixel(6, 2, PALETTE.energyDmg), pixel(3, 6, PALETTE.energyDmg), pixel(9, 6, PALETTE.energyDmg),
]);
drawSprite('towers/accents/array.png', 12, 12, [
  rect(1, 4, 10, 4, PALETTE.energyDmg), pixel(6, 2, PALETTE.energyDmg), pixel(6, 10, PALETTE.energyDmg),
]);
drawSprite('towers/accents/overcharge.png', 12, 12, [
  circ(6, 6, 5, PALETTE.energyDmg), circ(6, 6, 2, '#ffffff'),
]);
drawSprite('towers/accents/rend.png', 12, 12, [
  line(2, 10, 10, 2, PALETTE.kinetic), line(2, 2, 10, 10, PALETTE.kinetic),
]);
drawSprite('towers/accents/impactor.png', 12, 12, [
  circ(6, 6, 5, PALETTE.kinetic), circ(6, 6, 2, '#ffffff'),
]);
drawSprite('towers/accents/chain.png', 12, 12, [
  circ(6, 6, 5, PALETTE.nuclear), sc(6, 6, 2, '#ffffff'),
]);
drawSprite('towers/accents/fallout.png', 12, 12, [
  rect(2, 2, 8, 8, PALETTE.nuclear), rect(4, 4, 4, 4, '#ffffff'),
]);
drawSprite('towers/accents/lance.png', 12, 12, [
  rect(2, 5, 8, 2, PALETTE.beam), rect(5, 2, 2, 8, PALETTE.beam),
]);
drawSprite('towers/accents/disruptor.png', 12, 12, [
  circ(6, 6, 5, PALETTE.beam), circ(6, 6, 2, '#ffffff'),
]);
drawSprite('towers/accents/broad.png', 12, 12, [
  circ(6, 6, 5, PALETTE.catalyst), sc(6, 6, 3, '#ffffff'),
]);
drawSprite('towers/accents/reagent.png', 12, 12, [
  rect(2, 2, 8, 8, PALETTE.catalyst), rect(4, 4, 4, 4, '#ffffff'),
]);
drawSprite('towers/accents/cryostat.png', 12, 12, [
  circ(6, 6, 5, PALETTE.moderator), rect(3, 6, 6, 2, '#ffffff'),
]);
drawSprite('towers/accents/containment.png', 12, 12, [
  rect(2, 2, 8, 8, PALETTE.moderator), rect(4, 4, 4, 4, '#ffffff'),
]);

// ========== HUD ICONS ==========
drawSprite('icons/energy.png', 16, 16, [
  circ(8, 8, 6, PALETTE.energy), pixel(8, 3, '#ffffff'), pixel(8, 13, '#ffffff'), pixel(3, 8, '#ffffff'), pixel(13, 8, '#ffffff'),
]);
drawSprite('icons/integrity.png', 16, 16, [
  sc(8, 8, 6, PALETTE.integrity), circ(8, 8, 4, PALETTE.integrity + '88'), rect(7, 4, 2, 8, PALETTE.integrity),
]);

console.log('Sprites generated.');

// ========== PARTICLE SYSTEMS ==========
function particleConfig(systemPath, duration = 600) {
  return {
    width: 100,
    height: 100,
    duration_ms: duration,
    fps: 30,
    log: 'particle_log.json',
    preview: 'particle_preview.gif',
    system: systemPath,
  };
}

function makeParticle(name, burst, colorA, colorB, opts = {}) {
  const duration = opts.duration || 600;
  const speed = opts.speed ?? 70;
  const speedSpread = opts.speedSpread ?? 35;
  const lifetime = opts.lifetime ?? 300;
  const lifetimeSpread = opts.lifetimeSpread ?? 120;
  const sizeFrom = opts.sizeFrom ?? 3;
  const sizeTo = opts.sizeTo ?? 0;
  const gravity = opts.gravity ?? 0;
  const radial = opts.radial ?? 0;
  const systemPath = join(OUT, 'fx', `${name}.json`);
  mkdirSync(dirname(systemPath), { recursive: true });
  const cfgPath = join(TMP, 'particle.config.json');
  writeFileSync(cfgPath, JSON.stringify(particleConfig(systemPath, duration)));
  run('particle-2d', ['--config', cfgPath, 'init'], TMP);
  run('particle-2d', [
    '--config', cfgPath, 'add-emitter',
    '--name', 'burst',
    '--shape', 'point',
    '--x', '50', '--y', '50',
    '--burst', String(burst),
    '--lifetime', String(lifetime),
    '--lifetime-spread', String(lifetimeSpread),
    '--speed', String(speed),
    '--speed-spread', String(speedSpread),
    '--dir-x', '0', '--dir-y', '-1',
    '--cone-angle', '180',
  ], TMP);
  if (gravity || radial) {
    const args = ['--config', cfgPath, 'set-forces', '--emitter', 'burst'];
    if (gravity) args.push('--gravity', String(gravity));
    if (radial) args.push('--radial', String(radial));
    run('particle-2d', args, TMP);
  }
  run('particle-2d', [
    '--config', cfgPath, 'set-particle',
    '--emitter', 'burst',
    '--size-from', String(sizeFrom),
    '--size-to', String(sizeTo),
    '--opacity-from', '1',
    '--opacity-to', '0',
    '--color-gradient', `${colorA}@0,${colorB}@1`,
  ], TMP);
  run('particle-2d', ['--config', cfgPath, 'set-timeline', '--loop', 'false'], TMP);
  run('particle-2d', ['--config', cfgPath, 'render'], TMP);
}

makeParticle('spark_energy', 10, PALETTE.energyDmg, '#ffffff', { speed: 80, speedSpread: 40, lifetime: 220, sizeFrom: 2 });
makeParticle('spark_kinetic', 10, PALETTE.kinetic, '#ffffff', { speed: 90, speedSpread: 50, lifetime: 220, sizeFrom: 2 });
makeParticle('spark_nuclear', 10, PALETTE.nuclear, '#ff9eb0', { speed: 70, speedSpread: 40, lifetime: 220, sizeFrom: 2 });
makeParticle('bond_snap', 16, PALETTE.bond, '#ffffff', { speed: 60, speedSpread: 35, lifetime: 350, sizeFrom: 3 });
makeParticle('split_flash', 24, '#fff6a8', '#ff5470', { speed: 100, speedSpread: 60, lifetime: 400, sizeFrom: 4, radial: 20 });
makeParticle('neutralize_burst', 20, PALETTE.energy, '#ffffff', { speed: 80, speedSpread: 50, lifetime: 500, sizeFrom: 4, radial: 10 });
makeParticle('reveal_pulse', 14, PALETTE.integrity, '#ffffff', { speed: 50, speedSpread: 10, lifetime: 350, sizeFrom: 3 });
makeParticle('muzzle', 8, '#ffffff', PALETTE.energyDmg, { speed: 40, speedSpread: 20, lifetime: 150, sizeFrom: 2 });

// ========== AUDIO ==========
function sfxConfig(path, maxMs = 3000) {
  return {
    sample_rate: 44100,
    channels: 'stereo',
    max_duration_ms: maxMs,
    seed: 42,
    log: 'synth_log.json',
    preview: 'synth_preview.png',
    wav: path,
  };
}

function sampleConfig(path, maxMs = 3000) {
  return {
    sample_rate: 44100,
    channels: 'stereo',
    max_duration_ms: maxMs,
    seed: 42,
    sample_pack: 'default',
    log: 'sample_log.json',
    preview: 'sample_preview.png',
    wav: path,
  };
}

// Energy shot cue.
{
  const out = join(OUT, 'audio', 'shot.wav');
  mkdirSync(dirname(out), { recursive: true });
  const cfg = join(TMP, 'sfx-synth.config.json');
  writeFileSync(cfg, JSON.stringify(sfxConfig(out, 500)));
  run('sfx-synth', ['--config', cfg, 'init'], TMP);
  run('sfx-synth', ['--config', cfg, 'add-voice', '--name', 'shot', '--wave', 'square', '--freq', '880', '--dur', '90'], TMP);
  run('sfx-synth', ['--config', cfg, 'set-envelope', '--voice', 'shot', '--env', 'pluck'], TMP);
  run('sfx-synth', ['--config', cfg, 'add-filter', '--voice', 'shot', '--type', 'lowpass', '--cutoff', '1800'], TMP);
  run('sfx-synth', ['--config', cfg, 'render'], TMP);
}

// Build cue.
{
  const out = join(OUT, 'audio', 'build.wav');
  mkdirSync(dirname(out), { recursive: true });
  const cfg = join(TMP, 'sfx-sample.config.json');
  writeFileSync(cfg, JSON.stringify(sampleConfig(out, 1000)));
  run('sfx-sample', ['--config', cfg, 'init'], TMP);
  run('sfx-sample', ['--config', cfg, 'add-sample', '--name', 'mech_clip_load', '--t', '0', '--gain', '-8', '--fade-out', '20'], TMP);
  run('sfx-sample', ['--config', cfg, 'add-voice', '--name', 'ping', '--wave', 'sine', '--freq', '1200', '--start', '0', '--dur', '80', '--gain', '-12'], TMP);
  run('sfx-sample', ['--config', cfg, 'set-envelope', '--voice', 'ping', '--env', 'pluck'], TMP);
  run('sfx-sample', ['--config', cfg, 'render'], TMP);
}

// Bond snap.
{
  const out = join(OUT, 'audio', 'bond_snap.wav');
  mkdirSync(dirname(out), { recursive: true });
  const cfg = join(TMP, 'sfx-sample.config.json');
  writeFileSync(cfg, JSON.stringify(sampleConfig(out, 800)));
  run('sfx-sample', ['--config', cfg, 'init'], TMP);
  run('sfx-sample', ['--config', cfg, 'add-sample', '--name', 'snap_transient', '--t', '0', '--gain', '-4'], TMP);
  run('sfx-sample', ['--config', cfg, 'add-voice', '--name', 'crack', '--wave', 'noise', '--start', '0', '--dur', '120', '--gain', '-18'], TMP);
  run('sfx-sample', ['--config', cfg, 'set-envelope', '--voice', 'crack', '--env', 'pluck'], TMP);
  run('sfx-sample', ['--config', cfg, 'render'], TMP);
}

// Nuclear crack.
{
  const out = join(OUT, 'audio', 'nuclear_crack.wav');
  mkdirSync(dirname(out), { recursive: true });
  const cfg = join(TMP, 'sfx-sample.config.json');
  writeFileSync(cfg, JSON.stringify(sampleConfig(out, 1500)));
  run('sfx-sample', ['--config', cfg, 'init'], TMP);
  run('sfx-sample', ['--config', cfg, 'add-sample', '--name', 'impact_metal_hollow', '--t', '0', '--gain', '-6', '--trim', '0,900'], TMP);
  run('sfx-sample', ['--config', cfg, 'add-voice', '--name', 'rum', '--wave', 'saw', '--freq', '70', '--start', '0', '--dur', '400', '--gain', '-12'], TMP);
  run('sfx-sample', ['--config', cfg, 'set-envelope', '--voice', 'rum', '--env', 'punch'], TMP);
  run('sfx-sample', ['--config', cfg, 'add-filter', '--voice', 'rum', '--type', 'lowpass', '--cutoff', '300'], TMP);
  run('sfx-sample', ['--config', cfg, 'render'], TMP);
}

// Neutralize chime.
{
  const out = join(OUT, 'audio', 'neutralize.wav');
  mkdirSync(dirname(out), { recursive: true });
  const cfg = join(TMP, 'sfx-synth.config.json');
  writeFileSync(cfg, JSON.stringify(sfxConfig(out, 1000)));
  run('sfx-synth', ['--config', cfg, 'init'], TMP);
  run('sfx-synth', ['--config', cfg, 'add-voice', '--name', 'chime', '--wave', 'sine', '--freq', '1200', '--dur', '300', '--gain', '-6'], TMP);
  run('sfx-synth', ['--config', cfg, 'set-envelope', '--voice', 'chime', '--env', 'swell'], TMP);
  run('sfx-synth', ['--config', cfg, 'add-delay', '--bus', 'master', '--time', '120', '--feedback', '0.35'], TMP);
  run('sfx-synth', ['--config', cfg, 'render'], TMP);
}

// Leak alarm.
{
  const out = join(OUT, 'audio', 'leak_alarm.wav');
  mkdirSync(dirname(out), { recursive: true });
  const cfg = join(TMP, 'sfx-synth.config.json');
  writeFileSync(cfg, JSON.stringify(sfxConfig(out, 800)));
  run('sfx-synth', ['--config', cfg, 'init'], TMP);
  run('sfx-synth', ['--config', cfg, 'add-voice', '--name', 'alarm', '--wave', 'saw', '--freq', '600', '--dur', '300', '--gain', '-8'], TMP);
  run('sfx-synth', ['--config', cfg, 'set-pitch', '--voice', 'alarm', '--slide-to', '200', '--over', '250'], TMP);
  run('sfx-synth', ['--config', cfg, 'set-envelope', '--voice', 'alarm', '--env', 'linear'], TMP);
  run('sfx-synth', ['--config', cfg, 'render'], TMP);
}

// Reveal blip.
{
  const out = join(OUT, 'audio', 'reveal.wav');
  mkdirSync(dirname(out), { recursive: true });
  const cfg = join(TMP, 'sfx-synth.config.json');
  writeFileSync(cfg, JSON.stringify(sfxConfig(out, 500)));
  run('sfx-synth', ['--config', cfg, 'init'], TMP);
  run('sfx-synth', ['--config', cfg, 'add-voice', '--name', 'blip', '--wave', 'sine', '--freq', '1500', '--dur', '80', '--gain', '-10'], TMP);
  run('sfx-synth', ['--config', cfg, 'set-envelope', '--voice', 'blip', '--env', 'pluck'], TMP);
  run('sfx-synth', ['--config', cfg, 'render'], TMP);
}

// Music bed: tense reactor loop.
{
  const outWav = join(OUT, 'audio', 'music.wav');
  const outMid = join(OUT, 'audio', 'music.mid');
  mkdirSync(dirname(outWav), { recursive: true });
  const cfg = join(TMP, 'music.config.json');
  writeFileSync(cfg, JSON.stringify({
    sample_rate: 44100,
    channels: 'stereo',
    max_duration_ms: 45000,
    seed: 7,
    instrument_bank: 'default',
    log: 'music_log.json',
    preview: 'music_preview.png',
    wav: outWav,
    mid: outMid,
  }));
  run('music', ['--config', cfg, 'init'], TMP);
  run('music', ['--config', cfg, 'set-tempo', '--bpm', '100'], TMP);
  run('music', ['--config', cfg, 'set-time-signature', '--num', '4', '--den', '4'], TMP);
  run('music', ['--config', cfg, 'define-track', '--name', 'bass', '--instrument', 'saw'], TMP);
  run('music', ['--config', cfg, 'define-track', '--name', 'pad', '--instrument', 'triangle'], TMP);
  run('music', ['--config', cfg, 'define-track', '--name', 'arp', '--instrument', 'square'], TMP);
  run('music', ['--config', cfg, 'set-track-fx', '--track', 'pad', '--reverb', '0.4', '--env', 'swell'], TMP);
  run('music', ['--config', cfg, 'set-track-fx', '--track', 'arp', '--reverb', '0.25', '--env', 'gate'], TMP);
  run('music', ['--config', cfg, 'set-track-fx', '--track', 'bass', '--env', 'punch', '--gain', '-6'], TMP);
  // 16 bars loop
  const bassLine = ['C2', 'C2', 'G1', 'G1', 'C2', 'C2', 'F1', 'G1'];
  for (let bar = 0; bar < 8; bar++) {
    for (let i = 0; i < bassLine.length; i++) {
      run('music', ['--config', cfg, 'add-note', '--track', 'bass', '--pitch', bassLine[i], '--t', String(bar * 4 + i), '--dur', '1', '--velocity', '110'], TMP);
    }
  }
  const padNotes = [['C4', 0, 8], ['G3', 8, 8], ['C4', 16, 8], ['G3', 24, 8]];
  for (const [pitch, t, dur] of padNotes) {
    run('music', ['--config', cfg, 'add-note', '--track', 'pad', '--pitch', pitch, '--t', String(t), '--dur', String(dur), '--velocity', '70'], TMP);
  }
  const arpPitches = ['C5', 'Eb5', 'G5', 'Bb5'];
  for (let bar = 0; bar < 16; bar++) {
    for (let i = 0; i < 8; i++) {
      run('music', ['--config', cfg, 'add-note', '--track', 'arp', '--pitch', arpPitches[i % arpPitches.length], '--t', String(bar * 4 + i * 0.5), '--dur', '0.25', '--velocity', '90'], TMP);
    }
  }
  run('music', ['--config', cfg, 'render'], TMP);
}

rmSync(TMP, { recursive: true, force: true });
console.log('All assets generated.');
