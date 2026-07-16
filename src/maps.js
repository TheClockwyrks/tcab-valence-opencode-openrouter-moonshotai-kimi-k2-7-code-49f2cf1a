import { Path } from './path.js';
import { H } from './config.js';

const Y0 = 56;

export const MAPS = [
  {
    id: 'sine_conduit',
    name: 'SINE CONDUIT',
    difficulty: 'Easy',
    topology: 'single',
    style: 'curved',
    makePaths() {
      const pts = [];
      for (let i = 0; i <= 12; i++) {
        const t = i / 12;
        pts.push({
          x: 40 + t * 920,
          y: Y0 + 90 + Math.sin(t * Math.PI * 3) * 230
        });
      }
      return [new Path(pts, { curved: true })];
    }
  },
  {
    id: 'fork_circuit',
    name: 'FORK CIRCUIT',
    difficulty: 'Medium',
    topology: 'branching',
    style: 'straight',
    makePaths() {
      const shared = [{ x: 500, y: Y0 + 24 }, { x: 500, y: Y0 + 220 }];
      const pathA = new Path([...shared, { x: 280, y: Y0 + 220 }, { x: 280, y: Y0 + 420 }, { x: 280, y: H - 20 }], { curved: false });
      const pathB = new Path([...shared, { x: 720, y: Y0 + 220 }, { x: 720, y: Y0 + 420 }, { x: 720, y: H - 20 }], { curved: false });
      return [pathA, pathB];
    }
  },
  {
    id: 'double_loop',
    name: 'DOUBLE LOOP',
    difficulty: 'Hard',
    topology: 'multiple',
    style: 'curved',
    makePaths() {
      const ptsA = [
        { x: 80, y: Y0 + 120 }, { x: 160, y: Y0 + 500 }, { x: 420, y: Y0 + 580 }, { x: 460, y: Y0 + 200 }
      ];
      const ptsB = [
        { x: 560, y: Y0 + 160 }, { x: 620, y: Y0 + 560 }, { x: 860, y: Y0 + 500 }, { x: 920, y: Y0 + 150 }
      ];
      return [new Path(ptsA, { curved: true }), new Path(ptsB, { curved: true })];
    }
  }
];
