import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync, renameSync, existsSync } from 'node:fs';
import path from 'node:path';

const URL = 'http://localhost:4173/';
const PROOF = 'proof';
mkdirSync(PROOF, { recursive: true });

// Ensure preview server is running.
let serverProcess;
async function ensureServer() {
  try {
    const res = await fetch(URL);
    if (res.ok) return;
  } catch {}
  serverProcess = spawn('npm', ['run', 'preview'], { stdio: 'pipe', cwd: process.cwd() });
  await new Promise(r => setTimeout(r, 3000));
}

async function gotoMenu(page) {
  await page.goto(URL);
  await page.waitForTimeout(1500);
  await page.mouse.click(640, 390); // CONTAINMENT
  await page.waitForTimeout(400);
  await page.mouse.click(640, 160); // first map
  await page.waitForTimeout(600);
}

function setupForSystems(page) {
  return page.evaluate(() => {
    const w = window.valence.world;
    w.energy = 5000;
    const place = (type, x, y) => { if (w.canPlace(x, y, type)) w.placeTower(type, x, y); };
    place('cleaver', 260, 360);
    place('reactor', 420, 360);
    place('catalyst', 180, 360);
    place('ionizer', 540, 360);
    place('moderator', 360, 230);
    place('beam', 680, 360);
    w.startRound();
    const c = window.valence.cheat;
    c.spawn('polymer');
    setTimeout(() => c.spawn('isotope'), 300);
    setTimeout(() => c.spawn('noble'), 600);
  });
}

function setupForPressure(page) {
  return page.evaluate(() => {
    const w = window.valence.world;
    w.energy = 9000;
    const place = (type, x, y) => { if (w.canPlace(x, y, type)) w.placeTower(type, x, y); };
    for (let i = 0; i < 5; i++) place('beam', 220 + i * 60, 250);
    for (let i = 0; i < 4; i++) place('ionizer', 220 + i * 70, 450);
    place('catalyst', 300, 350);
    place('moderator', 500, 350);
    place('cleaver', 380, 150);
    place('reactor', 150, 150);
    w.round = 19;
    w.integrity = 25; // low integrity so leaks trigger the alert
    w.startRound();
    w.speed = 2;
  });
}

async function capture() {
  await ensureServer();

  const browser = await chromium.launch({ args: ['--no-sandbox'] });

  // Title screenshot
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.goto(URL);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(PROOF, 'title.png') });
    await page.close();
  }

  // Systems clip + gameplay screenshot
  {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      recordVideo: { dir: PROOF, size: { width: 1280, height: 720 } }
    });
    const page = await context.newPage();
    await gotoMenu(page);
    await setupForSystems(page);
    await page.waitForTimeout(5000);
    await page.screenshot({ path: path.join(PROOF, 'gameplay.png') });
    await page.close();
    await context.close();
    const video = page.video();
    if (video) {
      const src = await video.path();
      renameSync(src, path.join(PROOF, 'systems.webm'));
    }
  }

  // Game-over screenshot
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await gotoMenu(page);
    await page.evaluate(() => {
      const w = window.valence.world;
      w.energy = 1000;
      w.placeTower('emitter', 300, 300);
      w.startRound();
      w.integrity = 0;
    });
    await page.waitForTimeout(2000);
    await page.screenshot({ path: path.join(PROOF, 'game-over.png') });
    await page.close();
  }

  // Pressure clip
  {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      recordVideo: { dir: PROOF, size: { width: 1280, height: 720 } }
    });
    const page = await context.newPage();
    await gotoMenu(page);
    await setupForPressure(page);
    await page.waitForTimeout(9000);
    await page.close();
    await context.close();
    const video = page.video();
    if (video) {
      const src = await video.path();
      renameSync(src, path.join(PROOF, 'pressure.webm'));
    }
  }

  await browser.close();
  if (serverProcess) serverProcess.kill();
  console.log('Proof artifacts captured in', PROOF);
}

capture().catch(e => { console.error(e); process.exit(1); });
