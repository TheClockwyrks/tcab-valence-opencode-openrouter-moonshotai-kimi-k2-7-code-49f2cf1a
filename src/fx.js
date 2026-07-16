import { ParticleCanvasPlayer } from '@test-cabinet/particle-runtime/canvas';

export class FxPool {
  constructor(assets) {
    this.assets = assets;
    this.active = [];
    this.pool = [];
  }

  spawn(name, x, y, opts = {}) {
    const system = this.assets.getFx(name);
    if (!system) return null;
    let ctx;
    const w = opts.width || 120;
    const h = opts.height || 120;
    const pooled = this.pool.find(e => e.w === w && e.h === h && !e.inUse);
    if (pooled) {
      pooled.inUse = true;
      ctx = pooled.ctx;
      ctx.clearRect(0, 0, w, h);
    } else {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      ctx = c.getContext('2d');
      this.pool.push({ canvas: c, ctx, w, h, inUse: true });
    }
    try {
      const player = new ParticleCanvasPlayer(system, ctx, {
        seed: opts.seed !== undefined ? opts.seed : Math.floor(Math.random() * 100000),
        pixelRadius: opts.pixelRadius || 1.8,
        composite: opts.composite || 'lighter',
        clear: true,
      });
      this.active.push({ player, x, y, w, h, ctx, done: false, time: 0, durationMs: system.durationMs });
      return this.active[this.active.length - 1];
    } catch (e) {
      return null;
    }
  }

  update(dt) {
    for (const e of this.active) {
      e.time += dt;
      e.player.update(dt);
      if (e.time * 1000 > e.durationMs && e.player.simulator.liveCount === 0) e.done = true;
    }
    const still = [];
    for (const e of this.active) {
      if (e.done) {
        const pooled = this.pool.find(p => p.ctx === e.ctx);
        if (pooled) pooled.inUse = false;
      } else {
        still.push(e);
      }
    }
    this.active = still;
  }

  draw(ctx) {
    for (const e of this.active) {
      ctx.save();
      ctx.translate(e.x - e.w / 2, e.y - e.h / 2);
      ctx.drawImage(e.ctx.canvas, 0, 0);
      ctx.restore();
    }
  }
}
