"use strict";
/* A real logistic regression, trained by gradient descent in the visitor's browser.
   The traffic is simulated; the learning is not. 70% of flows teach the model, 30% check it. */
const Lab = (() => {
  const n = Engine ? Engine.N : 6000;
  let X, label, w = [0, 0, 0, 0], epoch = 0, losses = [], threshold = .5;
  /* Three measurements per flow. "spread" makes the two groups overlap more. */
  function make(spread) {
    const s = Shapes.blank(n), lim = v => clamp(v, -.98, .98), r = mix(.17, .36, spread), gap = mix(1, .74, spread);
    for (let i = 0; i < n; i++) {
      const attack = Shapes.rnd() < .36, c = attack ? [.34, .4, .26] : [-.32, -.3, -.24], a = Shapes.gauss(), stretch = attack ? .9 : 1.15;
      for (let j = 0; j < 3; j++) s.pos[i * 3 + j] = lim(c[j] * gap + (Shapes.gauss() * .85 + a * [.5, -.35, .3][j]) * r * stretch);
      s.col[i * 4 + 3] = attack ? 255 : 0;
    }
    const o = Shapes.settle(s);
    X = o.pos; label = Uint8Array.from({ length: n }, (_, i) => o.col[i * 4 + 3] > 127 ? 1 : 0);
    return o;
  }
  function reset() { w = [-3.2, 2.4, -2.6, .9]; epoch = 0; losses = []; }
  function train(rate = 7) {
    let g0 = 0, g1 = 0, g2 = 0, g3 = 0, loss = 0, m = 0;
    const [a, b, c, d] = w;
    for (let i = 0; i < n; i++) {
      if (i % 10 > 6) continue;
      const x = X[i * 3], y = X[i * 3 + 1], z = X[i * 3 + 2], p = 1 / (1 + Math.exp(-(a * x + b * y + c * z + d))), e = p - label[i];
      g0 += e * x; g1 += e * y; g2 += e * z; g3 += e; m++;
      loss -= Math.log(Math.max(1e-7, label[i] ? p : 1 - p));
    }
    w = [a - rate * g0 / m, b - rate * g1 / m, c - rate * g2 / m, d - rate * g3 / m * .35];
    losses.push(loss / m); epoch++;
    return loss / m;
  }
  function check() {
    const cut = Math.log(threshold / (1 - threshold));
    let right = 0, m = 0, attacks = 0, caught = 0, alarms = 0, calm = 0;
    for (let i = 7; i < n; i++) {
      if (i % 10 < 7) continue;
      const hot = w[0] * X[i * 3] + w[1] * X[i * 3 + 1] + w[2] * X[i * 3 + 2] + w[3] > cut; m++;
      if (label[i]) { attacks++; if (hot) { caught++; right++; } } else { calm++; if (hot) alarms++; else right++; }
    }
    return { accuracy: right / m, caught: caught / attacks, alarms: alarms / calm, cut };
  }
  return { make, reset, train, check, n, get w() { return w; }, get epoch() { return epoch; }, get losses() { return losses; }, set threshold(v) { threshold = v; } };
})();
