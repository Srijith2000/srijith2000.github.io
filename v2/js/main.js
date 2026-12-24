"use strict";
const $ = id => document.getElementById(id);
const root = document.documentElement;
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);
/* How far a tall section has been scrolled through while its content is pinned: 0 to 1 */
const through = el => { const r = el.getBoundingClientRect(); return clamp(-r.top / Math.max(1, r.height - innerHeight)); };
const isDark = () => root.dataset.theme === "dark";

/* ---------- Theme, menu ---------- */
let night = isDark() ? 1 : 0;
$("theme").setAttribute("aria-pressed", isDark());
$("theme").onclick = () => {
  const next = isDark() ? "light" : "dark";
  root.dataset.theme = next;
  $("theme").setAttribute("aria-pressed", next === "dark");
  try { localStorage.setItem("theme", next); } catch (e) {}
  wakeSky();
};
$("menu-open").onclick = () => $("menu").showModal();
$("menu-close").onclick = () => $("menu").close();
$("menu").querySelectorAll("a").forEach(a => a.addEventListener("click", () => $("menu").close()));

/* ---------- Sound ---------- */
let audio, soundOn = true;
const levels = [.62, .38, .78];
$("sound").onclick = e => { soundOn = !soundOn; e.currentTarget.setAttribute("aria-pressed", soundOn); };
function note(semitone) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!soundOn || !Ctx) return;
  audio = audio || new Ctx();
  audio.resume();
  const now = audio.currentTime;
  [1, 2, 4].forEach((m, i) => {
    const osc = audio.createOscillator(), gain = audio.createGain();
    osc.frequency.value = 261.63 * 2 ** (semitone / 12) * m;
    gain.gain.setValueAtTime(.0001, now);
    gain.gain.exponentialRampToValueAtTime(.0002 + levels[i] * [.26, .12, .035][i], now + .012);
    gain.gain.exponentialRampToValueAtTime(.0001, now + 1.4 / (i + 1));
    osc.connect(gain).connect(audio.destination);
    osc.start(now); osc.stop(now + 1.5);
  });
}
const press = el => { el.classList.add("on"); setTimeout(() => el.classList.remove("on"), 200); };
[...$("faders").children].forEach((f, i) => { f.oninput = () => levels[i] = f.value / 100; f.onchange = () => note(0); });

/* ---------- Hero: playable name ---------- */
{
  const h = $("name"), text = h.textContent, notes = [0, 2, 4, 5, 7, 9, 11, 12];
  h.setAttribute("aria-label", text);
  let n = 0;
  h.replaceChildren(...[...text].map(ch => {
    const s = document.createElement("span");
    s.setAttribute("aria-hidden", "true");
    if (ch === " ") { s.className = "sp"; return s; }
    s.textContent = ch;
    const pitch = notes[n++];
    s.addEventListener("pointerdown", () => { note(pitch); press(s); });
    return s;
  }));
}

/* ---------- Hero: moving sky (WebGL, with a CSS gradient behind it if unavailable) ---------- */
const sky = $("sky"), gl = sky.getContext("webgl", { antialias: false, alpha: false });
let heroP = 0, skyOn = true, skyRunning = false, uni, mouse = [.5, .5], aim = [.5, .5];
if (gl) {
  const vs = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
  const fs = `precision highp float;
  uniform vec2 r,m;uniform float t,n,s;
  float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  float v(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  float fb(vec2 p){float a=.5,o=0.;for(int i=0;i<5;i++){o+=a*v(p);p=p*2.03+vec2(17.,9.);a*=.5;}return o;}
  void main(){
    vec2 u=gl_FragCoord.xy/r;float asp=r.x/r.y;
    vec2 q=vec2(u.x*asp*1.1+(m.x-.5)*.12,u.y*3.6+(m.y-.5)*.1);
    q.y+=u.x*.5;
    float w=fb(q*.8+vec2(t*.018,0.));
    float c=fb(q+vec2(w*1.7-t*.03,w*.8));
    float d=fb(q*2.3+vec2(-t*.022,c*1.5));
    float y=clamp(u.y+(c-.5)*.42,0.,1.);
    vec3 a1=vec3(1.,.77,.52),a2=vec3(.98,.43,.33),a3=vec3(.79,.29,.40),a4=vec3(.33,.21,.40);
    vec3 b1=vec3(.80,.33,.32),b2=vec3(.42,.17,.40),b3=vec3(.14,.10,.31),b4=vec3(.035,.045,.15);
    vec3 A=mix(a1,a2,smoothstep(.22,.5,y));A=mix(A,a3,smoothstep(.5,.75,y));A=mix(A,a4,smoothstep(.74,1.05,y));
    vec3 B=mix(b1,b2,smoothstep(.2,.42,y));B=mix(B,b3,smoothstep(.42,.68,y));B=mix(B,b4,smoothstep(.66,1.,y));
    vec3 k=mix(A,B,max(n,s*.75));
    float cl=smoothstep(.45,.75,d)*smoothstep(1.,.35,u.y);
    k+=mix(vec3(.16,.05,0.),vec3(.12,.03,.05),n)*cl;
    k*=1.-.16*smoothstep(.5,.8,c);
    k+=(h(gl_FragCoord.xy+fract(t))-.5)/90.;
    gl_FragColor=vec4(k,1.);
  }`;
  const prog = gl.createProgram();
  [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(([type, src]) => {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
    gl.attachShader(prog, s);
  });
  gl.linkProgram(prog);
  if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, "p");
    const loc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    uni = Object.fromEntries(["r", "m", "t", "n", "s"].map(k => [k, gl.getUniformLocation(prog, k)]));
  }
}
if (!uni) sky.hidden = true;
function drawSky(now) {
  skyRunning = false;
  const goal = isDark() ? 1 : 0;
  night = still || Math.abs(goal - night) < .01 ? goal : mix(night, goal, .06);
  mouse = mouse.map((v, i) => mix(v, aim[i], .04));
  gl.uniform2f(uni.r, sky.width, sky.height);
  gl.uniform2f(uni.m, ...mouse);
  gl.uniform1f(uni.t, still ? 20 : 20 + now / 1000);
  gl.uniform1f(uni.n, night);
  gl.uniform1f(uni.s, heroP);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  if (skyOn && !still) wakeSky();
}
function wakeSky() { if (uni && !skyRunning) { skyRunning = true; requestAnimationFrame(drawSky); } }
$("scene").addEventListener("pointermove", e => aim = [e.clientX / innerWidth, e.clientY / innerHeight]);
new IntersectionObserver(([e]) => { skyOn = e.isIntersecting; if (skyOn) wakeSky(); }).observe($("top"));

function sizeSky() {
  const c = $("scene");
  if (uni) { sky.width = c.clientWidth * .6; sky.height = c.clientHeight * .6; gl.viewport(0, 0, sky.width, sky.height); wakeSky(); }
  const st = $("stars"), d = Math.min(devicePixelRatio || 1, 2), g = st.getContext("2d");
  st.width = st.clientWidth * d; st.height = st.clientHeight * d;
  let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 150; i++) {
    const y = rnd() ** 1.5;
    g.globalAlpha = (1 - y) * (.35 + rnd() * .65); g.fillStyle = "#fff4e2";
    g.beginPath(); g.arc(rnd() * st.width, y * st.height, (.5 + rnd() ** 4 * 1.5) * d, 0, 7); g.fill();
  }
}

/* ---------- About: words fill in as you read ---------- */
const splitWords = el => {
  const words = el.textContent.split(" ").map(w => { const s = document.createElement("span"); s.textContent = w; return s; });
  el.replaceChildren(...words.flatMap((w, i) => i ? [" ", w] : [w]));
  return words;
};
const bigWords = splitWords($("big")), mottoWords = splitWords($("motto-text"));

/* ---------- Journey: the page pans sideways along a road ---------- */
const NS = "http://www.w3.org/2000/svg", journey = $("journey"), stops = [...document.querySelectorAll(".stop")];
let trackW = 0, wide = false, line, lineLen = 0, sun, marks = [];
function layJourney() {
  wide = innerWidth > 1020 && innerHeight >= 620 && !still;
  journey.classList.toggle("wide", wide);
  const road = $("road");
  road.querySelectorAll("path,circle").forEach(n => n.remove());
  if (!wide) { journey.style.height = $("track").style.transform = ""; stops.forEach(s => s.removeAttribute("style")); return; }
  const H = innerHeight, gap = Math.max(560, innerWidth * .42), first = Math.max(innerWidth * .34, 480);
  trackW = first + gap * 3 + Math.max(700, innerWidth * .62);
  journey.style.height = H + (trackW - innerWidth) + "px";
  marks = stops.map((s, i) => {
    const x = first + gap * i, y = H * [.8, .74, .82, .84][i];
    s.style.left = x - 40 + "px"; s.style.bottom = H - y + 44 + "px";
    return [x, y];
  });
  const pts = [[-60, H * .86], ...marks, [trackW + 80, H * .72]];
  let d = `M${pts[0]}`;
  for (let i = 1; i < pts.length; i++) { const [a, b] = pts[i - 1], [c, e] = pts[i], m = (c - a) * .45; d += `C${a + m} ${b},${c - m} ${e},${c} ${e}`; }
  road.setAttribute("width", trackW); road.setAttribute("height", H);
  const add = (tag, at) => { const n = document.createElementNS(NS, tag); for (const k in at) n.setAttribute(k, at[k]); road.append(n); return n; };
  add("path", { d, class: "base" });
  line = add("path", { d, stroke: "url(#rg)" });
  lineLen = line.getTotalLength(); line.style.strokeDasharray = lineLen;
  marks.forEach(([cx, cy]) => add("circle", { cx, cy, r: 11, class: "dot" }));
  sun = add("circle", { r: 21, fill: "url(#sg)" });
}
function moveJourney() {
  if (!wide) {
    const r = $("track").getBoundingClientRect();
    $("track").style.setProperty("--p", clamp((innerHeight * .7 - r.top) / r.height));
    stops.forEach(s => s.classList.toggle("near", s.getBoundingClientRect().top < innerHeight * .8));
    return;
  }
  const p = through(journey), x = p * (trackW - innerWidth);
  $("track").style.transform = `translate3d(${-x}px,0,0)`;
  const sunX = x + innerWidth * mix(.2, .68, p);
  let lo = 0, hi = lineLen;
  for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; line.getPointAtLength(m).x < sunX ? lo = m : hi = m; }
  const pt = line.getPointAtLength(lo);
  sun.setAttribute("cx", pt.x); sun.setAttribute("cy", pt.y);
  line.style.strokeDashoffset = lineLen - lo;
  stops.forEach((s, i) => s.classList.toggle("near", pt.x > marks[i][0] - 120));
  document.querySelectorAll(".hills path").forEach((h, i) => h.setAttribute("transform", `translate(${-p * [90, 200, 380][i]} 0)`));
}

/* ---------- Project: traffic sorts itself as you scroll ---------- */
const plot = $("plot"), pg = plot.getContext("2d");
let PW, PH, plotOn = false, plotRunning = false, stage = 0;
let seed = 7;
const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const bell = () => (rnd() + rnd() + rnd() + rnd() - 2) * .27;
const flows = Array.from({ length: 154 }, (_, i) => {
  const attack = i % 11 < 4, lim = v => clamp(v, .04, .96);
  const x = lim((attack ? .67 : .34) + bell()), y = lim((attack ? .66 : .36) + bell());
  return { attack, x, y, risk: 1 / (1 + Math.exp(-9 * (x + y - 1))), lane: Math.floor(rnd() * 11), off: rnd(), v: .05 + rnd() * .07, wait: rnd() * .35, heat: 0 };
});
function sizePlot() {
  const d = Math.min(devicePixelRatio || 1, 2);
  PW = plot.clientWidth; PH = plot.clientHeight;
  plot.width = PW * d; plot.height = PH * d; pg.setTransform(d, 0, 0, d, 0, 0);
  wakePlot();
}
function drawPlot(now) {
  plotRunning = false;
  const t = $("threshold").value / 100, sum = 1 + Math.log(t / (1 - t)) / 9, time = still ? 0 : now / 1000;
  const sorted = still ? 1 : clamp(stage / .75), drawn = still ? 1 : ease(clamp((stage - .6) / .45));
  pg.clearRect(0, 0, PW, PH);
  pg.lineWidth = 1; pg.strokeStyle = `rgba(200,190,240,${.2 * (1 - ease(sorted))})`;
  for (let l = 0; l < 11; l++) { const y = (l + .5) / 11 * PH; pg.beginPath(); pg.moveTo(0, y); pg.lineTo(PW, y); pg.stroke(); }
  pg.strokeStyle = `rgba(200,190,240,${.45 * sorted})`; pg.lineWidth = 2;
  pg.beginPath(); pg.moveTo(1, 0); pg.lineTo(1, PH - 1); pg.lineTo(PW, PH - 1); pg.stroke();
  const Y = x => PH - (sum - x) * PH;
  if (drawn > 0) {
    const g = pg.createLinearGradient(PW, 0, PW * .3, PH * .7);
    g.addColorStop(0, `rgba(255,115,89,${.5 * drawn})`); g.addColorStop(1, "rgba(216,70,140,0.04)");
    pg.save(); pg.globalAlpha = drawn; pg.fillStyle = g;
    pg.beginPath(); pg.moveTo(0, Y(0)); pg.lineTo(PW, Y(1)); pg.lineTo(PW, -PH * 2); pg.lineTo(0, -PH * 2); pg.fill();
    pg.strokeStyle = "#fff"; pg.lineWidth = 3;
    pg.beginPath(); pg.moveTo(0, Y(0)); pg.lineTo(PW * drawn, Y(drawn)); pg.stroke(); pg.restore();
  }
  pg.lineWidth = 2;
  const size = PW < 460 ? 4.2 : 6;
  flows.forEach(f => {
    const k = ease(clamp((sorted - f.wait) / (1 - .35)));
    const sx = ((f.off + time * f.v) % 1.1 - .05) * PW, sy = (f.lane + .5) / 11 * PH;
    const x = mix(sx, f.x * PW, k), y = mix(sy, PH - f.y * PH, k);
    f.heat = still ? +(f.risk > t) : mix(f.heat, drawn > .5 && f.risk > t ? 1 : 0, .18);
    pg.beginPath();
    if (f.attack) { pg.moveTo(x, y - size * 1.2); pg.lineTo(x + size * 1.15, y + size * .85); pg.lineTo(x - size * 1.15, y + size * .85); pg.closePath(); }
    else pg.arc(x, y, size, 0, 7);
    pg.strokeStyle = f.heat > .5 ? "#ff9a78" : "#a9b4e6"; pg.stroke();
    if (f.heat > .02) { pg.globalAlpha = f.heat; pg.fillStyle = "#ff7f62"; pg.fill(); pg.globalAlpha = 1; }
  });
  if (plotOn && !still) wakePlot();
}
function wakePlot() { if (!plotRunning) { plotRunning = true; requestAnimationFrame(drawPlot); } }
new IntersectionObserver(([e]) => { plotOn = e.isIntersecting; if (plotOn) wakePlot(); }).observe(plot);
function score() {
  const t = $("threshold").value / 100, hit = flows.filter(f => f.risk > t), caught = hit.filter(f => f.attack).length;
  $("tv").textContent = $("threshold").value + "%";
  $("caught").textContent = `${caught} of ${flows.filter(f => f.attack).length}`;
  $("alarms").textContent = hit.length - caught;
  wakePlot();
}
$("threshold").oninput = score;
score();

/* ---------- Light that follows the pointer, and tilting award cards ---------- */
document.querySelectorAll(".pile, .medal").forEach(el => {
  el.addEventListener("pointermove", e => {
    if (e.pointerType === "touch") return;
    const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    el.style.setProperty("--mx", x * 100 + "%"); el.style.setProperty("--my", y * 100 + "%");
    if (still || !el.matches(".medal")) return;
    el.classList.add("live");
    el.style.setProperty("--ry", (x - .5) * 12 + "deg"); el.style.setProperty("--rx", (.5 - y) * 12 + "deg");
  });
  el.addEventListener("pointerleave", () => { el.classList.remove("live"); ["--rx", "--ry", "--mx", "--my"].forEach(k => el.style.removeProperty(k)); });
});

/* ---------- Photography: zoom out from the eye ---------- */
function moveMacro() {
  if (still) return;
  const bug = $("bug"), W = bug.offsetWidth, H = bug.offsetHeight, p = through($("macro")), k = ease(clamp(p / .8));
  const eyeX = .601, eyeY = .67;
  const start = Math.max(innerWidth / (W * .23 * .7), innerHeight / (H * .23 * .7));
  const s = Math.exp(mix(Math.log(start), 0, k)), away = start > 1 ? (s - 1) / (start - 1) : 0;
  /* the eye starts in the middle of the screen and returns to its place in the photo */
  const cx = mix(eyeX, .5, away) * W, cy = mix(eyeY, .5, away) * H;
  bug.style.transform = `translate(${cx - eyeX * W * s}px, ${cy - eyeY * H * s}px) scale(${s})`;
  $("iris").style.opacity = clamp((.72 - k) / .3);
  $("cap1").style.opacity = clamp((.3 - p) / .12);
  $("cap2").style.opacity = clamp((p - .62) / .15);
}

/* ---------- Photography: strip ---------- */
const strip = $("strip"), photos = [...strip.children];
function focusPhotos() {
  if (still) return;
  const mid = innerWidth / 2;
  const at = photos.map(p => { const r = p.getBoundingClientRect(); return clamp(1 - Math.abs(r.left + r.width / 2 - mid) / innerWidth); });
  photos.forEach((p, i) => p.style.setProperty("--c", at[i].toFixed(3)));
}
strip.addEventListener("scroll", () => requestAnimationFrame(focusPhotos), { passive: true });
const step = d => {
  const mid = strip.scrollLeft + strip.clientWidth / 2;
  const centre = p => p.offsetLeft - strip.offsetLeft + p.offsetWidth / 2;
  let i = photos.reduce((b, p, j) => Math.abs(centre(p) - mid) < Math.abs(centre(photos[b]) - mid) ? j : b, 0);
  if (d > 0 && strip.scrollLeft < 4 && centre(photos[0]) < mid - 4) i = Math.max(i, 0);
  const go = photos[clamp(i + d, 0, photos.length - 1)];
  strip.scrollTo({ left: centre(go) - strip.clientWidth / 2, behavior: still ? "auto" : "smooth" });
};
$("left").onclick = () => step(-1);
$("right").onclick = () => step(1);

const viewer = $("viewer"), frame = $("frame"), full = $("full");
let current = 0;
const aimZoom = e => { const r = frame.getBoundingClientRect(); full.style.transformOrigin = `${(e.clientX - r.left) / r.width * 100}% ${(e.clientY - r.top) / r.height * 100}%`; };
function zoom(on, e) {
  frame.classList.toggle("in", on);
  $("zoom").setAttribute("aria-pressed", on); $("zoom").textContent = on ? "Zoom out" : "Zoom";
  if (e) aimZoom(e); else full.style.transformOrigin = "50% 50%";
}
function show(i) {
  current = (i + photos.length) % photos.length;
  zoom(false);
  full.src = photos[current].dataset.full; full.alt = photos[current].querySelector("img").alt;
  $("caption").textContent = photos[current].textContent;
}
/* The photo grows from its card where the browser supports it */
function morph(from, to, change) {
  if (still || !document.startViewTransition) return change();
  from.style.viewTransitionName = "photo";
  const t = document.startViewTransition(async () => { from.style.viewTransitionName = ""; change(); to.style.viewTransitionName = "photo"; await full.decode().catch(() => {}); });
  t.finished.finally(() => to.style.viewTransitionName = "");
}
photos.forEach((p, i) => p.onclick = () => morph(p.querySelector("img"), full, () => { show(i); viewer.showModal(); }));
$("prev").onclick = () => show(current - 1);
$("next").onclick = () => show(current + 1);
$("close").onclick = () => viewer.close();
$("zoom").onclick = () => zoom(!frame.classList.contains("in"));
frame.onclick = e => zoom(!frame.classList.contains("in"), e);
frame.onpointermove = e => { if (frame.classList.contains("in")) aimZoom(e); };
viewer.onkeydown = e => { if (e.key === "ArrowLeft") show(current - 1); if (e.key === "ArrowRight") show(current + 1); };

/* ---------- Keyboard ---------- */
const names = ["C", "C sharp", "D", "D sharp", "E", "F", "F sharp", "G", "G sharp", "A", "A sharp", "B"];
const letters = "awsedftgyhujkolp;", pianoKeys = [];
let whites = 0, pianoSeen = false;
for (let n = 0; n < 17; n++) {
  const k = document.createElement("button"), sharp = names[n % 12].includes("sharp");
  k.type = "button"; k.tabIndex = n ? -1 : 0; k.className = sharp ? "b" : "w";
  k.textContent = letters[n].toUpperCase();
  k.setAttribute("aria-label", names[n % 12] + (n > 11 ? ", high" : ""));
  if (sharp) k.style.left = whites * 10 + "%"; else whites++;
  const hue = `hsl(${(38 - n * 8 + 360) % 360} 95% 68%)`;
  k.style.setProperty("--n", hue);
  k.hit = () => {
    note(n); press(k);
    if (still) return;
    const g = document.createElement("div");
    g.className = "glow"; g.style.left = (n + .5) / 17 * 100 + "%";
    g.style.background = `radial-gradient(${hue}, transparent 66%)`;
    g.onanimationend = () => g.remove();
    $("stagebox").prepend(g);
  };
  k.addEventListener("pointerdown", k.hit);
  k.addEventListener("click", e => { if (e.detail === 0) k.hit(); });
  pianoKeys.push(k); $("piano").append(k);
}
new IntersectionObserver(([e]) => pianoSeen = e.isIntersecting, { threshold: .5 }).observe($("piano"));
addEventListener("keydown", e => {
  if (!pianoSeen || e.repeat || e.metaKey || e.ctrlKey || e.altKey || document.querySelector("dialog[open]")) return;
  const k = pianoKeys[letters.indexOf(e.key.toLowerCase())];
  if (k && e.key.length === 1) k.hit();
});
$("piano").addEventListener("keydown", e => {
  const next = pianoKeys[pianoKeys.indexOf(document.activeElement) + ({ ArrowRight: 1, ArrowLeft: -1 }[e.key] || NaN)];
  if (!next) return;
  e.preventDefault(); document.activeElement.tabIndex = -1; next.tabIndex = 0; next.focus();
});

/* ---------- Robot eyes and cube follow the pointer ---------- */
if (!still) $("outside").addEventListener("pointermove", e => {
  const toward = el => { const r = el.getBoundingClientRect(); return [e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2]; };
  const [x, y] = toward($("robot")), d = Math.hypot(x, y) || 1, m = Math.min(7, d / 12);
  $("eyes").setAttribute("transform", `translate(${x / d * m} ${y / d * m})`);
  const [cx, cy] = toward($("cube").parentNode);
  $("cube").style.transform = `rotateX(${-24 - cy / 6}deg) rotateY(${35 + cx / 5}deg)`;
});

/* ---------- Everything that follows the scroll ---------- */
const spots = [...document.querySelectorAll("main section[id]")];
const navs = [...document.querySelectorAll(".rail a, .links a")];
const piles = [...document.querySelectorAll(".pile")];
let queued = false;
function update() {
  queued = false;
  const vh = innerHeight, max = root.scrollHeight - vh;
  $("progress").style.transform = `scaleX(${max > 0 ? clamp(scrollY / max) : 0})`;
  const past = $("about").getBoundingClientRect().top < 64;
  $("bar").classList.toggle("solid", past); $("bar").classList.toggle("on-dark", !past); $("rail").classList.toggle("show", past);
  let here = spots[0];
  spots.forEach(s => { if (s.getBoundingClientRect().top < vh * .45) here = s; });
  navs.forEach(a => a.hash === "#" + here.id ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current"));

  if (!still) {
    heroP = clamp(scrollY / vh);
    if (heroP < 1) {
      $("name").style.transform = `translateY(${heroP * vh * .34}px)`;
      $("temple").style.transform = `scale(${1 + heroP * .28})`;
      $("intro").style.opacity = clamp(1 - heroP * 2.4);
    }
    const b = $("big").getBoundingClientRect(), q = clamp((vh * .88 - b.top) / (vh * .5));
    bigWords.forEach((w, i) => w.style.setProperty("--k", clamp(q * (bigWords.length + 3) - i, 0, 3) / 3));
    const w = $("window").getBoundingClientRect();
    $("window").style.setProperty("--z", mix(1.7, 1, clamp((vh - w.top) / (vh * .5 + w.height))));
    piles.forEach((c, i) => {
      const n = piles[i + 1]; if (!n) return;
      const r = n.getBoundingClientRect();
      c.style.setProperty("--s", 1 - .07 * clamp((vh - r.top) / (vh * .8)));
    });
    const m = $("motto").getBoundingClientRect(), u = clamp((vh - m.top) / vh);
    $("sunrise").style.setProperty("--sy", mix(95, -12, ease(u)) + "%");
    mottoWords.forEach((el, i) => {
      const k = clamp(u * 1.7 - .35 - i * .09) * (i + 2) / (mottoWords.length + 1);
      el.style.fontWeight = Math.round(300 + 600 * k); el.style.fontStretch = 85 + 35 * k + "%";
    });
  }
  const st = $("steps").children, r0 = st[0].getBoundingClientRect(), r2 = st[2].getBoundingClientRect();
  /* on narrow screens the plot sits above the text, so follow the space below it */
  const eye = innerWidth > 1020 ? vh * .5 : (document.querySelector(".lab").getBoundingClientRect().bottom + vh) / 2 + 40;
  stage = clamp((eye - r0.top - r0.height / 2) / Math.max(1, r2.top - r0.top) * 2, 0, 2);
  moveJourney(); moveMacro(); focusPhotos();
}
const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
let lastW = 0;
function resize() {
  /* phone address bars change the height while scrolling: only relayout on real changes */
  if (innerWidth !== lastW || innerWidth > 1020) { lastW = innerWidth; sizeSky(); sizePlot(); layJourney(); }
  queue();
}
addEventListener("scroll", queue, { passive: true });
addEventListener("resize", resize);
resize();
document.fonts && document.fonts.ready.then(queue);
