export class Assets {
  constructor(baseUrl) {
    this.baseUrl = baseUrl;
    this.imgs = new Map();
    this.fx = new Map();
  }

  async loadImage(name) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = this.baseUrl + 'assets/' + name + '.png';
      this.imgs.set(name, img);
    });
  }

  async load() {
    const list = [];
    const add = (n) => { list.push(this.loadImage(n)); };

    add('board/track_h');
    add('board/corner');
    add('board/inlet');
    add('board/collector');

    for (let i = 0; i < 6; i++) add(`matter/boss_${i}`);
    for (let i = 0; i < 4; i++) add(`matter/electron_${i}`);
    add('matter/atom1'); add('matter/atom2'); add('matter/heavy'); add('matter/inert'); add('matter/bond');

    add('projectiles/energy'); add('projectiles/kinetic'); add('projectiles/nuclear');
    add('icons/energy'); add('icons/integrity');

    const towers = ['emitter','ionizer','cleaver','reactor','beam','catalyst','moderator'];
    for (const t of towers) {
      add('icons/tower_' + t);
      if (t === 'catalyst' || t === 'moderator') {
        add(`towers/${t}/i`); add(`towers/${t}/ii`); add(`towers/${t}/a`); add(`towers/${t}/b`);
      } else {
        for (const s of ['base_i','base_ii','base_iii','head_i','head_ii','head_a','head_b']) add(`towers/${t}/${s}`);
      }
    }
    for (const a of ['charged','spread','array','overcharge','rend','impactor','chain','fallout','lance','disruptor','broad','reagent','cryostat','containment']) {
      add('towers/accents/' + a);
    }

    await Promise.all(list);

    const fxNames = ['spark_energy','spark_kinetic','spark_nuclear','bond_snap','split_flash','neutralize_burst','reveal_pulse','muzzle'];
    for (const n of fxNames) {
      try {
        const res = await fetch(this.baseUrl + 'assets/fx/' + n + '.json');
        this.fx.set(n, await res.json());
      } catch (e) {}
    }
  }

  get(name) {
    return this.imgs.get(name) || null;
  }

  getFx(name) {
    return this.fx.get(name) || null;
  }
}
