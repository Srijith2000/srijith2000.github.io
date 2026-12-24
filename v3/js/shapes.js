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

  function robot(n) {
    const shell = hex("#ff8b63"), dark = hex("#6b2f63"), pale = hex("#ffd9b0"), eye = hex("#8fe3ff");
    return solid(n, [
      box(0, .34, 0, .98, .74, .7, shell, .16), box(0, .36, .36, .78, .46, .03, dark, .12),
      heavy(ball(-.19, .38, .4, .1, eye, 1), 3), heavy(ball(.19, .38, .4, .1, eye, 1), 3), box(0, .2, .39, .24, .03, .03, eye),
      drum(0, .79, 0, .025, .2, pale, "y"), heavy(ball(0, .92, 0, .07, hex("#ff4f63"), 1), 2),
      box(-.54, .36, 0, .1, .28, .28, pale, .04), box(.54, .36, 0, .1, .28, .28, pale, .04),
      drum(0, -.07, 0, .13, .1, dark, "y"), box(0, -.46, 0, .74, .66, .5, shell, .14), box(0, -.42, .26, .4, .3, .03, dark, .05),
      heavy(ball(-.1, -.42, .29, .045, hex("#ffc46b"), 1), 2), heavy(ball(.1, -.42, .29, .045, hex("#ff4f63"), 1), 2),
      box(-.5, -.42, 0, .14, .54, .2, pale, .06), box(.5, -.42, 0, .14, .54, .2, pale, .06),
      box(-.2, -.88, .04, .22, .2, .36, dark, .05), box(.2, -.88, .04, .22, .2, .36, dark, .05)]);
  }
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
  function phone(n) {
    const body = hex("#7d86b8"), ring = hex("#ffd0a0"), glass = hex("#1d1930"), lens = hex("#7a9bff");
    const parts = [box(0, 0, 0, .92, 1.9, .1, body, .13), drum(0, .46, .08, .37, .07, ring), drum(0, .46, .12, .33, .04, glass)];
    [[-.14, .6], [.14, .6], [-.14, .32], [.14, .32]].forEach(([x, y], i) => parts.push(heavy(drum(x, y, .15, .1, .04, hex("#4a4470")), 1.5), heavy(ball(x, y, .15, .055, i === 3 ? hex("#ff8b63") : lens, 1), 2)));
    parts.push(heavy(ball(.33, .82, .055, .025, hex("#fff0c8"), 1), 3));
    return solid(n, parts);
  }

  return { photo, ribbon, plane, dust, sun, robot, desk, knot, phone, blank, settle, gauss, rnd };
})();
