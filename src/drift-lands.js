(function () {
  'use strict';
  const LAMP = '#ffc873';

  const LANDS = {
    hell: {
      look: { sky: [[0, '#04050e'], [0.45, '#0b1430'], [0.78, '#1d3350'], [1, '#3f5a62']], seed: 661, milky: 1 },
      c: { far: '#1c2c3c', mid: '#101d28', near: '#04070b', water: '#22384a', glint: 'rgba(180,214,230,.26)', pale: '#243a48' },
      far(p) { p.hill('far', 778, [[1, 5], [3, 3]]); p.many(26, 60, (x) => p.conifer('far', x, 782, p.rnd(70, 128), 0.17), 0.9); p.many(30, 60, (x) => p.tree('far', x, 784, p.rnd(34, 58), 1.2)); },
      mid(p) { const f = p.hill('mid', 818, [[1, 6], [2, 4]]); p.water('water', 'glint', 838, 872, 90); p.many(9, 90, (x) => p.conifer('mid', x, f(x) + 6, p.rnd(120, 190), 0.17)); p.many(20, 90, (x) => p.tree('mid', x, f(x) + 8, p.rnd(48, 84), 1.25)); p.rect('mid', 0, 868, 1400, 80); },
      near(p) { const f = p.hill('near', 872, [[1, 7], [3, 4]]); p.many(16, 60, (x) => p.fern('near', x, f(x) + 3, p.rnd(20, 36), 9)); p.many(5, 150, (x) => p.tree('near', x, f(x) + 8, p.rnd(96, 136), 1.3)); },
      marks: [{ w: 460, h: 260, up: 84, draw(p) { p.conifer('mid', -150, 4, 206, 0.17); p.conifer('mid', -96, 4, 252, 0.16); p.conifer('mid', 128, 4, 226, 0.17); p.tree('mid', 24, 6, 124, 1.35); p.tree('mid', 190, 6, 92, 1.3); p.tree('mid', -196, 6, 88, 1.3); } }],
    },
    cerrejon: {
      look: { sky: [[0, '#040a0d'], [0.4, '#082023'], [0.75, '#12413c'], [1, '#3b6a50']], seed: 58, milky: 0.75, limit: 5 },
      c: { far: '#15403a', back: '#0f322f', mid: '#09211f', near: '#030a0a', water: '#174640', glint: 'rgba(170,226,200,.24)' },
      far(p) { p.hill('far', 742, [[1, 9], [3, 5]]); p.many(44, 60, (x) => p.tree('far', x, 756, p.rnd(60, 104), 1.4)); p.many(8, 60, (x) => p.palm('far', x, 742, p.rnd(96, 132))); },
      mid(p) { p.hill('back', 786, [[1, 9], [2, 5]]); p.many(28, 90, (x) => p.tree('back', x, 800, p.rnd(74, 122), 1.35)); p.water('water', 'glint', 828, 884, 120); p.fade('9,33,31', 0, 812, 1400, 30, 0.85, 0); p.many(9, 100, (x) => p.palm('mid', x, 834, p.rnd(120, 180))); p.many(20, 90, (x) => p.fern('mid', x, 834, p.rnd(26, 52), 11)); p.rect('mid', 0, 880, 1400, 60); },
      near(p) { const f = p.hill('near', 884, [[1, 8], [2, 4]]); p.many(11, 90, (x) => { p.curve('near', 3, (g) => { for (let i = 0; i < 7; i++) { const a = -Math.PI * (0.12 + i * 0.127), h = p.rnd(50, 86); g.moveTo(x, f(x)); g.quadraticCurveTo(x + Math.cos(a) * h * 0.4, f(x) - h, x + Math.cos(a) * h, f(x) + Math.sin(a) * h * 0.7); } }); for (let i = 0; i < 6; i++) { const a = -Math.PI * (0.15 + i * 0.14); p.oval('near', x + Math.cos(a) * 44, f(x) + Math.sin(a) * 42, 22, 9, a + 0.4); } }); p.many(3, 150, (x) => p.palm('near', x, f(x) + 6, p.rnd(170, 230))); },
      marks: [{ w: 660, h: 340, up: 70, draw(p) { for (const [x, h] of [[-176, 236], [-52, 300], [84, 268], [190, 210]]) { p.poly('mid', [x - 13, 6, x - 5, -h * 0.72, x + 5, -h * 0.72, x + 13, 6]); for (let i = 0; i < 11; i++) p.oval('mid', x + p.rnd(-66, 66), -h * 0.8 + p.rnd(-24, 18), p.rnd(26, 42), p.rnd(12, 20)); } p.curve('mid', 2, (g) => { for (const [a, b, d] of [[-170, -50, 60], [-50, 84, 74], [84, 188, 50]]) { g.moveTo(a, -190); g.quadraticCurveTo((a + b) / 2, -190 + d * 1.6, b, -196); } }); } }],
    },
    whales: {
      look: { sky: [[0, '#03060f'], [0.45, '#0a1a38'], [0.8, '#1c3b62'], [1, '#4a6d86']], seed: 37, milky: 0.7, moon: { x: 0.44, y: 0.2, lit: 1 } },
      c: { far: '#223f5c', sea: '#16304c', sea2: '#0e2239', near: '#071424', sand: '#4b6274', glint: 'rgba(214,232,250,.42)', soft: 'rgba(200,222,245,.2)' },
      far(p) { p.rect('sea', 0, 786, 1400, 90); p.path('far', (g) => { g.moveTo(140, 788); g.quadraticCurveTo(300, 768, 430, 776); g.quadraticCurveTo(560, 764, 760, 788); g.closePath(); }); p.path('far', (g) => { g.moveTo(960, 788); g.quadraticCurveTo(1080, 774, 1250, 788); g.closePath(); }); p.rect('sand', 180, 786, 540, 1.6); p.rect('soft', 0, 788, 1400, 1); },
      mid(p) { p.rect('sea', 0, 800, 1400, 60); p.fade('14,34,57', 0, 800, 1400, 60, 0, 1); p.rect('sea2', 0, 858, 1400, 90); p.ink('soft'); for (let i = 0; i < 210; i++) { const k = p.rnd(); p.g.fillRect(p.rnd() * 1360, 804 + k * k * 110, 6 + p.rnd() * (20 + k * 50), 1 + k); } },
      near(p) { const f = p.hill('near', 892, [[4, 5], [7, 3]]); p.curve('soft', 1.6, (g) => { for (let x = 0; x <= 1400; x += 7) x ? g.lineTo(x, f(x)) : g.moveTo(x, f(x)); }); },
      marks: [{ w: 420, h: 150, up: 46, under: 0.44, draw(p) { p.ink('glint'); for (let i = 0; i < 110; i++) { const k = i / 110, w = 10 + k * 84 * p.rnd(0.4, 1); p.g.fillRect(p.rnd(-w, w) - 14, -62 + k * 66, 10 + p.rnd() * 34, 1.3 + k * 0.9); } } }, { w: 460, h: 120, up: 74, at: -0.1, draw(p) { p.path('near', (g) => { g.moveTo(-190, 4); g.bezierCurveTo(-150, -34, -92, -58, -34, -54); g.bezierCurveTo(20, -50, 66, -16, 96, 6); g.closePath(); }); p.path('near', (g) => { g.moveTo(150, 6); g.bezierCurveTo(158, -20, 160, -34, 156, -50); g.bezierCurveTo(140, -52, 126, -62, 118, -74); g.bezierCurveTo(140, -76, 158, -68, 164, -58); g.bezierCurveTo(172, -68, 190, -74, 210, -70); g.bezierCurveTo(200, -58, 186, -50, 172, -49); g.bezierCurveTo(174, -30, 178, -14, 186, 6); g.closePath(); }); p.curve('glint', 1.6, (g) => { g.moveTo(-206, 4); g.lineTo(108, 4); g.moveTo(138, 5); g.lineTo(200, 5); }); } }],
    },
    nebraska: {
      look: { sky: [[0, '#05050f'], [0.42, '#141532'], [0.74, '#3a3352'], [0.92, '#7a5f55'], [1, '#a58358']], seed: 12, milky: 0.95 },
      c: { far: '#3a3247', mid: '#251f30', near: '#0a0810', water: '#54475c', glint: 'rgba(238,204,160,.36)' },
      far(p) { const f = p.hill('far', 784, [[1, 6], [2, 4]]); p.many(9, 70, (x) => p.tree('far', x, f(x) + 3, p.rnd(26, 46), 1.5, 0.7)); },
      mid(p) { const f = p.hill('mid', 818, [[1, 9], [3, 3]]); p.path('water', (g) => { g.ellipse(640, 856, 330, 15, 0, 0, 7); }); p.ink('glint'); for (let i = 0; i < 40; i++) p.g.fillRect(360 + p.rnd() * 540, 848 + p.rnd() * 15, 10 + p.rnd() * 26, 1.2); p.many(5, 90, (x) => p.tree('mid', x, f(x) + 6, p.rnd(60, 96), 1.6, 0.62)); p.many(60, 20, (x) => p.grass('mid', x, f(x) + 3, p.rnd(10, 18), 7)); },
      near(p) { const f = p.hill('near', 878, [[1, 9], [2, 5]]); p.many(100, 30, (x) => p.grass('near', x, f(x) + 4, p.rnd(28, 58), 9)); },
      marks: [{ w: 520, h: 230, up: 80, draw(p) { p.path('mid', (g) => { g.moveTo(-14, 8); g.quadraticCurveTo(-4, -60, -34, -112); g.lineTo(-22, -116); g.quadraticCurveTo(2, -84, 6, -96); g.quadraticCurveTo(10, -124, 40, -140); g.lineTo(46, -132); g.quadraticCurveTo(20, -104, 18, -60); g.quadraticCurveTo(16, -20, 26, 8); }); for (let i = 0; i < 30; i++) p.oval('mid', p.rnd(-150, 160), -150 + p.rnd(-26, 20), p.rnd(24, 44), p.rnd(9, 16)); } }],
    },
    ellesmere: {
      look: { sky: [[0, '#02040c'], [0.45, '#071227'], [0.8, '#142a48'], [1, '#2f4a63']], seed: 35, milky: 1.15 },
      c: { far: '#1e3049', snow: '#4a637f', mid: '#162438', mids: '#5d7590', near: '#050a13', nears: '#33475f', water: '#1b3049', glint: 'rgba(200,222,245,.3)' },
      far(p) { p.range('far', 800, 70, 9, 12); p.many(30, 50, (x) => p.conifer('far', x, 800, p.rnd(34, 62), 0.16, true)); p.rect('far', 0, 798, 1400, 70); },
      mid(p) { const f = p.hill('mids', 816, [[1, 8], [2, 5]]); p.path('water', (g) => { g.ellipse(980, 850, 260, 11, 0, 0, 7); }); p.many(26, 60, (x) => p.conifer('mid', x, f(x) + 5, p.rnd(84, 150), 0.15, true)); p.fade('22,36,56', 0, 846, 1400, 90, 0, 1); },
      near(p) { const f = p.hill('nears', 878, [[1, 9], [3, 4]]); p.fade('5,10,19', 0, 884, 1400, 60, 0, 1); p.many(6, 90, (x) => p.conifer('near', x, f(x) + 5, p.rnd(180, 240), 0.14, true)); p.many(16, 30, (x) => p.grass('near', x, f(x) + 3, p.rnd(12, 22), 6)); },
      marks: [{ w: 460, h: 270, up: 78, draw(p) { for (const [x, h] of [[-170, 190], [-104, 238], [-40, 206], [30, 262], [96, 214], [168, 234]]) p.conifer('mid', x, 6, h, 0.14, true); } }],
    },

    australia: {
      look: { sky: [[0, '#04040d'], [0.42, '#121230'], [0.74, '#33294f'], [0.92, '#6c4c4b'], [1, '#93674a']], year: -47999, turn: [0.92626, -0.32842, -0.18488, 0.2045, 0.02592, 0.97852], lat: -30, lst: 17, az: 165, milky: 1.15 },
      c: { far: '#41304a', mid: '#2a1f33', near: '#0b0810', rock: '#54393f', rock2: '#422c39', water: '#5b4558', glint: 'rgba(240,196,150,.34)' },
      far(p) { p.path('far', (g) => { g.moveTo(60, 800); g.bezierCurveTo(160, 752, 300, 748, 420, 760); g.bezierCurveTo(540, 752, 600, 780, 700, 800); g.closePath(); }); p.path('far', (g) => { g.moveTo(820, 800); g.bezierCurveTo(900, 766, 1100, 760, 1290, 800); g.closePath(); }); p.hill('far', 796, [[1, 3], [2, 2]]); },
      mid(p) { const f = p.hill('mid', 822, [[1, 6], [2, 3]]); p.path('water', (g) => { g.ellipse(520, 854, 380, 10, 0, 0, 7); }); p.ink('glint'); for (let i = 0; i < 46; i++) p.g.fillRect(180 + p.rnd() * 640, 848 + p.rnd() * 12, 10 + p.rnd() * 30, 1.1); p.many(9, 70, (x) => p.tree('mid', x, f(x) + 5, p.rnd(38, 74), 1.1, 0.8)); p.many(40, 24, (x) => p.oval('mid', x, f(x), p.rnd(9, 20), p.rnd(5, 10))); },
      near(p) { const f = p.hill('near', 882, [[1, 8], [2, 4]]); p.many(30, 40, (x) => { p.oval('near', x, f(x), p.rnd(16, 34), p.rnd(9, 18)); p.grass('near', x + 20, f(x) + 3, p.rnd(18, 32), 6); }); },
      marks: [{ w: 640, h: 150, up: 84, behind: true, draw(p) { p.path('rock', (g) => { g.moveTo(-300, 8); g.bezierCurveTo(-270, -52, -214, -92, -140, -96); g.bezierCurveTo(-60, -104, 40, -98, 120, -92); g.bezierCurveTo(206, -84, 262, -44, 296, 8); }); p.path('rock2', (g) => { g.moveTo(60, 8); g.bezierCurveTo(90, -40, 104, -80, 120, -92); g.bezierCurveTo(206, -84, 262, -44, 296, 8); }); p.curve('rock2', 2.4, (g) => { for (let i = 0; i < 9; i++) { const x = -240 + i * 36; g.moveTo(x, -10); g.quadraticCurveTo(x + 8, -52, x + 22, -78 - Math.sin(i) * 6); } }); } }],
    },
    jura: {
      look: { sky: [[0, '#02060d'], [0.45, '#08182a'], [0.8, '#163445'], [1, '#335560']], year: -38999, turn: [-0.8134, -0.55531, -0.17322, 0.29698, -0.65249, 0.69718], lat: 48.4, lst: 3, az: 20, milky: 0.8, aurora: true },
      c: { far: '#1d3644', cliff: '#3a5058', cliff2: '#283b45', mid: '#11222d', near: '#04090d', fire: '#ffb057', deep: '#0a141b' },
      far(p) { p.range('far', 806, 92, 8, 16); p.hill('far', 800, [[1, 5], [3, 3]]); },
      mid(p) { const f = p.hill('mid', 826, [[1, 9], [2, 5]]); p.many(50, 24, (x) => p.grass('mid', x, f(x) + 3, p.rnd(9, 16), 7)); p.many(8, 40, (x) => p.oval('mid', x, f(x), p.rnd(14, 28), p.rnd(6, 12))); },
      near(p) { const f = p.hill('near', 880, [[1, 9], [2, 5]]); p.many(80, 30, (x) => p.grass('near', x, f(x) + 4, p.rnd(18, 36), 8)); p.many(5, 60, (x) => p.poly('near', [x - 34, f(x) + 8, x - 20, f(x) - 20, x + 8, f(x) - 28, x + 32, f(x) - 8, x + 38, f(x) + 8])); },
      marks: [{ w: 640, h: 260, up: 70, draw(p) {
        p.poly('cliff', [-310, 10, -286, -84, -262, -96, -250, -168, -206, -186, -168, -178, -150, -214, -86, -226, -20, -218, 10, -196, 74, -204, 112, -182, 128, -128, 176, -112, 196, -58, 262, -34, 306, 10]);
        p.poly('cliff2', [-86, 10, -70, -90, -84, -140, -20, -218, 10, -196, 74, -204, 112, -182, 128, -128, 176, -112, 196, -58, 262, -34, 306, 10]);
        p.curve('cliff2', 2, (g) => { for (const [x, y, h] of [[-248, -150, 90], [-214, -170, 120], [-176, -168, 80], [-140, -200, 100], [-106, -210, 70]]) { g.moveTo(x, y); g.lineTo(x + 5, y + h * 0.5); g.lineTo(x - 3, y + h); } });
        for (const [x, y, w, h] of [[-168, -14, 40, 44], [34, -52, 28, 30]]) { p.glow(x, y - h * 0.4, w * 2.3, '255,176,87', 0.42); p.path('deep', (g) => { g.moveTo(x - w, y); g.bezierCurveTo(x - w, y - h, x - w * 0.4, y - h * 1.2, x, y - h * 1.15); g.bezierCurveTo(x + w * 0.6, y - h * 1.1, x + w, y - h * 0.7, x + w, y); }); p.glow(x + 2, y - 5, w * 0.95, '255,190,100', 0.95, 0.8); p.oval('fire', x + 2, y - 5, 4, 6); }
        p.conifer('mid', 236, 8, 60, 0.2); p.conifer('mid', 262, 8, 44, 0.2);
      } }],
    },
    sands: {
      look: { sky: [[0, '#04060f'], [0.42, '#10203a'], [0.74, '#2e4358'], [0.92, '#6b6e66'], [1, '#968a6c']], year: -20999, turn: [0.73493, -0.59956, -0.31686, 0.29844, -0.13361, 0.94503], lat: 32.8, lst: 5, az: 120, milky: 0.85 },
      c: { far: '#3a4a5c', back: '#2c3a4b', mid: '#4a5055', mud: '#5c5f5f', near: '#0a0d12', water: '#55656f', glint: 'rgba(232,220,190,.36)', print: 'rgba(16,20,28,.55)' },
      far(p) { p.range('far', 806, 104, 7, 20); p.rect('far', 0, 802, 1400, 60); },
      mid(p) { p.range('back', 816, 40, 11, 10); p.water('water', 'glint', 806, 830, 100); p.hill('mud', 830, [[1, 3], [2, 2]]); p.fade('24,28,36', 0, 838, 1400, 100, 0, 0.95); },
      near(p) { const f = p.hill('near', 892, [[1, 6], [2, 4]]); p.many(46, 30, (x) => p.grass('near', x, f(x) + 4, p.rnd(20, 40), 8)); p.many(10, 40, (x) => { p.oval('near', x, f(x) - 6, 22, 15); }); },
      marks: [{ w: 640, h: 90, up: 14, draw(p) { for (let i = 0; i < 15; i++) { const u = i / 14, x = -300 + u * 600, y = -16 - u * 34, s = 1 - u * 0.45, d = i % 2 ? 5 : -5; p.oval('print', x, y + d * s, 9 * s, 3.6 * s, -0.05); p.oval('print', x + 10 * s, y + d * s, 4 * s, 2.6 * s); } for (let i = 0; i < 6; i++) { const x = -250 + i * 96, y = -44 - i * 4; p.path('print', (g) => { g.ellipse(x, y, 20, 6.5, -0.1, 0, 7); }); } } }],
    },
    gobekli: {
      look: { sky: [[0, '#04050e'], [0.42, '#101634'], [0.74, '#2e3258'], [0.91, '#6e5a5c'], [1, '#a07f5a']], year: -9499, turn: [-0.92463, 0.34123, 0.16917, -0.14614, -0.72806, 0.66975], lat: 37.2, lst: 3, az: 150, milky: 0.95 },
      c: { far: '#36345a', mid: '#262138', stone: '#7c6d64', stone2: '#5d5258', wall: '#4a4050', wall2: '#352d3f', near: '#0a0811', deep: '#1a1528', lamp: LAMP },
      far(p) { p.range('far', 812, 58, 10, 10); p.hill('far', 806, [[1, 5], [2, 3]]); },
      mid(p) { const f = p.hill('mid', 816, [[1, 12], [2, 5]]); p.many(60, 24, (x) => p.grass('mid', x, f(x) + 3, p.rnd(7, 14), 6)); },
      near(p) { const f = p.hill('near', 882, [[1, 9], [2, 5]]); p.many(90, 30, (x) => p.grass('near', x, f(x) + 4, p.rnd(22, 46), 7)); p.many(6, 50, (x) => p.oval('near', x, f(x) + 2, p.rnd(20, 36), p.rnd(10, 18))); },
      marks: [{ w: 660, h: 270, up: 64, draw(p) {
        const tee = (x, y, h, w, turned) => { const top = h * 0.24, half = turned ? w * 0.5 : w; p.poly('stone', [x - w * 0.42, y, x - w * 0.42, y - h + top, x + w * 0.42, y - h + top, x + w * 0.42, y]); p.poly('stone', [x - half * 1.15, y - h, x + half * 1.15, y - h, x + half * 1.1, y - h + top, x - half * 1.1, y - h + top]); p.poly('stone2', [x + w * 0.12, y, x + w * 0.12, y - h + top, x + w * 0.42, y - h + top, x + w * 0.42, y]); p.poly('stone2', [x + half * 0.45, y - h, x + half * 1.15, y - h, x + half * 1.1, y - h + top, x + half * 0.4, y - h + top]); };
        p.glow(0, -56, 190, '255,190,110', 0.34, 0.7);
        p.path('wall2', (g) => { g.ellipse(0, -30, 292, 62, 0, Math.PI, 0); g.lineTo(292, 6); g.lineTo(-292, 6); });
        for (const [x, y, h] of [[-214, -26, 74], [-124, -52, 82], [122, -52, 82], [212, -26, 74]]) tee(x, y, h, 22, true);
        tee(-46, -14, 184, 36); tee(54, -10, 190, 36);
        p.path('stone2', (g) => { g.moveTo(-62, -74); g.quadraticCurveTo(-52, -84, -40, -78); g.lineTo(-33, -84); g.lineTo(-33, -74); g.quadraticCurveTo(-40, -68, -44, -62); g.lineTo(-46, -54); g.lineTo(-49, -62); g.lineTo(-58, -62); g.lineTo(-61, -54); g.lineTo(-64, -64); g.quadraticCurveTo(-72, -70, -72, -80); g.closePath(); });
        p.path('wall', (g) => { g.ellipse(0, -8, 300, 40, 0, 0, Math.PI); g.lineTo(-300, -34); g.ellipse(0, -30, 300, 40, 0, Math.PI, 0, true); g.lineTo(300, -8); });
        p.curve('wall2', 1.4, (g) => { for (let r = 0; r < 3; r++) for (let i = 0; i < 26; i++) { const a = Math.PI * (0.04 + (i + (r % 2) * 0.5) * 0.036), x = Math.cos(a) * 299, y = -28 + r * 8 + Math.sin(a) * 40; g.moveTo(x, y); g.lineTo(x, y + 7); } });
      } }],
    },
    sahara: {
      look: { sky: [[0, '#03070d'], [0.42, '#0a1f30'], [0.74, '#1e4550'], [0.92, '#5e7a5e'], [1, '#8f9560']], year: -6499, turn: [-0.45152, 0.81058, 0.37296, -0.36103, -0.54822, 0.7544], lat: 17, lst: 6, az: 130, milky: 0.95 },
      c: { far: '#224a4e', mid: '#15333a', near: '#050d10', water: '#2f5c62', glint: 'rgba(224,232,190,.34)', hut: '#3d5a50', lamp: LAMP },
      far(p) { const f = p.hill('far', 790, [[1, 5], [3, 3]]); p.many(16, 60, (x) => p.tree('far', x, f(x) + 3, p.rnd(28, 52), 1.7, 0.6)); },
      mid(p) { const f = p.hill('mid', 808, [[1, 5], [2, 3]]); p.water('water', 'glint', 826, 884, 170); p.fade('21,51,58', 0, 818, 1400, 22, 1, 0); p.many(5, 100, (x) => p.tree('mid', x, f(x) + 6, p.rnd(74, 112), 1.75, 0.55)); p.many(26, 40, (x) => p.reeds('mid', x, 832, p.rnd(26, 44), 6, 'head')); p.rect('near', 0, 884, 1400, 60); },
      near(p) { const f = p.hill('near', 888, [[1, 5], [3, 3]]); p.many(15, 70, (x) => p.reeds('near', x, f(x) + 3, p.rnd(70, 112), 8, 'head')); },
      marks: [{ w: 520, h: 200, up: 72, draw(p) { p.path('mid', (g) => { g.moveTo(-110, 6); g.quadraticCurveTo(-98, -50, -124, -92); g.lineTo(-112, -96); g.quadraticCurveTo(-92, -70, -88, -88); g.lineTo(-62, -118); g.lineTo(-56, -112); g.quadraticCurveTo(-82, -78, -80, -46); g.lineTo(-74, 6); }); for (let i = 0; i < 24; i++) p.oval('mid', -92 + p.rnd(-120, 120), -126 + p.rnd(-16, 13), p.rnd(24, 42), p.rnd(7, 13)); p.glow(150, -8, 60, '255,190,110', 0.4, 0.6); for (const [x, s] of [[110, 1], [196, 0.84]]) p.path('hut', (g) => { g.moveTo(x - 40 * s, 6); g.quadraticCurveTo(x - 34 * s, -40 * s, x, -46 * s); g.quadraticCurveTo(x + 34 * s, -40 * s, x + 40 * s, 6); }); p.path('near', (g) => { g.moveTo(100, 6); g.quadraticCurveTo(102, -20, 110, -21); g.quadraticCurveTo(119, -20, 120, 6); }); p.oval('lamp', 152, -3, 3, 5); } }],
    },

    uruk: {
      look: { sky: [[0, '#04060f'], [0.42, '#0b1330'], [0.7, '#24284e'], [0.86, '#6b4a45'], [1, '#a87a44']], year: -3199, turn: [0.31159, 0.86737, 0.38804, -0.38559, -0.25781, 0.88592], lat: 31.3, lst: 18.6, az: 90, milky: 0.95 },
      c: { far: '#3a3047', mid: '#1d1a2e', mid2: '#2f2940', shade: '#262036', line: 'rgba(12,9,20,.42)', pale: '#8b796c', pale2: '#63545a', lamp: LAMP, near: '#080710', water: '#4a3b4b', glint: 'rgba(236,184,120,.4)' },
      far(p) { const f = p.hill('far', 784, [[1, 3], [2, 2]]); p.boxes('far', f, 30, 24, 50, 9, 22); p.many(15, 40, (x) => p.palm('far', x, f(x) + 2, p.rnd(32, 48))); },
      mid(p) { const f = p.hill('mid', 822, [[1, 4], [2, 2]]); p.boxes('mid', f, 25, 38, 74, 18, 42, 0.3); p.many(8, 60, (x) => p.palm('mid', x, f(x) + 6, p.rnd(74, 108))); },
      near(p) { p.hill('near', 868, [[1, 4], [3, 2]]); p.water('water', 'glint', 862, 879, 60); const f = p.hill('near', 880, [[1, 4], [3, 2]]); p.many(13, 60, (x) => p.reeds('near', x, f(x) + 3, p.rnd(66, 104), 7, 'head')); },
      marks: [{ w: 540, h: 190, up: 76, draw(p) {
        p.poly('mid2', [-196, 6, -152, -88, 152, -88, 196, 6]); p.poly('shade', [82, 6, 68, -88, 152, -88, 196, 6]);
        p.curve('line', 1.3, (g) => { for (let i = -9; i <= 9; i++) { g.moveTo(i * 20.4, 3); g.lineTo(i * 16, -86); } });
        p.poly('mid2', [-152, -88, -136, -88, -240, 6, -266, 6]);
        p.rect('pale', -98, -158, 196, 71); p.rect('pale2', 45, -158, 53, 71); p.ink('line'); for (let i = 0; i < 15; i++) p.g.fillRect(-93 + i * 13.2, -150, 4, 63);
        p.rect('mid', -12, -128, 24, 41); p.rect('pale', -103, -163, 206, 7); p.rect('pale2', 45, -163, 58, 7);
        p.poly('shade', [-22, 6, -13, -88, 13, -88, 22, 6]); p.curve('line', 1.2, (g) => { for (let i = 0; i < 13; i++) { const u = i / 13; g.moveTo(-22 + u * 9, 4 - u * 92); g.lineTo(22 - u * 9, 4 - u * 92); } });
        p.rect('lamp', -3.5, -116, 7, 12); p.glow(0, -108, 44, '255,200,115', 0.4);
      } }],
    },
    giza: {
      look: { sky: [[0, '#03050d'], [0.45, '#081129'], [0.74, '#14274a'], [0.9, '#3b4a63'], [1, '#77705f']], year: -2569, turn: [0.45067, 0.81541, 0.36332, -0.36179, -0.20524, 0.90939], lat: 30, lst: 9.9, az: 186, milky: 0.95 },
      c: { far: '#222c44', far2: '#2c3750', mid: '#101827', line: 'rgba(10,16,34,.25)', pale: '#66738e', pale2: '#3c4a66', lamp: LAMP, near: '#05070d', water: '#2a3b54', glint: 'rgba(190,210,240,.3)', boat: '#070a13' },
      far(p) { p.hill('far', 766, [[1, 8], [2, 4]]); },
      mid(p) { const f = p.hill('mid', 796, [[1, 6], [2, 3]]); p.many(17, 60, (x) => p.palm('mid', x, f(x) + 5, p.rnd(48, 84))); p.boxes('mid', f, 7, 20, 26, 10, 18, 0.55); p.water('water', 'glint', 826, 884, 170); p.rect('near', 0, 882, 1400, 60); },
      near(p) { const f = p.hill('near', 884, [[1, 5], [3, 2]]); p.many(12, 60, (x) => p.reeds('near', x, f(x) + 3, p.rnd(64, 102), 6, 'papyrus')); },
      marks: [{ w: 480, h: 310, up: 118, behind: true, draw(p) {
        p.poly('pale', [-222, 8, -10, -286, 94, 8]); p.poly('pale2', [94, 8, -10, -286, 222, 8]);
        p.curve('line', 0.9, (g) => { for (let i = 1; i < 19; i++) { const q = i / 19, y = 8 - 294 * q; g.moveTo(-222 + 212 * q, y); g.lineTo(94 - 104 * q, y); } });
        for (const x of [-236, -204, 196, 214]) p.poly('far2', [x, 9, x + 3, -5, x + 21, -5, x + 24, 9]);
      } }, { w: 250, h: 110, up: 38, at: -0.24, near: 0.35, draw(p) {
        p.path('boat', (g) => { g.moveTo(-104, -24); g.quadraticCurveTo(-72, 10, 0, 10); g.quadraticCurveTo(72, 10, 108, -30); g.quadraticCurveTo(66, -5, 0, -5); g.quadraticCurveTo(-66, -5, -104, -24); });
        for (const x of [-52, -22, 8]) p.rect('boat', x, -25, 27, 22); p.curve('boat', 3, (g) => { g.moveTo(84, -16); g.lineTo(98, 14); }); p.rect('boat', 58, -30, 4, 22); p.oval('boat', 60, -34, 4.6);
      } }],
    },
    mohenjo: {
      look: { sky: [[0, '#04050d'], [0.42, '#0e1530'], [0.72, '#28304f'], [0.9, '#6a5650'], [1, '#9d7650']], year: -2199, turn: [0.52791, 0.77607, 0.34501, -0.34389, -0.17612, 0.92235], lat: 27.3, lst: 4.4, az: 118, milky: 0.95 },
      c: { far: '#393450', back: '#55454c', back2: '#40343f', mid: '#2a2233', brick: '#7a5b50', brick2: '#54404a', line: 'rgba(18,10,18,.34)', near: '#0a0710', lamp: LAMP, deep: '#160f1c', water: '#4c4354', glint: 'rgba(238,190,140,.36)' },
      far(p) { p.hill('far', 792, [[1, 3], [2, 2]]); p.water('water', 'glint', 794, 806, 46); p.rect('far', 0, 805, 1400, 40); p.many(12, 50, (x) => p.tree('far', x, 796, p.rnd(24, 40), 1.4)); },
      mid(p) { p.hill('mid', 824, [[1, 3], [2, 2]]); p.many(30, 90, (x) => { const w = p.rnd(48, 98), h = p.rnd(26, 62); p.rect(p.rnd() < 0.5 ? 'back' : 'back2', x - w / 2, 832 - h, w, h + 6); p.rect('mid', x - w / 2 - 2, 829 - h, w + 4, 3.4); p.lamps(x - w / 2, 836 - h, w, h * 0.7, 2, 0.24); }); p.rect('mid', 0, 832, 1400, 100); },
      near(p) { p.rect('near', 0, 880, 1400, 70); p.many(11, 110, (x) => { const w = p.rnd(90, 170), h = p.rnd(24, 60); p.rect('near', x - w / 2, 884 - h, w, h + 6); if (p.rnd() < 0.5) p.rect('near', x - w * 0.36, 884 - h - 18, w * 0.3, 20); p.lamps(x - w / 2, 886 - h, w, h * 0.6, 1, 0.4); }); },
      marks: [{ w: 660, h: 210, up: 66, draw(p) {
        const block = (x, w, h, dark) => { p.rect('brick', x, -h, w, h + 6); if (dark) p.rect('brick2', x + w - dark, -h, dark, h + 6); p.rect('mid', x - 3, -h - 4, w + 6, 5); p.ink('line'); for (let y = -h + 5; y < 0; y += 7) { p.g.fillRect(x, y, w, 1); for (let k = ((y / 7) & 1) * 6; k < w; k += 13) p.g.fillRect(x + k, y, 1, 7); } };
        block(-300, 116, 78, 34); block(-196, 104, 128, 30); block(-100, 78, 92, 22); block(26, 92, 104, 28); block(112, 116, 146, 36); block(222, 84, 84, 24);
        for (const [x, y] of [[-270, -56], [-168, -100], [-140, -60], [-78, -62], [48, -76], [138, -118], [168, -72], [246, -56]]) p.rect('lamp', x, y, 6, 9);
        for (const [x, h] of [[-250, 30], [-176, 32], [-80, 30], [66, 32], [158, 34], [262, 28]]) p.rect('deep', x, -h, 15, h + 6);
        p.path('deep', (g) => { g.moveTo(-22, 8); g.lineTo(-12, -92); g.lineTo(20, -104); g.lineTo(26, 8); });
        p.path('brick', (g) => { g.ellipse(2, 0, 25, 7, 0, 0, 7); }); p.rect('brick', -23, -19, 50, 20); p.path('deep', (g) => { g.ellipse(2, -19, 25, 7, 0, 0, 7); }); p.curve('brick', 3, (g) => { g.ellipse(2, -19, 24, 6.4, 0, 0, 7); });
      } }],
    },
    knossos: {
      look: { sky: [[0, '#05050f'], [0.4, '#0f1030'], [0.68, '#2b2a5c'], [0.86, '#5f5273'], [1, '#a98260']], year: -1599, turn: [0.64428, 0.69925, 0.30977, -0.30914, -0.13236, 0.94176], lat: 35.3, lst: 17.2, az: 165, milky: 0.95 },
      c: { far: '#3a365c', far2: '#2f2c50', mid: '#1c1a33', block: '#5a5068', block2: '#4a4258', roof: '#2c2742', deep: '#171329', pale: '#a8958a', lamp: LAMP, near: '#080712' },
      far(p) { p.path('far', (g) => { const k = [[0, 150], [140, 176], [290, 208], [390, 196], [520, 250], [640, 232], [760, 188], [890, 170], [1030, 198], [1170, 178], [1290, 154], [1400, 150]]; g.moveTo(0, 900); g.lineTo(0, 750); for (let i = 1; i < k.length; i++) { const a = k[i - 1], b = k[i]; g.quadraticCurveTo((a[0] + b[0]) / 2, 900 - (a[1] + b[1]) / 2 - 7, b[0], 900 - b[1]); } g.lineTo(1400, 900); }); p.hill('far2', 792, [[1, 12], [2, 6]]); },
      mid(p) { const f = p.hill('mid', 806, [[1, 13], [2, 6]]); p.many(17, 60, (x) => p.tree('mid', x, f(x) + 8, p.rnd(38, 58), 1.15)); p.many(4, 40, (x) => { p.cypress('mid', x, f(x) + 8, p.rnd(76, 98)); p.cypress('mid', x + 16, f(x) + 8, p.rnd(60, 84)); }); },
      near(p) { const f = p.hill('near', 860, [[1, 12], [2, 5]]); p.many(7, 120, (x) => p.tree('near', x, f(x) + 12, p.rnd(92, 126), 1.2)); },
      marks: [{ w: 600, h: 240, up: 72, draw(p) {
        const col = (x, y, h) => { p.poly('pale', [x - 4, y, x - 5.8, y - h, x + 5.8, y - h, x + 4, y]); p.rect('pale', x - 9, y - h - 4, 18, 5); };
        const block = (x, y, w, h, n, tone) => { p.rect(tone || 'block', x, y - h, w, h); p.rect('roof', x - 4, y - h - 6, w + 8, 6.5); if (n) { p.rect('deep', x + 8, y - h + 9, w - 16, h - 15); for (let i = 0; i < n; i++) col(x + 8 + ((w - 16) * (i + 0.5)) / n, y - 6, h - 20); } };
        block(-272, 12, 164, 54, 0, 'block2'); block(-246, -42, 116, 46, 3); block(-118, 8, 262, 60, 0); block(-110, -52, 122, 54, 4); block(22, -52, 118, 50, 0, 'block2'); block(-88, -112, 92, 46, 0, 'block2'); block(36, -108, 94, 46, 3); block(150, 14, 138, 58, 0, 'block2'); block(158, -44, 90, 42, 0);
        for (const [x, y] of [[-232, -14], [-196, -14], [-78, -24], [-38, -24], [50, -78], [90, -78], [-62, -138], [-30, -138], [178, -12], [226, -12], [190, -66], [84, -22]]) p.rect('lamp', x, y, 6, 10);
        p.cypress('mid', -286, 14, 104); p.cypress('mid', 292, 16, 96);
      } }],
    },
    anyang: {
      look: { sky: [[0, '#03060d'], [0.44, '#0b1a2c'], [0.74, '#23394a'], [0.92, '#5b6058'], [1, '#8a7a58']], year: -1199, turn: [0.71472, 0.63971, 0.28275, -0.28235, -0.10596, 0.95344], lat: 36.1, lst: 13.2, az: 4, milky: 0.95 },
      c: { far: '#2a3c4c', mid: '#182631', near: '#060b0f', thatch: '#6f6350', thatch2: '#4c4640', wood: '#8a5f45', earth: '#3b4144', deep: '#10181f', lamp: LAMP, water: '#364a55', glint: 'rgba(226,214,170,.32)' },
      far(p) { p.hill('far', 786, [[1, 4], [2, 3]]); p.many(22, 40, (x) => { const s = p.rnd(0.6, 1); p.poly('far', [x - 20 * s, 790, x - 24 * s, 782, x, 760 - 6 * s, x + 24 * s, 782, x + 20 * s, 790]); }); p.many(13, 50, (x) => p.tree('far', x, 790, p.rnd(26, 44), 1.3)); },
      mid(p) { const f = p.hill('mid', 820, [[1, 4], [2, 3]]); p.many(13, 60, (x) => { const s = p.rnd(0.8, 1.2), y = f(x) + 5; p.rect('mid', x - 24 * s, y - 20 * s, 48 * s, 26 * s); p.poly('mid', [x - 38 * s, y - 14 * s, x - 6 * s, y - 50 * s, x + 6 * s, y - 50 * s, x + 38 * s, y - 14 * s]); if (p.rnd() < 0.5) p.rect('lamp', x - 4, y - 11 * s, 5, 8); }); p.water('water', 'glint', 846, 862, 60); p.rect('mid', 0, 861, 1400, 80); },
      near(p) { const f = p.hill('near', 884, [[1, 6], [2, 4]]); p.many(70, 30, (x) => p.grass('near', x, f(x) + 4, p.rnd(18, 36), 7)); p.many(4, 130, (x) => p.tree('near', x, f(x) + 8, p.rnd(80, 112), 1.25)); },
      marks: [{ w: 680, h: 210, up: 74, draw(p) {
        const hall = (x, w, h, tone) => { p.rect('earth', x - w / 2 - 22, -20, w + 44, 28); p.rect('deep', x - w / 2, -20 - h, w, h); const n = Math.round(w / 27); for (let i = 0; i <= n; i++) p.rect('wood', x - w / 2 + (w * i) / n - 3, -20 - h, 6, h); for (let i = 0; i < n; i++) if (i % 3 === 1) { p.rect('lamp', x - w / 2 + (w * (i + 0.36)) / n, -20 - h * 0.6, 7, 10); } const e = h * 1.35, y = -16 - h; p.path(tone, (g) => { g.moveTo(x - w / 2 - 36, y + 8); g.lineTo(x - w / 2 + 22, y - e); g.lineTo(x + w / 2 - 22, y - e); g.lineTo(x + w / 2 + 36, y + 8); }); p.curve('deep', 1, (g) => { for (let i = 1; i < 26; i++) { const u = i / 26; g.moveTo(x - w / 2 + 22 + (w - 44) * u, y - e + 3); g.lineTo(x - w / 2 - 36 + (w + 72) * u, y + 6); } }); p.rect('thatch2', x - w / 2 + 14, y - e - 5, w - 28, 8); };
        hall(-120, 320, 46, 'thatch'); hall(212, 170, 36, 'thatch2');
      } }],
    },
  };
  window.PS.DriftLands = LANDS;
})();
