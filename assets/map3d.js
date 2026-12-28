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
  var w = D.w, h = D.h, n = w * h, BASE = -8, TAN = .32, NEAR = 5, FAR = 1500, lo = 1e9, hi = -1e9, i, x, y;
  for (i = 0; i < n; i++) { if (D.z[i] < lo) lo = D.z[i]; if (D.z[i] > hi) hi = D.z[i]; }
  function up(i) { return (D.z[i] - lo) / 10 / D.cell; }                 // 최저점에서의 높이(셀 단위, 과장 전)
  var me = { yaw: .4, pitch: .66, zoom: 1, ex: 1.5, shade: 0 };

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
    'precision mediump float;varying vec2 uv;varying float s,l;uniform sampler2D T;uniform float sh;' +
    'void main(){vec3 c=s>.5?vec3(.60,.47,.36)*l:texture2D(T,uv).rgb*mix(1.,clamp(l,.25,1.25),sh);gl_FragColor=vec4(c,1.);}');
  var rain = prog(
    'attribute vec4 a;attribute float k;uniform float ex,px;varying float c;' + CAM +
    'void main(){gl_Position=cam(vec3(a.x-' + (w / 2).toFixed(1) + ',' + (h / 2).toFixed(1) + '-a.y,a.z*ex+1.2));gl_Position.z-=.004*gl_Position.w;gl_PointSize=a.w*px;c=k;}',
    'precision mediump float;varying float c;void main(){float r=length(gl_PointCoord-.5);if(r>.5)discard;' +
    'vec3 q=c>.5?vec3(.05,.34,.95):vec3(.48,.52,.60);gl_FragColor=vec4(r>.41?mix(q,vec3(1.),.65):q,1.);}');

  // 지표면 + 옆면
  var V = [], I = [];
  for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
    i = y * w + x;
    var x0 = Math.max(x - 1, 0), x1 = Math.min(x + 1, w - 1), y0 = Math.max(y - 1, 0), y1 = Math.min(y + 1, h - 1);
    V.push(x + .5, y + .5, up(i), 0, (up(y * w + x1) - up(y * w + x0)) / (x1 - x0), (up(y1 * w + x) - up(y0 * w + x)) / (y1 - y0));
    if (x < w - 1 && y < h - 1) I.push(i, i + w, i + 1, i + 1, i + w, i + w + 1);
  }
  function wall(cells, light) {
    var b = V.length / 6;
    cells.forEach(function (i, k) {
      var cx = i % w + .5, cy = Math.floor(i / w) + .5; V.push(cx, cy, up(i), 1, light, 0, cx, cy, up(i), 2, light, 0);
      if (k) I.push(b + 2 * k - 2, b + 2 * k - 1, b + 2 * k, b + 2 * k, b + 2 * k - 1, b + 2 * k + 1);
    });
  }
  function seq(m, f) { var r = []; for (var k = 0; k < m; k++) r.push(f(k)); return r; }
  wall(seq(w, function (k) { return k; }), .92); wall(seq(w, function (k) { return (h - 1) * w + k; }), 1);
  wall(seq(h, function (k) { return k * w; }), 1.08); wall(seq(h, function (k) { return k * w + w - 1; }), .84);
  var vb = gl.createBuffer(), ib = gl.createBuffer(), rb = gl.createBuffer(), tex = gl.createTexture();
  gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(V), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(I), gl.STATIC_DRAW);
  var count = I.length; V = I = null;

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
    var u = use(land); gl.uniform1f(u('sh'), me.shade); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    var a = attr(land, 'a', 4, 6, 0), b = attr(land, 'g', 2, 6, 4); gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
    gl.disableVertexAttribArray(a); gl.disableVertexAttribArray(b);
    if (m) {
      u = use(rain); gl.uniform1f(u('px'), d); gl.bindBuffer(gl.ARRAY_BUFFER, rb); gl.bufferData(gl.ARRAY_BUFFER, drops.subarray(0, m * 5), gl.DYNAMIC_DRAW);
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
