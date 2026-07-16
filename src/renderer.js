import { W, H, STATUS_H, BOARD_W, BOARD_H, PANEL_X, PANEL_W, COLORS, TOWER_TYPES, BRANCHES, PATH_RADIUS, TOWER_RADIUS } from './config.js';
import { isInert, isHeavy, isBonded, unitCenter } from './unit.js';
import { Tower } from './tower.js';

function drawSprite(ctx, img, x, y, angle = 0, scale = 1, alpha = 1) {
  if (!img) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.imageSmoothingEnabled = false;
  const w = img.width * scale;
  const h = img.height * scale;
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  ctx.restore();
}

function drawTrackSegment(ctx, assets, from, to) {
  const img = assets.get('board/track_h');
  if (!img) return;
  const dx = to.x - from.x, dy = to.y - from.y;
  const len = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx);
  const segW = img.width;
  const steps = Math.max(1, Math.floor(len / segW));
  ctx.save();
  ctx.translate(from.x, from.y);
  ctx.rotate(angle);
  ctx.imageSmoothingEnabled = false;
  for (let i = 0; i < steps; i++) {
    const sx = i * segW;
    ctx.drawImage(img, sx, -img.height / 2);
  }
  ctx.restore();
}

function drawPath(ctx, assets, path) {
  // substrate edge
  ctx.strokeStyle = COLORS.path;
  ctx.lineWidth = PATH_RADIUS * 2 + 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  if (path.curved) {
    for (let i = 0; i < path.samples.length; i++) {
      const s = path.samples[i];
      if (i === 0) ctx.moveTo(s.x, s.y);
      else ctx.lineTo(s.x, s.y);
    }
  } else {
    for (let i = 0; i < path.points.length; i++) {
      const p = path.points[i];
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
  }
  ctx.stroke();

  // inner glow flow line
  ctx.strokeStyle = COLORS.flow;
  ctx.lineWidth = 8;
  ctx.globalAlpha = 0.6;
  ctx.setLineDash([14, 18]);
  ctx.lineDashOffset = -Date.now() / 40;
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.setLineDash([]);

  // tile sprite repeated along path
  if (path.curved) {
    for (let i = 0; i < path.samples.length; i += 3) {
      const s = path.samples[i];
      let a = path.angleAt(s.t);
      drawSprite(ctx, assets.get('board/track_h'), s.x, s.y, a, 1, 0.5);
    }
  } else {
    for (let i = 0; i < path.points.length - 1; i++) {
      drawTrackSegment(ctx, assets, path.points[i], path.points[i + 1]);
    }
    // corners
    const cornerImg = assets.get('board/corner');
    for (let i = 1; i < path.points.length - 1; i++) {
      drawSprite(ctx, cornerImg, path.points[i].x, path.points[i].y, 0, 1, 0.6);
    }
  }

  // inlet / collector
  drawSprite(ctx, assets.get('board/inlet'), path.inlet.x, path.inlet.y, 0, 1.2);
  drawSprite(ctx, assets.get('board/collector'), path.collector.x, path.collector.y, 0, 1.2);
}

function towerHeadAndBase(ctx, assets, t) {
  const baseKey = `towers/${t.type}/base_${t.tier === 1 ? 'i' : (t.tier === 2 ? 'ii' : 'iii')}`;
  const headKey = `towers/${t.type}/head_${t.tier === 1 ? 'i' : (t.tier === 2 ? 'ii' : (t.branch || 'i'))}`;
  const base = assets.get(baseKey);
  const head = assets.get(headKey);
  drawSprite(ctx, base, t.x, t.y, 0, 1);
  drawSprite(ctx, head, t.x, t.y - 4, t.headAngle || 0, 1);
  if (t.branch && t.tier === 3) {
    const acc = assets.get(`towers/accents/${t.branch}`);
    drawSprite(ctx, acc, t.x + 10, t.y - 10, 0, 1);
  }
}

function drawTower(ctx, assets, t) {
  if (t.def.support) {
    const key = `towers/${t.type}/${t.tier === 1 ? 'i' : (t.tier === 2 ? 'ii' : (t.branch || 'i'))}`;
    drawSprite(ctx, assets.get(key), t.x, t.y, 0, 1);
    if (t.branch && t.tier === 3) {
      drawSprite(ctx, assets.get(`towers/accents/${t.branch}`), t.x + 10, t.y - 10, 0, 1);
    }
    // aura ring faint
    ctx.strokeStyle = t.type === 'catalyst' ? COLORS.catalyst : COLORS.moderator;
    ctx.globalAlpha = 0.15;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.range, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    return;
  }
  towerHeadAndBase(ctx, assets, t);
}

function drawUnit(ctx, assets, u, world) {
  if (u.dead || u.leaked) return;
  const p = unitCenter(u, (pi, t) => world.pathAt(pi, t));
  const x = p.x, y = p.y;

  // Base sprite depends on traits
  let baseImg;
  if (u.kind === 'atom' || u.kind === 'dimer' || u.kind === 'polymer') baseImg = u.color === 'II' ? assets.get('matter/atom2') : assets.get('matter/atom1');
  else if (u.kind === 'isotope' || u.kind === 'shroud' || u.kind === 'macromass') baseImg = assets.get(u.kind === 'macromass' ? `matter/boss_${Math.floor(Date.now() / 120) % 6}` : 'matter/heavy');
  else baseImg = assets.get('matter/atom1');

  const revealed = !isInert(u) || u.revealedTimer > 0;
  if (isInert(u)) {
    // draw underlying atom/heavy faint when revealed
    if (revealed) drawSprite(ctx, baseImg, x, y, 0, 1, 0.7);
    drawSprite(ctx, assets.get('matter/inert'), x, y, 0, 1);
    if (revealed) {
      ctx.strokeStyle = COLORS.integrity;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 14, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.strokeStyle = COLORS.tertiary;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(x, y, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  } else if (isHeavy(u)) {
    drawSprite(ctx, baseImg, x, y, 0, 1);
    const pct = Math.max(0, u.hp / u.maxHp);
    ctx.strokeStyle = COLORS.heavy;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, 16, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
    ctx.stroke();
  } else if (u.kind === 'atom' || u.kind === 'noble') {
    drawSprite(ctx, baseImg, x, y, 0, 1);
    // electron rings
    const shells = Math.min(6, u.electrons || u.hp);
    const inner = Math.min(2, shells);
    const outer = Math.max(0, shells - 2);
    const time = Date.now() / 1000;
    for (let i = 0; i < inner; i++) {
      const a = time * 2 + i * (Math.PI);
      const r = 7;
      drawSprite(ctx, assets.get(`matter/electron_${Math.floor(time * 8) % 4}`), x + Math.cos(a) * r, y + Math.sin(a) * r, 0, 0.8);
    }
    for (let i = 0; i < outer; i++) {
      const a = time * 1.2 + i * (Math.PI / 2);
      const r = 12;
      drawSprite(ctx, assets.get(`matter/electron_${Math.floor(time * 8) % 4}`), x + Math.cos(a) * r, y + Math.sin(a) * r, 0, 0.8);
    }
  } else if (isBonded(u)) {
    // Ball-and-stick cluster
    const n = u.atomsTotal;
    const spacing = 12;
    const totalW = (n - 1) * spacing;
    for (let i = 0; i < n; i++) {
      const ax = x + (i * spacing - totalW / 2) * Math.cos(p.angle || 0);
      const ay = y + (i * spacing - totalW / 2) * Math.sin(p.angle || 0);
      drawSprite(ctx, assets.get(i % 2 === 0 ? 'matter/atom1' : 'matter/atom2'), ax, ay, 0, 0.85);
      if (i < n - 1) {
        const bx = x + ((i + 1) * spacing - totalW / 2) * Math.cos(p.angle || 0);
        const by = y + ((i + 1) * spacing - totalW / 2) * Math.sin(p.angle || 0);
        drawSprite(ctx, assets.get('matter/bond'), (ax + bx) / 2, (ay + by) / 2, Math.atan2(by - ay, bx - ax), 1, 0.8);
      }
    }
    // bond integrity arc above
    const pct = Math.max(0, u.bondPool / u.bondMax);
    ctx.strokeStyle = COLORS.bond;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y - 6, 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
    ctx.stroke();
  }

  // excite/slow/mark markers
  if (u.excite > 0) {
    ctx.strokeStyle = COLORS.catalyst;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, 18, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (u.slowFactor < 1) {
    ctx.strokeStyle = COLORS.moderator;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 20, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (u.markedTimer > 0) {
    ctx.strokeStyle = COLORS.beam;
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    ctx.arc(x, y, 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawProjectile(ctx, assets, p) {
  const img = assets.get(`projectiles/${p.tower.dmgType}`);
  drawSprite(ctx, img, p.x, p.y, Math.atan2(p.y - p.tower.y, p.x - p.tower.x), 1);
}

function drawBoard(ctx, game) {
  const w = game.world;
  ctx.fillStyle = COLORS.board;
  ctx.fillRect(0, STATUS_H, BOARD_W, BOARD_H);
  for (const p of w.paths) drawPath(ctx, game.assets, p);

  // Range ring for selected or held tower
  const cursorT = game.world.selectedTower || (game.heldType ? { x: game.mouse.x, y: game.mouse.y, range: TOWER_TYPES.find(t => t.id === game.heldType).range } : null);
  if (cursorT) {
    ctx.strokeStyle = game.heldType && game.canBuildAt(game.mouse.x, game.mouse.y) ? COLORS.energy : COLORS.integrity;
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cursorT.x, cursorT.y, cursorT.range, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // placement ghost
  if (game.heldType) {
    const tor = TOWER_TYPES.find(t => t.id === game.heldType);
    const key = `towers/${tor.id}/${tor.support ? 'i' : 'base_i'}`;
    const valid = game.canBuildAt(game.mouse.x, game.mouse.y);
    drawSprite(ctx, game.assets.get(key), game.mouse.x, game.mouse.y, 0, 1, valid ? 0.6 : 0.25);
  }

  for (const t of w.towers) drawTower(ctx, game.assets, t);
  for (const u of w.units) drawUnit(ctx, game.assets, u, w);
  for (const p of w.projectiles) drawProjectile(ctx, game.assets, p);
  w.fx.draw(ctx);

  // zones
  for (const z of w.zones) {
    ctx.strokeStyle = COLORS.nuclear;
    ctx.globalAlpha = 0.15 + Math.sin(Date.now() / 150) * 0.05;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,84,112,0.08)';
    ctx.fill();
    ctx.stroke();
  }
}

function drawStatusBar(ctx, game) {
  ctx.fillStyle = COLORS.panels;
  ctx.fillRect(0, 0, W, STATUS_H);
  ctx.strokeStyle = COLORS.path;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, STATUS_H);
  ctx.lineTo(W, STATUS_H);
  ctx.stroke();

  ctx.font = 'bold 18px monospace';
  ctx.fillStyle = COLORS.text;
  ctx.textBaseline = 'middle';

  // Energy
  const eIcon = game.assets.get('icons/energy');
  drawSprite(ctx, eIcon, 22, STATUS_H / 2, 0, 1);
  ctx.fillStyle = COLORS.energy;
  ctx.fillText(String(game.world.energy), 38, STATUS_H / 2 + 1);

  // Integrity
  const iIcon = game.assets.get('icons/integrity');
  drawSprite(ctx, iIcon, 150, STATUS_H / 2, 0, 1);
  ctx.fillStyle = game.world.integrity <= 20 ? COLORS.alert : COLORS.integrity;
  ctx.fillText(String(game.world.integrity), 166, STATUS_H / 2 + 1);

  // Round
  ctx.fillStyle = COLORS.text;
  ctx.fillText(`ROUND ${game.world.round} / ${game.world.totalRounds}`, 300, STATUS_H / 2 + 1);
  if (game.world.phase === 'building' || game.world.phase === 'opening') {
    const left = Math.max(0, Math.ceil(game.world.buildTimer));
    ctx.fillStyle = COLORS.secondary;
    ctx.fillText(`build ${left}s`, 520, STATUS_H / 2 + 1);
  } else if (game.world.phase === 'wave') {
    ctx.fillStyle = COLORS.secondary;
    ctx.fillText(`wave`, 520, STATUS_H / 2 + 1);
  }

  // controls
  const btnX = W - 280;
  ctx.fillStyle = COLORS.secondary;
  ctx.fillText(`SPD ${game.world.speed}x`, btnX, STATUS_H / 2 + 1);
  ctx.fillText(game.world.paused ? 'PAUSED' : 'RUN', btnX + 90, STATUS_H / 2 + 1);
  ctx.fillText(game.audio.muted ? 'MUTE' : 'SND', btnX + 180, STATUS_H / 2 + 1);
}

function drawBuildPanel(ctx, game) {
  ctx.fillStyle = COLORS.panels;
  ctx.fillRect(PANEL_X, STATUS_H, PANEL_W, H - STATUS_H);
  ctx.strokeStyle = COLORS.path;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(PANEL_X, STATUS_H);
  ctx.lineTo(PANEL_X, H);
  ctx.stroke();

  const x = PANEL_X + 14;
  let y = STATUS_H + 14;

  // Shop
  ctx.font = 'bold 16px monospace';
  ctx.fillStyle = COLORS.text;
  ctx.fillText('SHOP', x, y);
  y += 24;
  ctx.font = '14px monospace';
  for (const t of TOWER_TYPES) {
    const afford = game.world.energy >= t.cost;
    const hover = game.hoverShop === t.id;
    ctx.fillStyle = hover ? 'rgba(61,107,140,0.35)' : (afford ? 'rgba(34,48,62,0.5)' : 'rgba(18,24,33,0.6)');
    ctx.fillRect(x - 4, y - 14, PANEL_W - 20, 22);
    drawSprite(ctx, game.assets.get(`icons/tower_${t.id}`), x, y - 2, 0, 1);
    ctx.fillStyle = afford ? COLORS.text : COLORS.tertiary;
    ctx.fillText(`${t.name}`, x + 22, y);
    ctx.fillStyle = afford ? COLORS.energy : COLORS.alert;
    ctx.fillText(String(t.cost), PANEL_X + PANEL_W - 56, y);
    if (game.heldType === t.id) {
      ctx.strokeStyle = COLORS.energy;
      ctx.strokeRect(x - 4, y - 14, PANEL_W - 20, 22);
    }
    y += 26;
  }

  // Inspector / preview area
  const panelTop = y + 10;
  ctx.fillStyle = COLORS.path;
  ctx.fillRect(x - 4, panelTop, PANEL_W - 20, H - panelTop - 80);
  ctx.fillStyle = COLORS.text;
  ctx.font = 'bold 14px monospace';

  if (game.hoverShop) {
    const t = TOWER_TYPES.find(tt => tt.id === game.hoverShop);
    ctx.fillText(t.name, x, panelTop + 20);
    ctx.fillStyle = COLORS.secondary;
    ctx.font = '12px monospace';
    ctx.fillText(t.support ? 'support aura' : `${t.dmgType} damage`, x, panelTop + 38);
    wrapText(ctx, t.desc, x, panelTop + 56, PANEL_W - 32, 16);
    ctx.fillText(`Range ${t.range}`, x, panelTop + 104);
    if (!t.support) ctx.fillText(`Dmg ${t.damage}  Rate ${t.rate}/s`, x, panelTop + 122);
  } else if (game.world.selectedTower) {
    const t = game.world.selectedTower;
    ctx.fillText(`${t.name}  T${t.tier}${t.branch ? ' ' + t.branch.toUpperCase() : ''}`, x, panelTop + 20);
    ctx.fillStyle = COLORS.secondary;
    ctx.font = '12px monospace';
    ctx.fillText(`${t.def.support ? 'support' : t.dmgType + ' damage'}  Rng ${Math.round(t.range)}`, x, panelTop + 38);
    if (!t.def.support) ctx.fillText(`Dmg ${t.damage}  Rate ${t.fireRate.toFixed(2)}/s`, x, panelTop + 56);
    // upgrade controls
    const upgradeY = panelTop + 82;
    if (t.tier < 3) {
      const cost = Tower.getUpgradeCost(t.type, t.tier + 1);
      ctx.fillStyle = game.world.energy >= cost ? COLORS.energy : COLORS.tertiary;
      ctx.font = 'bold 14px monospace';
      ctx.fillText(`UPGRADE [U] ${cost}`, x, upgradeY);
    } else if (t.tier === 3 && t.branch === null) {
      const bi = BRANCHES[t.type];
      ctx.fillStyle = COLORS.energy;
      ctx.fillText(`[A] ${bi.a.name}`, x, upgradeY);
      ctx.fillText(`[B] ${bi.b.name}`, x, upgradeY + 22);
      ctx.fillStyle = COLORS.secondary;
      ctx.font = '11px monospace';
      ctx.fillText(bi.a.text, x + 12, upgradeY + 12);
      ctx.fillText(bi.b.text, x + 12, upgradeY + 34);
    }
    ctx.fillStyle = COLORS.alert;
    ctx.fillText(`SELL [S] ${t.fullRefund ? t.totalSpent : Math.floor(t.totalSpent * 0.7)}`, x, panelTop + 152);

    if (!t.def.support) {
      ctx.fillStyle = COLORS.secondary;
      ctx.fillText(`Target: ${t.targetPriority.toUpperCase()} [T]`, x, panelTop + 178);
      ctx.fillText(`Inert first: ${t.inertPriority ? 'ON' : 'OFF'} [I]`, x, panelTop + 196);
    }
  } else {
    ctx.fillText('NEXT WAVE', x, panelTop + 20);
    ctx.font = '12px monospace';
    ctx.fillStyle = COLORS.secondary;
    const types = game.nextRoundTypes;
    if (!types.length) ctx.fillText('No data', x, panelTop + 40);
    for (let i = 0; i < types.length; i++) {
      const tt = types[i];
      ctx.fillText(`${tt.name}: ${tt.note}`, x, panelTop + 40 + i * 18);
    }
  }

  // Round button
  const by = H - 58;
  ctx.fillStyle = (game.world.phase === 'OPENING_BUILD' || game.world.phase === 'BUILDING') ? COLORS.energy : COLORS.tertiary;
  ctx.fillRect(x - 4, by, PANEL_W - 20, 44);
  ctx.fillStyle = COLORS.panels;
  ctx.font = 'bold 14px monospace';
  ctx.textAlign = 'center';
  const label = game.world.phase === 'wave' ? 'WAVE IN PROGRESS' : (game.world.phase === 'opening' ? 'START ROUND [SPACE]' : `SEND ROUND [SPACE] +${Math.max(0, Math.ceil(game.world.buildTimer))}`);
  ctx.fillText(label, PANEL_X + PANEL_W / 2, by + 26);
  ctx.textAlign = 'left';
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  for (const w of words) {
    const test = line + w + ' ';
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y);
      line = w + ' ';
      y += lineHeight;
    } else {
      line = test;
    }
  }
  ctx.fillText(line, x, y);
}

function costForTier3(t) {
  return Tower.getUpgradeCost(t.type, 3);
}

function drawMenuBackground(ctx) {
  ctx.fillStyle = 'rgba(9,13,19,0.92)';
  ctx.fillRect(0, 0, W, H);
}

function drawTitle(ctx, game) {
  drawMenuBackground(ctx);
  // ambient board behind faintly drawn
  if (game.world) drawBoard(ctx, game);
  ctx.fillStyle = 'rgba(9,13,19,0.78)';
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = COLORS.energy;
  ctx.font = 'bold 84px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('VALENCE', W / 2, H / 2 - 90);
  ctx.fillStyle = COLORS.secondary;
  ctx.font = '18px monospace';
  ctx.fillText('Contain unstable matter before it breaches the collector.', W / 2, H / 2 - 40);

  const items = game.menuItems;
  ctx.font = '24px monospace';
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    ctx.fillStyle = i === game.menuSelection ? COLORS.energy : COLORS.text;
    if (i === game.menuSelection) {
      ctx.strokeStyle = COLORS.energy;
      ctx.strokeRect(W / 2 - 140, H / 2 + i * 44 - 14, 280, 36);
    }
    ctx.fillText(item.label, W / 2, H / 2 + 30 + i * 44);
  }
  ctx.textAlign = 'left';
}

function drawMapSelect(ctx, game) {
  drawMenuBackground(ctx);
  ctx.fillStyle = COLORS.text;
  ctx.font = 'bold 36px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('MAP SELECT', W / 2, 80);

  for (let i = 0; i < game.maps.length; i++) {
    const m = game.maps[i];
    const y = 160 + i * 120;
    ctx.fillStyle = i === game.mapSelection ? 'rgba(61,107,140,0.45)' : 'rgba(34,48,62,0.5)';
    ctx.fillRect(W / 2 - 260, y - 40, 520, 90);
    ctx.strokeStyle = i === game.mapSelection ? COLORS.energy : COLORS.path;
    ctx.strokeRect(W / 2 - 260, y - 40, 520, 90);
    ctx.fillStyle = COLORS.text;
    ctx.font = '20px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`${m.name} — ${m.difficulty}`, W / 2 - 240, y - 12);
    ctx.fillStyle = COLORS.secondary;
    ctx.font = '14px monospace';
    ctx.fillText(`${m.topology} path  ·  ${m.style}`, W / 2 - 240, y + 10);
    // mini preview
    drawMiniMap(ctx, m, W / 2 + 100, y, 0.15);
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = game.mapSelection === game.maps.length ? COLORS.energy : COLORS.text;
  ctx.font = '20px monospace';
  ctx.fillText('BACK', W / 2, H - 60);
}

function drawMiniMap(ctx, mapDef, cx, cy, scale) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.translate(-BOARD_W / 2, -(STATUS_H + BOARD_H / 2));
  const paths = mapDef.makePaths();
  ctx.strokeStyle = COLORS.flow;
  ctx.lineWidth = 24;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const p of paths) {
    ctx.beginPath();
    const pts = p.curved ? p.samples : p.points;
    for (let i = 0; i < pts.length; i++) {
      const pt = pts[i];
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawHowToPlay(ctx, game) {
  drawMenuBackground(ctx);
  ctx.fillStyle = COLORS.text;
  ctx.font = 'bold 34px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('HOW TO PLAY', W / 2, 70);
  ctx.textAlign = 'left';
  ctx.font = '16px monospace';
  ctx.fillStyle = COLORS.secondary;
  const lines = [
    'Goal: break matter into harmless atoms before it reaches the collector.',
    'Matter has electron shells (hit points). Any tower that can see and reach it strips shells.',
    'Three damage types: ENERGY (blue), KINETIC (orange), NUCLEAR (red).',
    'BONDED matter has an outer bond pool any tower chips; KINETIC chews bonds fastest.',
    'HEAVY matter is radioactive and ignores energy; only kinetic or nuclear crack it.',
    'INERT matter is cloaked; a Catalyst, Reactor fallout, Array Ionizer, or Beam must reveal it.',
    'Traits stack late: Shroud (inert+heavy), Chelate (inert+bonded) need layered answers.',
    'Use the Moderator to slow swarms and the Catalyst to reveal and amplify damage.',
    'Spend energy on towers, earn it back from neutralizing matter, interest, and round bonuses.',
    'Controls: click shop to build, click towers to upgrade/sell, SPACE to start/pause, M to mute.'
  ];
  let y = 120;
  for (const line of lines) {
    wrapText(ctx, line, 120, y, W - 240, 24);
    y += 28;
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.energy;
  ctx.fillText('Press Enter or click to return', W / 2, H - 60);
}

function drawPauseMenu(ctx, game) {
  // board already visible
  ctx.fillStyle = 'rgba(9,13,19,0.7)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = COLORS.text;
  ctx.font = 'bold 40px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('PAUSED', W / 2, H / 2 - 80);
  const items = ['Resume', 'Restart', 'Quit to menu'];
  ctx.font = '22px monospace';
  for (let i = 0; i < items.length; i++) {
    ctx.fillStyle = i === game.pauseSelection ? COLORS.energy : COLORS.text;
    ctx.fillText(items[i], W / 2, H / 2 + i * 44);
  }
}

function drawEndScreen(ctx, game, won) {
  drawMenuBackground(ctx);
  ctx.fillStyle = won ? COLORS.energy : COLORS.alert;
  ctx.font = 'bold 48px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(won ? 'CONTAINMENT SECURE' : 'CONTAINMENT FAILED', W / 2, H / 2 - 90);
  ctx.fillStyle = COLORS.text;
  ctx.font = '20px monospace';
  ctx.fillText(`Score: ${game.world.score}   Round: ${game.world.round} / ${game.world.totalRounds}`, W / 2, H / 2 - 30);
  ctx.fillText(`Integrity remaining: ${game.world.integrity}`, W / 2, H / 2 + 10);
  ctx.fillStyle = COLORS.energy;
  for (let i = 0; i < 2; i++) {
    const active = i === game.endSelection;
    ctx.fillStyle = active ? COLORS.energy : COLORS.text;
    if (active) {
      ctx.strokeStyle = COLORS.energy;
      ctx.strokeRect(W / 2 - 100, H / 2 + 60 + i * 50 - 16, 200, 38);
    }
    ctx.fillText(i === 0 ? (won ? 'PLAY AGAIN' : 'TRY AGAIN') : 'MENU', W / 2, H / 2 + 60 + i * 50);
  }
}

export function render(ctx, game) {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, W, H);

  switch (game.state) {
    case 'title':
      drawTitle(ctx, game);
      break;
    case 'mapselect':
      drawMapSelect(ctx, game);
      break;
    case 'howtoplay':
      drawHowToPlay(ctx, game);
      break;
    case 'play':
    case 'paused':
      drawBoard(ctx, game);
      drawStatusBar(ctx, game);
      drawBuildPanel(ctx, game);
      if (game.state === 'paused') drawPauseMenu(ctx, game);
      break;
    case 'victory':
      drawBoard(ctx, game);
      drawEndScreen(ctx, game, true);
      break;
    case 'gameover':
      drawBoard(ctx, game);
      drawEndScreen(ctx, game, false);
      break;
  }
}

export { Tower } from './tower.js';
