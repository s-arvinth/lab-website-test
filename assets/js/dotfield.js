/*
 * BiSECt Lab dot field.
 *
 * One lattice of dots, five pictures. Each scene lights up part of the same
 * lattice to draw one scale the lab works at: a molecule, a reaction, a
 * network, a process and a population.
 *
 * Usage:
 *   <canvas data-dotfield="hero"></canvas>            cycles through all scenes
 *   <canvas data-dotfield="glyph" data-scene="networks"></canvas>
 *                                                     plays one scene once, then holds
 * Tabs: buttons with data-dotfield-tab="<scene key>" inside the nearest
 * [data-dotfield-root] select a scene. Their data-caption text is copied into
 * the element marked data-dotfield-caption.
 *
 * Debug: add ?df_scene=2&df_t=3.5 to the URL to freeze the hero on one frame.
 */
(function () {
  'use strict';

  // ------------------------------------------------------------------ lattice

  var COLS = 26;
  var ROWS = 11;
  var RY = Math.sqrt(3) / 2;   // row spacing, in units of the dot pitch
  var R0 = 0.285;              // dot radius, in units of the dot pitch
  var PAD = 0.8;               // margin around the lattice, in pitches
  var W_UNITS = COLS - 0.5 + 2 * PAD;
  var H_UNITS = (ROWS - 1) * RY + 2 * PAD;

  // First and last column of each row. Together they give the lattice its outline.
  var SPAN = [
    [8, 18], [5, 21], [3, 23], [2, 24], [1, 25], [0, 25],
    [0, 24], [1, 24], [3, 22], [5, 20], [8, 17]
  ];

  var dots = [];
  var lookup = {};
  (function () {
    for (var r = 0; r < ROWS; r++) {
      for (var c = SPAN[r][0]; c <= SPAN[r][1]; c++) {
        lookup[r * COLS + c] = dots.length;
        dots.push({ c: c, r: r, x: c + 0.5 * (r & 1), y: r * RY });
      }
    }
  })();
  var N = dots.length;

  // Dot index from column and row, or -1 when outside the outline.
  function D(c, r) {
    if (r < 0 || r >= ROWS) return -1;
    var i = lookup[r * COLS + c];
    return i === undefined ? -1 : i;
  }
  // Dot index from axial hex coordinates (q, r). Neighbours differ by
  // (1,0) (1,-1) (0,-1) (-1,0) (-1,1) (0,1).
  function AX(q, r) { return D(q + (r - (r & 1)) / 2, r); }
  function axX(q, r) { return q + r / 2; }
  function axY(q, r) { return r * RY; }

  var neighbours = (function () {
    var out = [];
    for (var i = 0; i < N; i++) {
      var list = [];
      for (var j = 0; j < N; j++) {
        if (i === j) continue;
        var dx = dots[i].x - dots[j].x, dy = dots[i].y - dots[j].y;
        if (dx * dx + dy * dy < 1.1) list.push(j);
      }
      out.push(list);
    }
    return out;
  })();

  // ------------------------------------------------------------------ helpers

  function hex(h) {
    return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  }
  var PAL = {
    base: hex('#e6eef5'),
    ink: hex('#17457a'),
    blue: hex('#3f8fe0'),
    teal: hex('#18a79b'),
    coral: hex('#ef5b6c'),
    amber: hex('#f2ab3a'),
    violet: hex('#8b72d8'),
    mist: hex('#8fa9c9'),
    line: hex('#a9bdd2')
  };
  function mixc(a, b, k) {
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  }
  function css(c, a) {
    return 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + a + ')';
  }
  function clamp(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function ss(x) { x = clamp(x); return x * x * (3 - 2 * x); }
  // 0 before t0, 1 after t0 + d, smooth in between.
  function ramp(t, t0, d) { return ss((t - t0) / d); }
  // A short bump that starts at t0, used to make a dot "pop" as it appears.
  function pop(t, t0) {
    var x = (t - t0) / 0.42;
    return x <= 0 || x >= 1 ? 0 : Math.sin(x * Math.PI);
  }
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ------------------------------------------------------------------ frame

  // A frame collects what a scene wants drawn at one instant.
  function Frame() {
    this.amt = new Float32Array(N);
    this.scl = new Float32Array(N);
    this.col = new Array(N);
    this.lines = [];
    this.paths = [];
    this.marks = [];
  }
  Frame.prototype.reset = function () {
    for (var i = 0; i < N; i++) { this.amt[i] = 0; this.scl[i] = 1; }
    this.lines.length = 0;
    this.paths.length = 0;
    this.marks.length = 0;
  };
  // Colour dot i. k in 0..1 is how far it has moved from grey to the colour.
  Frame.prototype.dot = function (i, col, k, scale) {
    if (i < 0 || k <= 0) return;
    if (k >= this.amt[i]) { this.amt[i] = k > 1 ? 1 : k; this.col[i] = col; }
    if (scale && scale > this.scl[i]) this.scl[i] = scale;
  };
  // A straight line, drawn from its start up to `prog` of its length.
  Frame.prototype.line = function (x1, y1, x2, y2, col, a, w, prog, dash) {
    if (a <= 0) return;
    if (prog === undefined) prog = 1;
    if (prog <= 0) return;
    this.lines.push([x1, y1, x1 + (x2 - x1) * prog, y1 + (y2 - y1) * prog, col, a, w, dash || null]);
  };
  Frame.prototype.path = function (pts, col, a, w, dash) {
    if (a <= 0 || pts.length < 2) return;
    this.paths.push([pts, col, a, w, dash || null]);
  };
  // kind: 'disc' (filled), 'ring' (outline) or 'head' (arrow head, r = size, extra = angle)
  Frame.prototype.mark = function (kind, x, y, r, col, a, extra) {
    if (a <= 0) return;
    this.marks.push([kind, x, y, r, col, a, extra || 0]);
  };

  // ------------------------------------------------------------------ molecules

  var HEXD = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];

  function Mol() {
    this.atoms = [];
    this.bonds = [];
    this._a = {};
    this._b = {};
  }
  Mol.prototype.atom = function (q, r, el) {
    var k = q + ',' + r;
    if (this._a[k] === undefined) {
      this._a[k] = this.atoms.length;
      this.atoms.push({ q: q, r: r, x: axX(q, r), y: axY(q, r), el: el || 'C', dot: AX(q, r) });
    } else if (el) {
      this.atoms[this._a[k]].el = el;
    }
    return this._a[k];
  };
  Mol.prototype.bond = function (a, b, order, cx, cy) {
    var k = a < b ? a + '-' + b : b + '-' + a;
    if (this._b[k] !== undefined) return this._b[k];
    this._b[k] = this.bonds.length;
    this.bonds.push({ a: a, b: b, order: order || 1, cx: cx, cy: cy });
    return this._b[k];
  };
  // A six-membered ring around (q, r). phase 1 or 2 picks which bonds are double.
  Mol.prototype.ring = function (q, r, phase) {
    var ids = [], i;
    for (i = 0; i < 6; i++) ids.push(this.atom(q + HEXD[i][0], r + HEXD[i][1]));
    for (i = 0; i < 6; i++) {
      var dbl = phase && (i % 2 === phase - 1);
      this.bond(ids[i], ids[(i + 1) % 6], dbl ? 2 : 1, axX(q, r), axY(q, r));
    }
    return ids;
  };
  // Order the atoms outward from `start`, the way a model writes a molecule one atom at a time.
  Mol.prototype.grow = function (start) {
    var n = this.atoms.length, adj = [], i;
    for (i = 0; i < n; i++) adj.push([]);
    this.bonds.forEach(function (b) { adj[b.a].push(b.b); adj[b.b].push(b.a); });
    var order = new Array(n), seen = new Array(n), queue = [start], k = 0, atoms = this.atoms;
    for (i = 0; i < n; i++) { order[i] = -1; seen[i] = false; }
    seen[start] = true;
    // Breadth first, so each ring closes before the molecule grows past it.
    while (queue.length) {
      var a = queue.shift();
      order[a] = k++;
      adj[a].sort(function (u, v) { return atoms[u].x - atoms[v].x || atoms[u].y - atoms[v].y; });
      adj[a].forEach(function (b) { if (!seen[b]) { seen[b] = true; queue.push(b); } });
    }
    this.order = order;
    return order;
  };

  var EL = { C: PAL.ink, N: PAL.blue, O: PAL.coral, F: PAL.amber };

  // Draw one bond between atoms pa and pb. `prog` grows the bond from pa to pb.
  function drawBond(f, pa, pb, bond, col, a, prog, dash) {
    var w = 0.085;
    if (bond.order !== 2) { f.line(pa.x, pa.y, pb.x, pb.y, col, a, w, prog, dash); return; }
    var dx = pb.x - pa.x, dy = pb.y - pa.y, len = Math.sqrt(dx * dx + dy * dy);
    var nx = -dy / len, ny = dx / len;
    if (bond.cx !== undefined) {
      // Ring bond: second stroke sits just inside the ring, a little shorter.
      var mx = (pa.x + pb.x) / 2, my = (pa.y + pb.y) / 2;
      var s = (bond.cx - mx) * nx + (bond.cy - my) * ny > 0 ? 1 : -1;
      var off = 0.17 * s, cut = 0.2;
      f.line(pa.x, pa.y, pb.x, pb.y, col, a, w, prog, dash);
      f.line(pa.x + dx * cut + nx * off, pa.y + dy * cut + ny * off,
             pb.x - dx * cut + nx * off, pb.y - dy * cut + ny * off, col, a * 0.9, w * 0.8, prog, dash);
    } else {
      var o = 0.075;
      f.line(pa.x + nx * o, pa.y + ny * o, pb.x + nx * o, pb.y + ny * o, col, a, w * 0.9, prog, dash);
      f.line(pa.x - nx * o, pa.y - ny * o, pb.x - nx * o, pb.y - ny * o, col, a, w * 0.9, prog, dash);
    }
  }

  // ------------------------------------------------------------------ scene 1: a molecule, written atom by atom

  var sceneMolecules = (function () {
    var m = new Mol();
    m.ring(5, 5, 1);
    m.ring(7, 4, 2);
    var c1 = m.atom(9, 4), n1 = m.atom(9, 5, 'N'), c2 = m.atom(10, 5), c3 = m.atom(11, 4);
    var o1 = m.atom(11, 3, 'O'), n2 = m.atom(12, 4, 'N'), c4 = m.atom(12, 5);
    m.bond(m.atom(8, 4), c1); m.bond(c1, n1); m.bond(n1, c2); m.bond(c2, c3);
    m.bond(c3, o1, 2); m.bond(c3, n2); m.bond(n2, c4);
    m.ring(14, 5, 1);
    m.bond(c4, m.atom(13, 5));
    m.bond(m.atom(15, 4), m.atom(16, 3, 'F'));
    var o2 = m.atom(16, 5, 'O'), c5 = m.atom(16, 6);
    m.bond(m.atom(15, 5), o2); m.bond(o2, c5);
    m.ring(18, 6, 1);
    m.atom(18, 7, 'N');
    m.bond(c5, m.atom(17, 6));
    m.bond(m.atom(19, 5), m.atom(20, 4));
    var oh = m.atom(3, 5, 'O');
    m.bond(m.atom(4, 5), oh);
    m.bond(m.atom(4, 6), m.atom(3, 7));
    m.grow(oh);

    var T0 = 0.35, STEP = 0.078;
    var last = m.atoms.length - 1;
    function born(i) { return T0 + m.order[i] * STEP; }

    return {
      key: 'molecules',
      dur: 7.4,
      hold: 5.4,
      draw: function (f, t) {
        var i;
        for (i = 0; i < m.bonds.length; i++) {
          var b = m.bonds[i];
          var first = m.order[b.a] <= m.order[b.b] ? b.a : b.b;
          var second = first === b.a ? b.b : b.a;
          var prog = ramp(t, born(second) - 0.06, 0.2);
          drawBond(f, m.atoms[first], m.atoms[second], b, PAL.ink, 0.85, prog);
        }
        for (i = 0; i < m.atoms.length; i++) {
          var a = m.atoms[i], tb = born(i);
          f.dot(a.dot, EL[a.el], ramp(t, tb, 0.22), 1 + 0.32 * pop(t, tb));
          // Cursor ring on the atom being written.
          var age = t - tb;
          if (age > 0 && age < 0.5 && m.order[i] <= last) {
            f.mark('ring', a.x, a.y, R0 + 0.08 + 0.26 * (age / 0.5), EL[a.el], 0.45 * (1 - age / 0.5));
          }
        }
      }
    };
  })();

  // ------------------------------------------------------------------ scene 2: a reaction, read backwards

  var sceneReactions = (function () {
    // Target: ring A - C(=O) - N - ring B - X. It is cut at the C-N bond.
    var tg = new Mol();
    tg.ring(5, 5, 1);
    var cC = tg.atom(7, 5), cO = tg.atom(7, 6, 'O'), cN = tg.atom(8, 4, 'N');
    tg.bond(tg.atom(6, 5), cC); tg.bond(cC, cO, 2);
    var cut = tg.bond(cC, cN);
    tg.ring(10, 4, 2);
    tg.bond(cN, tg.atom(9, 4));
    tg.bond(tg.atom(11, 3), tg.atom(12, 2, 'F'));
    // Which side of the cut each atom is on: 0 = acid part, 1 = amine part.
    // Walk outward from the nitrogen without crossing the cut bond.
    var side = tg.atoms.map(function () { return 0; });
    (function () {
      var todo = [cN];
      side[cN] = 1;
      while (todo.length) {
        var a = todo.pop();
        tg.bonds.forEach(function (b, bi) {
          if (bi === cut) return;
          var other = b.a === a ? b.b : b.b === a ? b.a : -1;
          if (other >= 0 && !side[other]) { side[other] = 1; todo.push(other); }
        });
      }
    })();

    // Precursor 1: ring A - C(=O) - OH
    var p1 = new Mol();
    p1.ring(17, 2, 1);
    var pC = p1.atom(19, 2), pO = p1.atom(19, 3, 'O'), pOH = p1.atom(20, 1, 'O');
    p1.bond(p1.atom(18, 2), pC); p1.bond(pC, pO, 2); p1.bond(pC, pOH);
    // Precursor 2: H2N - ring B - X
    var p2 = new Mol();
    p2.ring(15, 8, 2);
    var qN = p2.atom(13, 8, 'N');
    p2.bond(qN, p2.atom(14, 8));
    p2.bond(p2.atom(16, 7), p2.atom(17, 6, 'F'));

    var COLA = PAL.teal, COLB = PAL.violet;
    var midY = 4.55 * RY;
    var ends = [[16.25, 2.55 * RY], [16.25, 7.55 * RY]];

    function drawMol(f, mol, col, a, t, t0) {
      var i;
      for (i = 0; i < mol.bonds.length; i++) {
        var b = mol.bonds[i];
        drawBond(f, mol.atoms[b.a], mol.atoms[b.b], b, col, 0.85 * a, 1);
      }
      for (i = 0; i < mol.atoms.length; i++) {
        f.dot(mol.atoms[i].dot, col, a, 1 + 0.22 * pop(t, t0 + 0.02 * i));
      }
    }

    return {
      key: 'reactions',
      dur: 7.4,
      hold: 5.4,
      draw: function (f, t) {
        var i, b;
        var split = ramp(t, 1.7, 0.7);         // target recolours into its two parts
        var flash = pop(t, 1.35) + pop(t, 1.75);
        for (i = 0; i < tg.bonds.length; i++) {
          b = tg.bonds[i];
          var pa = tg.atoms[b.a], pb = tg.atoms[b.b];
          var shown = ramp(t, 0.3 + 0.045 * Math.min(pa.x, pb.x) - 0.25, 0.3);
          if (i === cut) {
            var cc = mixc(PAL.ink, PAL.coral, ramp(t, 1.25, 0.3));
            f.line(pa.x, pa.y, pb.x, pb.y, cc, 0.95 * shown, 0.085 + 0.07 * flash, 1, split > 0.6 ? [0.11, 0.11] : null);
          } else {
            var bc = mixc(PAL.ink, side[b.a] ? COLB : COLA, split);
            drawBond(f, pa, pb, b, bc, 0.85 * shown, 1);
          }
        }
        for (i = 0; i < tg.atoms.length; i++) {
          var a = tg.atoms[i], tb = 0.3 + 0.045 * a.x - 0.2;
          f.dot(a.dot, mixc(PAL.ink, side[i] ? COLB : COLA, split), ramp(t, tb, 0.3), 1 + 0.25 * pop(t, tb));
        }
        // The fork: one target, two simpler molecules.
        var stem = ramp(t, 2.35, 0.3), arm = ramp(t, 2.6, 0.4), head = ramp(t, 2.9, 0.2);
        f.line(13.75, midY, 14.85, midY, PAL.mist, 0.9, 0.075, stem);
        for (i = 0; i < 2; i++) {
          f.line(14.85, midY, ends[i][0], ends[i][1], PAL.mist, 0.9, 0.075, arm);
          f.mark('head', ends[i][0], ends[i][1], 0.2, PAL.mist, 0.95 * head,
                 Math.atan2(ends[i][1] - midY, ends[i][0] - 14.85));
        }
        drawMol(f, p1, COLA, ramp(t, 3.0, 0.45), t, 3.0);
        drawMol(f, p2, COLB, ramp(t, 3.25, 0.45), t, 3.25);
      }
    };
  })();

  // ------------------------------------------------------------------ scene 3: a network, and the part of it that is active

  var sceneNetworks = (function () {
    var P = [
      [2, 5], [5, 3], [5, 7], [8, 2], [8, 5], [9, 8], [12, 3], [12, 6], [13, 9],
      [15, 1], [16, 4], [16, 7], [19, 2], [20, 5], [19, 8], [23, 4], [23, 6]
    ];
    var nodes = P.map(function (p) { var i = D(p[0], p[1]); return { dot: i, x: dots[i].x, y: dots[i].y }; });
    var E = [
      [0, 1, 1], [0, 2, 1], [1, 3, 0], [1, 4, 1], [2, 4, 0], [2, 5, 1], [3, 6, 0], [4, 6, 0], [4, 7, 1],
      [5, 7, 1], [5, 8, 0], [6, 9, 0], [6, 10, 0], [7, 10, 1], [7, 11, 0], [8, 11, 0], [9, 12, 0],
      [10, 12, 1], [10, 13, 1], [11, 13, 0], [11, 14, 0], [12, 15, 1], [13, 15, 1], [13, 16, 1], [14, 16, 0]
    ];
    var active = nodes.map(function () { return false; });
    E.forEach(function (e) { if (e[2]) { active[e[0]] = true; active[e[1]] = true; } });
    var GAP = R0 + 0.12;

    return {
      key: 'networks',
      dur: 7.4,
      hold: 5.4,
      draw: function (f, t) {
        var prune = ramp(t, 1.9, 0.9);      // inactive reactions fade, active ones stay
        var i;
        for (i = 0; i < E.length; i++) {
          var a = nodes[E[i][0]], b = nodes[E[i][1]], on = E[i][2];
          var dx = b.x - a.x, dy = b.y - a.y, len = Math.sqrt(dx * dx + dy * dy);
          var ux = dx / len, uy = dy / len;
          var x1 = a.x + ux * GAP, y1 = a.y + uy * GAP, x2 = b.x - ux * GAP, y2 = b.y - uy * GAP;
          var prog = ramp(t, 0.35 + 0.045 * a.x, 0.45);
          if (on) {
            f.line(x1, y1, x2, y2, mixc(PAL.line, PAL.teal, prune), 0.9, 0.07 + 0.035 * prune, prog);
            f.mark('head', x2, y2, 0.17, mixc(PAL.line, PAL.teal, prune), 0.95 * ramp(t, 0.75 + 0.045 * a.x, 0.2), Math.atan2(dy, dx));
            // Flux: small beads that travel along the active reactions.
            if (t > 2.6) {
              var seg = len - 2 * GAP, speed = 2.3;
              for (var k = 0; k < 2; k++) {
                var s = ((t - 2.6) * speed - a.x * 0.9 + k * (seg + 1.6) / 2) % (seg + 1.6);
                if (s < 0) s += seg + 1.6;
                if (s <= seg) {
                  var edge = Math.min(s, seg - s);
                  f.mark('disc', x1 + ux * s, y1 + uy * s, 0.11, PAL.coral, ramp(t, 2.6, 0.5) * clamp(edge / 0.25));
                }
              }
            }
          } else {
            f.line(x1, y1, x2, y2, PAL.line, 0.9 * (1 - 0.72 * prune), 0.07, prog, prune > 0.5 ? [0.09, 0.14] : null);
          }
        }
        for (i = 0; i < nodes.length; i++) {
          var n = nodes[i], tb = 0.25 + 0.045 * n.x;
          var k = ramp(t, tb, 0.3);
          if (active[i]) {
            f.dot(n.dot, mixc(PAL.mist, PAL.teal, prune), k, 1 + 0.25 * pop(t, tb) + 0.12 * prune);
          } else {
            f.dot(n.dot, PAL.mist, k * (1 - 0.6 * prune), 1 + 0.25 * pop(t, tb));
          }
        }
      }
    };
  })();

  // ------------------------------------------------------------------ scene 4: a process, measured and brought to its setpoint

  var sceneProcesses = (function () {
    var X0 = 1.0, X1 = 24.6, S1 = 5.6, S2 = 15.6;
    var Y0 = 7, Y1 = 3, Y2 = 5.4;
    var ZETA = 0.4, OM = 1.25, OMD = OM * Math.sqrt(1 - ZETA * ZETA);
    function step(tau) {
      if (tau <= 0) return 0;
      return 1 - Math.exp(-ZETA * OM * tau) * (Math.cos(OMD * tau) + ZETA / Math.sqrt(1 - ZETA * ZETA) * Math.sin(OMD * tau));
    }
    function resp(x) { return Y0 + (Y1 - Y0) * step(x - S1) + (Y2 - Y1) * step(x - S2); }
    var rnd = rng(11);
    // Noisy samples of the response. Every half pitch along the time axis, the
    // measurement lands on the nearest dot of the row parity that exists there.
    var samples = [];
    for (var xs = X0; xs <= X1 + 1e-6; xs += 0.5) {
      var odd = Math.abs(xs - Math.round(xs)) > 0.25 ? 1 : 0;
      var m = resp(xs) + (rnd() - 0.5) * 0.9;
      var row = Math.round((m - odd) / 2) * 2 + odd;
      var keep = rnd() < 0.8;
      var di = D(Math.round(xs - 0.5 * odd), row);
      if (keep && di >= 0 && Math.abs(row - resp(xs)) <= 1.2) samples.push(di);
    }
    var curve = [];
    for (var x = X0; x <= X1 + 1e-6; x += 0.1) curve.push([x, resp(x) * RY]);
    var setpoint = [[X0, Y0 * RY], [S1, Y0 * RY], [S1, Y1 * RY], [S2, Y1 * RY], [S2, Y2 * RY], [X1, Y2 * RY]];

    return {
      key: 'processes',
      dur: 7.4,
      hold: 5.4,
      draw: function (f, t) {
        var cur = X0 + (X1 - X0) * clamp((t - 0.7) / 3.5);
        f.path(setpoint, PAL.amber, 0.95 * ramp(t, 0.25, 0.5), 0.07, [0.2, 0.16]);
        for (var i = 0; i < samples.length; i++) {
          var d = dots[samples[i]];
          var tb = 0.7 + 3.5 * (d.x - X0) / (X1 - X0);
          f.dot(samples[i], PAL.blue, 0.8 * ramp(t, tb, 0.2), 1 + 0.3 * pop(t, tb));
        }
        var pts = [];
        for (var k = 0; k < curve.length && curve[k][0] <= cur; k++) pts.push(curve[k]);
        f.path(pts, PAL.teal, t > 0.7 ? 1 : 0, 0.1);
        if (cur > X0 && cur < X1) {
          f.line(cur, 0.2 * RY, cur, 9.8 * RY, PAL.mist, 0.5, 0.035);
          f.mark('disc', cur, resp(cur) * RY, 0.17, PAL.teal, 1);
        } else if (cur >= X1) {
          f.mark('disc', X1, resp(X1) * RY, 0.17, PAL.teal, 1);
        }
      }
    };
  })();

  // ------------------------------------------------------------------ scene 5: a population, and an outbreak that vaccination stops

  var scenePopulations = (function () {
    var rnd = rng(23);
    var vacc = new Array(N), tv = new Array(N), tinf = new Array(N), i, j;
    for (i = 0; i < N; i++) {
      var cover = 0.1 + 0.6 * ss((dots[i].x - 8.5) / 8);   // coverage rises from left to right
      vacc[i] = rnd() < cover;
      tv[i] = 0.3 + 0.7 * rnd();
      tinf[i] = Infinity;
    }
    var seeds = [D(2, 4), D(3, 7)];
    seeds.forEach(function (s) { vacc[s] = false; tinf[s] = 1.25; });
    var delay = [];
    for (i = 0; i < N; i++) delay.push(0.1 + 0.09 * rnd());
    var changed = true, guard = 0;
    while (changed && guard++ < 200) {
      changed = false;
      for (i = 0; i < N; i++) {
        if (vacc[i]) continue;
        for (j = 0; j < neighbours[i].length; j++) {
          var nb = neighbours[i][j];
          if (vacc[nb] || tinf[nb] === Infinity) continue;
          var cand = tinf[nb] + delay[i];
          if (cand < tinf[i] - 1e-9) { tinf[i] = cand; changed = true; }
        }
      }
    }
    var REC = hex('#f6b7bf');   // recovered: a faded version of the infection colour

    return {
      key: 'populations',
      dur: 7.4,
      hold: 5.4,
      draw: function (f, t) {
        for (var i = 0; i < N; i++) {
          if (vacc[i]) {
            f.dot(i, PAL.teal, ramp(t, tv[i], 0.3), 1 + 0.2 * pop(t, tv[i]));
          } else if (tinf[i] < Infinity) {
            var k = ramp(t, tinf[i], 0.18);
            var rec = ramp(t, tinf[i] + 0.9, 0.8);
            f.dot(i, mixc(PAL.coral, REC, rec), k, 1 + 0.3 * pop(t, tinf[i]));
          }
        }
      }
    };
  })();

  var SCENES = [sceneMolecules, sceneReactions, sceneNetworks, sceneProcesses, scenePopulations];
  var BYKEY = {};
  SCENES.forEach(function (s, i) { BYKEY[s.key] = i; });

  // ------------------------------------------------------------------ renderer

  function Field(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.frame = new Frame();
    this.w = 0;
    this.h = 0;
    this.resize();
  }
  Field.prototype.resize = function () {
    var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    var w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return false;
    if (w !== this.w || h !== this.h || dpr !== this.dpr) {
      this.w = w; this.h = h; this.dpr = dpr;
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
    }
    return true;
  };
  // Draw scene `si` at local time t. `env` (0..1) fades the whole scene in and out.
  Field.prototype.render = function (si, t, env) {
    if (!this.resize()) return;
    var ctx = this.ctx, f = this.frame, i;
    var p = Math.min(this.w / W_UNITS, this.h / H_UNITS) * this.dpr;
    var ox = (this.canvas.width - W_UNITS * p) / 2 + PAD * p;
    var oy = (this.canvas.height - H_UNITS * p) / 2 + PAD * p;

    f.reset();
    SCENES[si].draw(f, t);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(p, 0, 0, p, ox, oy);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.fillStyle = css(PAL.base, 1);
    ctx.beginPath();
    for (i = 0; i < N; i++) {
      ctx.moveTo(dots[i].x + R0, dots[i].y);
      ctx.arc(dots[i].x, dots[i].y, R0, 0, 6.2832);
    }
    ctx.fill();

    for (i = 0; i < f.paths.length; i++) {
      var q = f.paths[i];
      ctx.strokeStyle = css(q[1], q[2] * env);
      ctx.lineWidth = q[3];
      ctx.setLineDash(q[4] || []);
      ctx.beginPath();
      ctx.moveTo(q[0][0][0], q[0][0][1]);
      for (var k = 1; k < q[0].length; k++) ctx.lineTo(q[0][k][0], q[0][k][1]);
      ctx.stroke();
    }
    for (i = 0; i < f.lines.length; i++) {
      var l = f.lines[i];
      ctx.strokeStyle = css(l[4], l[5] * env);
      ctx.lineWidth = l[6];
      ctx.setLineDash(l[7] || []);
      ctx.beginPath();
      ctx.moveTo(l[0], l[1]);
      ctx.lineTo(l[2], l[3]);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    for (i = 0; i < N; i++) {
      var a = f.amt[i] * env;
      if (a < 0.004) continue;
      ctx.fillStyle = css(f.col[i], a);
      ctx.beginPath();
      ctx.arc(dots[i].x, dots[i].y, R0 * (1 + (f.scl[i] - 1) * Math.min(1, a * 1.5)), 0, 6.2832);
      ctx.fill();
    }

    for (i = 0; i < f.marks.length; i++) {
      var m = f.marks[i];
      if (m[0] === 'ring') {
        ctx.strokeStyle = css(m[4], m[5] * env);
        ctx.lineWidth = 0.05;
        ctx.beginPath();
        ctx.arc(m[1], m[2], m[3], 0, 6.2832);
        ctx.stroke();
      } else if (m[0] === 'disc') {
        ctx.fillStyle = css(m[4], m[5] * env);
        ctx.beginPath();
        ctx.arc(m[1], m[2], m[3], 0, 6.2832);
        ctx.fill();
      } else {
        var ang = m[6], s = m[3];
        ctx.fillStyle = css(m[4], m[5] * env);
        ctx.beginPath();
        ctx.moveTo(m[1] + Math.cos(ang) * s * 0.55, m[2] + Math.sin(ang) * s * 0.55);
        ctx.lineTo(m[1] + Math.cos(ang + 2.5) * s, m[2] + Math.sin(ang + 2.5) * s);
        ctx.lineTo(m[1] + Math.cos(ang - 2.5) * s, m[2] + Math.sin(ang - 2.5) * s);
        ctx.closePath();
        ctx.fill();
      }
    }
  };

  // ------------------------------------------------------------------ players

  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function envelope(scene, t) {
    return ramp(t, 0, 0.5) * (1 - ramp(t, scene.dur - 0.9, 0.75));
  }

  // The hero: loops through every scene and keeps the tabs in step.
  function Hero(canvas) {
    var field = new Field(canvas);
    var root = canvas.closest('[data-dotfield-root]') || document;
    var tabs = Array.prototype.slice.call(root.querySelectorAll('[data-dotfield-tab]'));
    var caption = root.querySelector('[data-dotfield-caption]');
    var si = 0, t = 0, last = 0, raf = 0, visible = true, shown = -1;

    function mark() {
      if (shown === si) return;
      shown = si;
      tabs.forEach(function (b) {
        var on = BYKEY[b.getAttribute('data-dotfield-tab')] === si;
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        if (on && caption) caption.textContent = b.getAttribute('data-caption') || '';
      });
    }
    function paint() {
      var sc = SCENES[si];
      field.render(si, still ? sc.hold : t, still ? 1 : envelope(sc, t));
      mark();
    }
    function tick(now) {
      raf = 0;
      var dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      t += dt;
      if (t >= SCENES[si].dur) { t = 0; si = (si + 1) % SCENES.length; }
      paint();
      if (visible && !document.hidden) raf = requestAnimationFrame(tick);
    }
    function start() {
      if (still || raf) return;
      last = 0;
      raf = requestAnimationFrame(tick);
    }
    tabs.forEach(function (b) {
      b.addEventListener('click', function () {
        var k = BYKEY[b.getAttribute('data-dotfield-tab')];
        if (k === undefined) return;
        si = k; t = 0;
        paint();
        start();
      });
    });

    var qs = new URLSearchParams(window.location.search);
    if (qs.has('df_scene')) {
      si = Math.max(0, Math.min(SCENES.length - 1, parseInt(qs.get('df_scene'), 10) || 0));
      t = qs.has('df_t') ? parseFloat(qs.get('df_t')) : SCENES[si].hold;
      field.render(si, t, qs.has('df_env') ? envelope(SCENES[si], t) : 1);
      mark();
      return;
    }

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        if (visible) start();
      }).observe(canvas);
    }
    document.addEventListener('visibilitychange', function () { if (!document.hidden && visible) start(); });
    window.addEventListener('resize', paint);
    paint();
    start();
  }

  // A glyph: one scene, played once when it scrolls into view, then held.
  function Glyph(canvas) {
    var field = new Field(canvas);
    var si = BYKEY[canvas.getAttribute('data-scene')];
    if (si === undefined) si = 0;
    var sc = SCENES[si], t = 0, last = 0, raf = 0, played = false;

    function paint() { field.render(si, t, ramp(t, 0, 0.4)); }
    function tick(now) {
      raf = 0;
      var dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      t += dt;
      // Networks keeps its beads moving for a while; the rest stop at the hold frame.
      if (t >= sc.hold) { t = sc.hold; paint(); return; }
      paint();
      raf = requestAnimationFrame(tick);
    }
    function play() {
      if (still) { t = sc.hold; paint(); return; }
      t = 0; last = 0;
      if (!raf) raf = requestAnimationFrame(tick);
    }
    var qs = new URLSearchParams(window.location.search);
    if (still || qs.has('df_scene') || !('IntersectionObserver' in window)) {
      t = sc.hold;
      paint();
    } else {
      paint();
      new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting && !played) { played = true; play(); }
      }, { threshold: 0.45 }).observe(canvas);
      var host = canvas.closest('[data-dotfield-replay]') || canvas;
      host.addEventListener('mouseenter', function () { if (!raf && t >= sc.hold) play(); });
    }
    window.addEventListener('resize', paint);
  }

  function init() {
    var list = document.querySelectorAll('canvas[data-dotfield]');
    for (var i = 0; i < list.length; i++) {
      if (list[i].getAttribute('data-dotfield') === 'hero') Hero(list[i]);
      else Glyph(list[i]);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
