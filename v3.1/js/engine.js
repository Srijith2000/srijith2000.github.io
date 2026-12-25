"use strict";
/* A small WebGL engine written for this page. One set of points is drawn all the time;
   scrolling blends it from one shape to the next. World units are pixels, with the
   centre of the screen at 0,0, so every shape can sit exactly on a box in the page. */
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);

const Engine = (() => {
  const canvas = document.getElementById("points");
  const gl = canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "high-performance" });
  if (!gl) return null;

  const VS = `precision highp float;
  attribute vec3 a0,a1; attribute vec4 c0,c1; attribute float s;
  uniform vec4 T0,T1,K0,K1,V0,V1;           /* place, kind, look */
  uniform mat3 R0,R1;
  uniform vec4 view;                        /* width, height, pixel ratio, camera distance */
  uniform vec4 mouse;                       /* x, y, radius, strength */
  uniform vec4 W; uniform float cut;        /* classifier weights and decision threshold */
  uniform vec3 ripple[6];
  uniform float time,t,burst,travel,night,blur;
  varying vec4 col; varying float soft;
  float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
  vec3 swirl(vec3 p){return vec3(sin(p.y*1.9+p.z*1.3)+sin(p.z*3.1),sin(p.z*2.1+p.x*1.7)+sin(p.x*2.9),sin(p.x*2.3+p.y*1.1)+sin(p.y*3.3))*.5;}
  vec3 place(vec3 a,inout vec4 c,vec4 T,mat3 R,vec4 K,inout float al){
    float H=view.y,asp=view.x/view.y;
    if(K.x>.5){                             /* 1 hills with a lit road, 2 water */
      float rel=fract(a.z-(K.x<1.5?travel*.16:0.));
      float x=a.x*max(2.4*asp,2.),z=-rel*5.+.55,g=rel*5.+travel*.8,y;
      if(K.x<1.5){
        float post=0.;
        if(s<.05){g=(floor(g/1.6)+.5)*1.6;rel=(g-travel*.8)/5.;z=-rel*5.+.55;post=1.;}   /* waypoints */
        float road=sin(g*1.1)*.34+sin(g*.47+1.)*.2-.1;
        if(s<.24)x=road+a.x*mix(.022,.012,post);
        float dx=abs(x-road);
        y=vn(vec2(x*1.5,g*1.5))*.6+vn(vec2(x*4.,g*4.))*.16;
        y=-.4+y*smoothstep(.06,1.3,dx);
        float on=1.-step(.24,s);
        y+=post*fract(s*977.)*.34;
        c.rgb=mix(c.rgb,mix(vec3(.86,.24,.22),vec3(1.,.72,.38),night),on);
        al*=mix(.8,1.35,on);
      }else{
        y=-.3+.15*(1.-z/1.5)+.012*sin(x*7.+time*1.1)+.012*sin(rel*40.-time*1.3+x*3.);
        float e=0.;
        for(int i=0;i<6;i++){vec2 d=vec2(x-ripple[i].x*asp,rel*5.-ripple[i].y);float q=length(d),ag=ripple[i].z;
          e+=sin(q*20.-ag*11.)*exp(-q*1.1-ag*1.5)*smoothstep(ag*.75+.1,ag*.75-.1,q);}
        y+=e*.2; c.rgb=mix(c.rgb,vec3(1.,.78,.46),clamp(abs(e)*1.8,0.,1.)); al*=1.+abs(e)*2.;
      }
      al*=smoothstep(1.,.55,rel)*smoothstep(0.,.05,rel);
      return vec3(x,y,z)*H;
    }
    if(K.y>.5){                             /* scatter plot: colour by what the model decides */
      float hot=step(cut,dot(W.xyz,a)+W.w),bad=step(.5,c.a);
      vec3 calm=mix(vec3(.24,.40,.86),vec3(.45,.62,1.),night);
      c.rgb=mix(calm,vec3(1.,.36,.36),bad);
      vec3 miss=mix(vec3(.08,.05,.1),vec3(1.),night),alarm=vec3(1.,.70,.22);
      c.rgb=mix(c.rgb,miss,bad*(1.-hot)); c.rgb=mix(c.rgb,alarm,(1.-bad)*hot);
      al*=mix(1.,2.4,abs(bad-hot));
    }
    if(K.z>.5){                             /* sun: a restless surface */
      a*=1.+.012*sin(a.y*9.+time*1.2+a.x*6.)*sin(a.z*8.-time)+K.w*.12*max(0.,sin(s*90.+time*.8)-.9)*10.;
      c.rgb*=.78+.3*vn(a.xy*5.+time*.25);
    }
    vec3 p=R*(a*T.w)+T.xyz;
    return p;
  }
  void main(){
    float k=smoothstep(s*.45,.55+s*.45,t);
    float al0=V0.x,al1=V1.x; vec4 A=c0,B=c1;
    vec3 p0=place(a0,A,T0,R0,K0,al0),p1=place(a1,B,T1,R1,K1,al1);
    vec3 p=mix(p0,p1,k);
    float mid=sin(3.14159*k),H=view.y;
    p+=swirl(p/H*2.2+vec3(s*2.,time*.12,s))*mid*H*.24;
    vec3 w=swirl(vec3(s*41.,s*97.,s*173.));
    p+=(w*vec3(1.1,.9,.7)+swirl(p/H*3.)*.3)*burst*H*(.25+s*.9);
    float drift=mix(V0.w,V1.w,k); p+=swirl(p/H*4.+time*.35+s*3.)*drift*H;
    float q=1.-p.z/view.w;
    vec2 sc=p.xy/max(q,.05);
    vec2 d=sc-mouse.xy; float l=length(d),f=exp(-l*l/(mouse.z*mouse.z))*mouse.w;
    sc+=d/(l+1.)*f*mouse.z*.55;
    float size=mix(V0.y,V1.y,k),al=mix(al0,al1,k)*(1.-mid*.25);
    float shade=mix(V0.z,V1.z,k);
    float coc=abs(p.z)/view.w*blur*H*.05;   /* out-of-focus points grow and fade, like a fast lens */
    float base=max(size/clamp(q,.35,8.)*(1.+f),.9),big=min(base+coc,26.);
    col=vec4(mix(A.rgb,B.rgb,k)*mix(1.,clamp(1.05+p.z/H*1.3,.45,1.25),shade),min(1.,al*base*base/(big*big)));
    soft=mix(.18,.5,clamp(coc/6.,0.,1.));
    gl_PointSize=big*view.z;
    gl_Position=q<.08||col.a<.012?vec4(9.,9.,9.,1.):vec4(sc/(view.xy*.5),clamp(-p.z/(H*8.),-.99,.99),1.);
  }`;
  const FS = `precision mediump float; varying vec4 col; varying float soft; uniform float glow;
  void main(){float d=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,1.-soft*1.6,d)*col.a;if(a<.02)discard;
    gl_FragColor=vec4(col.rgb*a,a*(1.-glow));}`;
  /* Ground behind the points: page colour, a soft light behind the current shape, and the dark hero above its lower edge */
  const BV = `attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;
  const BF = `precision highp float;uniform vec2 r;uniform vec3 base,tint;uniform vec4 lamp;uniform float edge,power;
  float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  void main(){vec2 u=gl_FragCoord.xy;vec2 d=(u-lamp.xy)/lamp.z;d.x*=.8;
    float g=exp(-dot(d,d)*2.2);vec3 dark=vec3(.031,.027,.036);
    float up=smoothstep(edge-r.y*.2*clamp((r.y-edge)/(r.y*.35),.001,1.),edge+1.,u.y);
    vec3 b=mix(base,dark,up);vec3 lit=mix(mix(b,tint,g*.17*power),b+tint*g*.17*power,1.-smoothstep(.15,.85,b.r));
    gl_FragColor=vec4(lit+(h(u)-.5)/160.,1.);}`;
  const LV = `attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;
  const LF = `precision mediump float;uniform vec4 c;void main(){gl_FragColor=vec4(c.rgb*c.a,c.a);}`;

  function program(vs, fs) {
    const p = gl.createProgram();
    [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(([type, src]) => {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    });
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
    const u = {}, a = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name.replace("[0]", ""); u[n] = gl.getUniformLocation(p, n); }
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES); i++) { const n = gl.getActiveAttrib(p, i).name; a[n] = gl.getAttribLocation(p, n); }
    return { p, u, a };
  }
  const pts = program(VS, FS), back = program(BV, BF), flat = program(LV, LF);
  if (!pts || !back || !flat) return null;

  const phone = Math.min(innerWidth, innerHeight) < 600;
  const N = phone ? 70000 : 160000;
  const buffer = (data, use = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, use); return b; };
  const quad = buffer(new Float32Array([-1, -1, 3, -1, -1, 3]));
  const seeds = buffer(Float32Array.from({ length: N }, () => Math.random()));
  const loose = buffer(new Float32Array(400), gl.DYNAMIC_DRAW);
  const upload = s => ({ pos: buffer(s.pos), col: buffer(s.col), gap: s.gap });
  const free = b => { gl.deleteBuffer(b.pos); gl.deleteBuffer(b.col); };

  const state = {
    N, count: N, W: 1, H: 1, D: 1, dpr: 1, fps: 0, night: 0, burst: still ? 0 : 1, burstGoal: 0, travel: 0, blur: 1,
    pointer: { x: 0, y: 0, px: 0, py: 0, on: 0, goal: 0 }, weights: [0, 0, 0, 0], cut: 0,
    ripples: Array.from({ length: 6 }, () => [0, 0, 99]), pos: 0, goal: 0, scenes: [], edge: -1e5, overlay: null
  };

  function size() {
    state.W = innerWidth; state.H = canvas.clientHeight || innerHeight; state.D = state.H * 1.5;
    state.dpr = Math.min(devicePixelRatio || 1, state.lite ? 1 : phone ? 2 : 1.75);
    canvas.width = state.W * state.dpr; canvas.height = state.H * state.dpr;
  }
  const rot = (x, y) => { const a = Math.cos(y), b = Math.sin(y), c = Math.cos(x), d = Math.sin(x); return [a, d * b, -c * b, 0, c, d, b, -d * a, c * a]; };
  const turn = (m, v) => [0, 1, 2].map(i => m[i] * v[0] + m[3 + i] * v[1] + m[6 + i] * v[2]);
  const ribbonBuf = new Float32Array(18);

  function attr(loc, buf, n, type, norm) { if (loc === undefined) return; gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, type, norm, 0, 0); }
  function off(list) { Object.values(list).forEach(l => gl.disableVertexAttribArray(l)); }

  function draw(now, A, B, k) {
    const { W, H, D, dpr } = state, S = state;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    gl.useProgram(back.p); attr(back.a.p, quad, 2, gl.FLOAT, false);
    const L = i => mix(A.T[i], B.T[i], ease(k));
    gl.uniform2f(back.u.r, canvas.width, canvas.height);
    gl.uniform3f(back.u.base, ...[[.957, .031], [.949, .027], .0].slice(0, 2).map(v => mix(v[0], v[1], S.night)), mix(.965, .036, S.night));
    gl.uniform3f(back.u.tint, ...A.tint.map((v, i) => mix(v, B.tint[i], k)));
    gl.uniform4f(back.u.lamp, (L(0) + W / 2) * dpr, (L(1) + H / 2) * dpr, Math.max(W, H) * .55 * dpr, 0);
    gl.uniform1f(back.u.edge, S.edge * dpr); gl.uniform1f(back.u.power, mix(A.lamp, B.lamp, k));
    gl.drawArrays(gl.TRIANGLES, 0, 3); off(back.a);

    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const solid = k < .5 ? A.solid : B.solid;
    if (solid) { gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.clear(gl.DEPTH_BUFFER_BIT); }
    gl.useProgram(pts.p);
    const u = pts.u, a = pts.a;
    attr(a.a0, A.buf.pos, 3, gl.FLOAT, false); attr(a.c0, A.buf.col, 4, gl.UNSIGNED_BYTE, true);
    attr(a.a1, B.buf.pos, 3, gl.FLOAT, false); attr(a.c1, B.buf.col, 4, gl.UNSIGNED_BYTE, true);
    attr(a.s, seeds, 1, gl.FLOAT, false);
    [A, B].forEach((s, i) => {
      gl.uniform4f(u["T" + i], ...s.T); gl.uniform4f(u["K" + i], ...s.kind); gl.uniform4f(u["V" + i], s.alpha, s.size, s.shade, s.drift);
      gl.uniformMatrix3fv(u["R" + i], false, s.R);
    });
    gl.uniform4f(u.view, W, H, dpr, D);
    gl.uniform4f(u.mouse, S.pointer.x, S.pointer.y, Math.min(150, W * .2), S.pointer.on);
    gl.uniform4f(u.W, ...S.weights); gl.uniform1f(u.cut, S.cut);
    gl.uniform3fv(u.ripple, new Float32Array(S.ripples.flat()));
    gl.uniform1f(u.time, still ? 4 : now / 1000 % 4000); gl.uniform1f(u.t, k); gl.uniform1f(u.burst, S.burst);
    gl.uniform1f(u.travel, S.travel); gl.uniform1f(u.night, S.night); gl.uniform1f(u.blur, S.blur * mix(A.blur, B.blur, k) + Math.sin(k * Math.PI) * 1.4);
    gl.uniform1f(u.glow, mix(A.solid ? .08 : A.glow, B.solid ? .08 : B.glow, k) * mix(S.night, 1, clamp(1 - S.edge / H * 1.3)));
    gl.drawArrays(gl.POINTS, 0, S.count); off(pts.a);
    gl.disable(gl.DEPTH_TEST);
    const plot = A.onplane && k < .5 ? A : B.onplane && k > .5 ? B : null;
    if (plot) drawPlane(plot, clamp(1 - (plot === A ? k : 1 - k) * 4));
  }

  /* The decision surface: where the plane w·x + b = cut crosses the unit cube, plus the cube's edges */
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map(i => [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1]), cubeEdges = [];
  for (let i = 0; i < 8; i++) for (const b of [1, 2, 4]) if (!(i & b)) cubeEdges.push([i, i | b]);
  function project(s, v) { const p = turn(s.R, v.map(q => q * s.T[3])), q = 1 - (p[2] + s.T[2]) / state.D; return [(p[0] + s.T[0]) / q, (p[1] + s.T[1]) / q]; }
  function drawPlane(s, alpha) {
    const w = state.weights, f = v => w[0] * v[0] + w[1] * v[1] + w[2] * v[2] + w[3] - state.cut;
    const clip = list => new Float32Array(list.flatMap(v => { const p = project(s, v); return [p[0] / state.W * 2, p[1] / state.H * 2]; }));
    gl.useProgram(flat.p); gl.bindBuffer(gl.ARRAY_BUFFER, loose); gl.enableVertexAttribArray(flat.a.p); gl.vertexAttribPointer(flat.a.p, 2, gl.FLOAT, false, 0, 0);
    const ink = state.night > .5 ? [1, 1, 1] : [.08, .05, .1];
    const shape = (list, mode, c, al) => { gl.bufferData(gl.ARRAY_BUFFER, clip(list), gl.DYNAMIC_DRAW); gl.uniform4f(flat.u.c, ...c, al * alpha); gl.drawArrays(mode, 0, list.length); };
    shape(cubeEdges.flatMap(([i, j]) => [corners[i], corners[j]]), gl.LINES, ink, .22);
    const hits = [];
    cubeEdges.forEach(([i, j]) => { const a = f(corners[i]), b = f(corners[j]); if (a * b < 0) { const k = a / (a - b); hits.push(corners[i].map((v, n) => mix(v, corners[j][n], k))); } });
    if (hits.length > 2) {
      const m = [0, 1, 2].map(i => hits.reduce((t, h) => t + h[i], 0) / hits.length), wl = Math.hypot(w[0], w[1], w[2]) || 1, n = w.slice(0, 3).map(v => v / wl);
      const u = hits[0].map((v, i) => v - m[i]), v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
      const ang = h => { const d = h.map((q, i) => q - m[i]); return Math.atan2(d[0] * v[0] + d[1] * v[1] + d[2] * v[2], d[0] * u[0] + d[1] * u[1] + d[2] * u[2]); };
      hits.sort((a, b) => ang(a) - ang(b));
      shape(hits, gl.TRIANGLE_FAN, ink, .13); shape(hits, gl.LINE_LOOP, ink, .95);
    }
    gl.disableVertexAttribArray(flat.a.p);
  }

  function ripple(x, z) { state.ripples.pop(); state.ripples.unshift([x, z, 0]); }
  return { gl, canvas, state, size, draw, upload, free, rot, project, ripple, N, phone };
})();
