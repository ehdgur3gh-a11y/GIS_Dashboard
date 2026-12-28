/* =========================================================
   공간정보분석및실습 — 3D 지형 (WebGL, 외부 라이브러리 없음)
   GIS3D(canvas, D) : D = { w, h, cell, z(0.1 m) }
   좌표는 셀 단위: x 오른쪽(동), y 아래(남)
   ========================================================= */
window.GIS3D = function (cv, D) {
  'use strict';
  var opt = { antialias: true, alpha: true, preserveDrawingBuffer: true };
  var gl = cv.getContext('webgl', opt) || cv.getContext('experimental-webgl', opt);
  if (!gl) return null;
  var w = D.w, h = D.h, n = w * h, BASE = -8, TAN = .32, NEAR = 5, FAR = 1500, lo = 1e9, hi = -1e9, Z = D.z, i, x, y;
  for (i = 0; i < n; i++) { if (D.z[i] < lo) lo = D.z[i]; if (D.z[i] > hi) hi = D.z[i]; }
  function up(i) { return (Z[i] - lo) / 10 / D.cell; }                 // 최저점에서의 높이(셀 단위, 과장 전)
  var me = { yaw: .4, pitch: .66, zoom: 1, ex: 1.5, shade: 0, cover: 1, pale: 0, grow: 0, dots: 1 }; // cover: 지표면을 세운 정도, pale: 색을 뺀 정도, grow: 기둥 높이(모두 0~1)

  function prog(vs, fs) {
    var p = gl.createProgram();
    [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(function (s) {
      var o = gl.createShader(s[0]); gl.shaderSource(o, s[1]); gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(o));
      gl.attachShader(p, o);
    });
    gl.linkProgram(p); return p;
  }
  var CAM = 'uniform vec3 C,R,U,F;uniform vec3 P;' +
    'vec4 cam(vec3 q){vec3 d=q-C;float k=dot(d,F);return vec4(dot(d,R)/(P.x*P.y),dot(d,U)/P.x,(k*' + (FAR + NEAR).toFixed(1) + '-' + (2 * FAR * NEAR).toFixed(1) + ')/' + (FAR - NEAR).toFixed(1) + ',k);}';
  var land = prog(
    'attribute vec4 a;attribute vec2 g;uniform float ex;varying vec2 uv;varying float s,l;' + CAM +
    'void main(){float z=a.w>1.5?' + BASE.toFixed(1) + ':a.z*ex;uv=vec2(a.x/' + w.toFixed(1) + ',a.y/' + h.toFixed(1) + ');s=a.w>.5?1.:0.;' +
    'l=a.w>.5?g.x*(a.w>1.5?.72:1.):dot(normalize(vec3(-g.x*ex,g.y*ex,1.)),vec3(-.5,.5,.7071))/.7071;' +
    'gl_Position=cam(vec3(a.x-' + (w / 2).toFixed(1) + ',' + (h / 2).toFixed(1) + '-a.y,z));}',
    'precision mediump float;varying vec2 uv;varying float s,l;uniform sampler2D T;uniform float sh,pale;' +
    'void main(){vec3 c=s>.5?vec3(.60,.47,.36)*l:mix(texture2D(T,uv).rgb*mix(1.,clamp(l,.25,1.25),sh),vec3(.93,.94,.96),pale);gl_FragColor=vec4(c,1.);}');
  var rain = prog(
    'attribute vec4 a;attribute float k;uniform float ex,px,dt;varying float c;' + CAM +
    'void main(){gl_Position=cam(vec3(a.x-' + (w / 2).toFixed(1) + ',' + (h / 2).toFixed(1) + '-a.y,a.z*ex+1.2));gl_Position.z-=.004*gl_Position.w;gl_PointSize=a.w*px*dt;c=k;}',
    'precision mediump float;varying float c;void main(){float r=length(gl_PointCoord-.5);if(r>.5)discard;' +
    'vec3 q=c>1.5?vec3(1.,.35,.21):c>.5?vec3(.05,.34,.95):vec3(.48,.52,.60);gl_FragColor=vec4(r>.41?mix(q,vec3(1.),.65):q,1.);}');

  // 표본 기둥: a = x, y, 높이, 좌우(±1)
  var pole = prog(
    'attribute vec4 a;uniform float ex,wd;varying float s;' + CAM +
    'void main(){gl_Position=cam(vec3(a.x-' + (w / 2).toFixed(1) + ',' + (h / 2).toFixed(1) + '-a.y,a.z*ex)+R*a.w*wd);gl_Position.z-=.001*gl_Position.w;s=a.w;}',
    'precision mediump float;varying float s;void main(){gl_FragColor=vec4(mix(vec3(.95,.38,.24),vec3(.70,.20,.12),s*.5+.5),1.);}');

  // 지표면 + 옆면
  var V = [], I = [], tops = [];
  for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
    i = y * w + x;
    var x0 = Math.max(x - 1, 0), x1 = Math.min(x + 1, w - 1), y0 = Math.max(y - 1, 0), y1 = Math.min(y + 1, h - 1);
    V.push(x + .5, y + .5, up(i), 0, (up(y * w + x1) - up(y * w + x0)) / (x1 - x0), (up(y1 * w + x) - up(y0 * w + x)) / (y1 - y0));
    if (x < w - 1 && y < h - 1) I.push(i, i + w, i + 1, i + 1, i + w, i + w + 1);
  }
  function wall(cells, light) {
    var b = V.length / 6;
    cells.forEach(function (i, k) {
      var cx = i % w + .5, cy = Math.floor(i / w) + .5; tops.push([V.length + 2, i], [V.length + 8, i]); V.push(cx, cy, up(i), 1, light, 0, cx, cy, up(i), 2, light, 0);
      if (k) I.push(b + 2 * k - 2, b + 2 * k - 1, b + 2 * k, b + 2 * k, b + 2 * k - 1, b + 2 * k + 1);
    });
  }
  function seq(m, f) { var r = []; for (var k = 0; k < m; k++) r.push(f(k)); return r; }
  wall(seq(w, function (k) { return k; }), .92); wall(seq(w, function (k) { return (h - 1) * w + k; }), 1);
  wall(seq(h, function (k) { return k * w; }), 1.08); wall(seq(h, function (k) { return k * w + w - 1; }), .84);
  var vb = gl.createBuffer(), ib = gl.createBuffer(), rb = gl.createBuffer(), tex = gl.createTexture();
  gl.bindBuffer(gl.ARRAY_BUFFER, vb); V = new Float32Array(V); gl.bufferData(gl.ARRAY_BUFFER, V, gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(I), gl.STATIC_DRAW);
  var count = I.length; I = null;

  /* 높이만 바꾸기 (D.z와 같은 0.1 m 단위, 같은 크기) */
  me.heights = function (z) {
    Z = z;
    for (var y = 0, i = 0; y < h; y++) for (var x = 0; x < w; x++, i++) {
      var x0 = Math.max(x - 1, 0), x1 = Math.min(x + 1, w - 1), y0 = Math.max(y - 1, 0), y1 = Math.min(y + 1, h - 1);
      V[i * 6 + 2] = up(i); V[i * 6 + 4] = (up(y * w + x1) - up(y * w + x0)) / (x1 - x0); V[i * 6 + 5] = (up(y1 * w + x) - up(y0 * w + x)) / (y1 - y0);
    }
    tops.forEach(function (t) { V[t[0]] = up(t[1]); });
    gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, V);
  };
  /* 표본 기둥: [[x, y, 고도(m)], …], 머리 크기(px), 기둥 폭(셀) */
  var posts = null, qb = gl.createBuffer();
  me.posts = function (list, size, wide) {
    var P = [], H = []; list.forEach(function (q) { var z = (q[2] - lo / 10) / D.cell; [[0, -1], [0, 1], [z, 1], [0, -1], [z, 1], [z, -1]].forEach(function (k) { P.push(q[0], q[1], k[0], k[1]); }); H.push(q[0], q[1], z, size, 2); });
    posts = { m: P.length / 4, heads: new Float32Array(H), n: list.length, wide: wide }; gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(P), gl.STATIC_DRAW);
  };

  me.texture = function (img) {
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]].forEach(function (p) { gl.texParameteri(gl.TEXTURE_2D, p[0], p[1]); });
  };

  var K = null, SW = 1, SH = 1;
  function camera(W, H) {
    SW = W; SH = H;
    var a = me.yaw, p = me.pitch, sy = Math.sin(a), cy = Math.cos(a), sp = Math.sin(p), cp = Math.cos(p), asp = W / H;
    var mid = (hi - lo) / 10 / D.cell * me.ex * .3, dist = Math.max(w * .56 / (TAN * asp), h * .56 / TAN) * 1.3 / me.zoom;
    var F = [-sy * cp, cy * cp, -sp], R = [cy, sy, 0], U = [-sy * sp, cy * sp, cp];
    K = { F: F, R: R, U: U, C: [-F[0] * dist, -F[1] * dist, mid - F[2] * dist], asp: asp };
  }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function use(p) {
    gl.useProgram(p); var u = function (k) { return gl.getUniformLocation(p, k); };
    ['C', 'R', 'U', 'F'].forEach(function (k) { gl.uniform3fv(u(k), K[k]); }); gl.uniform3f(u('P'), TAN, K.asp, 0); gl.uniform1f(u('ex'), me.ex); return u;
  }
  function attr(p, name, size, stride, off) { var l = gl.getAttribLocation(p, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, stride * 4, off * 4); return l; }

  /* drops: Float32Array [x, y, 높이, 크기(px), 색(1 파랑 / 0 회색)] × m */
  me.draw = function (W, H, d, drops, m) {
    var pw = Math.round(W * d), ph = Math.round(H * d); if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    camera(W, H); gl.viewport(0, 0, pw, ph); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
    var u = use(land); gl.uniform1f(u('ex'), me.ex * me.cover); gl.uniform1f(u('sh'), me.shade); gl.uniform1f(u('pale'), me.pale); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    var a = attr(land, 'a', 4, 6, 0), b = attr(land, 'g', 2, 6, 4); gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
    gl.disableVertexAttribArray(a); gl.disableVertexAttribArray(b);
    if (posts && me.grow > 0) {
      u = use(pole); gl.uniform1f(u('ex'), me.ex * me.grow); gl.uniform1f(u('wd'), posts.wide); gl.bindBuffer(gl.ARRAY_BUFFER, qb); a = attr(pole, 'a', 4, 4, 0); gl.drawArrays(gl.TRIANGLES, 0, posts.m); gl.disableVertexAttribArray(a);
      if (me.dots > .02) { drops = posts.heads; m = posts.n; }
    }
    if (m) {
      u = use(rain); if (posts) gl.uniform1f(u('dt'), me.dots); else gl.uniform1f(u('dt'), 1); if (posts) gl.uniform1f(u('ex'), me.ex * me.grow); gl.uniform1f(u('px'), d); gl.bindBuffer(gl.ARRAY_BUFFER, rb); gl.bufferData(gl.ARRAY_BUFFER, drops.subarray(0, m * 5), gl.DYNAMIC_DRAW);
      a = attr(rain, 'a', 4, 5, 0); b = attr(rain, 'k', 1, 5, 4); gl.drawArrays(gl.POINTS, 0, m); gl.disableVertexAttribArray(a); gl.disableVertexAttribArray(b);
    }
  };
  me.height = function (x, y) {
    x = Math.max(0, Math.min(w - 1.001, x - .5)); y = Math.max(0, Math.min(h - 1.001, y - .5));
    var a = Math.floor(x), b = Math.floor(y), i = b * w + a, f = x - a, g = y - b;
    return (up(i) * (1 - f) + up(i + 1) * f) * (1 - g) + (up(i + w) * (1 - f) + up(i + w + 1) * f) * g;
  };
  me.up = up;
  /* 셀 좌표 → 화면 좌표 (lift: 지표에서 띄울 높이) */
  me.project = function (x, y, lift) {
    var q = [x - w / 2 - K.C[0], h / 2 - y - K.C[1], me.height(x, y) * me.ex + (lift || 0) - K.C[2]], k = dot(q, K.F);
    return [(dot(q, K.R) / (k * TAN * K.asp) + 1) * SW / 2, (1 - dot(q, K.U) / (k * TAN)) * SH / 2];
  };
  /* 화면 좌표 → 눌린 셀 좌표 (땅이 아니면 null) */
  me.pick = function (px, py) {
    var a = (px / SW * 2 - 1) * TAN * K.asp, b = (1 - py / SH * 2) * TAN, v = [0, 1, 2].map(function (j) { return K.F[j] + K.R[j] * a + K.U[j] * b; });
    for (var t = 20; t < 900; t += .4) {
      var X = K.C[0] + v[0] * t + w / 2, Y = h / 2 - (K.C[1] + v[1] * t), Z = K.C[2] + v[2] * t;
      if (Z < BASE) return null;
      if (X >= 0 && Y >= 0 && X < w && Y < h && Z <= me.height(X, Y) * me.ex) return [X, Y];
    }
    return null;
  };
  return me;
};

/* =========================================================
   펼쳐지는 지구본: 두 모양(a → b) 사이를 t(0~1)로 이어 그림
   모양 함수 f(경도, 위도, 조각 중심 경도) → [x, y, z] (라디안, y는 북쪽)
   경도 30°짜리 12조각이라 귤껍질처럼 벌어질 수 있음
   ========================================================= */
window.GISGlobe = function (cv) {
  'use strict';
  var opt = { antialias: true, alpha: true, preserveDrawingBuffer: true };
  var gl = cv.getContext('webgl', opt) || cv.getContext('experimental-webgl', opt);
  if (!gl) return null;
  var R = Math.PI / 180, p = gl.createProgram(), grid = [], I = [], uv = [], g, i, j, NX = 10, NY = 60;
  [[gl.VERTEX_SHADER, 'attribute vec3 a,b;attribute vec2 u;uniform float t,g,S;uniform vec2 V;uniform vec4 r;varying vec2 q;varying float l;' +
    'vec3 rot(vec3 p){p=vec3(p.x*r.x+p.z*r.y,p.y,p.z*r.x-p.x*r.y);return vec3(p.x,p.y*r.z-p.z*r.w,p.z*r.z+p.y*r.w);}' +
    'void main(){vec3 p=rot(mix(a,b,t));float x=(u.x-.5)*6.2831853,y=(.5-u.y)*3.14159265;vec3 n=rot(vec3(cos(y)*sin(x),sin(y),cos(y)*cos(x)));' +
    'l=mix(1.,.62+.46*max(dot(n,vec3(-.38,.45,.81)),0.),g);q=u;gl_Position=vec4(p.x*S*2./V.x,p.y*S*2./V.y,-p.z*.12,1.-p.z*.16);}'],
  [gl.FRAGMENT_SHADER, 'precision mediump float;varying vec2 q;varying float l;uniform sampler2D T;void main(){gl_FragColor=vec4(gl_FrontFacing?texture2D(T,q).rgb*l:vec3(.97,.80,.56)*l,1.);}']].forEach(function (s) {
    var o = gl.createShader(s[0]); gl.shaderSource(o, s[1]); gl.compileShader(o);
    if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o);
  });
  gl.linkProgram(p); gl.useProgram(p);
  for (g = 0; g < 12; g++) for (j = 0; j <= NY; j++) for (i = 0; i <= NX; i++) {
    var lo = -180 + g * 30 + i * 30 / NX, la = 90 - j * 180 / NY, k = grid.length; grid.push([lo * R, la * R, (-165 + g * 30) * R]); uv.push((lo + 180) / 360, (90 - la) / 180);
    if (i < NX && j < NY) I.push(k, k + NX + 1, k + 1, k + 1, k + NX + 1, k + NX + 2);
  }
  function buf(name, size, data) { var b = gl.createBuffer(), l = gl.getAttribLocation(p, name); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 0, 0); return b; }
  function pts(f) { var o = []; grid.forEach(function (q) { var r = f(q[0], q[1], q[2]); o.push(r[0], r[1], r[2] || 0); }); return o; }
  buf('u', 2, uv); var ib = gl.createBuffer(), tex = gl.createTexture(), u = {};
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(I), gl.STATIC_DRAW);
  ['t', 'g', 'S', 'V', 'r'].forEach(function (k) { u[k] = gl.getUniformLocation(p, k); });
  gl.enable(gl.DEPTH_TEST);
  var old = [];
  return {
    shapes: function (a, b) { old.forEach(function (x) { gl.deleteBuffer(x); }); old = [buf('a', 3, pts(a)), buf('b', 3, pts(b))]; },
    texture: function (img) { // 2의 거듭제곱 크기 그림
      gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      var e = gl.getExtension('EXT_texture_filter_anisotropic'); if (e) gl.texParameterf(gl.TEXTURE_2D, e.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    },
    draw: function (W, H, d, s) { // s = { t, globe, S, yaw, pitch }
      var w = Math.round(W * d), h = Math.round(H * d); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform1f(u.t, s.t); gl.uniform1f(u.g, s.globe); gl.uniform1f(u.S, s.S); gl.uniform2f(u.V, W, H); gl.uniform4f(u.r, Math.cos(s.yaw), Math.sin(s.yaw), Math.cos(s.pitch), Math.sin(s.pitch));
      gl.drawElements(gl.TRIANGLES, I.length, gl.UNSIGNED_SHORT, 0);
    }
  };
};

/* =========================================================
   지역 기둥 지도: 다각형을 값만큼 세움
   GISPrism(canvas, W, H, [고리 목록, …]) : 고리 = [x, y, x, y, …] (y는 아래쪽)
   ========================================================= */
/* 지역 번호 그림: 칸마다 어느 지역(번호 + 1)인지 적음. 겹친 고리는 짝홀 규칙이라 2D 지도와 똑같이 칠해짐 */
window.GISIdMap = function (feats, W, H, tw) {
  var th = Math.round(tw * H / W), k = tw / W, ids = new Uint8Array(tw * th), cen = [], box = [];
  feats.forEach(function (rings, f) {
    var rows = {}, sx = 0, sy = 0, n = 0, b = [1e9, 1e9, -1e9, -1e9];
    rings.forEach(function (r) {
      for (var i = 0; i < r.length; i += 2) {
        var j = (i + 2) % r.length, x = r[i] * k, y = r[i + 1] * k, X = r[j] * k, Y = r[j + 1] * k; b = [Math.min(b[0], r[i]), Math.min(b[1], r[i + 1]), Math.max(b[2], r[i]), Math.max(b[3], r[i + 1])];
        for (var q = Math.max(0, Math.ceil(Math.min(y, Y) - .5)), e = Math.min(th - 1, Math.ceil(Math.max(y, Y) - .5) - 1); q <= e; q++) (rows[q] = rows[q] || []).push(x + (q + .5 - y) / (Y - y) * (X - x));
      }
    });
    for (var q in rows) { var l = rows[q].sort(function (u, v) { return u - v; }); for (var i = 0; i + 1 < l.length; i += 2) for (var x = Math.max(0, Math.ceil(l[i] - .5)), e = Math.min(tw - 1, Math.ceil(l[i + 1] - .5) - 1); x <= e; x++) { ids[q * tw + x] = f + 1; sx += x; sy += +q; n++; } }
    cen.push(n ? [(sx / n + .5) / k, (sy / n + .5) / k] : [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]); box.push(b);
  });
  return { ids: ids, w: tw, h: th, centers: cen, box: box };
};
window.GISPrism = function (cv, W, H, feats) {
  'use strict';
  var opt = { antialias: true, alpha: true, preserveDrawingBuffer: true }, gl = cv.getContext('webgl', opt) || cv.getContext('experimental-webgl', opt);
  if (!gl) return null;
  var me = { yaw: 0, pitch: 1.5, zoom: 1, rise: 0, mix: 1, at: [W / 2, H / 2] }, TAN = .3, HI = .27 * W;
  function prog(vs, fs) {
    var p = gl.createProgram();
    [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(function (s) { var o = gl.createShader(s[0]); gl.shaderSource(o, s[1]); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); });
    gl.linkProgram(p); return p;
  }
  // a: x, y, 위(1)/아래(0), 밝기 · i: 지역 번호 · h: 이전 값, 새 값 · c: 색
  var pr = prog('attribute vec4 a;attribute float i;attribute vec2 h;attribute vec3 c;uniform vec3 C,R,U,F;uniform vec4 P;uniform float mx,pk;varying vec3 q;varying vec3 t;' +
    'void main(){float z=mix(h.x,h.y,mx)*a.z*P.z;vec3 d=vec3(a.x,-a.y,z)-C;float k=dot(d,F);gl_Position=vec4(dot(d,R)/(P.x*P.y),dot(d,U)/P.x,(k*1.0202-.202)-P.w*k,k);q=pk>.5?vec3((i+1.)/255.,0.,0.):c*a.w;t=vec3(a.x,a.y*' + (W / H).toFixed(6) + ',a.w>.9?i+1.:0.);}',
    '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;precision highp sampler2D;\n#else\nprecision mediump float;precision mediump sampler2D;\n#endif\nvarying vec3 q;varying vec3 t;uniform sampler2D T;' + // 윗면은 지역 번호가 같은 칸만 칠함
    'void main(){if(t.z>.5&&abs(texture2D(T,t.xy).r*255.-t.z)>.5)discard;gl_FragColor=vec4(q,1.);}');
  var V = [], N = feats.length, L = [], own = [], map = GISIdMap(feats, W, H, Math.min(2048, gl.getParameter(gl.MAX_TEXTURE_SIZE) >> 1)), S = 1 / W; // 좌표를 지도 너비 = 1로 줄여서 계산
  feats.forEach(function (rings, f) {
    var b = map.box[f]; [[0, 1], [2, 1], [0, 3], [0, 3], [2, 1], [2, 3]].forEach(function (p) { V.push(b[p[0]] * S, b[p[1]] * S, 1, 1, f); own.push(f); });
    rings.forEach(function (r) {
      for (var i = 0; i < r.length; i += 2) {
        var j = (i + 2) % r.length, x = r[i] * S, y = r[i + 1] * S, X = r[j] * S, Y = r[j + 1] * S; if (x === X && y === Y) continue; var g = .7 + .07 * Math.abs((X - x) / Math.hypot(X - x, Y - y));
        [[x, y, 0], [X, Y, 0], [x, y, 1], [x, y, 1], [X, Y, 0], [X, Y, 1]].forEach(function (p) { V.push(p[0], p[1], p[2], p[2] ? g : g - .2, f); own.push(f); }); L.push(x, y, X, Y, f);
      }
    });
  });
  var nt = own.length; for (var e = 0; e < L.length; e += 5) { V.push(L[e], L[e + 1], 1, .58, L[e + 4], L[e + 2], L[e + 3], 1, .58, L[e + 4]); own.push(L[e + 4], L[e + 4]); }
  var nl = own.length - nt, sb = gl.createBuffer(), db = gl.createBuffer(), Q = new Float32Array(own.length * 5), old = null; gl.bindBuffer(gl.ARRAY_BUFFER, sb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(V), gl.STATIC_DRAW); V = L = null;
  var tx = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tx); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, map.w, map.h, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, map.ids);
  [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST]].forEach(function (p) { gl.texParameteri(gl.TEXTURE_2D, p[0], p[1]); });
  me.centers = map.centers; map = null;
  /* 값(0~1)과 색([r, g, b] 0~255) 바꾸기. mix를 0 → 1로 움직이면 이전 값에서 새 값으로 변함 */
  me.set = function (vals, cols) {
    var moved = !old || vals.some(function (x, f) { return x !== old[f]; }); for (var k = 0, i = 0; k < own.length; k++, i += 5) { var f = own[k], c = cols[f]; if (moved) { Q[i] = old ? Q[i] + (Q[i + 1] - Q[i]) * me.mix : vals[f]; Q[i + 1] = vals[f]; } Q[i + 2] = c[0] / 255; Q[i + 3] = c[1] / 255; Q[i + 4] = c[2] / 255; }
    old = vals.slice(); gl.bindBuffer(gl.ARRAY_BUFFER, db); gl.bufferData(gl.ARRAY_BUFFER, Q, gl.DYNAMIC_DRAW); return moved; // 값이 바뀌었는지(색만 바뀌면 움직이지 않음)
  };
  var K = null; function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function pass(pick) {
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.useProgram(pr);
    var u = function (k) { return gl.getUniformLocation(pr, k); }; ['C', 'R', 'U', 'F'].forEach(function (k) { gl.uniform3fv(u(k), K[k]); }); gl.uniform1f(u('mx'), me.mix); gl.uniform1f(u('pk'), pick ? 1 : 0);
    [['a', 4, 5, 0, sb], ['i', 1, 5, 4, sb], ['h', 2, 5, 0, db], ['c', 3, 5, 2, db]].forEach(function (t) { var l = gl.getAttribLocation(pr, t[0]); gl.bindBuffer(gl.ARRAY_BUFFER, t[4]); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, t[1], gl.FLOAT, false, t[2] * 4, t[3] * 4); });
    gl.uniform4f(u('P'), TAN, K.asp, K.z, 0); gl.drawArrays(gl.TRIANGLES, 0, nt); if (!pick) { gl.uniform4f(u('P'), TAN, K.asp, K.z, .0015); gl.drawArrays(gl.LINES, nt, nl); }
  }
  me.draw = function (w, h, d) {
    var pw = Math.round(w * d), ph = Math.round(h * d); if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; } gl.viewport(0, 0, pw, ph);
    var a = me.yaw, p = me.pitch, sy = Math.sin(a), cy = Math.cos(a), sp = Math.sin(p), cp = Math.cos(p), asp = w / h, z = me.rise * HI * S, dist = Math.max(.5 / (TAN * asp), H * S * .5 / TAN) * 1.0 / me.zoom;
    var F = [-sy * cp, cy * cp, -sp], X = me.at[0] * S, Y = -me.at[1] * S, Z = z * .3; K = { F: F, R: [cy, sy, 0], U: [-sy * sp, cy * sp, cp], C: [X - F[0] * dist, Y - F[1] * dist, Z - F[2] * dist], asp: asp, z: z, w: w, h: h, d: d };
    pass(false);
  };
  me.pick = function (x, y) { // 화면 좌표 → 지역 번호 (-1: 바깥)
    if (!K) return -1; pass(true); var b = new Uint8Array(36), n = {}, best = -1; gl.readPixels(Math.round(x * K.d) - 1, Math.round((K.h - y) * K.d) - 1, 3, 3, gl.RGBA, gl.UNSIGNED_BYTE, b); pass(false);
    for (var i = 0; i < 36; i += 4) if (b[i + 3] === 255 && b[i]) { var f = b[i] - 1; n[f] = (n[f] || 0) + 1; if (best < 0 || n[f] > n[best]) best = f; } return best < N ? best : -1;
  };
  return me;
};
