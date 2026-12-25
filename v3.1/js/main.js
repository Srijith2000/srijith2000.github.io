"use strict";
const $ = id => document.getElementById(id);
const root = document.documentElement;
const isDark = () => root.dataset.theme === "dark";
const E = Engine, S = E && E.state;
if (!E) root.classList.add("no-gl");
const say = n => n.toLocaleString("en-US");

/* ---------- Theme, menu, sound ---------- */
const showTheme = () => $("theme").setAttribute("aria-pressed", isDark());
showTheme();
$("theme").onclick = () => { root.dataset.theme = isDark() ? "light" : "dark"; showTheme(); try { localStorage.setItem("theme", root.dataset.theme); } catch (e) {} wake(); };
$("menu-open").onclick = () => $("menu").showModal();
$("menu-close").onclick = () => $("menu").close();
$("menu").querySelectorAll("nav a").forEach(a => a.addEventListener("click", () => $("menu").close()));
let audio, soundOn = true;
$("sound").onclick = e => { soundOn = !soundOn; e.currentTarget.setAttribute("aria-pressed", soundOn); };
function note(semitone) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!soundOn || !Ctx) return;
  audio = audio || new Ctx(); audio.resume();
  const now = audio.currentTime, out = audio.createDynamicsCompressor(); out.connect(audio.destination);
  [1, 2, 3, 4].forEach((m, i) => {
    const o = audio.createOscillator(), g = audio.createGain(), len = 1.9 / (i * .7 + 1);
    o.frequency.value = 261.63 * 2 ** (semitone / 12) * m * (1 + i * .0006);
    g.gain.setValueAtTime(.0001, now); g.gain.exponentialRampToValueAtTime([.2, .07, .025, .018][i], now + .008); g.gain.exponentialRampToValueAtTime(.0001, now + len);
    o.connect(g).connect(out); o.start(now); o.stop(now + len);
  });
}

/* ---------- Scenes: which shape sits where, and how it looks ---------- */
const box = el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2 - S.W / 2, y: S.H / 2 - r.top - r.height / 2, w: r.width, h: r.height, top: r.top, bottom: r.bottom }; };
const scenes = !E ? [] : [...document.querySelectorAll("[data-scene]")].map(el => ({
  name: el.dataset.scene, el, stage: el.querySelector("[data-stage]"), buf: null, prev: null, k: 1, T: [0, 0, 0, 1], R: E.rot(0, 0),
  kind: [0, 0, 0, 0], alpha: 1, size: 2, shade: 1, drift: 0, blur: 0, glow: .5, tint: [1, .42, .36], lamp: 1, solid: false, dragX: 0, dragY: 0, vx: 0
}));
const by = Object.fromEntries(scenes.map(s => [s.name, s]));
const sway = (now, a = .3, f = .35) => still ? a : Math.sin(now / 1000 * f) * a;
const dense = (area, k = 1) => Math.max(1.3, Math.sqrt(area / S.count) * k * (E.phone && k > 1 ? 1.2 : 1));
let hits = 0, landed = 0;
const hold = { x: 0, y: 0, drop: 0 };  /* foot of the tower on screen, and how far the name sinks */
const EYE = .29;                         /* the eye photo covers this much of the dragonfly photo */
/* Runs every frame for the scenes in view */
const pose = {
  temple(s, b) {
    /* First the name sinks behind the tower while the view moves in, then points carry the photo away */
    const sink = still ? 0 : ease(clamp(scrollY / (s.el.offsetHeight - S.H || 1))), past = clamp(-b.top / S.H), g = s.buf.gap * Math.sqrt(E.N / S.count), img = $("temple"), front = $("temple-front"), near = 1 + sink * .2;
    /* Same middle as the photo, which is scaled around the foot of the tower */
    const ox = b.x + hold.x - S.W / 2, oy = b.y + S.H / 2 - hold.y;
    s.T = [ox + (b.x - ox) * near, oy + (b.y + S.H * .08 - oy) * near, past * S.H * .5, b.h * near]; s.R = E.rot(past * .25, past * .12);
    const here = img.complete && front.complete, photo = !here ? 0 : (1 - ease(clamp((S.burst - .002) / .05))) * (1 - ease(clamp((past - .02) / .14)));
    img.style.opacity = front.style.opacity = photo; s.alpha = photo > .99 ? 0 : 1;
    img.style.transform = `scale(${1 + sink * .05})`; front.style.transform = `scale(${near})`;
    if (photo > .9 && !landed) landed = performance.now();
    const up = still ? 1 : landed ? 1 - (1 - clamp((performance.now() - landed) / 1300)) ** 4 : 0;
    $("name").style.opacity = photo * clamp(up * 3); $("name").style.transform = `translate(${-S.pointer.px * S.W * .007}px,${(sink + 1 - up) * hold.drop + S.pointer.py * S.H * .006}px)`;
    $("lead").style.opacity = clamp(1.6 - sink * 2.6); $("lead").style.visibility = sink > .62 ? "hidden" : "";
    s.size = g * b.h * near * 1.7; s.blur = past * 2.3; s.shade = 0;
  },
  ribbon(s, b, now) { const r = Math.min(b.w, b.h) * .46; s.T = [b.x, b.y, 0, r]; s.R = E.rot(-S.pointer.py * .15 + s.dragY + .06, S.pointer.px * .25 + s.dragX + sway(now, .5, .5)); s.size = dense(r * r * 7, 2.1); },
  hills(s) { const r = s.el.getBoundingClientRect(), p = clamp(-r.top / (r.height - S.H), -.3, 1.2); S.travel = p * 8 + (still ? 0 : performance.now() / 30000); s.T = [0, 0, 0, 1]; s.size = S.W < 700 ? 1.9 : 2.5; s.alpha = isDark() ? .8 : .95; s.shade = isDark() ? .5 : 0; },
  dust(s, b, now) { s.T = [0, 0, 0, Math.max(S.W, S.H) * .8]; s.R = E.rot(0, sway(now, .12, .1)); s.size = 1.4; s.alpha = isDark() ? .16 : .13; },
  lab(s, b, now) {
    const r = Math.min(b.w * .92, b.h) * .3; s.T = [b.x, b.y, 0, r]; s.R = E.rot(.32 + s.dragY, .62 + s.dragX + sway(now, .45, .22)); s.size = clamp(dense(r * r * 9, .62), 1.2, 2); s.alpha = (isDark() ? .5 : .55) * (E.phone ? .65 : 1);
    const c = box(s.stage);
    document.querySelectorAll(".axis").forEach(a => { const i = +a.dataset.axis, p = E.project(s, [[0, -1.2, 1.2], [1.2, 0, 1.2], [1.2, -1.2, 0]][i]); a.style.transform = `translate(-50%,-50%) translate(${p[0] - c.x}px,${c.y - p[1]}px)`; });
  },
  eye(s, b) {
    /* q counts screens scrolled: points turn to face you, become the photo, then the view pulls back to the whole dragonfly */
    const q = still ? 9 : Math.max(0, -$("macro").getBoundingClientRect().top / S.H), flat = 1 - ease(clamp((q - .1) / .65)), g = s.buf.gap * Math.sqrt(E.N / S.count);
    s.T = [b.x, b.y, 0, b.h]; s.R = E.rot(.25 * flat + S.pointer.py * .1 * flat, (-.5 + S.pointer.px * .2) * flat); s.size = g * b.h * (1.4 + flat * .6); s.shade = flat * .3; s.solid = flat > .05; s.blur = flat * .4;
    /* flatten the relief by scaling depth in the rotation matrix */
    for (let i = 6; i < 9; i++) s.R[i] *= flat;
    const seen = still ? 1 : ease(clamp((q - .72) / .28)), round = ease(clamp((q - .98) / .34)), open = ease(clamp((q - 1.2) / .3)), k = ease(clamp((q - 1.2) / 1.6)), end = clamp((q - 2.5) / .25);
    s.alpha = seen > .99 ? 0 : 1;
    $("body").style.opacity = open; $("eye").style.opacity = seen * (1 - ease(clamp((k - .12) / .38))); $("eye").style.setProperty("--m", mix(230, 100, round) + "%");
    $("bug").style.transform = `scale(${EYE ** (k - 1)})`;
    $("shot").style.opacity = q < 2 ? clamp(1 - open * 1.6) : end; $("line1").style.opacity = q < 2 ? 1 : 0; $("line2").style.opacity = q < 2 ? 0 : 1;
  },
  things(s, b, now) { const r = Math.min(b.w * .95, b.h) * .44; s.T = [b.x, b.y, 0, r]; const tilt = [.1, -.75, .1][picked]; s.R = E.rot(tilt + s.dragY + S.pointer.py * -.12, s.dragX + S.pointer.px * .2 + sway(now, [.4, .35, .65][picked], .5)); s.size = dense(r * r * 7, picked === 0 ? 1.75 : 2.1); },
  sea(s) { s.T = [0, 0, 0, 1]; s.size = S.W < 700 ? 1.9 : 2.5; s.alpha = isDark() ? .75 : .95; s.shade = isDark() ? .5 : 0; },
  sun(s, b, now) { const r = Math.min(b.w, b.h) * (.33 + Math.min(hits, 6) * .016); s.T = [b.x, b.y + b.h * .04, 0, r]; s.R = E.rot(.2, still ? 0 : now / 9000); s.size = dense(r * r * 9, 1.6); s.kind[3] = Math.min(hits, 6) / 4; }
};
if (E) {
  pose.dust2 = pose.dust;
  Object.assign(by.temple, { tint: [1, .45, .3], lamp: .3, glow: 0 });
  Object.assign(by.ribbon, { solid: true }); Object.assign(by.things, { solid: true, tint: [.75, .4, 1] }); by.eye.tint = [.5, .85, .6]; by.eye.glow = 0;
  by.hills.kind = [1, 0, 0, 0]; by.sea.kind = [2, 0, 0, 0]; by.sea.tint = [.45, .45, 1]; by.lab.kind = [0, 1, 0, 0]; by.lab.onplane = true; by.lab.tint = [.4, .5, 1]; by.lab.shade = .5;
  by.sun.kind = [0, 0, 1, 0]; by.sun.solid = true; by.sun.lamp = 1.7; by.dust.drift = by.dust2.drift = .02; by.sun.shade = .8;
}
function swap(s, shape) { if (s.prev && s.prev !== s.buf) E.free(s.prev); s.prev = s.buf; s.buf = E.upload(shape); s.k = s.prev && !still ? 0 : 1; }
function keep(s, buf) { s.prev = s.buf; s.buf = buf; s.k = s.prev && !still ? 0 : 1; }

/* ---------- Build shapes: the first one at once, the rest between frames ---------- */
let picked = 0; const objects = [];
const picture = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
let templeImg, templeFor = 0;
/* Same crop as the points, so the photo and the points line up */
function aimTemple() { const r = innerWidth / innerHeight / (2000 / 1171), part = Math.min(1, r); const at = part < 1 ? clamp((.52 - part / 2) / (1 - part)) : .5, W = innerWidth, H = $("temple").offsetHeight, c = Math.max(W / 2000, H / 1171), x = (W - 2000 * c) * at + 1040 * c, top = (H - 1171 * c) / 2;
  ["temple", "temple-front"].forEach(id => { $(id).style.objectPosition = at * 100 + "% 50%"; $(id).style.transformOrigin = `${x}px ${top + 940 * c}px`; });
  hold.x = x; hold.y = top + 940 * c - H * .08; hold.drop = H * .5;
  /* the name stands behind the tower: its feet end a little below the tip */
  const size = parseFloat($("name").style.fontSize) || 100, cap = size * .7, tip = top + 457 * c - H * .08;
  $("name").style.top = Math.max(76, tip + Math.min(190 * c, cap * .72) - cap) + "px"; }
function shapeTemple() { const a = S.W / S.H; templeFor = a; aimTemple(); const old = by.temple.buf; by.temple.buf = E.upload(Shapes.photo(templeImg, E.N, a, .52, .5, .09, 0, 1.12)); if (old) E.free(old); }
async function build() {
  templeImg = await picture(PHOTO_DATA.temple); shapeTemple(); S.burstGoal = 0; begin();
  const rest = [() => by.ribbon.buf = E.upload(Shapes.ribbon(E.N)), () => by.hills.buf = E.upload(Shapes.plane(E.N, "#e8556a", "#6a4bb8")),
    () => { by.dust.buf = by.dust2.buf = E.upload(Shapes.dust(E.N)); }, () => { by.lab.buf = E.upload(Lab.make(.5)); Lab.reset(); },
    async () => { by.eye.buf = E.upload(Shapes.photo(await picture(PHOTO_DATA.eye), E.N, .7527, .5, .5, .14, .7)); },
    ...["devices", "desk", "knot"].map((n, i) => () => { objects[i] = E.upload(Shapes[n](E.N)); if (i === picked) by.things.buf = objects[i]; }),
    () => by.sea.buf = E.upload(Shapes.plane(E.N, "#ff7a66", "#5a5fd0")), () => by.sun.buf = E.upload(Shapes.sun(E.N))];
  /* let the opening finish first, unless the visitor is already scrolling */
  while (S.burst > .02 && scrollY < 40 && !still) await new Promise(r => setTimeout(r, 60));
  for (const f of rest) { await new Promise(r => setTimeout(r, 30)); await f(); wake(); }
}

/* ---------- Frame loop ---------- */
let running = false, last = 0, fpsT = 0, fpsN = 0, slow = 0, before = 0, capped = false;
function target() {
  /* Each shape holds while its section is on screen and changes around the border between two sections */
  let g = 0;
  for (let i = 1; i < scenes.length; i++) g += ease(clamp((S.H * .85 - scenes[i].el.getBoundingClientRect().top) / (S.H * .7)));
  return g;
}
const ready = i => { while (i > 0 && !scenes[i].buf) i--; return scenes[i]; };
function frame(now) {
  running = false;
  const dt = Math.min(.05, (now - last) / 1000 || .016); last = now;
  const follow = r => still ? 1 : 1 - Math.exp(-dt * r);
  const goal = target();
  S.pos += (goal - S.pos) * follow(9); if (Math.abs(goal - S.pos) < .0005) S.pos = goal;
  S.night += ((isDark() ? 1 : 0) - S.night) * follow(6);
  S.burst += (S.burstGoal - S.burst) * follow(S.burstGoal ? 14 : 2.6); if (still) S.burst = 0; if (S.burstGoal && S.burst > S.burstGoal * .92) S.burstGoal = 0;
  /* the opening runs on the clock, so it takes 1.4 seconds on any device */
  if (opening) { const u = still ? 1 : clamp((performance.now() - opening) / 1400); S.burst = (1 - u) ** 3; if (u === 1) opening = 0; }
  const p = S.pointer; p.on += (p.goal - p.on) * follow(7); p.px += (p.x / S.W * 2 - p.px) * follow(4); p.py += (p.y / S.H * 2 - p.py) * follow(4);
  S.ripples.forEach(r => r[2] += dt);
  const i = Math.min(scenes.length - 1, Math.floor(S.pos)), t = S.pos - i; let A = ready(i), B = ready(Math.min(i + 1, scenes.length - 1)), k = t;
  [A, B].forEach(s => { if (!s.held) { s.dragX += s.vx; s.vx *= .94; } pose[s.name](s, box(s.stage || s.el), now); });
  if (A === by.lab || B === by.lab) teach();
  const morph = [A, B].find(s => s.k < 1);
  if (morph) {
    morph.k = Math.min(1, morph.k + dt / 1.1);
    if (A === B || (morph === A ? t < .02 : t > .98)) { A = { ...morph, buf: morph.prev }; B = morph; k = morph.k; }
  }
  S.edge = S.H - by.temple.el.getBoundingClientRect().bottom;
  E.draw(now, A, B, k);
  /* Measure speed, and lighten the load on slower devices */
  fpsN++; if (now - fpsT > 1000) {
    S.fps = Math.round(fpsN * 1000 / (now - fpsT)); fpsN = 0; fpsT = now;
    slow = S.fps < 38 ? slow + 1 : 0;
    if (slow >= 3 && !document.hidden && !capped) {
      slow = 0; before = before || S.fps;
      /* if less detail did not make it faster, the device is limiting the frame rate (low power mode does), so put the detail back */
      if (S.count < S.N && S.fps < before * 1.15) { capped = true; S.lite = false; S.count = S.N; E.size(); }
      else if (!S.lite) { S.lite = true; E.size(); } else if (S.count > 30000) S.count = Math.floor(S.count * .6);
    }
    $("s-fps").textContent = S.fps; $("s-points").textContent = say(S.count);
  }
  if (!still && !document.hidden) wake();
}
function wake() { if (E && !running && begun) { running = true; requestAnimationFrame(frame); } }
let begun = false, opening = 0;
function begin() { begun = true; opening = performance.now(); S.night = isDark() ? 1 : 0; S.pos = target(); last = fpsT = performance.now(); wake(); }
document.addEventListener("visibilitychange", () => { slow = 0; fpsN = 0; fpsT = last = performance.now(); wake(); });

/* ---------- Pointer: points part around it; shapes can be turned ---------- */
if (E) {
  addEventListener("pointermove", e => { if (e.pointerType === "touch") return; S.pointer.x = e.clientX - S.W / 2; S.pointer.y = S.H / 2 - e.clientY; S.pointer.goal = ["sea", "sun"].includes(scenes[Math.round(S.pos)].name) && !still ? 1 : 0; }, { passive: true });
  document.addEventListener("pointerleave", () => S.pointer.goal = 0);
  scenes.filter(s => s.stage && s.stage.classList.contains("grab")).forEach(s => {
    let x, y;
    s.stage.addEventListener("pointerdown", e => { s.held = true; x = e.clientX; y = e.clientY; s.stage.setPointerCapture(e.pointerId); s.stage.classList.add("held"); });
    s.stage.addEventListener("pointermove", e => { if (!s.held) return; s.vx = (e.clientX - x) * .008; s.dragX += s.vx; s.dragY = clamp(s.dragY + (e.clientY - y) * .006, -.9, .9); x = e.clientX; y = e.clientY; wake(); });
    ["pointerup", "pointercancel"].forEach(n => s.stage.addEventListener(n, () => { s.held = false; s.stage.classList.remove("held"); }));
  });
}

/* ---------- Work: follow one request ---------- */
{
  const nodes = [...document.querySelectorAll(".node")], packet = $("packet");
  /* [from, to, milliseconds, what happened, went wrong?] ; from === to means work done inside that part */
  const send = [0, 1, 12, "Request arrives with key 7f3a"], valid = [1, 1, 3, "Input is checked"], pass = [1, 2, 4, "Passed to the service"];
  const cases = {
    ok: { steps: [send, valid, pass, [2, 3, 18, "Order is written"], [3, 2, 6, "Database confirms"], [2, 0, 14, "Reply is sent"]], answer: "201 Created", saved: 1, lesson: "Every part does one job and says clearly when it is done." },
    bad: { steps: [send, [1, 1, 3, "Quantity is missing", 1], [1, 0, 11, "Error is sent back", 1]], answer: "400 Bad Request", saved: 0, lesson: "Bad input is stopped at the door, with a message that says what to fix. The database never sees it." },
    slow: { steps: [send, valid, pass, [2, 3, 200, "No answer, so stop waiting", 1], [2, 2, 100, "Pause before trying again"], [2, 3, 22, "Second try is written"], [3, 2, 6, "Database confirms"], [2, 0, 14, "Reply is sent"]], answer: "201 Created", saved: 1, lesson: "A time limit and a patient second try turn a hiccup into a short delay. The key makes the retry safe." },
    twice: { steps: [send, valid, pass, [2, 3, 18, "Order is written"], [2, 0, 14, "Reply is lost on the way", 1], [0, 1, 12, "You press send again, same key"], [1, 2, 4, "Passed to the service"], [2, 3, 5, "Key 7f3a is already there"], [2, 0, 14, "First reply is sent again"]], answer: "200 OK", saved: 1, lesson: "The key shows it is the same request, so you get the same answer and only one order." }
  };
  let run = 0;
  const nap = ms => new Promise(r => setTimeout(r, ms));
  const at = i => nodes[i].offsetLeft + nodes[i].offsetWidth / 2 - 9;
  const verdict = c => { $("answer").textContent = c.answer; $("lesson").textContent = c.lesson; count(c.saved); };
  const count = n => { $("saved").textContent = n; $("saved-word").textContent = n === 1 ? "order saved" : "orders saved"; };
  async function play(name, quick) {
    const id = ++run, c = cases[name], total = c.steps.reduce((t, s) => t + s[2], 0); let used = 0;
    $("trace").replaceChildren(); $("answer").textContent = "On its way"; $("lesson").textContent = ""; count(0); packet.getAnimations().forEach(a => a.cancel());
    for (const [from, to, ms, text, bad] of c.steps) {
      const li = document.createElement("li"), a = document.createElement("span"), bar = document.createElement("i"), d = document.createElement("span");
      a.textContent = text; d.textContent = ms + " ms"; bar.style.setProperty("--a", used / total * 100 + "%"); bar.style.setProperty("--b", ms / total * 100 + "%"); if (bad) li.className = "bad";
      li.append(a, bar, d); used += ms;
      if (!quick) {
        nodes.forEach((n, i) => { n.classList.toggle("on", i === from); n.classList.remove("bad"); });
        packet.classList.toggle("back", to < from);
        const time = from === to ? 520 : 420 + 130 * Math.abs(to - from) + (ms > 90 ? 700 : 0);
        if (from !== to) packet.animate([{ transform: `translateX(${at(from)}px)`, opacity: 1 }, { transform: `translateX(${at(to)}px)`, opacity: bad && to === 0 && name === "twice" ? 0 : 1 }], { duration: time, easing: "cubic-bezier(.5,0,.3,1)" });
        $("trace").append(li); await nap(time); if (id !== run) return;
        nodes.forEach((n, i) => { n.classList.toggle("on", i === to); n.classList.toggle("bad", !!bad && i === (to === 0 ? from : to)); });
        if (/written/.test(text)) count(1);
        await nap(160); if (id !== run) return;
      } else $("trace").append(li);
    }
    nodes.forEach(n => n.classList.remove("on", "bad")); verdict(c);
  }
  let now = "ok";
  const buttons = [...document.querySelectorAll("[data-case]")];
  buttons.forEach(b => b.onclick = () => { now = b.dataset.case; buttons.forEach(x => x.setAttribute("aria-pressed", x === b)); play(now, still); });
  $("run").onclick = () => play(now, still);
  play("ok", true);
  if (!still) { const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); play(now); } }, { threshold: .4 }); io.observe($("sim")); }
}

/* ---------- Project: teach the model while you watch ---------- */
const PASSES = 170, hide = ["Badly", "A little", "Fairly well", "Well", "Very well"];
let learning = true, stale = true;
const pct = v => (v * 100).toFixed(1) + "%";
function report() {
  const c = Lab.check(); if (S) { S.cut = c.cut; S.weights = Lab.w; }
  $("acc").textContent = pct(c.accuracy); $("caught").textContent = pct(c.caught); $("alarms").textContent = pct(c.alarms); $("epoch").textContent = Lab.epoch;
  const l = Lab.losses, top = Math.max(.7, l[0] || 1);
  $("loss").firstElementChild.setAttribute("points", l.map((v, i) => `${(i / (PASSES - 1) * 300).toFixed(1)},${(58 - v / top * 56).toFixed(1)}`).join(" "));
}
let inLab = false;
function teach() {
  if (learning && inLab && by.lab.buf) { do Lab.train(Lab.epoch < 25 ? .9 : 3); while (still && Lab.epoch < PASSES); if (Lab.epoch >= PASSES) learning = false; stale = true; }
  if (stale && by.lab.buf) { report(); stale = false; }
}
if (E) {
  new IntersectionObserver(([e]) => { inLab = e.isIntersecting; wake(); }, { threshold: .45 }).observe($("cube"));
  $("flows").textContent = say(E.N);
  $("threshold").oninput = e => { Lab.threshold = e.target.value / 100; $("tv").textContent = e.target.value + "% risk"; stale = true; wake(); };
  $("spread").oninput = e => { $("sv").textContent = hide[e.target.value]; swap(by.lab, Lab.make(e.target.value / 4)); Lab.reset(); learning = stale = true; wake(); };
  $("train").onclick = () => { Lab.reset(); learning = stale = true; wake(); };
} else {
  Lab.make(.5); Lab.reset(); $("flows").textContent = say(Lab.n);
  const all = () => { while (Lab.epoch < PASSES) Lab.train(3); report(); };
  $("threshold").oninput = e => { Lab.threshold = e.target.value / 100; $("tv").textContent = e.target.value + "% risk"; report(); };
  $("spread").oninput = e => { $("sv").textContent = hide[e.target.value]; Lab.make(e.target.value / 4); Lab.reset(); all(); };
  $("train").onclick = () => { Lab.reset(); all(); }; all();
}

/* ---------- Photo viewer ---------- */
{
  const photos = [...document.querySelectorAll(".photo")], viewer = $("viewer"), box = $("frame"), full = $("full"); let current = 0;
  const aim = e => { const r = box.getBoundingClientRect(); full.style.transformOrigin = `${(e.clientX - r.left) / r.width * 100}% ${(e.clientY - r.top) / r.height * 100}%`; };
  const zoom = (on, e) => { box.classList.toggle("in", on); $("zoom").setAttribute("aria-pressed", on); $("zoom").textContent = on ? "Zoom out" : "Zoom in"; e ? aim(e) : full.style.transformOrigin = "50% 50%"; };
  const show = i => { current = (i + photos.length) % photos.length; zoom(false); full.src = photos[current].dataset.full; full.alt = photos[current].querySelector("img").alt; $("caption").textContent = photos[current].textContent; };
  /* The photo grows out of its place in the grid where the browser supports it */
  photos.forEach((p, i) => p.onclick = () => {
    const open = () => { show(i); viewer.showModal(); }, img = p.querySelector("img");
    if (still || !document.startViewTransition) return open();
    img.style.viewTransitionName = "photo";
    document.startViewTransition(async () => { img.style.viewTransitionName = ""; open(); full.style.viewTransitionName = "photo"; await full.decode().catch(() => {}); }).finished.finally(() => full.style.viewTransitionName = "");
  });
  $("prev").onclick = () => show(current - 1); $("next").onclick = () => show(current + 1); $("close").onclick = () => viewer.close();
  $("zoom").onclick = () => zoom(!box.classList.contains("in")); box.onclick = e => zoom(!box.classList.contains("in"), e); box.onpointermove = e => { if (box.classList.contains("in")) aim(e); };
  viewer.onkeydown = e => { if (e.key === "ArrowLeft") show(current - 1); if (e.key === "ArrowRight") show(current + 1); };
}

/* ---------- Outside work: pick an interest, the points build it ---------- */
[...$("pick").children].forEach((b, i, all) => b.onclick = () => {
  if (i === picked) return; picked = i; all.forEach(x => x.setAttribute("aria-pressed", x === b));
  if (E && objects[i]) { const s = by.things; keep(s, objects[i]); s.dragX = s.dragY = s.vx = 0; wake(); }
});

/* ---------- Keyboard ---------- */
{
  const names = ["C", "C sharp", "D", "D sharp", "E", "F", "F sharp", "G", "G sharp", "A", "A sharp", "B"], letters = "awsedftgyhujkolp;", keys = [];
  let whites = 0, seen = false;
  for (let n = 0; n < 17; n++) {
    const k = document.createElement("button"), sharp = names[n % 12].includes("sharp");
    k.type = "button"; k.tabIndex = n ? -1 : 0; k.className = sharp ? "b" : "w"; k.textContent = letters[n].toUpperCase();
    k.setAttribute("aria-label", names[n % 12] + (n > 11 ? ", high" : ""));
    if (sharp) k.style.left = whites * 10 + "%"; else whites++;
    k.hit = () => { note(n); k.classList.add("on"); setTimeout(() => k.classList.remove("on"), 200); if (E && !still) E.ripple((n / 16 - .5) * 1.1, 1.1 + n % 3 * .45); };
    k.addEventListener("pointerdown", k.hit); k.addEventListener("click", e => { if (e.detail === 0) k.hit(); });
    keys.push(k); $("piano").append(k);
  }
  new IntersectionObserver(([e]) => seen = e.isIntersecting, { threshold: .5 }).observe($("piano"));
  addEventListener("keydown", e => { if (!seen || e.repeat || e.metaKey || e.ctrlKey || e.altKey || document.querySelector("dialog[open]")) return; const k = e.key.length === 1 && keys[letters.indexOf(e.key.toLowerCase())]; if (k) k.hit(); });
  $("piano").addEventListener("keydown", e => { const next = keys[keys.indexOf(document.activeElement) + ({ ArrowRight: 1, ArrowLeft: -1 }[e.key] || NaN)]; if (!next) return; e.preventDefault(); document.activeElement.tabIndex = -1; next.tabIndex = 0; next.focus(); });
}

/* ---------- Motto: break the sun and it comes back bigger ---------- */
$("break").onclick = () => { if (!E) return; hits++; if (!still) S.burstGoal = 1.15; $("hits").textContent = hits > 6 ? "Still standing." : hits > 1 ? `Broken ${hits} times. Stronger each time.` : "It came back stronger."; note(0); wake(); };

/* ---------- The name plays a scale ---------- */
{
  const h = $("name"), text = h.textContent, scale = [0, 2, 4, 5, 7, 9, 11, 12]; let n = 0;
  h.setAttribute("aria-label", text); h.textContent = "";
  [...text].forEach(c => { const s = document.createElement("span"); s.setAttribute("aria-hidden", "true"); s.textContent = c; if (c !== " ") { const tone = scale[n++]; s.onpointerdown = () => { note(tone); s.classList.add("on"); setTimeout(() => s.classList.remove("on"), 220); }; } h.append(s); });
  if (E && !still) h.style.opacity = 0;
}

/* ---------- Page: bar, progress, name fitted to the width ---------- */
const links = [...document.querySelectorAll(".links a")], marks = links.map(a => document.querySelector(a.hash));
function onScroll() {
  const max = root.scrollHeight - innerHeight; $("progress").style.transform = `scaleX(${max > 0 ? clamp(scrollY / max) : 0})`;
  const inHero = $("about").getBoundingClientRect().top > 60;
  $("bar").classList.toggle("over", inHero); $("bar").classList.toggle("dim", inHero && $("lead").getBoundingClientRect().top < 90);
  let here = -1; marks.forEach((m, i) => { if (m.getBoundingClientRect().top < innerHeight * .45) here = i; });
  links.forEach((a, i) => i === here ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")); wake();
}
let lastW = 0;
function resize() {
  const h = $("name"), room = innerWidth - parseFloat(getComputedStyle($("lead")).paddingLeft) * 2;
  h.style.fontSize = "100px"; h.style.fontSize = Math.min(100 * room / (h.offsetWidth + 3), innerHeight * .5) + "px";
  aimTemple();
  if (!E) return;
  E.size(); if (templeImg && (innerWidth !== lastW || innerWidth > 860) && Math.abs(S.W / S.H - templeFor) > .02) shapeTemple(); lastW = innerWidth; wake();
}
addEventListener("scroll", onScroll, { passive: true }); addEventListener("resize", resize);
resize(); onScroll(); document.fonts && document.fonts.ready.then(resize);
if (E) build();
