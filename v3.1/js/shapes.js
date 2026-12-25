"use strict";
/* Every shape is the same number of points: xyz positions plus an rgba colour each.
   Coordinates run roughly from -1 to 1; the engine scales them to a box on the page. */
const Shapes = (() => {
  let seed = 20250;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(6.28318 * rnd());
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const mixc = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  let order; /* one shuffle shared by all shapes, so any first half of the points is an even sample */

  const blank = n => ({ n, pos: new Float32Array(n * 3), col: new Uint8Array(n * 4) });
  function put(s, i, x, y, z, c, k = 1, a = 255) {
    s.pos[i * 3] = x; s.pos[i * 3 + 1] = y; s.pos[i * 3 + 2] = z;
    for (let j = 0; j < 3; j++) s.col[i * 4 + j] = Math.max(0, Math.min(255, c[j] * k));
    s.col[i * 4 + 3] = a;
  }
  /* Order points from left to right so neighbours travel together, then apply the shared shuffle */
  function settle(s) {
    if (!order || order.length !== s.n) {
      order = Uint32Array.from({ length: s.n }, (_, i) => i);
      for (let i = s.n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)), t = order[i]; order[i] = order[j]; order[j] = t; }
    }
    /* counting sort: quick enough to run between two frames */
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < s.n; i++) { const x = s.pos[i * 3]; if (x < lo) lo = x; if (x > hi) hi = x; }
    const B = 4096, bin = new Uint16Array(s.n), start = new Uint32Array(B + 1), rank = new Uint32Array(s.n);
    for (let i = 0; i < s.n; i++) { bin[i] = Math.min(B - 1, ((s.pos[i * 3] - lo) / (hi - lo + 1e-6) + rnd() * .15) / 1.15 * B); start[bin[i] + 1]++; }
    for (let i = 0; i < B; i++) start[i + 1] += start[i];
    for (let i = 0; i < s.n; i++) rank[start[bin[i]]++] = i;
    const o = blank(s.n); o.gap = s.gap;
    for (let i = 0; i < s.n; i++) {
      const from = rank[i], to = order[i];
      o.pos.set(s.pos.subarray(from * 3, from * 3 + 3), to * 3);
      o.col.set(s.col.subarray(from * 4, from * 4 + 4), to * 4);
    }
    return o;
  }

  /* A photo as a relief: x and y come from the picture, depth from its light and dark */
  function photo(img, n, aspect, fx, fy, relief, dome, vivid = 1) {
    const s = blank(n), cols = Math.floor(Math.sqrt(n * aspect)), rows = Math.floor(n / cols);
    const c = document.createElement("canvas"); c.width = cols; c.height = rows;
    const g = c.getContext("2d", { willReadFrequently: true });
    const ia = img.naturalWidth / img.naturalHeight;
    const sw = ia > aspect ? img.naturalHeight * aspect : img.naturalWidth, sh = ia > aspect ? img.naturalHeight : img.naturalWidth / aspect;
    const sx = Math.max(0, Math.min(img.naturalWidth - sw, img.naturalWidth * fx - sw / 2)), sy = Math.max(0, Math.min(img.naturalHeight - sh, img.naturalHeight * fy - sh / 2));
    g.imageSmoothingQuality = "high";
    g.drawImage(img, sx, sy, sw, sh, 0, 0, cols, rows);
    const d = g.getImageData(0, 0, cols, rows).data;
    /* depth comes from a blurred copy, so thin lines and edges stay in one piece */
    const tiny = document.createElement("canvas"); tiny.width = Math.ceil(cols / 14); tiny.height = Math.ceil(rows / 14);
    const tg = tiny.getContext("2d"); tg.imageSmoothingQuality = "high"; tg.drawImage(c, 0, 0, tiny.width, tiny.height);
    g.drawImage(tiny, 0, 0, cols, rows); const deep = g.getImageData(0, 0, cols, rows).data;
    for (let i = 0; i < n; i++) {
      const q = i % (cols * rows), x = q % cols, y = Math.floor(q / cols), o = q * 4;
      const l = (d[o] * .3 + d[o + 1] * .59 + d[o + 2] * .11) / 255;
      const u = (x + .5 + (rnd() - .5) * .3) / cols - .5, v = .5 - (y + .5 + (rnd() - .5) * .3) / rows;
      const r = Math.hypot(u * aspect, v), m = (deep[o] * .3 + deep[o + 1] * .59 + deep[o + 2] * .11) / 255;
      put(s, i, u * aspect, v, relief * (m - .5) + dome * Math.max(0, .4 - r * r), [0, 1, 2].map(j => l * 255 + (d[o + j] - l * 255) * vivid), 1.06);
    }
    s.gap = Math.sqrt(aspect / n);
    return settle(s);
  }

  /* The ribbon mark, cut out of a slab and folded: each band sits at its own depth */
  function ribbon(n) {
    const bands = [
      ["M66 9L58 23H29a10 10 0 0 0 0 20H40V57H29a24 24 0 0 1 0-48z", [12, 14, 60, 50], ["#ffc46b", "#ff8a55", "#f2545f"], .10],
      ["M34 43H42C53 43 58 48 62 57L72 80L72 88H58L48 64C46 59 44 57 38 57H29C33 53 34 48 34 43z", [44, 50, 66, 88], ["#f2545f", "#b93268", "#5c2470"], -.06],
      ["M58 88L83 28H98L73 88z", [90, 28, 62, 88], ["#ffb35e", "#ff6b5b", "#c23a70"], .10],
      ["M6 88L13 74H43L49 88z", [6, 80, 48, 80], ["#ffc46b", "#f2545f"], .04]];
    const S = 4, W = 104 * S, face = [], edge = [];
    bands.forEach(([path, g4, stops, z]) => {
      const c = document.createElement("canvas"); c.width = c.height = W;
      const g = c.getContext("2d", { willReadFrequently: true }); g.scale(S, S);
      const gr = g.createLinearGradient(...g4); stops.forEach((h, i) => gr.addColorStop(i / (stops.length - 1), h));
      g.fillStyle = gr; g.fill(new Path2D(path));
      const d = g.getImageData(0, 0, W, W).data, on = (x, y) => d[(y * W + x) * 4 + 3] > 128;
      for (let y = 2; y < W - 2; y++) for (let x = 2; x < W - 2; x++) if (on(x, y)) {
        const o = (y * W + x) * 4, p = [x / S, y / S, z, [d[o], d[o + 1], d[o + 2]]];
        face.push(p);
        if (!on(x - 2, y) || !on(x + 2, y) || !on(x, y - 2) || !on(x, y + 2)) edge.push(p);
      }
    });
    const s = blank(n), T = .085;
    for (let i = 0; i < n; i++) {
      const side = rnd(), isEdge = side > .72, p = isEdge ? edge[Math.floor(rnd() * edge.length)] : face[Math.floor(rnd() * face.length)];
      const z = p[2] + (isEdge ? (rnd() * 2 - 1) * T : side < .5 ? T : -T);
      put(s, i, (p[0] + rnd() / S - 52) / 50, (48.5 - p[1] - rnd() / S) / 50, z, p[3], isEdge ? .62 : side < .5 ? 1.06 : .5);
    }
    return settle(s);
  }

  function plane(n, a, b) {
    const s = blank(n), A = hex(a), B = hex(b);
    for (let i = 0; i < n; i++) { const x = rnd() * 2 - 1, z = rnd(); put(s, i, x, 0, z, mixc(A, B, Math.min(1, z * 1.2)), .85 + rnd() * .3); }
    return settle(s);
  }
  function dust(n) {
    const s = blank(n), A = hex("#ff7a66"), B = hex("#7f6cff");
    for (let i = 0; i < n; i++) { const x = rnd() * 2 - 1; put(s, i, x, rnd() * 2 - 1, -rnd() * 1.6, mixc(A, B, (x + 1) / 2)); }
    return settle(s);
  }
  function sun(n) {
    const s = blank(n), A = hex("#ff9a5c"), B = hex("#ff4f63");
    for (let i = 0; i < n; i++) {
      const y = 1 - 2 * (i + .5) / n, r = Math.sqrt(1 - y * y), a = i * 2.399963;
      put(s, i, Math.cos(a) * r, y, Math.sin(a) * r, mixc(B, A, (1 - y) / 2), 1);
    }
    return settle(s);
  }

  /* Solid objects: points spread over the surfaces of simple parts, by area, and lit from the upper left */
  const light = [-.42, .66, .62];
  const lit = q => .34 + .74 * Math.max(0, q[0] * light[0] + q[1] * light[1] + q[2] * light[2]);
  function box(x, y, z, w, h, d, c, r = 0) {
    const f = [[w * h, 2], [w * h, 2], [h * d, 0], [h * d, 0], [w * d, 1], [w * d, 1]], area = f.reduce((t, a) => t + a[0], 0);
    return { area, at() {
      let k = rnd() * area, i = 0; while (i < 5 && k > f[i][0]) k -= f[i++][0];
      const ax = f[i][1], sg = i % 2 ? -1 : 1, half = [w / 2, h / 2, d / 2];
      let p = half.map(v => (rnd() * 2 - 1) * v), nn = [0, 0, 0]; p[ax] = sg * half[ax]; nn[ax] = sg;
      if (r) { const cx = half[0] - r, cy = half[1] - r, dx = Math.abs(p[0]) - cx, dy = Math.abs(p[1]) - cy;
        if (dx > 0 && dy > 0) { const l = Math.hypot(dx, dy); if (l > r || ax < 2) { p[0] = Math.sign(p[0]) * (cx + dx / l * r); p[1] = Math.sign(p[1]) * (cy + dy / l * r); nn = ax < 2 ? [Math.sign(p[0]) * dx / l, Math.sign(p[1]) * dy / l, 0] : nn; } } }
      return [p[0] + x, p[1] + y, p[2] + z, c, lit(nn)];
    } };
  }
  function ball(x, y, z, r, c, glow) {
    return { area: 12.57 * r * r, at() { const v = rnd() * 2 - 1, a = rnd() * 6.283, q = Math.sqrt(1 - v * v), m = [Math.cos(a) * q, v, Math.sin(a) * q];
      return [x + m[0] * r, y + m[1] * r, z + m[2] * r, c, glow ? 1.1 : lit(m)]; } };
  }
  /* A disc or drum facing the viewer (axis z) or upright (axis y) */
  function drum(x, y, z, r, d, c, axis = "z") {
    const side = 6.283 * r * d, cap = 3.1416 * r * r, area = side + cap * 2;
    return { area, at() { const k = rnd() * area, a = rnd() * 6.283; let u, v, t, m;
      if (k < side) { u = Math.cos(a) * r; v = Math.sin(a) * r; t = (rnd() - .5) * d; m = [Math.cos(a), Math.sin(a), 0]; }
      else { const q = Math.sqrt(rnd()) * r, sg = k < side + cap ? 1 : -1; u = Math.cos(a) * q; v = Math.sin(a) * q; t = sg * d / 2; m = [0, 0, sg]; }
      return axis === "z" ? [x + u, y + v, z + t, c, lit(m)] : [x + u, y + t, z + v, c, lit([m[0], m[2], m[1]])]; } };
  }
  function solid(n, parts) {
    const s = blank(n), total = parts.reduce((t, p) => t + p.area * (p.w || 1), 0);
    for (let i = 0; i < n; i++) { let k = rnd() * total, j = 0; while (j < parts.length - 1 && k > parts[j].area * (parts[j].w || 1)) { k -= parts[j].area * (parts[j].w || 1); j++; }
      const p = parts[j].at(); put(s, i, p[0], p[1], p[2], p[3], p[4]); }
    return settle(s);
  }
  const heavy = (p, w) => (p.w = w, p);

  function desk(n) {
    const parts = [box(0, 0, 0, 1.9, 1.24, .16, hex("#6a4686"), .08)], level = [.3, -.05, .22, .05, .34, -.12, .12, .26];
    level.forEach((v, i) => {
      const x = -.77 + i * .22;
      parts.push(box(x, -.16, .085, .028, .7, .02, hex("#2a1838")), heavy(box(x, -.16 + v * .8, .14, .12, .08, .1, hex(i % 3 ? "#ffd9b0" : "#ff5f63"), .02), 1.6),
        drum(x, .3, .13, .055, .09, hex("#ff9a5c")), drum(x, .47, .13, .055, .09, hex("#8fb4ff")));
      for (let k = 0; k < 5; k++) parts.push(heavy(ball(x + .075, -.42 + k * .1, .1, .014, hex(k < 3 ? "#7fe0b0" : k < 4 ? "#ffc46b" : "#ff4f63"), 1), 3));
    });
    return solid(n, parts);
  }
  function knot(n) {
    const s = blank(n), stops = ["#ffc46b", "#ff6b5b", "#b93268", "#6d5cff", "#ffc46b"].map(hex);
    const at = t => { const r = .56 + .2 * Math.cos(3 * t); return [r * Math.cos(2 * t), r * Math.sin(2 * t), .3 * Math.sin(3 * t)]; };
    const unit = v => { const l = Math.hypot(...v); return v.map(q => q / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    for (let i = 0; i < n; i++) {
      const t = rnd() * 6.28318, a = rnd() * 6.28318, p = at(t), q = at(t + .01), T = unit(q.map((v, j) => v - p[j])), N = unit(cross(T, [0, 0, 1])), B = cross(T, N);
      const m = N.map((v, j) => v * Math.cos(a) + B[j] * Math.sin(a)), f = t / 6.28318 * 4, k = Math.min(3, Math.floor(f));
      put(s, i, ...p.map((v, j) => (v + m[j] * .125) * 1.12), mixc(stops[k], stops[k + 1], f - k), lit(m) * 1.1);
    }
    return settle(s);
  }
  /* A flat lit screen: colour comes from a small picture function, u and v run from 0 to 1 from the top left */
  function screen(w, h, z, f, weight = 3) {
    let i = 0; /* evenly spread instead of random, so the picture has no gaps */
    return { area: w * h, w: weight, at() { const u = (++i * .7548777) % 1, v = (i * .5698403) % 1; return [(u - .5) * w, (.5 - v) * h, z, f(u, v), 1.08]; } };
  }
  /* Tip, turn, scale and move a group of parts as one object */
  function place(parts, x, y, z, rx = 0, ry = 0, k = 1) {
    const a = Math.cos(rx), b = Math.sin(rx), c = Math.cos(ry), d = Math.sin(ry);
    return parts.map(p => ({ area: p.area * k * k, w: p.w, at() {
      const q = p.at(), Y = q[1] * a - q[2] * b, Z = q[1] * b + q[2] * a;
      return [(q[0] * c + Z * d) * k + x, Y * k + y, (Z * c - q[0] * d) * k + z, q[3], q[4]];
    } }));
  }
  /* PS5, laptop, phone and smartwatch, each with something on its screen */
  function devices(n) {
    const metal = hex("#a3a9d6"), deep = hex("#6d6aa6"), key = hex("#4d4a80"), night = hex("#251b40");
    const sky = ["#46307a", "#c23a70", "#ff6b5b", "#ffc46b"].map(hex), sunny = hex("#fff0c4"), white = hex("#f1f2fc"), black = hex("#1d1a2e"), blue = hex("#5f9dff");
    const dusk = v => { const f = Math.min(2.999, Math.max(0, v) * 3), i = Math.floor(f); return mixc(sky[i], sky[i + 1], f - i); };
    /* lines of code: [indent, length, colour] */
    const code = [[0, .34, 0], [.08, .5, 1], [.08, .28, 2], [.16, .52, 3], [.16, .36, 1], [.08, .2, 0], [.08, .44, 2], [0, .1, 0]], inks = ["#ff8b63", "#8fb4ff", "#7fe0b0", "#ffd9a0"].map(hex);
    const editor = (u, v) => { if (v < .1) return deep; const r = (v - .15) / .1, i = Math.floor(r), l = code[i]; if (r < 0 || !l || r - i > .5) return night; const x = u - .1 - l[0]; return x > 0 && x < l[1] && Math.abs(x - l[1] * .4) > .012 ? inks[x < l[1] * .4 ? l[2] : 3 - l[2]] : u > .04 && u < .06 ? deep : night; };
    const apps = ["#ffc46b", "#8fb4ff", "#7fe0b0", "#ff6b5b", "#ffffff", "#c9a2ff"].map(hex);
    const home = (u, v) => { const x = u * 4, y = (v - .2) / .125, i = Math.floor(x), j = Math.floor(y), a = Math.abs(x - i - .5), b = Math.abs(y - j - .5);
      if (y > 0 && (j < 3 || j === 5) && a < .33 && b < .33) return apps[(i * 5 + j * 3) % 6]; return v > .06 && v < .14 && Math.abs(u - .5) < .24 ? sunny : dusk(v * .8); };
    const dial = (u, v) => { const x = (u - .5) * 2, y = (.5 - v) * 2.2, q = Math.hypot(x, y), a = (Math.atan2(x, y) + 6.2832) % 6.2832;
      if (q > .76 && q < .92) return a < 4.6 ? hex("#ff5f63") : hex("#5a2745"); if (q > .54 && q < .7) return a < 3.5 ? hex("#7fe0b0") : hex("#25493f");
      const hand = (t, len, wide) => { const m = x * Math.sin(t) + y * Math.cos(t), o = Math.abs(x * Math.cos(t) - y * Math.sin(t)); return m > -.04 && m < len && o < wide; };
      return hand(-1.05, .3, .075) || hand(1.05, .46, .06) ? sunny : hex("#1b1430"); };
    const band = { area: 1.3, at() { const a = rnd() * 6.2832, x = (rnd() - .5) * .3, i = rnd() < .5 ? .94 : 1; return [x, Math.sin(a) * .36 * i, Math.cos(a) * .3 * i - .3, hex("#ff7f62"), i < 1 ? .5 : lit([0, Math.sin(a), Math.cos(a)])]; } };
    /* PS5 side panel: a thin curved sheet that opens out towards the top and front */
    const TURN = -.72, curve = (u, v) => .155 + .035 * u * u + .12 * Math.max(0, u * .75 + v * .35) ** 2;
    const wing = side => ({ area: 3.4, w: 2.4, at() {
      let u, v; do { u = rnd() * 2 - 1; v = rnd() * 2 - 1; } while (u ** 8 + v ** 8 > 1);
      const out = rnd() < .75 ? 1 : -1, x = curve(u, v), nx = side * out, ny = -out * (curve(u + .01, v) - x) / .0093, nz = -out * (curve(u, v + .01) - x) / .0044, l = Math.hypot(nx, ny, nz), c = Math.cos(TURN), d = Math.sin(TURN);
      return [side * (x + (out > 0 ? .024 : 0)), u * .93, v * .44, white, out < 0 ? .62 : .7 + .5 * lit([(nx * c + nz * d) / l, ny / l, (nz * c - nx * d) / l])];
    } });
    /* controller handle: a rounded bar leaning outwards */
    const grip = side => ({ area: .42, w: 2.4, at() { const p = ball(0, 0, 0, 1, white).at(), y = p[1] * .19; return [side * (.215 - y * .28) + p[0] * .075, y - .09, p[2] * .075, white, p[4]]; } });
    const thin = p => heavy(p, .85);
    return solid(n, [
      ...place([box(0, 0, 0, .25, 1.6, .74, black, .02), wing(-1), wing(1), heavy(box(-.137, .05, .385, .022, 1.42, .02, blue), 7), heavy(box(.137, .05, .385, .022, 1.42, .02, blue), 7),
        heavy(box(.05, -.3, .375, .016, .5, .012, hex("#6b6890")), 4), drum(0, -.86, 0, .3, .05, black, "y")], .22, .46, -.78, .04, TURN),
      ...place([heavy(box(0, .03, 0, .5, .25, .12, white, .09), 2.2), grip(-1), grip(1), heavy(box(0, .09, .066, .22, .12, .012, hex("#c9cdea"), .02), 3), heavy(box(0, -.05, .062, .2, .08, .012, black), 3),
        heavy(drum(-.1, -.035, .09, .05, .05, black), 4), heavy(drum(.1, -.035, .09, .05, .05, black), 4), heavy(box(-.115, .09, .07, .008, .12, .014, blue), 8), heavy(box(.115, .09, .07, .008, .12, .014, blue), 8),
        ...[[0, .035], [0, -.035], [.035, 0], [-.035, 0]].flatMap(([x, y]) => [heavy(ball(.19 + x, .08 + y, .066, .014, deep), 6), heavy(ball(-.19 + x, .08 + y, .066, .014, deep), 6)])], -.42, -.97, .95, -.45, .2, 1.05),
      ...place([thin(box(0, 0, 0, 1.3, .84, .035, metal, .05)), screen(1.2, .74, .04, editor, 4)], -.4, -.2, .08, -.22, .16),
      ...place([box(0, 0, 0, 1.3, .045, .86, metal), ...Array.from({ length: 48 }, (_, i) => heavy(box(-.525 + (i % 12) * .0955, .028, -.3 + Math.floor(i / 12) * .105, .078, .012, .082, key), 1.8)), heavy(box(0, .026, .24, .42, .006, .24, deep), 1.4)], -.33, -.62, .5, .1, .16),
      ...place([box(0, 0, 0, .46, .96, .05, metal, .08), screen(.41, .88, .045, home, 6)], .86, -.24, .42, -.08, -.22),
      ...place([band, box(0, 0, .03, .36, .42, .09, deep, .1), screen(.31, .35, .095, dial, 10), drum(.2, .06, .03, .03, .04, metal)], .46, -.88, .95, -.3, -.12)
    ]);
  }

  return { photo, ribbon, plane, dust, sun, desk, knot, devices, blank, settle, gauss, rnd };
})();
