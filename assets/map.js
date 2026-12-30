/* =========================================================
   공간정보분석및실습 — 지도 체험 위젯
   지도 데이터: assets/data/geo-*.js (필요한 위젯이 화면에 나올 때만 불러옴)
   ========================================================= */
(function () {
  'use strict';
  var W = window.GISW;
  var VER = (document.currentScript && document.currentScript.src.split('v=')[1]) || '1';
  function el(t, c, h) { var e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; }
  function qsa(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function num(v, d) { return Number(v).toLocaleString('ko-KR', { maximumFractionDigits: d == null ? 0 : d, minimumFractionDigits: d == null ? 0 : d }); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* ---------- 데이터 불러오기 ---------- */
  var waiting = {};
  function load(name, cb) {
    if (window.GEO && window.GEO[name]) return cb(window.GEO[name]);
    if (waiting[name]) return waiting[name].push(cb);
    waiting[name] = [cb];
    var s = document.createElement('script');
    s.src = 'assets/data/geo-' + name + '.js?v=' + VER;
    s.onload = function () { var q = waiting[name]; waiting[name] = null; q.forEach(function (f) { f(window.GEO[name]); }); };
    s.onerror = function () { waiting[name].forEach(function (f) { if (f.fail) f.fail(); }); waiting[name] = null; };
    document.head.appendChild(s);
  }

  /* ---------- 지도 화면 ---------- */
  var VIEWS = [];
  // 모든 지도를 불러온 뒤 cb 실행 (길어도 8초)
  window.GISW_loadAll = function (cb) {
    var t0 = Date.now(); VIEWS.forEach(function (x) { x.go(); });
    (function wait() { if (VIEWS.every(function (x) { return x.v.ready; }) || Date.now() - t0 > 8000) setTimeout(function () { Promise.race([photo(), new Promise(function (ok) { setTimeout(ok, 1500); })]).then(cb); }, 400); else setTimeout(wait, 100); })();
  };
  // 인쇄할 때 브라우저가 캔버스를 비우는 일이 있어, 지금 보이는 지도를 사진(img)으로 겹쳐 두었다가 인쇄가 끝나면 지움
  function photo() {
    return Promise.all(VIEWS.map(function (x) {
      var b = x.v.box, old = b.querySelector('.map-photo'); if (old) old.remove(); if (!x.v.ready) return 0; if (x.v.w) { try { x.v.paint(); } catch (e) { } }   // 화면 밖이라 아직 안 그린 지도도 바로 그림
      var cs = qsa('canvas', b).filter(function (k) { return k.offsetWidth && k.width; }); if (!cs.length) return 0;
      try {
        var t = document.createElement('canvas'); t.width = cs[0].width; t.height = cs[0].height;
        cs.forEach(function (k) { t.getContext('2d').drawImage(k, 0, 0, t.width, t.height); });
        var i = new Image(); i.className = 'map-photo'; i.alt = ''; i.src = t.toDataURL(); b.appendChild(i);
        return i.decode ? i.decode().catch(function () { }) : 0;
      } catch (e) { return 0; }
    }));
  }
  window.addEventListener('beforeprint', function () { if (!document.querySelector('.map-photo')) photo(); });
  window.addEventListener('afterprint', function () { qsa('.map-photo').forEach(function (x) { x.remove(); }); });
  function View(o) {
    var me = this;
    this.o = o; this.z = 1; this.world = [0, 0, 100, 100]; this.cx = 50; this.cy = 50; this.w = 0; this.h = 0;
    this.box = el('div', 'map'); this.box.style.aspectRatio = o.ratio || '4 / 3';
    this.cv = el('canvas', 'map-cv'); this.ctx = this.cv.getContext('2d');
    if (o.label) { this.cv.setAttribute('role', 'img'); this.cv.setAttribute('aria-label', o.label); }
    this.box.appendChild(this.cv);
    this.msg = el('div', 'map-msg', '지도를 불러오는 중…'); this.box.appendChild(this.msg);
    if (o.zoom !== false) {
      var zb = el('div', 'map-zoom', '<button type="button" aria-label="확대">＋</button><button type="button" aria-label="축소">－</button><button type="button" aria-label="전체 보기">⤢</button>');
      this.box.appendChild(zb);
      var b = qsa('button', zb);
      b[0].onclick = function () { me.zoomBy(1.6); }; b[1].onclick = function () { me.zoomBy(1 / 1.6); }; b[2].onclick = function () { me.home(); };
    }
    this.tip = el('div', 'map-tip'); this.tip.hidden = true; this.box.appendChild(this.tip);
    var down = null, moved = false, last = null;
    this.cv.addEventListener('pointerdown', function (e) { down = [e.clientX, e.clientY, me.cx, me.cy]; moved = false; last = [e.clientX, e.clientY]; });
    this.cv.addEventListener('pointermove', function (e) {
      if (down) {
        var dx = e.clientX - down[0], dy = e.clientY - down[1];
        if (!moved && Math.abs(dx) + Math.abs(dy) > 6) { moved = true; try { me.cv.setPointerCapture(e.pointerId); } catch (x) { } }
        var turned = moved && o.drag && o.drag(e.clientX - last[0], e.clientY - last[1], e); last = [e.clientX, e.clientY];
        if (moved && !turned && !o.fixed && (e.pointerType !== 'touch' || me.z > 1.01)) { me.cx = down[2] - dx / me.s; me.cy = down[3] - dy / me.s; me.bound(); me.draw(); }
      }
      if (o.move) o.move(me.at(e), e);
    });
    this.cv.addEventListener('pointerup', function (e) { var c = down && !moved; down = null; if (c && o.click) o.click(me.at(e), e); });
    this.cv.addEventListener('pointercancel', function () { down = null; });
    this.cv.addEventListener('wheel', function (e) {
      if (o.zoom === false || !(e.ctrlKey || document.body.classList.contains('present'))) return;
      e.preventDefault(); me.zoomBy(e.deltaY < 0 ? 1.25 : 0.8, me.at(e));
    }, { passive: false });
    if (window.ResizeObserver) new ResizeObserver(function () { me.size(); }).observe(this.box);
    else window.addEventListener('resize', function () { me.size(); });
    // 화면 가까이 왔을 때만 데이터를 불러옴 (인쇄할 때는 GISW_loadAll로 모두 불러옴)
    this.need = function (names, ready) {
      var started = false; VIEWS.push({ v: me, go: go });
      function go() {
        if (started) return; started = true;
        var left = names.length;
        function fin() { me.ready = true; me.msg.hidden = true; if (me.ctrl) me.ctrl.inert = false; ready(); me.size(); setTimeout(function () { if (me.done) me.done(); }, 120); }
        if (!left) return fin();
        names.forEach(function (n) {
          var f = function () { if (--left === 0) fin(); };
          f.fail = function () { me.msg.textContent = '지도 데이터를 불러오지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요.'; };
          load(n, f);
        });
      }
      if ('IntersectionObserver' in window) { var io = new IntersectionObserver(function (en) { if (en.some(function (x) { return x.isIntersecting; })) { io.disconnect(); go(); } }, { rootMargin: '400px' }); io.observe(me.box); } else go();
    };
  }
  View.prototype = {
    at: function (e) { var r = this.cv.getBoundingClientRect(); return this.inv((e.clientX - r.left) * this.w / r.width, (e.clientY - r.top) * this.h / r.height); },
    inv: function (px, py) { return [(px - this.w / 2) / this.s + this.cx, (py - this.h / 2) / this.s + this.cy]; },
    px: function (x, y) { return [(x - this.cx) * this.s + this.w / 2, (y - this.cy) * this.s + this.h / 2]; },
    setWorld: function (a, b, c, d) { this.world = [a, b, c, d]; this.cx = (a + c) / 2; this.cy = (b + d) / 2; this.z = 1; this.scale(); this.draw(); },
    scale: function () { var q = this.world; this.s = Math.min(this.w / (q[2] - q[0]), this.h / (q[3] - q[1])) * this.z || 1; },
    bound: function () { var q = this.world; this.cx = clamp(this.cx, q[0], q[2]); this.cy = clamp(this.cy, q[1], q[3]); },
    zoomBy: function (f, at) {
      if (this.o.zoomer && this.o.zoomer(f)) return;
      var z0 = this.z, max = this.o.maxZoom || 30; this.z = clamp(this.z * f, 1, max);
      if (at) { var k = this.z / z0; this.cx = at[0] - (at[0] - this.cx) / k; this.cy = at[1] - (at[1] - this.cy) / k; }
      if (this.z === 1) { var q = this.world; this.cx = (q[0] + q[2]) / 2; this.cy = (q[1] + q[3]) / 2; }
      this.scale(); this.bound(); this.draw(); if (this.o.onzoom) this.o.onzoom();
    },
    home: function () { if (this.o.zoomer && this.o.zoomer(0)) return; this.z = 1; this.zoomBy(1); },
    focus: function (x, y, z) { this.z = z; this.cx = x; this.cy = y; this.scale(); this.draw(); if (this.o.onzoom) this.o.onzoom(); },
    size: function () {
      if (window.matchMedia && matchMedia('print').matches) return;   // 인쇄 중에 크기를 바꾸면 빈 그림이 찍힘
      var r = [this.box.clientWidth, this.box.clientHeight], d = Math.min(window.devicePixelRatio || 1, 2);
      if (!r[0] || !r[1]) return;
      if (this.w !== r[0] || this.h !== r[1] || this.cv.width !== Math.round(r[0] * d)) { this.w = r[0]; this.h = r[1]; this.d = d; this.cv.width = Math.round(r[0] * d); this.cv.height = Math.round(r[1] * d); }
      this.scale(); this.draw(); if (this.o.onzoom) this.o.onzoom();
    },
    draw: function () { var me = this; if (this.q || !this.ready || !this.w) return; this.q = true; requestAnimationFrame(function () { me.q = false; me.paint(); }); },
    paint: function () {
      var c = this.ctx; c.setTransform(this.d, 0, 0, this.d, 0, 0); c.clearRect(0, 0, this.w, this.h);
      this.cv.style.touchAction = this.z > 1.01 && !this.tilt || this.o.capture ? 'none' : 'pan-y';
      this.o.paint(c, this);
    },
    W: function () { var k = this.s * this.d; this.ctx.setTransform(k, 0, 0, k, (this.w / 2 - this.cx * this.s) * this.d, (this.h / 2 - this.cy * this.s) * this.d); },
    S: function () { this.ctx.setTransform(this.d, 0, 0, this.d, 0, 0); },
    fill: function (p, color) { this.W(); this.ctx.fillStyle = color; this.ctx.fill(p, 'evenodd'); this.S(); },
    line: function (p, color, w, dash, world) {
      var c = this.ctx, u = world ? 1 : 1 / this.s; this.W(); c.strokeStyle = color; c.lineWidth = w * u; c.lineJoin = c.lineCap = dash ? 'butt' : 'round';
      if (dash) c.setLineDash(dash.map(function (x) { return x * u; })); c.stroke(p); c.setLineDash([]); this.S();
    },
    dot: function (x, y, r, color, ring) { var q = this.px(x, y), c = this.ctx; c.beginPath(); c.arc(q[0], q[1], r, 0, 7); c.fillStyle = color; c.fill(); if (ring) { c.lineWidth = 1.4; c.strokeStyle = ring; c.stroke(); } },
    text: function (t, x, y, o) {
      o = o || {}; var q = this.px(x, y), c = this.ctx, s = (o.size || 12);
      c.font = (o.italic ? 'italic ' : '') + (o.bold === false ? '500 ' : '700 ') + s + 'px Pretendard, "Malgun Gothic", sans-serif'; c.textAlign = o.align || 'center'; c.textBaseline = 'middle';
      if (o.buffer !== false) { c.lineWidth = o.bw || 3; c.strokeStyle = o.bcolor || 'rgba(255,255,255,.92)'; c.lineJoin = 'round'; c.strokeText(t, q[0] + (o.dx || 0), q[1] + (o.dy || 0)); }
      c.fillStyle = o.color || '#1c2536'; c.fillText(t, q[0] + (o.dx || 0), q[1] + (o.dy || 0));
    },
    hit: function (p, x, y) { this.ctx.setTransform(1, 0, 0, 1, 0, 0); var r = this.ctx.isPointInPath(p, x, y, 'evenodd'); this.S(); return r; },
    bar: function (unit) { // 축척 막대 (unit = 지도 1단위의 m)
      var m = this.w * .28 / this.s * unit, p = Math.pow(10, Math.floor(Math.log10(m))), n = m / p >= 5 ? 5 : m / p >= 2 ? 2 : 1, L = n * p, w = L / unit * this.s, c = this.ctx, x = 10, y = this.h - 12;
      c.fillStyle = 'rgba(255,255,255,.85)'; c.fillRect(x - 6, y - 18, w + 12, 24); c.fillStyle = '#1c2536'; c.fillRect(x, y - 1, w, 3); c.fillRect(x, y - 5, 1.5, 7); c.fillRect(x + w - 1.5, y - 5, 1.5, 7);
      c.font = '700 11px Pretendard, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'bottom'; c.fillText(L >= 1000 ? num(L / 1000) + ' km' : num(L) + ' m', x, y - 4);
    },
    say: function (h) { this.tip.hidden = !h; this.tip.innerHTML = h || ''; }
  };
  function path(rings, open) {
    var p = new Path2D();
    rings.forEach(function (r) { p.moveTo(r[0], r[1]); for (var i = 2; i < r.length; i += 2) p.lineTo(r[i], r[i + 1]); if (!open) p.closePath(); });
    return p;
  }
  function ringArea(r) { var a = 0, n = r.length; for (var i = 0; i < n; i += 2) { var j = (i + 2) % n; a += r[i] * r[j + 1] - r[j] * r[i + 1]; } return Math.abs(a / 2); }
  function inside(poly, x, y) { var c = false, n = poly.length; for (var i = 0, j = n - 2; i < n; j = i, i += 2) if ((poly[i + 1] > y) !== (poly[j + 1] > y) && x < (poly[j] - poly[i]) * (y - poly[i + 1]) / (poly[j + 1] - poly[i + 1]) + poly[i]) c = !c; return c; }

  /* ---------- 조작부 ---------- */
  function slider(label, min, max, step, val, fmt, fn, tap) {
    var r = el('div', 'rng'); if (tap) r.setAttribute('data-tap', tap);
    r.innerHTML = '<label>' + label + '</label><input type="range" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '" aria-label="' + label.replace(/<[^>]+>/g, '') + '"><output>' + fmt(val) + '</output>';
    var i = r.querySelector('input'); i.addEventListener('input', function () { r.querySelector('output').textContent = fmt(+i.value); fn(+i.value); });
    r.set = function (v) { i.value = v; r.querySelector('output').textContent = fmt(+v); };
    return r;
  }
  function chips(list, cur, fn, tap, title) {
    var r = el('div', 'btn-row chips'); if (tap) r.setAttribute('data-tap', tap);
    if (title) r.appendChild(el('span', 'chips-t', title));
    list.forEach(function (x) { var b = el('button', 'chip-btn' + (x[0] === cur ? ' on' : ''), x[1]); b.type = 'button'; b.dataset.k = x[0]; b.setAttribute('aria-pressed', x[0] === cur); b.addEventListener('click', function () { r.set(x[0]); fn(x[0]); }); r.appendChild(b); });
    r.set = function (k) { qsa('.chip-btn', r).forEach(function (b) { var o = b.dataset.k === String(k); b.classList.toggle('on', o); b.setAttribute('aria-pressed', o); }); };
    return r;
  }
  function toggle(label, on, fn, tap) {
    var b = el('button', 'chip-btn tgl' + (on ? ' on' : ''), '<i></i>' + label); b.type = 'button'; b.setAttribute('aria-pressed', on); if (tap) b.setAttribute('data-tap', tap);
    b.addEventListener('click', function () { on = !on; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); fn(on); }); return b;
  }
  function row() { var r = el('div', 'btn-row'); [].forEach.call(arguments, function (x) { r.appendChild(x); }); return r; }
  function frame(title, view, ctrl, out, side) {
    var box = el('div', 'w w-map' + (side === false ? '' : ' side')), c = el('div', 'map-ctrl');
    if (title) box.appendChild(el('div', 'w-title', title));
    var g = el('div', 'map-grid'), m = el('div', 'map-main'); m.appendChild(view.box); if (out) m.appendChild(out); g.appendChild(m); ctrl.forEach(function (x) { c.appendChild(x); }); g.appendChild(c); box.appendChild(g); view.ctrl = c; c.inert = !view.ready; // 자료가 준비될 때까지 단추 잠금
    view.done = function () { box.dispatchEvent(new Event('gis-ready', { bubbles: true })); };
    return box;
  }
  function result(h) { return el('div', 'result', h || ''); }
  function legend(items) { return '<ul class="lg">' + items.map(function (i) { return '<li><i style="background:' + i[0] + '"></i>' + i[1] + '</li>'; }).join('') + '</ul>'; }

  var RAMP = {
    YlGn: ['#ffffcc', '#c2e699', '#78c679', '#31a354', '#006837'], YlOrRd: ['#ffffb2', '#fecc5c', '#fd8d3c', '#f03b20', '#bd0026'],
    Purples: ['#f2f0f7', '#cbc9e2', '#9e9ac8', '#756bb1', '#54278f'], Blues: ['#eff3ff', '#bdd7e7', '#6baed6', '#3182bd', '#08519c'], Oranges: ['#feedde', '#fdbe85', '#fd8d3c', '#e6550d', '#a63603']
  };
  function ramp(name, n) { var r = RAMP[name]; return n === 3 ? [r[0], r[2], r[4]] : n === 4 ? [r[0], r[1], r[3], r[4]] : r; }

  /* ---------- 층층이 보기: 레이어마다 따로 그린 투명 필름을 기울여 쌓음 ----------
     o.items: { 키: { name, color, draw(ctx) } } · o.order(): 위 → 아래 키 · o.on(키) · o.key(): 필름을 다시 그릴 조건
     o.pins(): [{ x, y, hit: { 키: 통과 여부 } }] (선택) 필름을 꿰는 꼬치 */
  function Stack(v, o) {
    var me = this, keys = Object.keys(o.items), N = keys.length, step = Math.min(.59 / (N - 1), .4), T = this.T = { t: 0, yaw: .5, sq: .42, gap: 1, z: {}, raf: 0, key: '', film: {} };
    function films() { // 화면 범위나 조건이 바뀔 때만 다시 그림
      var key = [v.s, v.cx, v.cy, v.w, v.h, v.d, o.key ? o.key() : ''].join(); if (key === T.key) return; T.key = key; var main = v.ctx;
      keys.forEach(function (k) {
        var f = T.film[k] || (T.film[k] = document.createElement('canvas')); f.width = Math.round(v.w * v.d); f.height = Math.round(v.h * v.d); v.ctx = f.getContext('2d'); v.S(); o.items[k].draw(v.ctx);
      }); v.ctx = main;
    }
    this.paint = function (c) {
      films(); v.box.classList.toggle('zup', T.yaw > 0); // 확대 단추는 레이어 이름이 없는 쪽에
      var w = v.w, h = v.h, t = T.t, a = T.yaw * t, sq = 1 + (T.sq - 1) * t, C = Math.cos(a), S = Math.sin(a), gap = T.gap * h * step * t;
      var W0 = w * Math.abs(Math.cos(T.yaw)) + h * Math.abs(Math.sin(T.yaw)), H0 = (w * Math.abs(Math.sin(T.yaw)) + h * Math.abs(Math.cos(T.yaw))) * T.sq;
      var K = clamp(Math.min((w - (w < 330 ? 104 : 122)) / W0, (h * .95 - (N - 1) * T.gap * h * step) / H0), .2, 1), k = 1 + (K - 1) * t, ox = w / 2 + (w < 330 ? 46 : 55) * t, oy = h / 2;
      function px(x, y, z) { x -= w / 2; y -= h / 2; return [ox + (x * C - y * S) * k, oy + (x * S + y * C) * k * sq - (z - (N - 1) / 2) * gap]; }
      var tags = [], list = keys.slice().sort(function (p, q) { return T.z[p] - T.z[q]; });
      list.forEach(function (n) {
        var z = T.z[n], on = o.on(n), q = [px(0, 0, z), px(w, 0, z), px(w, h, z), px(0, h, z)], d = v.d; v.S(); c.beginPath(); q.forEach(function (p, i) { if (i) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); }); c.closePath();
        if (on) {
          c.fillStyle = 'rgba(255,255,255,' + .34 * t * Math.min(1, T.gap * 2) + ')'; c.fill(); c.save(); c.clip(); var e = q[0]; c.setTransform(C * k * d, S * k * sq * d, -S * k * d, C * k * sq * d, e[0] * d, e[1] * d); c.drawImage(T.film[n], 0, 0, w, h); c.restore(); v.S();
        } else c.setLineDash([4, 4]);
        c.globalAlpha = t * (on ? 1 : .5); c.strokeStyle = o.items[n].color; c.lineWidth = 1.5; c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
        tags.push([n, q.reduce(function (m, p) { return p[0] < m[0] ? p : m; }), z]);
      });
      if (t < 1) return;
      if (o.pins) o.pins().forEach(function (p) { // 꼬치: 통과한 필름은 ○, 걸린 필름은 ✕
        var u = v.px(p.x, p.y); if (u[0] < 0 || u[1] < 0 || u[0] > w || u[1] > h) return; var top = px(u[0], u[1], N - .55), low = px(u[0], u[1], 0); c.lineCap = 'round'; c.strokeStyle = '#fff'; c.lineWidth = 4; c.beginPath(); c.moveTo(top[0], top[1]); c.lineTo(low[0], low[1]); c.stroke(); c.strokeStyle = p.color; c.lineWidth = 2; c.stroke();
        list.forEach(function (n) { if (!o.on(n) || p.hit[n] == null) return; var g = px(u[0], u[1], T.z[n]), y = p.hit[n]; c.beginPath(); c.arc(g[0], g[1], 6, 0, 7); c.fillStyle = y ? '#0f9d58' : '#5a647a'; c.fill(); c.lineWidth = 1.5; c.strokeStyle = '#fff'; c.stroke(); c.lineWidth = 1.8; c.beginPath(); if (y) { c.moveTo(g[0] - 2.8, g[1]); c.lineTo(g[0] - .8, g[1] + 2.3); c.lineTo(g[0] + 3, g[1] - 2.3); } else { c.moveTo(g[0] - 2.2, g[1] - 2.2); c.lineTo(g[0] + 2.2, g[1] + 2.2); c.moveTo(g[0] + 2.2, g[1] - 2.2); c.lineTo(g[0] - 2.2, g[1] + 2.2); } c.stroke(); });
      });
      if (T.gap < .55) return; // 레이어 이름
      c.font = '700 ' + (w < 330 ? 10 : 11.5) + 'px Pretendard, "Malgun Gothic", sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle';
      tags.forEach(function (g) { var x = 8, i = o.items[g[0]], m = c.measureText(i.name).width, y = g[1][1]; c.globalAlpha = o.on(g[0]) ? 1 : .45; c.strokeStyle = i.color; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x + m + 5, y); c.lineTo(g[1][0], y); c.stroke(); c.lineWidth = 3; c.strokeStyle = '#fff'; c.strokeText(i.name, x, y); c.fillStyle = '#1c2536'; c.fillText(i.name, x, y); c.globalAlpha = 1; });
    };
    this.settle = function (end) { // 기울기(t)와 층 높이를 목표까지 움직이기
      cancelAnimationFrame(T.raf); var t0 = null, a = T.t, z0 = {}, ms = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : a === end ? 500 : 1100; keys.forEach(function (k) { z0[k] = T.z[k]; });
      T.raf = requestAnimationFrame(function step(n) { if (t0 === null) t0 = n; var q = clamp((n - t0) / ms, 0, 1), e = q * q * (3 - 2 * q); T.t = a + (end - a) * e; o.order().forEach(function (k, i) { var to = N - 1 - i; T.z[k] = z0[k] == null ? to : z0[k] + (to - z0[k]) * e; }); v.tilt = T.t > 0; v.draw(); if (q < 1) T.raf = requestAnimationFrame(step); });
    };
    this.drag = function (dx, dy, e) { if (!T.t) return false; T.yaw = clamp(T.yaw - dx * .006, -1.1, 1.1); if (e.pointerType !== 'touch') T.sq = clamp(T.sq + dy * .003, .25, .8); v.draw(); return true; };
    this.gap = slider('층 간격', 0, 100, 5, 100, function (x) { return x ? x + '%' : '붙임'; }, function (x) { T.gap = x / 100; v.draw(); }, null); this.gap.hidden = true;
    this.show = function (on) {
      if (on === !!T.on) return; T.on = on; me.gap.hidden = !on; v.box.classList.toggle('isglobe', on); v.box.classList.toggle('isstack', on);
      if (on) { o.order().forEach(function (n, i) { T.z[n] = N - 1 - i; }); T.gap = 1; me.gap.set(100); } me.settle(on ? 1 : 0); if (o.shown) o.shown(on);
    };
    this.view = chips([['2d', '🗺️ 지도'], ['3d', '🗂️ 층층이 보기']], '2d', function (k) { me.show(k === '3d'); }, o.tap);
  }

  /* =========================================================
     1. 벡터와 래스터
     ========================================================= */
  W.vecras = function () {
    var cell = 500, mode = 'both', P, R, A, n = 0, S3;
    var v = new View({
      ratio: '16 / 11', zoom: false, label: '본테복 국립공원을 벡터와 래스터로 표현한 그림', drag: function (dx, dy, e) { return S3.drag(dx, dy, e); }, paint: function (c) {
        if (S3.T.t) S3.paint(c); else { if (mode !== 'vec') ras(c); if (mode !== 'ras') vec(mode === 'vec'); }
        var ra = n * cell * cell;
        out.innerHTML = mode === 'vec' ? '벡터: 꼭짓점 <b>' + R.length / 2 + '개</b>를 이은 경계선이에요. 면적 <b>' + num(A / 1e6, 2) + ' ㎢</b>'
          : '래스터: 칸 <b>' + num(n) + '개</b> × ' + num(cell) + ' m × ' + num(cell) + ' m = <b>' + num(ra / 1e6, 2) + ' ㎢</b><br>벡터 면적 ' + num(A / 1e6, 2) + ' ㎢와 차이 <b>' + num(Math.abs(ra - A) / A * 100, 1) + '%</b>';
      }
    });
    function ras(c) {
      var u = cell / 5, q = v.world; n = 0;
      for (var y = q[1]; y < q[3]; y += u) for (var x = q[0]; x < q[2]; x += u) if (inside(R, x + u / 2, y + u / 2)) {
        n++; var a = v.px(x, y), s = u * v.s; c.fillStyle = 'rgba(8,127,124,.55)'; c.fillRect(a[0], a[1], s - (s > 5 ? .7 : 0), s - (s > 5 ? .7 : 0));
      }
      if (u * v.s > 7) { c.strokeStyle = 'rgba(30,50,80,.13)'; c.lineWidth = 1; for (var gx = q[0]; gx < q[2]; gx += u) { var p1 = v.px(gx, 0)[0]; c.beginPath(); c.moveTo(p1, 0); c.lineTo(p1, v.h); c.stroke(); } for (var gy = q[1]; gy < q[3]; gy += u) { var p2 = v.px(0, gy)[1]; c.beginPath(); c.moveTo(0, p2); c.lineTo(v.w, p2); c.stroke(); } }
    }
    function vec(full) { if (full) v.fill(P, 'rgba(8,127,124,.35)'); v.line(P, '#b3203a', 2); for (var i = 0; full && i < R.length; i += 2) v.dot(R[i], R[i + 1], 2, '#b3203a'); }
    S3 = new Stack(v, { items: { vec: { name: '벡터(점과 선)', color: '#b3203a', draw: function () { vec(true); } }, ras: { name: '래스터(칸)', color: '#087f7c', draw: ras } }, order: function () { return ['vec', 'ras']; }, on: function () { return true; }, key: function () { return cell; } });
    var out = result();
    v.need(['map'], function () { var g = GEO.map.protected[0]; R = g.r[0]; P = path(g.r); A = ringArea(R) * 25; var xs = R.filter(function (_, i) { return i % 2 === 0; }), ys = R.filter(function (_, i) { return i % 2; }); v.setWorld(Math.min.apply(null, xs) - 90, Math.min.apply(null, ys) - 60, Math.max.apply(null, xs) + 90, Math.max.apply(null, ys) + 60); });
    return frame('🟩 같은 공원, 두 가지 표현', v, [
      chips([['vec', '벡터'], ['ras', '래스터'], ['both', '겹쳐 보기'], ['sep', '🗂️ 두 장으로 벌리기']], mode, function (k) { mode = k; if (k !== 'sep' && k !== 'both' && S3.T.t) { cancelAnimationFrame(S3.T.raf); S3.T.t = 0; v.tilt = false; } S3.show(k === 'sep'); S3.gap.hidden = true; v.draw(); }, '표현 방식 고르기'),
      slider('셀 크기', 100, 1500, 100, cell, function (x) { return num(x) + ' m'; }, function (x) { cell = x; v.draw(); }, '셀 크기 바꾸기')], out);
  };

  /* =========================================================
     2. 레이어 순서 · 심볼 · 라벨 · 범주화 (Swellendam 지도)
     ========================================================= */
  var LU = { reservoir: ['저수지', '#5b8def'], industrial: ['공업', '#8d7ac6'], residential: ['주거', '#f0a35e'], cemetery: ['묘지', '#7d8a99'], village_green: ['마을 녹지', '#58c1a4'], grass: ['초지', '#a8d86b'], forest: ['숲', '#2f8f4e'], farmland: ['농지', '#e6cf5a'], orchard: ['과수원', '#d76a8a'] };
  W.layers = function (w) {
    var mode = w.mode || 'order', D, P = {}, out = result(), ctrl = [];
    var L = { places: ['places', '점', '#e0143c'], roads: ['roads', '선', '#9a8f1c'], rivers: ['rivers', '선', '#2f8f4e'], buildings: ['buildings', '면', '#8b8f98'], water: ['water', '면', '#2a5bd7'], protected: ['protected_areas', '면', '#52b04a'], landuse: ['landuse', '면', '#f3a6b4'] };
    var good = ['places', 'roads', 'rivers', 'buildings', 'water', 'protected', 'landuse'];
    var ord = mode === 'order' ? ['landuse', 'protected', 'places', 'water', 'buildings', 'rivers', 'roads'] : good.slice(), vis = {}; good.forEach(function (k) { vis[k] = true; });
    var st = { rule: true, luFill: '#d9dce6', luStroke: false, water: .7, dash: true, road: 'level', size: 13, buffer: true, off: true, ital: false, fs: false, ren: 'cat', thr: 605000 };
    var CITY = [820, 440];
    function denom() { return 5 / v.s / 0.00026458; }
    var v = new View({
      ratio: w.ratio || '4 / 3', maxZoom: 40, label: '스웰렌담 지역 지도', onzoom: info, drag: function (dx, dy, e) { return S3 ? S3.drag(dx, dy, e) : false; },
      paint: function (c) {
        if (S3 && S3.T.t) return S3.paint(c);
        ord.slice().reverse().forEach(function (k) { if (vis[k]) layer[k](c); }); v.bar(5);
      }
    });
    var S3 = null;
    function info() { if (!v.ready) return; var d = denom(); if (mode === 'order') say('현재 축척 약 <b>1 : ' + num(Math.round(d / 100) * 100) + '</b>' + (st.rule && vis.buildings ? (d > 10000 ? ' — 1:10,000보다 작은 축척이라 <b>buildings는 숨겨졌어요</b>. ＋를 눌러 확대해 보세요.' : ' — 충분히 확대되어 <b>buildings가 보여요</b>.') : '')); }
    function say(h) { out.innerHTML = h; }
    function luColor(f) {
      if (mode !== 'class') return mode === 'order' ? L.landuse[2] : st.luFill;
      if (st.ren === 'cat') return (LU[f.landuse] || ['', '#ccc'])[1];
      if (st.ren === 'grad') { var i = 0; while (i < 4 && f.a > st.br[i + 1]) i++; return RAMP.YlGn[i]; }
      if (f.name === 'Swellendam') return '#1fa3c9'; if (f.landuse === 'residential') return '#a0b4c8'; return f.a >= st.thr ? '#2ab07f' : '#b9f0bf';
    }
    var layer = {
      landuse: function () { P.landuse.forEach(function (f) { v.fill(f.p, luColor(f)); if (st.luStroke) v.line(f.p, '#333', .8); }); },
      protected: function () { v.fill(P.protected, '#52b04a'); },
      water: function () { v.fill(P.water, '#4f86e8'); v.line(P.water, '#123a9c', mode === 'symbol' ? st.water * 3 : 1.4); },
      buildings: function () { if (st.rule && denom() > 10000) return; v.fill(P.buildings, mode === 'label' ? '#e08a5b' : '#777c86'); },
      rivers: function () { v.line(P.rivers, '#2f8f4e', 2, mode === 'order' || !st.dash ? null : [6, 4]); },
      roads: function () {
        if (mode !== 'symbol') return v.line(P.roads, '#9a8f1c', 1.3);
        var z = clamp(v.z / 3, 1, 3);
        if (st.road === 'one') v.line(P.roads, '#111', 2 * z);
        else if (st.road === 'two') P.roadList.forEach(function (p) { v.line(p, '#111', 3.4 * z); v.line(p, '#fff', 1.9 * z); });
        else { v.line(P.roads, '#111', 3.4 * z); v.line(P.roads, '#fff', 1.9 * z); }
      },
      places: function () {
        D.places.forEach(function (p) {
          v.dot(p.x, p.y, 4.5, '#e0143c', '#fff'); if (mode === 'order') return;
          var s = st.fs ? { town: 16, suburb: 14, locality: 12, hamlet: 10 }[p.t] : st.size, far = p.x > 2000;
          if (mode === 'label' || p.t === 'town' || p.t === 'suburb') v.text(p.n, p.x, p.y, { size: s, italic: st.ital && p.t === 'town', buffer: st.buffer, align: st.off ? (far ? 'right' : 'left') : 'center', dx: st.off ? (far ? -9 : 9) : 0 });
        });
      }
    };
    if (mode === 'order') {
      var ul = el('div', 'lyr'); ul.setAttribute('data-tap', '▲▼로 순서 바꾸기');
      var draw = function () {
        ul.innerHTML = ord.map(function (k, i) { return '<div class="lyr-r"><label><input type="checkbox" data-k="' + k + '"' + (vis[k] ? ' checked' : '') + '><i class="t' + '점선면'.indexOf(L[k][1]) + '" style="--c:' + L[k][2] + '"></i>' + L[k][0] + '</label><span><button type="button" data-u="' + i + '" aria-label="' + L[k][0] + ' 위로"' + (i ? '' : ' disabled') + '>▲</button><button type="button" data-d="' + i + '" aria-label="' + L[k][0] + ' 아래로"' + (i < 6 ? '' : ' disabled') + '>▼</button></span></div>'; }).join('');
      };
      ul.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; var i = b.dataset.u != null ? +b.dataset.u - 1 : +b.dataset.d, t = ord[i]; ord[i] = ord[i + 1]; ord[i + 1] = t; draw(); if (S3.T.on) S3.settle(1); else v.draw(); chk(); });
      ul.addEventListener('change', function (e) { vis[e.target.dataset.k] = e.target.checked; v.draw(); info(); });
      var stat = el('div', 'callout'); var chk = function () { var r = ord.map(function (k) { return '점선면'.indexOf(L[k][1]); }), ok = r.every(function (x, i) { return !i || x >= r[i - 1]; }) && ord.indexOf('landuse') > ord.indexOf('protected') - 2 && ord.indexOf('landuse') === 6; stat.className = 'callout ' + (ok ? 'ok' : 'warn'); stat.innerHTML = ok ? '✅ 점 → 선 → 면 순서예요. 가려지는 레이어가 없어요!' : '🔎 넓은 면이 위에 있어 다른 레이어를 가려요. <b>점 → 선 → 면</b>, 넓은 landuse는 맨 아래로 옮겨 보세요.'; };
      draw(); chk();
      var it = {}; good.forEach(function (k) { it[k] = { name: L[k][0], color: L[k][2], draw: layer[k] }; });
      S3 = new Stack(v, { items: it, order: function () { return ord; }, on: function (k) { return vis[k]; }, key: function () { return st.rule; }, tap: '층층이 벌려 가려진 레이어 찾기' });
      ctrl = [S3.view, ul, S3.gap, stat, row(toggle('buildings: 1:10,000보다 확대했을 때만 보기', true, function (o) { st.rule = o; v.draw(); info(); }, '축척 기반 가시성 켜고 끄기'))];
    } else if (mode === 'symbol') {
      var sinfo = { one: '심볼 레이어가 1개라 검은 선만 있어요.', two: '교차점에서 검은 테두리가 흰 길을 끊어요. 피처를 하나씩 그리기 때문이에요.', level: '심볼 수준을 켜면 검은 선을 모두 그린 뒤 흰 선을 그려서 교차로가 이어져요.' };
      ctrl = [chips([['#d9dce6', '회색'], ['#f3a6b4', '분홍'], ['#cfe8c6', '연두']], st.luFill, function (k) { st.luFill = k; v.draw(); }, '채우기 색 바꾸기', 'landuse 채우기'),
      row(toggle('landuse 획(테두리)', false, function (o) { st.luStroke = o; v.draw(); }), toggle('rivers 점선', true, function (o) { st.dash = o; v.draw(); })),
      slider('water 획 너비', .2, 2, .1, st.water, function (x) { return x.toFixed(1); }, function (x) { st.water = x; v.draw(); }),
      chips([['one', '심볼 레이어 1개'], ['two', '2개 (수준 끔)'], ['level', '2개 + 심볼 수준']], 'level', function (k) { st.road = k; v.draw(); say(sinfo[k]); }, '도로 심볼 비교', 'roads')];
      say(sinfo.level); vis.places = false;
    } else if (mode === 'label') {
      vis.landuse = true; st.luFill = '#dcdfea'; st.off = false; st.buffer = false;
      ctrl = [row(toggle('텍스트 버퍼', false, function (o) { st.buffer = o; v.draw(); say(o ? '흰 버퍼가 글자를 배경에서 떼어 놓아요.' : '버퍼가 없으면 배경색과 섞여 읽기 어려워요.'); }, '버퍼 켜고 끄기'), toggle('점에서 띄우기', false, function (o) { st.off = o; v.draw(); say(o ? '배치 거리를 두어 라벨과 점이 겹치지 않아요.' : '라벨이 점 위에 겹쳐요.'); })),
      slider('글자 크기', 8, 20, 1, st.size, function (x) { return x + ' pt'; }, function (x) { st.size = x; v.draw(); }),
      row(toggle('"place" = \'town\'만 기울임', false, function (o) { st.ital = o; v.draw(); say(o ? 'town인 <b>Swellendam, Buffeljagsrivier</b>만 기울임꼴이 됐어요.' : '모든 라벨이 같은 모양이에요.'); }, '데이터 정의 기울임'), toggle('FONT_SIZE 필드로 크기 정하기', false, function (o) { st.fs = o; v.draw(); say(o ? 'town 16 · suburb 14 · locality 12 · hamlet 10 — 값에 따라 크기가 달라져요.' : '모든 라벨이 같은 크기예요.'); }, '데이터 정의 크기'))];
      say('라벨이 잘 읽히게 옵션을 하나씩 켜 보세요.');
    } else {
      var thr = slider('면적 기준', 100000, 2000000, 5000, st.thr, function (x) { return num(x / 1e4, 1) + '만㎡'; }, function (x) { st.thr = x; v.draw(); lg(); }); thr.hidden = true;
      var lg = function () {
        thr.hidden = st.ren !== 'rule'; if (!D) return;
        if (st.ren === 'cat') out.innerHTML = '<b>분류값 사용</b> · 값마다 다른 색' + legend(Object.keys(LU).map(function (k) { return [LU[k][1], k + ' (' + LU[k][0] + ')']; }));
        else if (st.ren === 'grad') out.innerHTML = '<b>단계 구분</b> · AREA를 등개수 5단계로' + legend(RAMP.YlGn.map(function (c, i) { return [c, num(st.br[i] / 1e4, 1) + ' – ' + num(st.br[i + 1] / 1e4, 1) + '만㎡']; }));
        else { var n = [0, 0, 0, 0]; D.landuse.forEach(function (f) { n[f.name === 'Swellendam' ? 0 : f.landuse === 'residential' ? 1 : f.a >= st.thr ? 2 : 3]++; }); out.innerHTML = '<b>규칙 기반</b> · 이 화면 범위의 피처 수' + legend([['#1fa3c9', 'Swellendam city (' + n[0] + ')'], ['#a0b4c8', 'Other residential (' + n[1] + ')'], ['#2ab07f', 'Big non residential areas (' + n[2] + ')'], ['#b9f0bf', 'Small non residential areas (' + n[3] + ')']]); }
      };
      vis.buildings = false; vis.roads = false;
      ctrl = [chips([['cat', '분류값 사용'], ['grad', '단계 구분'], ['rule', '규칙 기반']], 'cat', function (k) { st.ren = k; v.draw(); lg(); }, '렌더링 방식 고르기'), thr]; st.after = lg;
    }
    v.need(['map'], function () {
      D = GEO.map; ['protected', 'water'].forEach(function (k) { P[k] = path([].concat.apply([], D[k].map(function (f) { return f.r; }))); });
      P.landuse = D.landuse.map(function (f) { return { p: path(f.r), landuse: f.landuse, name: f.name, a: f.a }; });
      P.buildings = path(D.buildings); P.rivers = path(D.rivers, true); P.roadList = [].concat.apply([], D.roads.map(function (f) { return f.l; })).map(function (l) { return path([l], true); }); P.roads = path([].concat.apply([], D.roads.map(function (f) { return f.l; })), true);
      var a = D.landuse.map(function (f) { return f.a; }).sort(function (x, y) { return x - y; }); st.br = [0, 1, 2, 3, 4, 5].map(function (i) { return a[Math.min(a.length - 1, Math.round(i / 5 * (a.length - 1)))]; });
      v.setWorld(0, 0, D.w, D.h); if (mode === 'symbol') v.focus(CITY[0], CITY[1] - 60, 7); if (mode === 'order') setTimeout(info, 50); if (st.after) st.after();
    });
    return frame(w.title || { order: '🗂️ 레이어 순서 맞추기', symbol: '🎨 심볼 실험실', label: '🏷️ 라벨 실험실', 'class': '🌈 범주화 실험실' }[mode], v, ctrl, out);
  };

  /* =========================================================
     3. 속성 테이블 ↔ 지도
     ========================================================= */
  W.attr = function () {
    var D, sel = {}, sortK = null, dir = 1, out = result('표의 행이나 지도의 도형을 눌러 보세요. 표와 지도는 같은 피처의 두 모습이에요.');
    var v = new View({
      ratio: '16 / 10', maxZoom: 20, label: '토지이용 지도', click: function (q) { for (var i = D.length - 1; i >= 0; i--) if (v.hit(D[i].p, q[0], q[1])) { sel = {}; sel[i] = 1; upd(true); return; } sel = {}; upd(); },
      paint: function () { D.forEach(function (f, i) { v.fill(f.p, sel[i] ? '#ffe600' : '#9fcfae'); v.line(f.p, sel[i] ? '#8a6d00' : '#4d7f61', sel[i] ? 1.6 : .7); }); v.bar(5); }
    });
    var tb = el('div', 'tbl-wrap'); tb.setAttribute('data-tap', '표의 행 누르기');
    var EX = [['"landuse" = \'residential\'', function (f) { return f.landuse === 'residential'; }], ['"name" = \'Swellendam\'', function (f) { return f.name === 'Swellendam'; }], ['"AREA" >= 605000', function (f) { return f.a >= 605000; }], ['"landuse" <> \'residential\' AND "AREA" >= 605000', function (f) { return f.landuse !== 'residential' && f.a >= 605000; }]];
    var ex = chips(EX.map(function (e, i) { return [String(i), '<code>' + e[0].replace(/</g, '&lt;') + '</code>']; }), null, function (k) { sel = {}; D.forEach(function (f, i) { if (EX[k][1](f)) sel[i] = 1; }); upd(true); }, '표현식으로 선택');
    function upd(scroll) {
      var k = Object.keys(sel); draw(); v.draw();
      out.innerHTML = k.length ? '선택된 피처 <b>' + k.length + '개</b> / 전체 ' + D.length + '개 · 면적 합계 <b>' + num(k.reduce(function (a, i) { return a + D[i].a; }, 0) / 1e4, 1) + ' ha</b>' + (k.length === 1 ? ' · ' + (D[k[0]].name || '이름 없음(NULL)') + ', ' + D[k[0]].landuse : '') : '선택된 피처가 없어요.';
      if (scroll) { var h = tb.querySelector('tr.hi'); if (h) tb.scrollTop = h.offsetTop - 40; }
    }
    function draw() {
      var ix = D.map(function (_, i) { return i; }); if (sortK) ix.sort(function (a, b) { var x = D[a][sortK] || '', y = D[b][sortK] || ''; return (x > y ? 1 : x < y ? -1 : 0) * dir; });
      tb.innerHTML = '<table class="simple"><thead><tr>' + [['name', 'name'], ['landuse', 'landuse'], ['a', 'AREA (㎡)']].map(function (c) { return '<th><button type="button" data-s="' + c[0] + '">' + c[1] + (sortK === c[0] ? (dir > 0 ? ' ▲' : ' ▼') : '') + '</button></th>'; }).join('') + '</tr></thead><tbody>' + ix.map(function (i) { return '<tr data-i="' + i + '"' + (sel[i] ? ' class="hi"' : '') + '><td>' + (D[i].name || '<i class="muted">NULL</i>') + '</td><td>' + D[i].landuse + '</td><td>' + num(D[i].a) + '</td></tr>'; }).join('') + '</tbody></table>';
    }
    tb.addEventListener('click', function (e) { var b = e.target.closest('button'), r = e.target.closest('tr[data-i]'); if (b) { if (sortK === b.dataset.s) dir = -dir; else { sortK = b.dataset.s; dir = 1; } draw(); } else if (r) { var i = r.dataset.i; if (e.ctrlKey || e.metaKey) { if (sel[i]) delete sel[i]; else sel[i] = 1; } else { sel = {}; sel[i] = 1; } upd(); } });
    v.need(['map'], function () { D = GEO.map.landuse.map(function (f) { return { p: path(f.r), name: f.name, landuse: f.landuse, a: f.a }; }); v.setWorld(0, 0, GEO.map.w, GEO.map.h); draw(); });
    var bx = frame('📋 속성 테이블과 지도는 한 몸', v, [tb, ex], out); bx.classList.add('even'); return bx;
  };

  /* =========================================================
     4. 단계구분도 (시군구 취약성)
     ========================================================= */
  function breaks(vals, n, m) {
    var s = vals.slice().sort(function (a, b) { return a - b; }), lo = s[0], hi = s[s.length - 1], b = [lo], i, k;
    if (m === 'eq') for (i = 1; i < n; i++) b.push(lo + (hi - lo) * i / n);
    else if (m === 'qt') for (i = 1; i < n; i++) { var p = (s.length - 1) * i / n, f = Math.floor(p); b.push(s[f] + (s[f + 1] - s[f]) * (p - f)); }
    else { // 자연 분할 (Fisher–Jenks)
      var N = s.length, c1 = [0], c2 = [0]; s.forEach(function (x, j) { c1.push(c1[j] + x); c2.push(c2[j] + x * x); });
      var sse = function (a, z) { var t = c1[z] - c1[a], q = c2[z] - c2[a]; return q - t * t / (z - a); }, C = [[]], B = [];
      for (i = 0; i <= N; i++) C[0][i] = i ? sse(0, i) : 0;
      for (k = 1; k < n; k++) { C[k] = []; B[k] = []; for (i = 0; i <= N; i++) { C[k][i] = Infinity; for (var j = k; j < i; j++) { var q = C[k - 1][j] + sse(j, i); if (q < C[k][i]) { C[k][i] = q; B[k][i] = j; } } } }
      var cut = [], z = N; for (k = n - 1; k > 0; k--) { z = B[k][z]; cut.unshift(s[z - 1]); } b = b.concat(cut);
    }
    b.push(hi); return b;
  }
  W.choro = function (w) {
    var K = [['기후노출', 'YlGn'], ['민감도', 'YlOrRd'], ['적응능력', 'Purples'], ['취약성', 'Blues'], ['영향', 'Oranges']], key = w.key || 0, m = w.method || 'eq', n = w.n || 5, D, br, vals, cur = -1, g3 = null, on3 = false, want = false, cv3 = null, raf = 0, raf2 = 0; // want: 마지막에 누른 보기(닫히는 0.8초 동안 on3와 다름)
    var out = result(), hist = el('div', 'chart-box');
    function cls(x) { var i = 0; while (i < n - 1 && x > br[i + 1] + 1e-12) i++; return i; }
    var v = new View({
      ratio: w.ratio || '1 / 1.02', maxZoom: 14, label: '전국 시군구 단계구분도', click: function (q, e) { if (on3) { var r = v.cv.getBoundingClientRect(); cur = g3.pick((e.clientX - r.left) * v.w / r.width, (e.clientY - r.top) * v.h / r.height); sync(); v.draw(); return pick(); } cur = -1; for (var i = 0; i < D.length; i++) if (v.hit(D[i].p, q[0], q[1])) cur = i; v.draw(); pick(); },
      drag: function (dx, dy, e) { if (!on3) return false; g3.yaw -= dx * .008; if (e.pointerType !== 'touch') g3.pitch = clamp(g3.pitch + dy * .006, .3, 1.5); v.draw(); return true; },
      zoomer: function (f) { if (!on3) return false; if (!want) return true; var z = f ? clamp(g3.zoom * f, 1, 4) : 1, up = g3.rise < 1, c = z > 1.01 && cur >= 0 ? g3.centers[cur] : [GEO.sgg.w / 2, GEO.sgg.h / 2]; to(f && !up ? { zoom: z, x: c[0], y: c[1] } : { zoom: z, x: c[0], y: c[1], yaw: .3, pitch: .86, rise: 1 }, up ? 700 : 350); return true; },
      paint: function (c) {
        if (on3) { g3.draw(v.w, v.h, v.d); var k = '기둥 높이 = ' + K[key][0] + ' 값'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.font = '700 11px Pretendard, "Malgun Gothic", sans-serif'; c.fillStyle = 'rgba(255,255,255,.88)'; c.fillRect(8, v.h - 28, c.measureText(k).width + 12, 20); c.fillStyle = '#1c2536'; c.fillText(k, 14, v.h - 17.5); return; }
        var C = ramp(K[key][1], n); D.forEach(function (f) { v.fill(f.p, C[cls(f.v[key])]); v.line(f.p, 'rgba(70,80,95,.55)', .5); }); if (cur >= 0) v.line(D[cur].p, '#e0265e', 2.4); v.bar(100); }
    });
    /* ----- 3D: 시군구를 값만큼 세운 기둥 ----- */
    function rgb(h) { return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16); }); }
    function sync() { if (!g3) return; var C = ramp(K[key][1], n).map(rgb); return g3.set(D.map(function (f) { return f.v[key]; }), D.map(function (f, i) { return i === cur ? [240, 60, 120] : C[cls(f.v[key])]; })); }
    function run(ms, f, end, slot) {
      var t0 = null; if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) ms = 1; function put(id) { if (slot) raf2 = id; else raf = id; }
      cancelAnimationFrame(slot ? raf2 : raf); put(requestAnimationFrame(function step(t) { if (!g3) return; if (t0 === null) t0 = t; var k = clamp((t - t0) / ms, 0, 1); f(k * k * (3 - 2 * k)); v.draw(); if (k < 1) put(requestAnimationFrame(step)); else if (end) end(); }));
    }
    function to(q, ms, end) { var g = { x: g3.at[0], y: g3.at[1] }, a = {}, k; for (k in q) a[k] = k in g ? g[k] : g3[k]; run(ms, function (e) { for (var k in q) { var z = a[k] + (q[k] - a[k]) * e; if (k === 'x') g3.at[0] = z; else if (k === 'y') g3.at[1] = z; else g3[k] = z; } }, end); }
    function show3() { v.box.classList.toggle('is3d', on3); view.set(on3 ? '3d' : '2d'); }
    function set3(on) {
      if (on === want) return; want = on;
      if (on && !g3) {
        cv3 = el('canvas', 'map-cv map-gl'); v.box.insertBefore(cv3, v.cv);
        try { g3 = window.GISPrism && GISPrism(cv3, GEO.sgg.w, GEO.sgg.h, D.map(function (f) { return f.r; })); } catch (x) { g3 = null; if (window.console) console.error(x); }
        if (!g3) { want = false; cv3.remove(); view.hidden = true; return; }
        cv3.addEventListener('webglcontextlost', function () { cancelAnimationFrame(raf); cancelAnimationFrame(raf2); on3 = want = false; g3 = null; cv3.remove(); show3(); v.draw(); });
      }
      if (on && on3) show3(), to({ yaw: .3, pitch: .86, rise: 1, zoom: 1 }, 800);
      else if (on) { v.home(); on3 = true; show3(); g3.mix = 1; sync(); g3.yaw = 0; g3.pitch = 1.5; g3.rise = 0; g3.zoom = 1; g3.at = [GEO.sgg.w / 2, GEO.sgg.h / 2]; to({ yaw: .3, pitch: .86 }, 800, function () { to({ rise: 1 }, 1100); }); }
      else to({ yaw: Math.round(g3.yaw / 6.28319) * 6.28319, pitch: 1.5, rise: 0, zoom: 1, x: GEO.sgg.w / 2, y: GEO.sgg.h / 2 }, 800, function () { on3 = false; show3(); v.draw(); });
    }
    var view = chips([['2d', '🗺️ 지도'], ['3d', '🏙️ 3D 기둥']], '2d', function (k) { set3(k === '3d'); }, '같은 색 안의 높이 차이 보기');
    var turn = el('div', 'map-turn', '<button type="button" aria-label="왼쪽으로 돌리기">↺</button><button type="button" aria-label="오른쪽으로 돌리기">↻</button>');
    qsa('button', turn).forEach(function (b, j) { b.onclick = function () { if (want) to({ yaw: g3.yaw + (j ? -.785 : .785), pitch: .86, rise: 1 }, 450); }; }); v.box.appendChild(turn);
    function pick() { if (cur < 0) return v.say(''); var f = D[cur], g = cls(f.v[key]); v.say('<b>' + (f.s === f.n ? '' : f.s + ' ') + f.n + '</b><br>' + K[key][0] + ' ' + f.v[key].toFixed(3) + (n === 3 ? ' · ' + (3 - g) + '등급' : ' · ' + (g + 1) + '단계')); }
    function calc() {
      vals = D.map(function (f) { return f.v[key]; }); br = breaks(vals, n, m); var C = ramp(K[key][1], n), cnt = C.map(function () { return 0; }); vals.forEach(function (x) { cnt[cls(x)]++; });
      var lo = br[0], hi = br[n], H = []; for (var i = 0; i < 30; i++) H.push(0); vals.forEach(function (x) { H[Math.min(29, Math.floor((x - lo) / (hi - lo) * 30))]++; }); var mx = Math.max.apply(null, H);
      hist.innerHTML = '<svg viewBox="0 0 300 84" role="img" aria-label="값의 분포와 경곗값">' + H.map(function (h, i) { return '<rect x="' + (i * 10 + .5) + '" y="' + (66 - h / mx * 60) + '" width="9" height="' + h / mx * 60 + '" fill="' + C[cls(lo + (hi - lo) * (i + .5) / 30)] + '" stroke="#8893a6" stroke-width=".4"/>'; }).join('') + br.slice(1, n).map(function (b) { var x = (b - lo) / (hi - lo) * 300; return '<line x1="' + x + '" x2="' + x + '" y1="2" y2="68" stroke="#e0265e" stroke-width="1.5" stroke-dasharray="3 2"/>'; }).join('') + '<text x="0" y="80" font-size="10" fill="#5a647a">' + lo.toFixed(2) + '</text><text x="300" y="80" font-size="10" text-anchor="end" fill="#5a647a">' + hi.toFixed(2) + '</text></svg>';
      out.innerHTML = legend(C.map(function (c, i) { return [c, (n === 3 ? '<b>' + (3 - i) + '등급</b> ' : '') + br[i].toFixed(3) + ' – ' + br[i + 1].toFixed(3) + ' <b>(' + cnt[i] + '곳)</b>']; }).reverse()) + (key === 2 && n === 3 ? '<p class="small" style="margin:.3em 0 0">⚠️ 적응능력은 값이 클수록 <b>대응을 잘한다</b>는 뜻이에요. 다른 지표와 방향이 반대예요.</p>' : ''); if (on3 && sync()) { g3.mix = 0; run(700, function (e) { g3.mix = e; }, null, true); } v.draw(); pick();
    }
    v.need(['sgg'], function () { D = GEO.sgg.f.map(function (f) { return { n: f.n, s: f.s, v: f.v, r: f.r, p: path(f.r) }; }); v.setWorld(0, 0, GEO.sgg.w, GEO.sgg.h); calc(); });
    return frame(w.title || '🗾 같은 값, 다른 지도 — 단계 구분 실험실', v, [view,
      chips(K.map(function (k, i) { return [String(i), k[0]]; }), String(key), function (k) { key = +k; calc(); }, '지표 고르기'),
      chips([['eq', '등간격'], ['qt', '등개수(분위수)'], ['jk', '자연분할(젱크스)']], m, function (k) { m = k; calc(); }, '나누는 방법 바꾸기'),
      chips([['3', '3단계'], ['4', '4단계'], ['5', '5단계']], String(n), function (k) { n = +k; calc(); }), hist], out);
  };

  /* =========================================================
     5. 동적 조판
     ========================================================= */
  W.layout = function () {
    var paper = 'A4', ori = 'L', m = 7.5, h = 36, dyn = true, out = el('div', 'tbl-wrap');
    var SZ = { A4: [297, 210], A3: [420, 297], A5: [210, 148] };
    function box(W_, H_, M, HH) { return { map: [M, M + HH, W_ - M * 2, H_ - HH - M * 2], head: [M, M, W_ - M * 2, HH], v1: W_ - M * 2 - 53.5, v2: W_ - M * 2 - 83.5, hl: M + 8 }; }
    var v = new View({
      ratio: '1.25', zoom: false, fixed: true, label: '조판 미리보기', paint: function (c) {
        var s = SZ[paper], pw = ori === 'L' ? s[0] : s[1], ph = ori === 'L' ? s[1] : s[0], b = dyn ? box(pw, ph, m, h) : box(297, 210, 7.5, 36);
        var S = Math.min((v.w - 30) / pw, (v.h - 30) / ph), ox = (v.w - pw * S) / 2, oy = (v.h - ph * S) / 2, X = function (x) { return ox + x * S; }, Y = function (y) { return oy + y * S; };
        c.fillStyle = '#c9ced8'; c.fillRect(0, 0, v.w, v.h); c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 8; c.fillStyle = '#fff'; c.fillRect(X(0), Y(0), pw * S, ph * S); c.shadowBlur = 0;
        c.save(); c.beginPath(); c.rect(X(b.map[0]), Y(b.map[1]), b.map[2] * S, b.map[3] * S); c.clip(); c.fillStyle = '#eef3ea'; c.fillRect(0, 0, v.w, v.h);
        var k = Math.max(b.map[2] / GEO.map.w, b.map[3] / GEO.map.h) * S; c.translate(X(b.map[0]), Y(b.map[1])); c.scale(k, k);
        c.fillStyle = '#cfd3dd'; c.fill(P.lu, 'evenodd'); c.fillStyle = '#52b04a'; c.fill(P.pr, 'evenodd'); c.lineWidth = 1 / k; c.strokeStyle = '#a89a25'; c.stroke(P.rd); c.restore();
        c.strokeStyle = '#1c2536'; c.lineWidth = 1.2; c.strokeRect(X(b.map[0]), Y(b.map[1]), b.map[2] * S, b.map[3] * S); c.fillStyle = 'rgba(255,255,255,.95)'; c.fillRect(X(b.head[0]), Y(b.head[1]), b.head[2] * S, b.head[3] * S); c.strokeRect(X(b.head[0]), Y(b.head[1]), b.head[2] * S, b.head[3] * S);
        var M = b.head[0], HH = b.head[3], ln = function (a, d, e, f) { c.beginPath(); c.moveTo(X(a), Y(d)); c.lineTo(X(e), Y(f)); c.stroke(); };
        if (HH > 10) ln(M, b.hl, b.v1, b.hl); ln(b.v1, M, b.v1, M + HH); ln(b.v2, M, b.v2, M + HH);
        c.fillStyle = '#1c2536'; c.textBaseline = 'middle'; c.textAlign = 'left'; c.font = '700 ' + 5 * S + 'px Pretendard, sans-serif'; c.fillText('Basic map', X(M + 3), Y(M + 4.3));
        if (HH > 20) { c.font = '500 ' + 3.4 * S + 'px Pretendard, sans-serif'; c.fillText('Map description', X(M + 3), Y(M + 13)); var d = new Date(), z = function (n) { return (n < 10 ? '0' : '') + n; }; c.fillText('printed on: ' + z(d.getDate()) + '.' + z(d.getMonth() + 1) + '.' + d.getFullYear(), X(M + 3), Y(M + 18)); c.textAlign = 'center'; c.fillText('1:33,930', X((b.v1 + b.v2) / 2), Y(M + 4.3)); c.font = '800 ' + 13 * S + 'px sans-serif'; c.fillText('⮝', X((b.v1 + b.v2) / 2), Y(M + 8 + (HH - 8) / 2)); c.font = '700 ' + 4.4 * S + 'px Pretendard, sans-serif'; c.fillText('로고 · 소속', X(b.v1 + 26), Y(M + HH / 2)); }
        var bad = !dyn && (paper !== 'A4' || ori !== 'L'); v.say(bad ? '⚠️ 숫자를 직접 넣은 조판은 용지가 바뀌면 깨져요' : '');
        out.innerHTML = '<table class="simple"><tr><th>main map</th><th>' + (dyn ? '표현식' : '직접 입력한 숫자') + '</th><th>값(mm)</th></tr>' + [['X', '@sw_layout_margin', b.map[0]], ['Y', '@sw_layout_margin + @sw_layout_height_header', b.map[1]], ['너비', '@layout_pagewidth − @sw_layout_margin × 2', b.map[2]], ['높이', '@layout_pageheight − @sw_layout_height_header − @sw_layout_margin × 2', b.map[3]]].map(function (r) { return '<tr><td><b>' + r[0] + '</b></td><td class="small">' + (dyn ? r[1] : '—') + '</td><td><b>' + num(r[2], 1) + '</b></td></tr>'; }).join('') + '</table>';
      }
    }), P;
    var a = slider('여백', 3, 25, .5, m, function (x) { return x.toFixed(1); }, function (x) { m = x; v.draw(); }), b = slider('헤더 높이', 22, 60, 1, h, function (x) { return x + ''; }, function (x) { h = x; v.draw(); });
    v.need(['map'], function () { var g = GEO.map; P = { lu: path([].concat.apply([], g.landuse.map(function (f) { return f.r; }))), pr: path(g.protected[0].r), rd: path([].concat.apply([], g.roads.map(function (f) { return f.l; })), true) }; });
    return frame('📐 용지를 바꿔도 안 깨지는 조판', v, [
      chips([['1', '동적 조판 (표현식)'], ['0', '숫자 직접 입력']], '1', function (k) { dyn = k === '1'; a.style.opacity = b.style.opacity = dyn ? 1 : .4; v.draw(); }, '두 방식 비교하기'),
      row(chips([['A5', 'A5'], ['A4', 'A4'], ['A3', 'A3']], paper, function (k) { paper = k; v.draw(); }, '용지 바꾸기'), chips([['L', '가로'], ['P', '세로']], ori, function (k) { ori = k; v.draw(); })), a, b, out], null);
  };

  /* =========================================================
     6. 디지타이징과 스냅
     ========================================================= */
  W.snap = function () {
    var hole = [38, 30, 66, 26, 74, 48, 60, 68, 36, 60];
    var nb = [[6, 8, 40, 6, 38, 30, 36, 60, 10, 70], [40, 6, 92, 8, 90, 34, 74, 48, 66, 26, 38, 30], [90, 34, 94, 80, 66, 92, 60, 68, 74, 48], [10, 70, 36, 60, 60, 68, 66, 92, 20, 94]];
    var pts = [], on = false, done = false, ghost = null, out = result();
    function near(q) { if (!on) return q; var best = null, d = 16 / v.s; nb.concat([hole]).forEach(function (r) { for (var i = 0; i < r.length; i += 2) { var e = Math.hypot(r[i] - q[0], r[i + 1] - q[1]); if (e < d) { d = e; best = [r[i], r[i + 1]]; } } }); return best || q; }
    var v = new View({
      ratio: '1.15', zoom: false, fixed: true, label: '빈 땅 디지타이징 연습',
      move: function (q, e) { if (done || e.pointerType === 'touch') return; ghost = near(q); v.draw(); },
      click: function (q) { if (done) return; q = near(q); if (pts.length >= 6 && Math.hypot(pts[0] - q[0], pts[1] - q[1]) < 12 / v.s) return finish(); pts.push(q[0], q[1]); v.draw(); say(); },
      paint: function (c) {
        nb.forEach(function (r, i) { var p = path([r]); v.fill(p, ['#bfe3cc', '#cfe0f6', '#f4e2b8', '#ead2ec'][i]); v.line(p, '#4d5b70', 1.2); });
        if (on) hole.forEach(function (_, i) { if (i % 2 === 0) { var q = v.px(hole[i], hole[i + 1]); c.strokeStyle = '#d022b0'; c.lineWidth = 1.6; c.strokeRect(q[0] - 5, q[1] - 5, 10, 10); } });
        if (pts.length) { var p = path([done || !ghost ? pts : pts.concat(ghost)], !done); if (done || pts.length > 4) v.fill(path([pts]), 'rgba(224,38,94,.28)'); v.line(p, '#e0265e', 2); for (var i = 0; i < pts.length; i += 2) v.dot(pts[i], pts[i + 1], i ? 3.5 : 5.5, '#e0265e', '#fff'); }
        else v.text('빈 땅', 55, 47, { size: 14, color: '#8a93a6' });
      }
    });
    function say() { out.innerHTML = pts.length < 6 ? '가운데 <b>빈 땅</b>의 모서리를 차례로 눌러 그려 보세요. (모서리 5개, 지금 ' + pts.length / 2 + '개)' : '다 그렸으면 <b>[그리기 완료]</b>를 누르세요. 처음 점을 다시 눌러도 돼요.'; }
    function finish() {
      if (pts.length < 6) return; done = true; ghost = null; var g = 0, o = 0, t = 0; for (var y = 0; y < 100; y += .25) for (var x = 0; x < 100; x += .25) { var a = inside(hole, x, y), b = inside(pts, x, y); if (a) t++; if (a && !b) g++; if (b && !a) o++; }
      g = g / t * 100; o = o / t * 100; v.draw(); var ok = g + o < .3;
      out.innerHTML = '틈(gap) <b>' + num(g, 1) + '%</b> · 겹침(overlap) <b>' + num(o, 1) + '%</b><br>' + (ok ? '✅ 꼭 맞아요! 스냅이 이웃 꼭짓점에 정확히 붙여 줬어요.' : on ? '모서리를 빠뜨린 곳이 있어요. [다시]를 누르고 5개 모서리를 모두 찍어 보세요.' : '눈으로 맞춘 것 같아도 틈과 겹침이 생겨요. <b>스냅을 켜고</b> 다시 그려 보세요.');
    }
    function reset() { pts = []; done = false; ghost = null; say(); v.draw(); }
    v.need([], function () { v.setWorld(2, 2, 98, 98); say(); });
    var u = el('button', 'btn ghost sm', '↶ 점 하나 취소'), f = el('button', 'btn sm', '✔ 그리기 완료'), r = el('button', 'btn ghost sm', '↺ 다시'); [u, f, r].forEach(function (b) { b.type = 'button'; });
    u.onclick = function () { if (!done) { pts.splice(-2); say(); v.draw(); } }; f.onclick = finish; r.onclick = reset; f.setAttribute('data-tap', '완료하고 틈 확인');
    v.box.setAttribute('data-tap', '빈 땅 모서리 찍기');
    return frame('🧲 스냅을 끄고, 켜고 그려 보기', v, [row(toggle('🧲 스냅 켜기', false, function (o) { on = o; reset(); }, '스냅 켜고 다시')), row(f, u, r)], out);
  };

  /* =========================================================
     7. 투영법 비교
     ========================================================= */
  /* 돌려 보고 펼치는 지구본. shapes: { 이름: 평면 함수 }, scale(이름): 라디안 1의 화면 크기 */
  function Globe(v, D, shapes, scale, lons) {
    if (!window.GISGlobe) return null;
    var R = Math.PI / 180, cv = el('canvas', 'map-cv map-gl'), G, skin = document.createElement('canvas'), a = 'globe', b = 'globe', t = 1, raf = 0, me = { on: false, yaw: -1.75, pitch: .35, zoom: 1, tis: true };
    v.box.insertBefore(cv, v.cv); try { G = GISGlobe(cv); } catch (x) { G = null; if (window.console) console.error(x); } if (!G) { cv.remove(); return null; }
    function ball(l, f) { return [Math.cos(f) * Math.sin(l), Math.sin(f), Math.cos(f) * Math.cos(l)]; }
    function fn(k) { return k === 'globe' ? ball : shapes[k]; }
    function size(k) { return k === 'globe' ? Math.min(v.w, v.h) * .40 * me.zoom : scale(k); }
    function mix(p, q) { return p + (q - p) * t; }
    me.skin = function () { worldSkin(skin, D, me.tis && lons); G.texture(skin); };
    me.show = function (on) { me.on = on; cv.style.visibility = on ? 'visible' : 'hidden'; v.box.classList.toggle('isglobe', on && b === 'globe'); };
    me.at = function (k) { cancelAnimationFrame(raf); a = b = k; t = 1; G.shapes(fn(k), fn(k)); }; // 바로 이 모양으로
    me.go = function (k, ms, end) {
      cancelAnimationFrame(raf); a = b; b = k; t = 0; if (a === 'globe') { me.yaw = Math.atan2(Math.sin(me.yaw), Math.cos(me.yaw)); }
      G.shapes(fn(a), fn(b)); me.show(true); var t0 = null; if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) ms = 1;
      raf = requestAnimationFrame(function step(n) { if (t0 === null) t0 = n; var q = clamp((n - t0) / ms, 0, 1); t = q * q * (3 - 2 * q); v.draw(); if (q < 1) raf = requestAnimationFrame(step); else if (end) end(); });
    };
    me.drag = function (dx, dy, e) { if (!me.on) return false; if (b === 'globe' && t === 1) { me.yaw += dx * .008; if (e.pointerType !== 'touch') me.pitch = clamp(me.pitch + dy * .006, -1.2, 1.2); v.draw(); } return true; };
    me.zoomer = function (f) { if (!me.on) return false; if (b === 'globe') { me.zoom = f ? clamp(me.zoom * f, 1, 3) : 1; if (!f) { me.yaw = -1.75; me.pitch = .35; } v.draw(); } return true; };
    me.paint = function (c) {
      var ga = a === 'globe' ? 1 : 0, gb = b === 'globe' ? 1 : 0, g = mix(ga, gb), yaw = me.yaw * g, pitch = me.pitch * g, S = mix(size(a), size(b));
      G.draw(v.w, v.h, v.d, { t: t, globe: g, S: S, yaw: yaw, pitch: pitch });
      if (g < 1) return; // 우리나라 위치
      var q = ball(127.8 * R, 36.4 * R), x = q[0] * Math.cos(yaw) + q[2] * Math.sin(yaw), z = q[2] * Math.cos(yaw) - q[0] * Math.sin(yaw), y = q[1] * Math.cos(pitch) - z * Math.sin(pitch); z = z * Math.cos(pitch) + q[1] * Math.sin(pitch);
      if (z < .22) return; var k = S / (1 - z * .16), X = v.w / 2 + x * k, Y = v.h / 2 - y * k; c.beginPath(); c.arc(X, Y, 4, 0, 7); c.fillStyle = '#1b4fd8'; c.fill(); c.lineWidth = 1.5; c.strokeStyle = '#fff'; c.stroke();
      c.font = '800 12px Pretendard, "Malgun Gothic", sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.lineWidth = 3; c.strokeText('우리나라', X + 8, Y); c.fillStyle = '#1b4fd8'; c.fillText('우리나라', X + 8, Y);
    };
    cv.addEventListener('webglcontextlost', function () { cancelAnimationFrame(raf); cv.remove(); me.on = false; if (me.lost) me.lost(); });
    me.skin(); return me;
  }
  function worldSkin(skin, D, lons) { // 경위도 세계지도 그림 (3D에 입히거나 평면 그림에 씀)
      var c = skin.getContext('2d'), k = 2048 / 3600; skin.width = 2048; skin.height = 1024; c.setTransform(k, 0, 0, k, 1024, 512); c.fillStyle = '#f3ead2'; c.fillRect(-1800, -900, 3600, 1800);
      c.fillStyle = '#a9cdea'; c.fill(path(D), 'evenodd'); c.strokeStyle = 'rgba(60,80,110,.34)'; c.lineWidth = 3.5; var x, y;
      for (x = -1800; x <= 1800; x += 300) { c.beginPath(); c.moveTo(x, -900); c.lineTo(x, 900); c.stroke(); } for (y = -600; y <= 600; y += 300) { c.beginPath(); c.moveTo(-1800, y); c.lineTo(1800, y); c.stroke(); }
      if (lons) { var T = path(tissot(lons)); c.fillStyle = 'rgba(224,38,94,.5)'; c.fill(T); c.strokeStyle = '#b3203a'; c.lineWidth = 4; c.stroke(T); }
  }
  function tissot(lons) { // 지구 위에서 반지름 500 km인 원 (0.1° 좌표)
    var R = Math.PI / 180, T = [], ang = 500 / 6371; for (var la = -60; la <= 60; la += 30) lons.forEach(function (lo) { var c = []; for (var i = 0; i < 40; i++) { var b = i / 40 * 2 * Math.PI, f1 = la * R, f2 = Math.asin(Math.sin(f1) * Math.cos(ang) + Math.cos(f1) * Math.sin(ang) * Math.cos(b)), l2 = lo * R + Math.atan2(Math.sin(b) * Math.sin(ang) * Math.cos(f1), Math.cos(ang) - Math.sin(f1) * Math.sin(f2)); c.push(l2 / R * 10, -f2 / R * 10); } T.push(c); });
    return T;
  }

  /* 귤껍질처럼 벗기기 */
  W.peel = function () {
    var D, G = null, cur = 'globe', out = result(), flat = null, LON = [-135, -75, -15, 45, 105, 165];
    var TX = { globe: '둥근 지구예요. <b>좌우로 끌면</b> 돌아가요. 빨간 원은 모두 반지름 500 km로 같아요.', gore: '귤껍질처럼 12조각으로 폈어요. 원은 거의 동그랗지만 <b>땅과 바다가 찢어졌어요.</b>', flat: '틈이 없어지도록 옆으로 늘렸어요. 이제 <b>원이 납작</b>해요. 위도 60°에서는 동서로 <b>2배</b> 늘어나요.' };
    var SH = { gore: function (l, f, c) { return [c + (l - c) * Math.cos(f), f]; }, flat: function (l, f) { return [l, f]; } };
    var v = new View({ ratio: window.innerWidth < 860 ? '1.6' : '2.75', zoom: false, fixed: true, label: '지구본을 귤껍질처럼 펼치는 그림', drag: function (x, y, e) { return G ? G.drag(x, y, e) : true; }, paint: function (c) {
      if (G) return G.paint(c); // 3D를 못 쓰는 기기: 벗긴 모양을 평면으로
      if (!flat) { flat = document.createElement('canvas'); worldSkin(flat, D, LON); }
      var s = Math.min(v.w / 6.6, v.h / 3.4), g, y, k, H = Math.PI * s, st = H / 128;
      for (y = 0; y < 128; y++) { k = cur === 'flat' ? 1 : Math.cos((y + .5 - 64) / 128 * Math.PI); for (g = 0; g < 12; g++) c.drawImage(flat, g * 2048 / 12, y * 8, 2048 / 12, 8, v.w / 2 + ((-165 + g * 30) * Math.PI / 180 - .2618 * k) * s, v.h / 2 - H / 2 + y * st, .5236 * k * s, st + .6); }
    } });
    var ch = chips([['globe', '① 지구본'], ['gore', '② 껍질 벗기기'], ['flat', '③ 틈 메우기']], cur, function (k) { if (k === cur) return; cur = k; out.innerHTML = TX[k]; if (G) G.go(k, 1900); else v.draw(); }, '①부터 차례로 누르기');
    if (window.innerWidth < 860) out.style.minHeight = '5.6em';
    v.need(['world'], function () { D = GEO.world; v.setWorld(0, 0, 10, 10); G = Globe(v, D, SH, function () { return Math.min(v.w / 6.6, v.h / 3.4); }, LON); if (G) { G.at('globe'); G.show(true); G.lost = plain; out.innerHTML = TX[cur]; } else plain(); });
    function plain() { G = null; qsa('.chip-btn', ch)[0].hidden = true; if (cur === 'globe') { cur = 'gore'; ch.set(cur); } out.innerHTML = TX[cur]; v.draw(); }
    var box = frame('🍊 지구본을 귤껍질처럼 벗겨 보기', v, [ch], out, false); box.classList.add('w-tall'); return box;
  };

  W.proj = function (w) {
    var R = Math.PI / 180, cur = w.start || 'globe', tis = true, D, P = null, out = result(), G = null, flat = {}, LON = [-150, -90, -30, 30, 90, 150];
    var PJ = {
      geo: ['경위도 그대로 (EPSG:4326)', function (l, f) { return [l, f]; }, '위도·경도를 그대로 x, y로 그린 그림이에요. 고위도로 갈수록 동서로 늘어나요. 단위가 <b>도(°)</b>라서 거리·면적 계산에는 쓰지 않아요.'],
      merc: ['웹 메르카토르 (EPSG:3857)', function (l, f) { f = clamp(f, -84 * R, 84 * R); return [l, Math.log(Math.tan(Math.PI / 4 + f / 2))]; }, '모양(각도)은 지키지만 고위도 면적이 크게 부풀어요. 위도 60°에서 면적이 <b>약 4배</b>예요. 온라인 배경지도에 써요.'],
      ease: ['EASE-Grid 2.0 (EPSG:6933)', function (l, f) { return [l * Math.cos(30 * R), Math.sin(f) / Math.cos(30 * R)]; }, '<b>면적</b>을 지키는 투영이에요. 원이 납작해져도 넓이는 어디서나 같아요. 넓은 지역의 면적 비교에 좋아요.'],
      vdg: ['판 데어 그린텐 제1', function (l, f) {
        if (Math.abs(f) < 1e-9) return [l, 0]; var th = Math.asin(Math.min(1, Math.abs(2 * f / Math.PI)));
        if (Math.abs(l) < 1e-9 || Math.abs(th - Math.PI / 2) < 1e-9) return [0, Math.sign(f) * Math.PI * Math.tan(th / 2)];
        var A = .5 * Math.abs(Math.PI / l - l / Math.PI), G = Math.cos(th) / (Math.sin(th) + Math.cos(th) - 1), Q = G * (2 / Math.sin(th) - 1), A2 = A * A, G2 = G * G, Q2 = Q * Q, S = Q2 + A2, T = A2 + G, u = G - Q2;
        return [Math.sign(l) * Math.PI * (A * u + Math.sqrt(Math.max(0, A2 * u * u - S * (G2 - Q2)))) / S, Math.sign(f) * Math.PI * Math.abs(Q * T - A * Math.sqrt(Math.max(0, (A2 + 1) * S - T * T))) / S];
      }, '지구 전체를 <b>원 안</b>에 그려요. 모양도 면적도 완전히 지키지는 않지만 보기에 자연스러운 절충형이에요. 오늘 사용자 정의 좌표계로 직접 만들어요.']
    };
    function pr(x, y) { var q = PJ[cur][1](x / 10 * R, -y / 10 * R); return [q[0] * 1000, -q[1] * 1000]; }
    function dens(r, close) { var o = [], n = r.length; for (var i = 0; i < n; i += 2) { var a = pr(r[i], r[i + 1]); o.push(a[0], a[1]); var j = i + 2; if (j >= n) { if (!close) break; j = 0; } var dx = r[j] - r[i], dy = r[j + 1] - r[i + 1], k = Math.min(60, Math.floor(Math.max(Math.abs(dx), Math.abs(dy)) / 40)); for (var t = 1; t <= k; t++) { a = pr(r[i] + dx * t / (k + 1), r[i + 1] + dy * t / (k + 1)); o.push(a[0], a[1]); } } return o; }
    function build() {
      var frameR = dens([-1800, -899, 1800, -899, 1800, 899, -1800, 899], true), g = [], x, y, i;
      for (x = -1800; x <= 1800; x += 300) g.push(dens([x, -890, x, 890])); for (y = -600; y <= 600; y += 300) g.push(dens([-1800, y, 1800, y]));
      var T = tissot(LON).map(function (r) { var o = []; for (i = 0; i < r.length; i += 2) { var a = pr(r[i], r[i + 1]); o.push(a[0], a[1]); } return o; });
      P = { sea: path(D.map(function (r) { return dens(r, true); })), fr: path([frameR]), g: path(g, true), t: path(T) };
      var X = frameR.filter(function (_, i) { return i % 2 === 0; }), Y = frameR.filter(function (_, i) { return i % 2; }), p = 90; v.setWorld(Math.min.apply(null, X) - p, Math.min.apply(null, Y) - p, Math.max.apply(null, X) + p, Math.max.apply(null, Y) + p); flat[cur] = v.s * 1000; out.innerHTML = '<b>' + PJ[cur][0] + '</b><br>' + PJ[cur][2];
    }
    function pick(k) {
      if (k === cur) return; var was = cur; cur = k; v.z = 1;
      if (k !== 'globe') build(); else out.innerHTML = BALL;
      if (!G) return; if (!G.on) G.at(was); G.go(k, was === 'globe' || k === 'globe' ? 1900 : 1200, k === 'globe' ? null : function () { G.show(false); v.draw(); });
    }
    var BALL = '<b>지구본</b><br>빨간 원이 모두 같은 크기예요. 좌우로 끌어 돌려 본 뒤, 투영법을 골라 <b>펼쳐</b> 보세요.', SH = {}; Object.keys(PJ).forEach(function (k) { SH[k] = PJ[k][1]; });
    var v = new View({ ratio: '1.5', maxZoom: 8, label: '세계지도 투영법 비교', drag: function (x, y, e) { return G ? G.drag(x, y, e) : false; }, zoomer: function (f) { return G ? G.zoomer(f) : false; }, paint: function (c) { if (G && G.on) return G.paint(c); if (!P) return; v.fill(P.fr, '#f3ead2'); v.fill(P.sea, '#a9cdea'); v.line(P.g, 'rgba(60,80,110,.28)', .7); v.line(P.fr, '#5a6a80', 1); if (tis) { v.fill(P.t, 'rgba(224,38,94,.42)'); v.line(P.t, '#b3203a', .8); } } });
    var ch = chips([['globe', '🌐 지구본']].concat(Object.keys(PJ).map(function (k) { return [k, PJ[k][0]]; })), cur, pick, '지구본을 돌려 보고 투영법 고르기');
    function plain() { G = null; qsa('.chip-btn', ch)[0].hidden = true; if (cur === 'globe') { cur = 'geo'; ch.set(cur); build(); } v.draw(); }
    v.need(['world'], function () { D = GEO.world; G = Globe(v, D, SH, function (k) { return flat[k] || 1; }, LON); if (!G) return cur === 'globe' ? plain() : (plain(), build()); G.lost = plain; if (cur === 'globe') { v.setWorld(-3200, -1700, 3200, 1700); G.at('globe'); G.show(true); out.innerHTML = BALL; } else { G.at(cur); G.show(false); build(); } });
    return frame('🌍 둥근 지구를 펴는 네 가지 방법', v, [ch, row(toggle('빨간 원 (실제로는 모두 반지름 500 km)', true, function (o) { tis = o; if (G) { G.tis = o; G.skin(); } v.draw(); }))], out);
  };
  W.degree = function () {
    var lat = 35, out = result(), g = el('div', 'deg');
    function dr() { var c = Math.cos(lat * Math.PI / 180), f = 1 - .00669438 * Math.pow(Math.sin(lat * Math.PI / 180), 2), lon = Math.PI / 180 * 6378.137 * c / Math.sqrt(f), la = Math.PI / 180 * 6378.137 * (1 - .00669438) / Math.pow(f, 1.5); g.innerHTML = '<div><b>경도 1°</b><i style="width:' + lon / 112 * 100 + '%"></i><span>' + num(lon, 1) + ' km</span></div><div><b>위도 1°</b><i class="b" style="width:' + la / 112 * 100 + '%"></i><span>' + num(la, 1) + ' km</span></div>'; out.innerHTML = '같은 1°인데 길이가 달라요. 그래서 경위도 좌표에서 버퍼 거리로 <b>50</b>을 넣으면 50 m가 아니라 <b>50도</b>가 돼요!'; }
    var b = el('div', 'w'); b.appendChild(el('div', 'w-title', '📏 1도는 몇 km일까?')); b.appendChild(slider('위도', 0, 85, 1, lat, function (x) { return x + '°'; }, function (x) { lat = x; dr(); }, '위도 바꾸기')); b.appendChild(chips([['0', '적도 0°'], ['34', '스웰렌담 34°'], ['35', '광주 35°'], ['60', '헬싱키 60°']], '35', function (k) { lat = +k; b.querySelector('.rng').set(lat); dr(); })); b.appendChild(g); b.appendChild(out); dr(); return b;
  };

  /* =========================================================
     8. 버퍼와 조건 분석
     ========================================================= */
  W.buffer = function (w) {
    var c5 = { road: [true, 50], school: [!!w.full, 1000], rest: [!!w.full, 500], area: [!!w.full, 100] }, dis = true, D, P, S3 = null, out = result();
    var CK = { road: function (b) { return b[2] <= c5.road[1]; }, school: function (b) { return b[3] <= c5.school[1]; }, rest: function (b) { return b[4] <= c5.rest[1]; }, area: function (b) { return b[5] >= c5.area[1]; } };
    function ok(b) { return (!c5.road[0] || b[2] <= c5.road[1]) && (!c5.school[0] || b[3] <= c5.school[1]) && (!c5.rest[0] || b[4] <= c5.rest[1]) && (!c5.area[0] || b[5] >= c5.area[1]); }
    var v = new View({
      ratio: w.ratio || '1.2', maxZoom: 25, label: '스웰렌담 건물과 버퍼', drag: function (dx, dy, e) { return S3 ? S3.drag(dx, dy, e) : false; }, paint: function (c) {
        if (S3 && S3.T.t) S3.paint(c); else { if (c5.school[0]) B.school(c); if (c5.rest[0]) B.rest(c); if (c5.road[0]) B.road(c); v.line(P.roads, '#7a7440', 1); B.house(c, ok); v.fill(P.sch, '#0f9d58'); v.bar(1); }
        out.innerHTML = '조건을 모두 만족하는 건물 <b style="font-size:1.35em;color:#d3203f">' + num(D.b.filter(ok).length) + '</b> / ' + num(D.b.length) + '개' + (!S3 ? '' : '<br><span class="small">' + (S3.T.on ? !Object.keys(c5).some(function (k) { return c5[k][0]; }) ? '켜 둔 조건이 없어서 모든 건물이 남았어요.' : '막대는 집을 위에서 아래로 꿴 거예요. 켜 둔 필름을 <b>모두 ✓로 통과</b>해야 빨간 집으로 남아요.' : '빨간 점이 남은 집이에요. <b>[층층이 보기]</b>를 누르면 조건마다 한 장씩 벌어져요.') + '</span>');
      }
    });
    var B = {
      school: function () { v.fill(P.sch, 'rgba(240,190,40,.28)'); v.line(P.sch, '#fbeec2', c5.school[1] * 2, null, true); v.fill(P.sch, '#fbeec2'); },
      rest: function (c) { c.fillStyle = 'rgba(225,120,190,.30)'; c.beginPath(); D.rest.forEach(function (r) { var q = v.px(r[0], r[1]), R = c5.rest[1] * v.s; c.moveTo(q[0] + R, q[1]); c.arc(q[0], q[1], R, 0, 7); }); c.fill(); },
      road: function () { if (dis) v.line(P.roads, 'rgba(110,130,225,.42)', c5.road[1] * 2, null, true); else P.rl.forEach(function (p) { v.line(p, 'rgba(110,130,225,.22)', c5.road[1] * 2, null, true); }); },
      house: function (c, f, only) { var r = clamp(v.z * .28, 1, 5); D.b.forEach(function (b) { var y = f(b); if (only && !y) return; var q = v.px(b[0], b[1]); if (q[0] < -5 || q[1] < -5 || q[0] > v.w + 5 || q[1] > v.h + 5) return; c.fillStyle = y ? '#d3203f' : '#a4abb8'; c.fillRect(q[0] - r, q[1] - r, r * 2, r * 2); }); }
    };
    function pins() { // 화면 가운데에서 가까운 집 두 채: 모두 통과한 집, 하나라도 걸린 집
      var use = Object.keys(CK).filter(function (k) { return c5[k][0]; }), best = [null, null], dd = [1e18, 1e18]; if (!use.length) return [];
      D.b.forEach(function (b) { var y = ok(b), i = y ? 0 : 1, m = use.filter(function (k) { return !CK[k](b); }).length; if (!y && use.length > 1 && m === use.length) return; var q = v.px(b[0], b[1]), d = Math.hypot(q[0] - v.w * (y ? .4 : .66), q[1] - v.h * .5); if (d < dd[i]) { dd[i] = d; best[i] = b; } });
      return best.map(function (b, i) { if (!b) return null; var h = { house: !i }; use.forEach(function (k) { h[k] = CK[k](b); }); return { x: b[0], y: b[1], color: i ? '#5a647a' : '#d3203f', hit: h }; }).filter(Boolean);
    }
    if (w.full) S3 = new Stack(v, { items: {
      road: { name: '도로 근처', color: '#5a6fd0', draw: function (c) { B.road(c); v.line(P.roads, '#7a7440', 1); } }, school: { name: '학교 근처', color: '#c9971a', draw: function (c) { B.school(c); v.fill(P.sch, '#0f9d58'); } },
      rest: { name: '식당 근처', color: '#c4569c', draw: function (c) { B.rest(c); } }, area: { name: '넓은 건물', color: '#5a647a', draw: function (c) { var r = clamp(v.z * .28, 1, 5); c.fillStyle = '#5a647a'; D.b.forEach(function (b) { if (!CK.area(b)) return; var q = v.px(b[0], b[1]); c.fillRect(q[0] - r, q[1] - r, r * 2, r * 2); }); } }, house: { name: '남은 집', color: '#d3203f', draw: function (c) { B.house(c, ok, true); } }
    }, order: function () { return ['road', 'school', 'rest', 'area', 'house']; }, on: function (k) { return k === 'house' || c5[k][0]; }, key: function () { return JSON.stringify(c5) + dis; }, pins: pins, tap: '조건을 필름처럼 벌리기' });
    function cond(k, label, min, max, step, unit, tap) {
      var s = slider('', min, max, step, c5[k][1], function (x) { return num(x) + ' ' + unit; }, function (x) { c5[k][1] = x; v.draw(); }); s.querySelector('input').setAttribute('aria-label', label); s.querySelector('label').remove(); s.classList.add('nolabel'); s.style.opacity = c5[k][0] ? 1 : .35;
      var b = el('div', 'cond'); b.appendChild(toggle(label, c5[k][0], function (o) { c5[k][0] = o; s.style.opacity = o ? 1 : .35; v.draw(); }, tap)); b.appendChild(s); return b;
    }
    v.need(['swl'], function () { D = GEO.swl; P = { roads: path(D.roads, true), rl: D.roads.map(function (r) { return path([r], true); }), sch: path(D.schoolRings) }; var X = D.b.map(function (b) { return b[0]; }).sort(function (a, b) { return a - b; }), Y = D.b.map(function (b) { return b[1]; }).sort(function (a, b) { return a - b; }), n = X.length; v.setWorld(X[Math.floor(n * .02)] - 700, Y[Math.floor(n * .01)] - 700, X[Math.floor(n * .96)] + 900, Y[Math.floor(n * .985)] + 700); });
    return frame(w.title || '🏠 살기 좋은 집 찾기 — 조건 바꿔 보기', v, (S3 ? [S3.view, S3.gap] : []).concat([cond('road', '주요 도로에서', 10, 300, 10, 'm 이내', '조건 켜고 끄기'), cond('school', '학교에서', 200, 3000, 100, 'm 이내'), cond('rest', '식당에서', 100, 2000, 100, 'm 이내'), cond('area', '건물 면적', 20, 500, 10, '㎡ 이상'), row(toggle('도로 버퍼 융해(dissolve)', true, function (o) { dis = o; v.draw(); }, '융해 끄고 확대해 보기'))]), out);
  };

  /* =========================================================
     9. DEM · 유역 분할
     ========================================================= */
  function hydro(D) {
    if (D.acc) return D; var w = D.w, h = D.h, n = w * h, z = D.z, f = new Float64Array(n), done = new Uint8Array(n), Q = [], i, x, y;
    function push(i) { Q.push(i); var k = Q.length - 1; while (k) { var p = (k - 1) >> 1; if (f[Q[p]] <= f[Q[k]]) break; var t = Q[p]; Q[p] = Q[k]; Q[k] = t; k = p; } }
    function pop() { var t = Q[0], e = Q.pop(); if (Q.length) { Q[0] = e; var k = 0; for (; ;) { var l = 2 * k + 1, r = l + 1, m = k; if (l < Q.length && f[Q[l]] < f[Q[m]]) m = l; if (r < Q.length && f[Q[r]] < f[Q[m]]) m = r; if (m === k) break; var q = Q[m]; Q[m] = Q[k]; Q[k] = q; k = m; } } return t; }
    for (i = 0; i < n; i++) { x = i % w; y = (i - x) / w; if (!x || !y || x === w - 1 || y === h - 1) { f[i] = z[i]; done[i] = 1; push(i); } }
    var dx = [1, 1, 0, -1, -1, -1, 0, 1], dy = [0, 1, 1, 1, 0, -1, -1, -1];
    while (Q.length) { i = pop(); x = i % w; y = (i - x) / w; for (var k = 0; k < 8; k++) { var a = x + dx[k], b = y + dy[k], j = b * w + a; if (a < 0 || b < 0 || a >= w || b >= h || done[j]) continue; f[j] = Math.max(z[j], f[i] + 1e-4); done[j] = 1; push(j); } }
    var to = new Int32Array(n).fill(-1); for (i = 0; i < n; i++) { x = i % w; y = (i - x) / w; var best = 0; for (k = 0; k < 8; k++) { a = x + dx[k]; b = y + dy[k]; if (a < 0 || b < 0 || a >= w || b >= h) continue; j = b * w + a; var s = (f[i] - f[j]) / (k % 2 ? Math.SQRT2 : 1); if (s > best) { best = s; to[i] = j; } } }
    var ix = Array.from({ length: n }, function (_, i) { return i; }).sort(function (a, b) { return f[b] - f[a]; }), acc = new Float64Array(n).fill(1); ix.forEach(function (i) { if (to[i] >= 0) acc[to[i]] += acc[i]; });
    D.f = f; D.to = to; D.acc = acc; D.ix = ix; return D;
  }
  W.terrain = function (w) {
    var mode = w.mode || 'hill', thr = 60, D, img = document.createElement('canvas'), skin = document.createElement('canvas'), ws = null, out = result(), pt = null, bnd = false;
    var g3 = null, on3 = false, want = false, cv3 = null, raf = 0, drops = null;
    var v = new View({
      ratio: '1.45', maxZoom: 8, label: '백련저수지 주변 지형', click: function (q, e) {
        if (on3) { var r = v.cv.getBoundingClientRect(); q = g3.pick((e.clientX - r.left) * v.w / r.width, (e.clientY - r.top) * v.h / r.height); if (!q) return; }
        var x = Math.floor(q[0]), y = Math.floor(q[1]); if (x < 0 || y < 0 || x >= D.w || y >= D.h) return; var i = y * D.w + x; stopRain();
        if (mode !== 'ws') { pt = [x + .5, y + .5]; out.innerHTML = '이 셀의 고도 <b>' + num(D.z[i] / 10, 1) + ' m</b> · 흘러드는 셀 <b>' + num(D.acc[i]) + '개</b> (약 ' + num(D.acc[i] * 400 / 1e4, 1) + ' ha)'; return v.draw(); }
        var b = i, R = on3 ? 5 : 2; for (var a = -R; a <= R; a++) for (var c = -R; c <= R; c++) { var X = x + a, Y = y + c; if (X >= 0 && Y >= 0 && X < D.w && Y < D.h && D.acc[Y * D.w + X] > D.acc[b]) b = Y * D.w + X; }
        ws = new Uint8Array(D.w * D.h); ws[b] = 1; for (var k = D.ix.length - 1; k >= 0; k--) { var t = D.to[D.ix[k]]; if (t >= 0 && ws[t]) ws[D.ix[k]] = 1; }
        var n = ws.reduce(function (s, e) { return s + e; }, 0); ws.exit = b; pt = [b % D.w + .5, Math.floor(b / D.w) + .5]; render(); out.innerHTML = '출구점으로 모이는 유역 <b>' + num(n * 400 / 1e6, 2) + ' ㎢</b> (' + num(n) + '셀)<br><span class="small">누른 곳 근처에서 물이 가장 많이 모이는 셀로 출구점을 옮겨 계산했어요.</span>';
      },
      drag: function (dx, dy, e) { // 손가락은 좌우 회전만 (위아래는 화면 넘기기)
        if (!on3) return false; g3.yaw -= dx * .008; if (e.pointerType !== 'touch') g3.pitch = clamp(g3.pitch + dy * .006, .25, 1.45); v.draw(); return true;
      },
      zoomer: function (f) { if (!on3) return false; if (f) g3.zoom = clamp(g3.zoom * f, 1, 4); else { g3.zoom = 1; g3.yaw = .4; g3.pitch = .66; } v.draw(); return true; },
      paint: function (c) {
        if (on3) return paint3(c);
        v.W(); c.imageSmoothingEnabled = false; c.drawImage(img, 0, 0); v.S(); if (lake()) v.fill(path([[].concat.apply([], D.water)]), LAKE); if (lake()) v.text('백련저수지', D.lakeAt[0], D.lakeAt[1], { size: 12, color: '#0f4f96', align: 'right', dx: 10, dy: 20 }); if (bnd) v.line(path([[].concat.apply([], D.basin)]), '#ffdf3d', 2.4); if (pt) v.dot(pt[0], pt[1], 5.5, '#e0265e', '#fff'); v.bar(20);
      }
    });
    var LAKE = '#2f8fe0';
    function lake() { return mode !== 'dem' && mode !== 'flow'; }
    /* ----- 3D ----- */
    function tag(c, t, x, y, bg) {
      c.font = '700 12px Pretendard, "Malgun Gothic", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; var W_ = c.measureText(t).width + 14; x = clamp(x, W_ / 2 + 4, v.w - W_ / 2 - 46);
      c.fillStyle = bg; c.beginPath(); if (c.roundRect) c.roundRect(x - W_ / 2, y - 11, W_, 22, 11); else c.rect(x - W_ / 2, y - 11, W_, 22); c.fill(); c.fillStyle = '#fff'; c.fillText(t, x, y + .5);
    }
    function pin(c, x, y, t, color) { var a = g3.project(x, y, 0), b = g3.project(x, y, 15); if (a[0] < 0 || a[0] > v.w || a[1] < 0 || a[1] > v.h) return; c.strokeStyle = color; c.lineWidth = 2; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); c.beginPath(); c.arc(a[0], a[1], 4, 0, 7); c.fillStyle = color; c.fill(); c.lineWidth = 1.4; c.strokeStyle = '#fff'; c.stroke(); tag(c, t, b[0], b[1] - 9, color); }
    function paint3(c) {
      var m = 0, k; if (drops) { m = drops.m; } g3.shade = mode === 'flow' ? .55 : mode === 'dem' ? .3 : 0;
      g3.draw(v.w, v.h, v.d, drops && drops.buf, m);
      if (lake()) pin(c, D.lakeAt[0], D.lakeAt[1], '백련저수지', '#1767b8');
      if (pt) pin(c, pt[0], pt[1], mode === 'ws' ? '출구점' : num(D.z[Math.floor(pt[1]) * D.w + Math.floor(pt[0])] / 10, 1) + ' m', '#e0265e');
      // 북쪽 표시
      var X = 32, Y = 32, nx = Math.sin(g3.yaw) * 15, ny = -Math.cos(g3.yaw) * Math.sin(g3.pitch) * 15;
      c.fillStyle = 'rgba(255,255,255,.9)'; c.beginPath(); c.arc(X, Y, 23, 0, 7); c.fill(); c.lineCap = 'round'; c.lineWidth = 3; c.strokeStyle = '#b8c0d0'; c.beginPath(); c.moveTo(X, Y); c.lineTo(X - nx * .7, Y - ny * .7); c.stroke(); c.strokeStyle = '#e0265e'; c.beginPath(); c.moveTo(X, Y); c.lineTo(X + nx * .7, Y + ny * .7); c.stroke();
      c.font = '800 11px Pretendard, "Malgun Gothic", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#e0265e'; c.fillText('북', X + nx * 1.15, Y + ny * 1.15);
      c.textAlign = 'left'; c.font = '700 11px Pretendard, "Malgun Gothic", sans-serif'; k = '높이 ' + (Math.round(g3.ex * 10) / 10) + '배' + (g3.ex > 1.01 ? ' 과장' : ''); c.fillStyle = 'rgba(255,255,255,.88)'; c.fillRect(8, v.h - 28, c.measureText(k).width + 12, 20); c.fillStyle = '#1c2536'; c.fillText(k, 14, v.h - 17.5);
    }
    function dress() { // 3D 지형에 입힐 그림
      if (!g3) return; var S = 6, c = skin.getContext('2d'); skin.width = D.w * S; skin.height = D.h * S; c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(img, 0, 0, skin.width, skin.height); c.setTransform(S, 0, 0, S, 0, 0);
      if (lake()) { c.fillStyle = LAKE; c.fill(path([[].concat.apply([], D.water)])); }
      if (bnd) { c.strokeStyle = '#ffdf3d'; c.lineWidth = .9; c.lineJoin = 'round'; c.stroke(path([[].concat.apply([], D.basin)])); }
      g3.texture(skin);
    }
    function calm() { return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; }
    function swing(to, ms, end) { // 시점을 부드럽게 옮기기
      cancelAnimationFrame(raf); var a = { yaw: g3.yaw, pitch: g3.pitch, ex: g3.ex, zoom: g3.zoom }, t0 = null; if (calm()) ms = 1;
      (function step(t) {
        if (t && t0 === null) t0 = t; var k = t ? clamp((t - t0) / ms, 0, 1) : 0, e = k * k * (3 - 2 * k); for (var q in to) g3[q] = a[q] + (to[q] - a[q]) * e; v.draw();
        if (k < 1) raf = requestAnimationFrame(step); else if (end) end();
      })();
    }
    function set3(on, still) {
      if (on === want) return; want = on; stopRain();
      if (on && !g3) {
        cv3 = el('canvas', 'map-cv map-gl'); v.box.insertBefore(cv3, v.cv);
        try { g3 = window.GIS3D && GIS3D(cv3, D); } catch (x) { g3 = null; if (window.console) console.error(x); }
        if (!g3) { want = false; cv3.remove(); view.hidden = true; exg.hidden = true; rainB.hidden = true; return out.innerHTML = TX[mode]; }
        cv3.addEventListener('webglcontextlost', function () { stopRain(); cancelAnimationFrame(raf); on3 = want = false; g3 = null; cv3.remove(); show3(); v.draw(); });
        dress();
      }
      if (on && on3) show3(), swing({ yaw: .4, pitch: .66, ex: ex, zoom: 1 }, 800);
      else if (on) { v.home(); on3 = true; show3(); if (still) return v.draw(); g3.yaw = 0; g3.pitch = 1.5; g3.ex = .02; g3.zoom = 1; swing({ yaw: .4, pitch: .66, ex: ex }, 1500); }
      else swing({ yaw: Math.round(g3.yaw / 6.28319) * 6.28319, pitch: 1.5, ex: .02, zoom: 1 }, 800, function () { on3 = false; show3(); v.draw(); });
    }
    function show3() { v.box.classList.toggle('is3d', on3); view.set(on3 ? '3d' : '2d'); exg.hidden = !on3; }
    /* ----- 빗방울: 셀마다 흐름 방향(D.to)을 따라 이동 ----- */
    function stopRain() { if (drops) { cancelAnimationFrame(drops.raf); drops = null; rainB.innerHTML = RAIN; v.draw(); } }
    function rain() {
      if (drops) { stopRain(); out.innerHTML = TX[mode]; return; }
      if (!want) { set3(true); if (!on3) return; }
      var N = 1500, P = [], cells = [], inN = 0, got = 0, use = mode === 'ws' && ws, t0 = null, me = drops = { buf: new Float32Array(N * 5), m: 0, raf: 0 }, i;
      if (use) ws.forEach(function (e, j) { if (e) cells.push(j); });
      for (i = 0; i < N; i++) { var c = use && i % 5 < 2 ? cells[Math.floor(Math.random() * cells.length)] : Math.floor(Math.random() * D.z.length), k = use && !ws[c] ? 0 : 1; inN += k; P.push({ i: c, t: -Math.random() * 2.4 - .7, k: k }); }
      rainB.innerHTML = '⏹ 비 그치기';
      out.innerHTML = use ? '유역 안 빗방울 <b>' + num(inN) + '개</b> 중 출구점 도착 <b class="got">0</b>개' : '빗방울이 골짜기로 모여 <b>같은 길</b>로 흘러요. 방울이 커지는 곳이 물이 많이 모이는 곳이에요.';
      var last = 0; me.raf = requestAnimationFrame(function step(t) {
        if (t0 === null) { t0 = last = t; } var dt = Math.min((t - last) / 1000, .05), m = 0, left = 0, B = me.buf; last = t;
        P.forEach(function (p) {
          if (p.end) return; p.t += dt; left++; if (p.t < -.7) return;
          var a = p.i, x = a % D.w + .5, y = Math.floor(a / D.w) + .5, z = g3.up(a);
          if (p.t < 0) z += -p.t * 60; // 하늘에서 떨어지는 중
          else {
            for (; ;) {
              var b = D.to[p.i]; if (b < 0 || use && p.i === ws.exit) { p.end = true; if (use && p.i === ws.exit) got++; return; }
              var L = Math.abs(b - p.i) === 1 || Math.abs(b - p.i) === D.w ? 1 : 1.414, d = L / 34; if (p.t < d) break; p.t -= d; p.i = b;
            }
            a = p.i; var f = p.t / d, x1 = b % D.w + .5, y1 = Math.floor(b / D.w) + .5; x = a % D.w + .5; y = Math.floor(a / D.w) + .5; x += (x1 - x) * f; y += (y1 - y) * f; z = g3.height(x, y);
          }
          B[m * 5] = x; B[m * 5 + 1] = y; B[m * 5 + 2] = z; B[m * 5 + 3] = (p.t < 0 ? 4 : 4 + Math.log(D.acc[p.i]) * .75) * Math.min(1.25, v.w / 620 + .35); B[m * 5 + 4] = p.k; m++;
        });
        me.m = m; if (use) { var o = out.querySelector('.got'); if (o) o.textContent = num(got); } v.draw();
        if (left) me.raf = requestAnimationFrame(step); else { drops = null; rainB.innerHTML = RAIN; if (use) out.innerHTML = '유역 안에 떨어진 빗방울 <b>' + num(inN) + '개가 모두</b> 출구점에 도착했어요.<br><span class="small">회색 방울은 유역 밖에 떨어져 다른 곳으로 흘러갔어요.</span>'; }
      });
    }
    function render() {
      var W_ = D.w, H = D.h, c = img.getContext('2d'), I = c.createImageData(W_, H), lo = 1e9, hi = -1e9; D.z.forEach(function (z) { if (z < lo) lo = z; if (z > hi) hi = z; });
      var T = [[70, 130, 95], [168, 196, 120], [236, 216, 150], [186, 132, 88], [245, 240, 235]];
      for (var y = 0; y < H; y++) for (var x = 0; x < W_; x++) {
        var i = y * W_ + x, z = function (a, b) { return D.z[clamp(b, 0, H - 1) * W_ + clamp(a, 0, W_ - 1)] / 10; }, t = (D.z[i] - lo) / (hi - lo) * 3.999, k = Math.floor(t), f = t - k, C = [0, 1, 2].map(function (q) { return T[k][q] + (T[k + 1][q] - T[k][q]) * f; });
        var gx = (z(x + 1, y) - z(x - 1, y)) / 40, gy = (z(x, y + 1) - z(x, y - 1)) / 40, sl = Math.sqrt(gx * gx + gy * gy + 1), s = clamp((gx * .5 + gy * .5 + .7071) / sl, 0, 1);
        if (mode === 'dem') C = [0, 1, 2].map(function () { return (D.z[i] - lo) / (hi - lo) * 255; }); else { var q = .45 + s * .75; C = C.map(function (e) { return e * q; }); }
        if (mode === 'flow') { var a = Math.log(D.acc[i]) / Math.log(12000); C = [245 - 235 * a, 248 - 190 * a, 255 - 85 * a]; }
        if ((mode === 'stream' || mode === 'ws') && D.acc[i] >= thr) C = [20, 80, 220]; else if (mode === 'ws' && ws && ws[i]) C = [C[0] * .45 + 125, C[1] * .45 + 50, C[2] * .45 + 90];
        I.data[i * 4] = C[0]; I.data[i * 4 + 1] = C[1]; I.data[i * 4 + 2] = C[2]; I.data[i * 4 + 3] = 255;
      } c.putImageData(I, 0, 0); dress(); v.draw();
    }
    var TX = { dem: '밝을수록 높은 곳이에요. 땅을 눌러 셀의 고도를 확인해 보세요.', hill: '음영을 넣으면 산과 골짜기가 눈에 보여요. 땅을 눌러 고도를 확인해 보세요.', flow: '진할수록 물이 많이 모이는 셀이에요. 골짜기를 따라 선이 이어져요.', stream: '모인 셀 수가 기준 이상인 곳만 하천으로 정했어요. 기준을 바꿔 보세요.', ws: '파란 하천 위의 한 점(출구점)을 눌러 보세요. 그 점으로 물이 모이는 땅이 칠해져요.' };
    var ex = 1.5, RAIN = '🌧️ 비 내리기', th = slider('하천 기준', 10, 500, 10, thr, function (x) { return x + '셀'; }, function (x) { thr = x; render(); }); th.hidden = true;
    var view = chips([['3d', '🏔️ 3D'], ['2d', '🗺️ 위에서']], '2d', function (k) { set3(k === '3d'); }, '3D 지형을 좌우로 끌어 돌려 보기', '보기');
    var exg = slider('높이 과장', 1, 3, .5, ex, function (x) { return x + '배'; }, function (x) { ex = x; if (want) { cancelAnimationFrame(raf); g3.ex = x; v.draw(); } }); exg.hidden = true;
    var rainB = el('button', 'chip-btn', RAIN); rainB.type = 'button'; rainB.setAttribute('data-tap', '비를 내려 물길 보기'); rainB.addEventListener('click', rain);
    var turn = el('div', 'map-turn', '<button type="button" aria-label="왼쪽으로 돌리기">↺</button><button type="button" aria-label="오른쪽으로 돌리기">↻</button>');
    qsa('button', turn).forEach(function (b, j) { b.onclick = function () { if (want) swing(g3.ex < ex ? { yaw: g3.yaw + (j ? -.785 : .785), pitch: .66, ex: ex } : { yaw: g3.yaw + (j ? -.785 : .785) }, 450); }; }); v.box.appendChild(turn);
    v.need(['dem'], function () {
      D = hydro(GEO.dem); D.lakeAt = [0, 1].map(function (k) { return D.water.reduce(function (s, p) { return s + p[k]; }, 0) / D.water.length; });
      img.width = D.w; img.height = D.h; v.setWorld(0, 0, D.w, D.h); render(); out.innerHTML = TX[mode]; th.hidden = mode !== 'stream' && mode !== 'ws'; if (w.start3d) set3(true, true);
    });
    return frame('⛰️ 물이 모이는 길 찾기 — 백련저수지 유역', v, [view, chips([['dem', '① DEM'], ['hill', '② 음영기복'], ['flow', '③ 흐름 누적'], ['stream', '④ 하천 추출'], ['ws', '⑤ 유역 클릭']], mode, function (k) { stopRain(); mode = k; pt = null; ws = null; th.hidden = k !== 'stream' && k !== 'ws'; render(); out.innerHTML = TX[k]; }, '단계 차례로 누르기'), row(rainB, toggle('실습 자료의 유역 경계', false, function (o) { bnd = o; dress(); v.draw(); })), th, exg], out);
  };

  /* =========================================================
     9-2. 웅덩이 메우기 (설명용 작은 지형)
     ========================================================= */
  W.sink = function () {
    var GW = 9, GH = 8, raw = [], fil = [], cur = [], yaw = .32, raf = 0, dr = null, filled = false, out = result(), x, y;
    for (y = 0; y < GH; y++) for (x = 0; x < GW; x++) raw.push(7.4 - y * .55 + Math.abs(x - 4) * .7);
    [[4, 3, 1.9], [4, 4, 1.5], [3, 4, 1.6], [5, 3, 1.7]].forEach(function (p) { raw[p[1] * GW + p[0]] -= p[2]; });
    function nb(i, f) { var X = i % GW, Y = (i - X) / GW; for (var b = -1; b <= 1; b++) for (var a = -1; a <= 1; a++) if ((a || b) && X + a >= 0 && X + a < GW && Y + b >= 0 && Y + b < GH) f((Y + b) * GW + X + a, a && b ? Math.SQRT2 : 1); }
    // 아래 가장자리(출구)로 물이 빠질 때까지 메움
    fil = raw.map(function (z, i) { return i === (GH - 1) * GW + 4 ? z : 99; });
    for (var go = true; go;) { go = false; fil.forEach(function (z, i) { nb(i, function (j) { var t = Math.max(raw[i], fil[j] + .06); if (t < fil[i] - 1e-9) { fil[i] = t; go = true; } }); }); }
    cur = raw.slice();
    function down(i) { var best = 0, to = -1; nb(i, function (j, L) { var s = (cur[i] - cur[j]) / L; if (s > best) { best = s; to = j; } }); return to; }
    // 끝까지 돌려도 지형이 상자 밖으로 나가지 않도록 가장 높은 곳과 낮은 곳을 미리 구함 [위, 아래]
    var EXT = [0, 0];
    for (var g = -.6; g < .61; g += .1) raw.forEach(function (z, i) {
      for (var c = 0; c < 4; c++) { var t = ((i % GW + c % 2 - GW / 2) * Math.sin(g) + (Math.floor(i / GW) + (c >> 1) - GH / 2) * Math.cos(g)) * .84; EXT[0] = Math.min(EXT[0], t - (Math.max(z, fil[i]) - 5) * .46); EXT[1] = Math.max(EXT[1], t - (1.4 - 5) * .46); }
    });
    var v = new View({
      ratio: window.innerWidth < 860 ? '1.3' : '1.75', zoom: false, fixed: true, label: '웅덩이가 있는 작은 지형',
      drag: function (dx) { yaw = clamp(yaw - dx * .008, -.6, .6); v.draw(); return true; },
      paint: function (c) {
        var s = Math.min(v.w / 12.4, (v.h - 24) / (EXT[1] - EXT[0])), sa = Math.sin(yaw), ca = Math.cos(yaw), P = .84, Q = .46, ox = v.w / 2, oy = 5 - EXT[0] * s;
        function px(x, y, z) { var a = x - GW / 2, b = y - GH / 2; return [ox + (a * ca - b * sa) * s, oy + (a * sa + b * ca) * s * P - (z - 5) * s * Q]; }
        function quad(p, col) { c.beginPath(); p.forEach(function (q, k) { if (k) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); }); c.closePath(); c.fillStyle = col; c.fill(); c.strokeStyle = 'rgba(40,50,60,.28)'; c.lineWidth = .8; c.stroke(); }
        function col(z, k) { var t = clamp((z - 2) / 7, 0, 1); return 'rgb(' + [96 + 120 * t, 150 + 40 * t, 96 + 40 * t].map(function (e) { return Math.round(e * k); }) + ')'; }
        function block(X, Y, a, b, top, side, side2) { // a → b 높이의 기둥
          var A = [[X, Y], [X + 1, Y], [X + 1, Y + 1], [X, Y + 1]], f = function (i, z) { return px(A[i][0], A[i][1], z); };
          if (sa > 0) quad([f(1, a), f(2, a), f(2, b), f(1, b)], side2); else quad([f(3, a), f(0, a), f(0, b), f(3, b)], side2);
          quad([f(2, a), f(3, a), f(3, b), f(2, b)], side); quad([f(0, b), f(1, b), f(2, b), f(3, b)], top);
        }
        var ord = raw.map(function (_, i) { return i; }).sort(function (a, b) { var f = function (i) { return i % GW * sa + Math.floor(i / GW) * ca; }; return f(a) - f(b); });
        ord.forEach(function (i) {
          var X = i % GW, Y = Math.floor(i / GW), z = raw[i]; var wet = fil[i] > z + .2; block(X, Y, 1.4, z, wet && !filled ? '#8d5a3c' : col(z, 1), col(z, .8), col(z, .66));
          if (cur[i] > z + .01) block(X, Y, z, cur[i], '#ffc93c', '#e6a817', '#c98e0c');
        });
        (dr || []).forEach(function (d) { // 물방울은 웅덩이 속에서도 보이게 맨 위에 그림
            if (!(d.x > 0) || d.t < -.5 || d.end === 1) return; var q = px(d.x, d.y, d.z + .28); c.beginPath(); c.arc(q[0], q[1], s * .19, 0, 7); c.fillStyle = '#1d5fe0'; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 1.3; c.stroke();
        });
        var e = px(4.5, GH + .1, raw[(GH - 1) * GW + 4]); c.font = '800 12px Pretendard, "Malgun Gothic", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 3; c.strokeStyle = '#fff'; c.strokeText('▼ 출구', e[0], e[1] + 10); c.fillStyle = '#e0265e'; c.fillText('▼ 출구', e[0], e[1] + 10);
      }
    });
    function rain() {
      cancelAnimationFrame(raf); var N = 16, S = [], n = 0, lost = 0, exit = (GH - 1) * GW + 4, last = null;
      for (var k = 0; k < N; k++) { var i = Math.floor(k / 9) * GW + k % 9; S.push({ i: i, t: -.5 - k * .09 }); } dr = S; out.innerHTML = '빗방울이 가장 가파른 이웃 칸으로 흘러요…';
      raf = requestAnimationFrame(function step(t) {
        var dt = last === null ? 0 : Math.min((t - last) / 1000, .05), move = 0; last = t;
        S.forEach(function (d) {
          if (d.end) return; move++; d.t += dt; var a = d.i, X = a % GW + .5, Y = Math.floor(a / GW) + .5; d.x = X; d.y = Y; d.z = cur[a] + Math.max(0, -d.t * 8); if (d.t < 0) return;
          if (d.to == null) d.to = down(a); if (a === exit) { d.end = 1; n++; d.x = -9; return; } if (d.to < 0) { d.end = 2; lost++; d.x += (lost % 3 - 1) * .24; d.y += (Math.floor(lost / 3) % 3 - 1) * .24; return; }
          var f = Math.min(1, d.t / .26); d.x += (d.to % GW + .5 - X) * f; d.y += (Math.floor(d.to / GW) + .5 - Y) * f; d.z = cur[Math.floor(d.y) * GW + Math.floor(d.x)]; if (f >= 1) { d.i = d.to; d.to = null; d.t = 0; }
        });
        v.draw(); if (move) raf = requestAnimationFrame(step); else { out.innerHTML = '빗방울 ' + N + '개 중 <b>' + n + '개</b>가 출구로 나갔어요. ' + (lost ? '<b>' + lost + '개</b>는 웅덩이에 갇혔어요!' : '물길이 끝까지 이어졌어요.'); }
      });
    }
    function fill(on) {
      cancelAnimationFrame(raf); dr = null; filled = on; var a = cur.slice(), b = on ? fil : raw, t0 = null;
      out.innerHTML = on ? '<b>노란 칸</b>이 메운 높이예요. 물이 넘어갈 만큼만 올려요. 다시 비를 내려 보세요.' : '<b>갈색 칸</b>이 움푹 파인 원본 DEM이에요.';
      raf = requestAnimationFrame(function step(t) { if (t0 === null) t0 = t; var k = clamp((t - t0) / 900, 0, 1); cur = a.map(function (z, i) { return z + (b[i] - z) * k; }); v.draw(); if (k < 1) raf = requestAnimationFrame(step); else cur = b.slice(); });
    }
    var rb = el('button', 'chip-btn', '🌧️ 비 내리기'); rb.type = 'button'; rb.setAttribute('data-tap', '비를 내려 보기'); rb.addEventListener('click', function () { cur = (filled ? fil : raw).slice(); rain(); });
    out.style.minHeight = '4em';
    v.need([], function () { v.setWorld(0, 0, 10, 10); out.innerHTML = '<b>갈색 칸</b>이 움푹 파인 원본 DEM이에요. 비를 내려 보세요.'; });
    return frame('🕳️ 웅덩이를 메우면 달라지는 것 <span class="small muted">(설명용으로 만든 지형)</span>', v, [row(rb), chips([['0', '원본 DEM'], ['1', '웅덩이 메우기']], '0', function (k) { fill(k === '1'); }, '웅덩이를 메우고 다시 비 내리기')], out);
  };

  /* =========================================================
     10. IDW 보간
     ========================================================= */
  W.idw = function () {
    var n = 100, p = 2, show = 'est', D, pts = [], G, seed = 7, img = document.createElement('canvas'), out = result();
    var g3 = null, on3 = false, want = false, cv3 = null, raf = 0, raf2 = 0, H3 = null, skin = document.createElement('canvas'), EX = 1.5;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    function sample() { pts = []; for (var i = 0; i < n; i++) { var x = Math.floor(rnd() * D.w), y = Math.floor(rnd() * D.h); pts.push([x + .5, y + .5, D.z[y * D.w + x] / 10]); } calc(); }
    function calc() {
      var W_ = D.w, H = D.h; G = new Float32Array(W_ * H); var step = 2, e = 0, m = 0;
      for (var y = 0; y < H; y += step) for (var x = 0; x < W_; x += step) {
        var d = pts.map(function (q) { var a = q[0] - x - 1, b = q[1] - y - 1; return [a * a + b * b, q[2]]; }); if (d.length > 12) d = d.sort(function (a, b) { return a[0] - b[0]; }).slice(0, 12);
        var s = 0, t = 0; d.forEach(function (q) { var k = 1 / Math.pow(Math.max(q[0], .05), p / 2); s += k; t += k * q[1]; }); var g = t / s;
        for (var a = 0; a < step; a++) for (var b = 0; b < step; b++) if (y + a < H && x + b < W_) { var i = (y + a) * W_ + x + b; G[i] = g; e += Math.pow(g - D.z[i] / 10, 2); m++; }
      } render(Math.sqrt(e / m)); if (on3) { posts(); melt(400); }
    }
    var last; function render(r) {
      if (r != null) last = r; var c = img.getContext('2d'), I = c.createImageData(D.w, D.h); for (var i = 0; i < G.length; i++) { var h = (show === 'est' ? G[i] : D.z[i] / 10), t = clamp((h - 30) / 616, 0, 1) * 255; I.data[i * 4] = I.data[i * 4 + 1] = I.data[i * 4 + 2] = t; I.data[i * 4 + 3] = 255; } c.putImageData(I, 0, 0); if (r == null && on3) melt(900); v.draw();
      var z = pts.map(function (q) { return q[2]; }).sort(function (a, b) { return a - b; }), mean = z.reduce(function (a, b) { return a + b; }, 0) / z.length, L = z.length; out.innerHTML = '추정 오차(RMSE) <b>' + num(last, 1) + ' m</b><br><span class="small">표본 ' + L + '개 · 평균 ' + num(mean, 1) + ' · 중앙값 ' + num(L % 2 ? z[(L - 1) / 2] : (z[L / 2] + z[L / 2 - 1]) / 2, 1) + ' · 최소 ' + num(z[0], 1) + ' · 최대 ' + num(z[L - 1], 1) + ' m</span>';
    }
    var v = new View({ ratio: '1.45', zoom: false, fixed: true, label: '고도 보간 지도', drag: function (dx, dy, e) { if (!on3) return false; g3.yaw -= dx * .008; if (e.pointerType !== 'touch') g3.pitch = clamp(g3.pitch + dy * .006, .2, 1.45); v.draw(); return true; },
      paint: function (c) { if (on3) return paint3(c); v.W(); c.imageSmoothingEnabled = false; c.drawImage(img, 0, 0); v.S(); if (n <= 300) pts.forEach(function (q) { v.dot(q[0], q[1], n > 100 ? 1.8 : 3, '#ff5a36', '#fff'); }); } });
    /* ----- 3D: 표본 기둥을 세우고 그 위에 추정한 곡면을 천막처럼 씌움 ----- */
    function goal() { // 지금 보여 줄 표면(0.1 m). 추정값은 2×2셀 묶음 사이를 이어 매끈하게
      if (show === 'real') return Float32Array.from(D.z);
      var o = new Float32Array(D.w * D.h), at = function (x, y) { return G[Math.min(y * 2, D.h - 1) * D.w + Math.min(x * 2, D.w - 1)]; }, X = Math.ceil(D.w / 2) - 1, Y = Math.ceil(D.h / 2) - 1;
      for (var y = 0; y < D.h; y++) for (var x = 0; x < D.w; x++) {
        var u = clamp((x - .5) / 2, 0, X), w = clamp((y - .5) / 2, 0, Y), i = Math.floor(u), j = Math.floor(w), f = u - i, g = w - j, i1 = Math.min(i + 1, X), j1 = Math.min(j + 1, Y);
        o[y * D.w + x] = 10 * ((at(i, j) * (1 - f) + at(i1, j) * f) * (1 - g) + (at(i, j1) * (1 - f) + at(i1, j1) * f) * g);
      } return o;
    }
    var RAMP = [[0, 86, 142, 84], [.25, 158, 186, 104], [.5, 226, 205, 134], [.75, 184, 140, 98], [1, 250, 248, 244]];
    function dress() { // 높이에 따라 초록 → 노랑 → 갈색 → 흰색
      var c = skin.getContext('2d'), I = c.createImageData(D.w, D.h);
      for (var i = 0; i < H3.length; i++) { var t = clamp((H3[i] / 10 - 30) / 616, 0, 1), k = Math.min(3, Math.floor(t * 4)), f = t * 4 - k; for (var j = 0; j < 3; j++) I.data[i * 4 + j] = RAMP[k][j + 1] * (1 - f) + RAMP[k + 1][j + 1] * f; I.data[i * 4 + 3] = 255; }
      c.putImageData(I, 0, 0); g3.texture(skin);
    }
    function posts() { g3.posts(pts, n > 300 ? 4 : n > 100 ? 6 : 9, n > 300 ? .22 : n > 100 ? .35 : .55); }
    function calm() { return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; }
    function run(ms, f, end, slot) { // 0 → 1로 부드럽게
      var t0 = null; if (calm()) ms = 1; function set(id) { if (slot) raf2 = id; else raf = id; }
      cancelAnimationFrame(slot ? raf2 : raf); set(requestAnimationFrame(function step(t) { if (!g3) return; if (t0 === null) t0 = t; var k = clamp((t - t0) / ms, 0, 1); f(k * k * (3 - 2 * k)); v.draw(); if (k < 1) set(requestAnimationFrame(step)); else if (end) end(); }));
    }
    function melt(ms) { var a = H3, b = goal(); run(ms, function (e) { H3 = new Float32Array(b.length); for (var i = 0; i < b.length; i++) H3[i] = a[i] + (b[i] - a[i]) * e; g3.heights(H3); dress(); }, null, true); }
    function to(q, ms, end) { var a = {}, k; for (k in q) a[k] = g3[k]; run(ms, function (e) { for (var k in q) g3[k] = a[k] + (q[k] - a[k]) * e; }, end); }
    function tent(on) { if (!want) return; cov.off = !on; cov.set(on); var q = { cover: on ? 1 : 0, pale: on ? 0 : 1, grow: 1, ex: EX }; if (g3.grow < 1) { q.yaw = .4; q.pitch = .56; } to(q, 1300); }
    function show3() { v.box.classList.toggle('is3d', on3); view.set(on3 ? '3d' : '2d'); cov.hidden = !on3; }
    function set3(on) {
      if (on === want) return; want = on;
      if (on && !g3) {
        cv3 = el('canvas', 'map-cv map-gl'); v.box.insertBefore(cv3, v.cv);
        try { g3 = window.GIS3D && GIS3D(cv3, D); } catch (x) { g3 = null; if (window.console) console.error(x); }
        if (!g3) { want = false; cv3.remove(); view.hidden = true; return; }
        cv3.addEventListener('webglcontextlost', function () { cancelAnimationFrame(raf); cancelAnimationFrame(raf2); on3 = want = false; g3 = null; cv3.remove(); show3(); v.draw(); });
      }
      if (on && on3) { show3(); cov.off = false; cov.set(true); to({ yaw: .4, pitch: .56, cover: 1, pale: 0, grow: 1 }, 900); }
      else if (on) {
        cancelAnimationFrame(raf2); on3 = true; show3(); cov.off = false; cov.set(true); H3 = goal(); g3.heights(H3); dress(); posts(); g3.yaw = 0; g3.pitch = 1.5; g3.ex = EX; g3.shade = .6; g3.cover = g3.pale = g3.grow = 0;
        to({ yaw: .4, pitch: .56, pale: 1 }, 900, function () { to({ grow: 1 }, 900, function () { to({}, 500, function () { tent(true); }); }); });
      } else to({ yaw: Math.round(g3.yaw / 6.28319) * 6.28319, pitch: 1.5, cover: 0, pale: 0, grow: 0 }, 800, function () { cancelAnimationFrame(raf2); on3 = false; show3(); v.draw(); });
    }
    function paint3(c) {
      g3.dots = n > 300 ? 1 - g3.cover : 1; g3.draw(v.w, v.h, v.d); var k = '높이 ' + EX + '배 과장'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.font = '700 11px Pretendard, "Malgun Gothic", sans-serif'; c.fillStyle = 'rgba(255,255,255,.88)'; c.fillRect(8, v.h - 28, c.measureText(k).width + 12, 20); c.fillStyle = '#1c2536'; c.fillText(k, 14, v.h - 17.5);
    }
    var view = chips([['3d', '🏔️ 3D'], ['2d', '🗺️ 위에서']], '2d', set3k, '3D로 기둥과 곡면 보기', '보기'); function set3k(k) { set3(k === '3d'); }
    var cov = chips([[true, '⛺ 곡면 씌우기'], [false, '📍 기둥만 보기']], true, function (k) { tent(k); }); cov.hidden = true;
    var turn = el('div', 'map-turn', '<button type="button" aria-label="왼쪽으로 돌리기">↺</button><button type="button" aria-label="오른쪽으로 돌리기">↻</button>'); turn.style.top = '8px';
    qsa('button', turn).forEach(function (b, j) { b.onclick = function () { if (want) to({ yaw: g3.yaw + (j ? -.785 : .785), pitch: .56, grow: 1, cover: cov.off ? 0 : 1, pale: cov.off ? 1 : 0 }, 500); }; }); v.box.appendChild(turn);
    v.need(['dem'], function () { D = GEO.dem; skin.width = D.w; skin.height = D.h; img.width = D.w; img.height = D.h; v.setWorld(0, 0, D.w, D.h); sample(); });
    var b = el('button', 'chip-btn', '🎲 표본 다시 뽑기'); b.type = 'button'; b.onclick = function () { sample(); };
    return frame('🎯 점 몇 개로 땅 모양 추정하기 (IDW)', v, [row(view, cov), chips([['10', '10개'], ['30', '30개'], ['100', '100개'], ['300', '300개'], ['1000', '1,000개']], '100', function (k) { n = +k; sample(); }, '표본 수 늘리기', '표본'), slider('거리 지수 p', .5, 6, .5, p, function (x) { return x.toFixed(1); }, function (x) { p = x; calc(); }, '가까운 점의 힘 조절'), row(chips([['est', '추정한 지도'], ['real', '실제 DEM']], 'est', function (k) { show = k; render(); }, '실제와 비교하기'), b)], out);
  };

  /* =========================================================
     11. 테이블 결합
     ========================================================= */
  W.join = function () {
    var a = 'd_key', b = 'sgg', D, out = result();
    var v = new View({ ratio: '1 / 1.02', maxZoom: 10, label: '결합 결과 지도', click: function (q) { var f = D.filter(function (f) { return v.hit(f.p, q[0], q[1]); })[0]; v.say(f ? '<b>' + f.n + '</b><br>결합된 취약성: ' + (val(f) == null ? 'NULL' : val(f).toFixed(3)) + (val(f) != null && val(f) !== f.v[3] ? '<br>⚠️ 원래 값 ' + f.v[3].toFixed(3) : '') : ''); }, paint: function () { D.forEach(function (f) { var x = val(f); v.fill(f.p, x == null ? '#e3e6ec' : RAMP.Blues[clamp(Math.floor((x - .26) / .0885), 0, 4)]); v.line(f.p, 'rgba(70,80,95,.5)', .5); }); } });
    function first(k) { for (var i = 0; i < D.length; i++) if (D[i].s === k) return D[i].v[3]; }
    function val(f) { if (a === 'd_key' && b === 'sgg') return f.v[3]; if (a === 'SIDO' && b === 'sido') return first(f.s); return a === 'SIDO' && b === 'sgg' ? (D.filter(function (g) { return g.n === f.s; })[0] || { v: [] }).v[3] : null; }
    function upd() { v.say(''); var n = D.filter(function (f) { return val(f) != null; }).length, bad = D.filter(function (f) { return val(f) != null && val(f) !== f.v[3]; }).length; out.innerHTML = '값이 붙은 시군구 <b>' + n + '</b> / ' + D.length + (bad ? '<br>⚠️ 그중 <b>' + bad + '곳은 틀린 값</b>이에요. ' + (b === 'sgg' ? '광역시 이름이 든 행이 그 안의 군에도 붙었어요.' : '같은 시도에 행이 여러 개인데 그중 한 행만 모두에게 붙었어요.') + ' 오류 메시지가 없어서 더 위험해요!' : n === D.length ? '<br>✅ 모든 시군구가 자기 값과 1:1로 짝지어졌어요.' : '<br>❌ 짝이 맞지 않아 NULL이 생겼어요. 두 필드에 <b>같은 값</b>이 들어 있는지 확인하세요.'); v.draw(); }
    v.need(['sgg'], function () { D = GEO.sgg.f.map(function (f) { return { n: f.n, s: f.s, v: f.v, p: path(f.r) }; }); v.setWorld(0, 0, GEO.sgg.w, GEO.sgg.h); upd(); });
    return frame('🔗 어떤 필드로 짝지을까?', v, [chips([['d_key', 'd_key (시군구 이름)'], ['SIDO', '시도 이름']], a, function (k) { a = k; upd(); }, '대상 필드 고르기', '지도 쪽'), chips([['sgg', 'sgg'], ['SGGCode', 'SGGCode'], ['sido', 'sido']], b, function (k) { b = k; upd(); }, '결합 필드 고르기', 'CSV 쪽')], out);
  };

  /* =========================================================
     12. 함평군 · PNU · 수혜구역
     ========================================================= */
  W.ham = function (w) {
    var on = { gun: 1, myeon: 1, ri: 0, farm: !!w.all, mine: !!w.all }, D, P, S3, out = result('지도를 눌러 어느 면, 어느 리인지 확인해 보세요.');
    var v = new View({
      ratio: '1 / 1.02', maxZoom: 14, label: '함평군 지도', drag: function (dx, dy, e) { return S3.drag(dx, dy, e); }, click: function (q) { if (S3.T.t) return; var g = function (k) { return P[k].filter(function (f) { return v.hit(f.p, q[0], q[1]); })[0]; }, m = g('myeon'); if (!m) return v.say(''); var r = g('ri'), i = P.mine.filter(function (f) { return v.hit(f.p, q[0], q[1]); })[0]; v.say('<b>함평군 ' + m.n + (r ? ' ' + r.n : '') + '</b><br>농업진흥지역 ' + (v.hit(P.farm, q[0], q[1]) ? '⭕ 안쪽' : '❌ 바깥') + (i ? '<br>광산: ' + (i.n || '광종 미기재') : '')); },
      paint: function () {
        if (S3.T.t) return S3.paint(v.ctx);
        if (on.farm) L.farm(); if (on.mine) L.mine(); if (on.ri) L.ri(); if (on.myeon) L.myeon(); if (on.gun) L.gun(); if (on.myeon) L.names(); v.bar(10);
      }
    });
    var L = {
      farm: function () { v.fill(P.farm, 'rgba(70,140,80,.6)'); },
      mine: function () { P.mine.forEach(function (f) { v.fill(f.p, 'rgba(240,150,30,.65)'); v.line(f.p, '#a85d00', 1.2); if (f.n) v.text(f.n, f.c[0], f.c[1], { size: 10.5, color: '#7a4200' }); }); },
      ri: function () { P.ri.forEach(function (f) { v.line(f.p, '#7b8596', .8, [3, 3]); if (v.z > 2.4) v.text(f.n, f.c[0], f.c[1], { size: 10, color: '#6b7486', bold: false }); }); },
      myeon: function () { P.myeon.forEach(function (f) { v.line(f.p, '#333d4f', 1.2); }); }, gun: function () { v.line(P.gun, '#111827', 2.6); },
      names: function () { P.myeon.forEach(function (f) { v.text(f.n, f.c[0], f.c[1], { size: 12, color: '#fff', bcolor: '#3a4456', bw: 6 }); }); }
    };
    S3 = new Stack(v, { items: { gun: { name: '군 경계', color: '#111827', draw: L.gun }, myeon: { name: '면 경계', color: '#4b5870', draw: function () { L.myeon(); L.names(); } }, ri: { name: '리 경계', color: '#8a94a6', draw: L.ri }, mine: { name: '광산', color: '#c97a12', draw: L.mine }, farm: { name: '농업진흥지역', color: '#3f8a4c', draw: L.farm } }, order: function () { return ['gun', 'myeon', 'ri', 'mine', 'farm']; }, on: function (k) { return on[k]; }, tap: '층층이 벌려 보기', shown: function (o) { v.say(''); out.innerHTML = o ? '위에서 아래로 내려다보며 어떤 층끼리 겹치는지 견주어 보세요. 단추를 끄면 그 층은 점선 테두리만 남아요.' : '지도를 눌러 어느 면, 어느 리인지 확인해 보세요.'; } });
    v.need(['ham'], function () { D = GEO.ham; var f = function (x) { return { n: x.n, c: x.c, p: path(x.r) }; }; P = { gun: path(D.gun), myeon: D.myeon.map(f), ri: D.ri.map(f), mine: D.mine.map(f), farm: path(D.farm) }; v.setWorld(-60, -60, D.w + 60, D.h + 60); });
    return frame('🗺️ 함평군 레이어 쌓기', v, [S3.view, S3.gap, row(toggle('군 경계', 1, function (o) { on.gun = o; v.draw(); }), toggle('면 경계 (9)', 1, function (o) { on.myeon = o; v.draw(); }), toggle('리 경계 (104)', 0, function (o) { on.ri = o; v.draw(); }, '리 경계 켜기')), row(toggle('농업진흥지역', on.farm, function (o) { on.farm = o; v.draw(); }, '농업진흥지역 켜기'), toggle('광산', on.mine, function (o) { on.mine = o; v.draw(); })), el('p', 'small muted', '⭐ 크게 확대하면 리 이름이 나타나요. (축척 기반 라벨)')], out);
  };
  W.pnu = function () {
    var P = [['시도', 2, '#fbd0b0'], ['시군구', 3, '#c9dcf7'], ['읍면동', 3, '#cdebcf'], ['리', 2, '#d9d0f5'], ['대장', 1, '#dfe3ea'], ['본번', 4, '#e4f0a8'], ['부번', 4, '#ecc9a0']], NM = { '46': '전라남도', '860': '함평군', '360': '나산면' };
    var b = el('div', 'w'), i = el('input', 'pnu-in'), o = el('div'); i.type = 'text'; i.inputMode = 'numeric'; i.maxLength = 19; i.value = '4686036021100270004'; i.setAttribute('aria-label', 'PNU 19자리'); i.setAttribute('data-x', '');
    function dr() {
      var s = i.value.replace(/\D/g, ''); if (s.length !== 19) { o.innerHTML = '<div class="fb no">PNU는 숫자 19자리예요. 지금 ' + s.length + '자리예요.</div>'; return; } var k = 0, v = P.map(function (p) { var t = s.slice(k, k + p[1]); k += p[1]; return t; }), ham = v[0] === '46' && v[1] === '860', mt = v[4] === '2', jb = (mt ? '산' : '') + +v[5] + (+v[6] ? '-' + +v[6] : '');
      o.innerHTML = '<div class="pnu">' + P.map(function (p, j) { var nm = j === 0 ? (v[0] === '46' ? NM['46'] : '') : j === 1 ? (ham ? NM['860'] : '') : j === 2 ? (ham && v[2] === '360' ? NM['360'] : '') : j === 4 ? (mt ? '임야(산)' : '토지') : j > 4 ? String(+v[j]) : ''; return '<div style="background:' + p[2] + ';flex:' + (p[1] + .8) + '"><b>' + v[j] + '</b><span>' + p[0] + '</span><small>' + (nm || '&nbsp;') + '</small></div>'; }).join('') + '</div><div class="result">지번 <b>' + jb + '</b><br><code>left("PNU", 10)</code> = <b>' + s.slice(0, 10) + '</b> → 법정동코드 (리까지)<br><code>left("PNU", 5)</code> = <b>' + s.slice(0, 5) + '</b> → 시군구 코드' + (ham ? ' (함평군)' : '') + '</div>';
    }
    i.addEventListener('input', dr); b.appendChild(el('div', 'w-title', '🔢 PNU 19자리 해독기')); var r = el('div'); r.setAttribute('data-tap', '숫자를 바꿔 보기'); r.appendChild(i); b.appendChild(r); b.appendChild(chips([['4686036021100270004', '예시 1'], ['4686036029106760000', '예시 2'], ['4686036021200270004', '예시 1의 11번째를 2로']], '4686036021100270004', function (k) { i.value = k; dr(); })); b.appendChild(o); dr(); return b;
  };
  W.benefit = function () {
    var D, F, pts = [], done = false, jm = '답', out = result(), CL = { '답': '#8fc7e8', '전': '#e9cf8a', '임': '#b8d9ae', '대': '#f0b9b0', '도': '#d5d8de', '구': '#9db8d8', '과': '#d9b3dc' };
    var v = new View({
      ratio: '1 / 1.12', maxZoom: 12, capture: false, label: '나산면 필지 지도', click: function (q) { if (done) return; if (pts.length >= 6 && Math.hypot(pts[0] - q[0], pts[1] - q[1]) < 14 / v.s) return fin(); pts.push(q[0], q[1]); say(); v.draw(); },
      paint: function () {
        F.forEach(function (f) { v.fill(f.p, f.on ? '#ffd23d' : jm === 'all' || f.j === jm ? CL[f.j] || '#e6e8ec' : '#f1f3f6'); }); v.line(P.all, 'rgba(70,85,105,.4)', .5); v.line(P.canal, '#f08a00', 3.5); if (!pts.length) v.text('신설 용수로(예시)', D.canal[8], D.canal[9], { size: 11, color: '#a85d00', dx: -8, align: 'right' });
        if (pts.length) { v.fill(path([pts]), 'rgba(224,38,94,.14)'); v.line(path([pts], !done), '#e0265e', 2.2); for (var i = 0; i < pts.length; i += 2) v.dot(pts[i], pts[i + 1], i ? 3.5 : 5.5, '#e0265e', '#fff'); } v.bar(1);
      }
    }), P;
    function say() { out.innerHTML = pts.length < 6 ? '용수로 주변 논을 둘러싸도록 점을 찍어 구역을 그려 보세요. (점 ' + pts.length / 2 + '개)' : '구역을 다 그렸으면 <b>[구역 완성]</b>을 누르세요.'; }
    function fin() { if (pts.length < 6) return; done = true; var n = 0, a = 0, t = ringArea(pts); F.forEach(function (f) { f.on = (jm === 'all' || f.j === jm) && inside(pts, f.c[0], f.c[1]); if (f.on) { n++; a += f.a; } }); out.innerHTML = '그린 구역 <b>' + num(t / 1e4, 1) + ' ha</b> 안에서 ' + (jm === 'all' ? '모든 필지' : '지목 <b>' + jm + '</b>') + ' <b>' + num(n) + '필지, ' + num(a / 1e4, 1) + ' ha</b><br><span class="small">필지 중심점이 구역 안에 있으면 센 값이에요. QGIS의 잘라내기는 경계에서 필지를 자르므로 결과가 조금 달라요.</span>'; v.draw(); }
    function clr() { pts = []; done = false; F.forEach(function (f) { f.on = false; }); say(); v.draw(); }
    v.need(['parcel'], function () { D = GEO.parcel; F = D.f.map(function (f) { var r = f.r[0], x = 0, y = 0; for (var i = 0; i < r.length; i += 2) { x += r[i]; y += r[i + 1]; } return { p: path(f.r), j: f.j, a: f.a, c: [x / r.length * 2, y / r.length * 2] }; }); P = { all: path([].concat.apply([], D.f.map(function (f) { return f.r; }))), canal: path([D.canal], true) }; v.setWorld(0, 0, D.w, D.h); say(); });
    function B(t, f, c) { var b = el('button', 'btn sm ' + (c || 'ghost'), t); b.type = 'button'; b.onclick = f; return b; }
    var f = B('✔ 구역 완성', fin, 'x'); f.setAttribute('data-tap', '완성하고 면적 보기'); v.box.setAttribute('data-tap', '지도에 점 찍기');
    return frame('✏️ 수혜구역 그려 보기 — 나산면', v, [chips([['답', '답(논)'], ['전', '전(밭)'], ['all', '모든 지목']], '답', function (k) { jm = k; F.forEach(function (x) { x.on = false; }); if (done) fin(); else v.draw(); }, null, '지목'), row(f, B('↶ 점 취소', function () { if (!done) { pts.splice(-2); say(); v.draw(); } }), B('↺ 다시', clr)), row(B('예시 구역 1', function () { clr(); pts = D.ref[0].slice(); fin(); }), B('예시 구역 2', function () { clr(); pts = D.ref[1].slice(); fin(); }))], out);
  };

  /* =========================================================
     공통: 화면 그림(크게 보기) · 파일 받기 · 코드 복사 · 점검표
     ========================================================= */
  W.shot = function (w) {
    var list = Array.isArray(w.img) ? w.img : [w.img], b = el('div', 'shots' + (list.length > 1 ? ' n2' : ''));
    list.forEach(function (k, i) { var c = Array.isArray(w.cap) ? w.cap[i] : (i ? '' : w.cap), f = el('figure', 'shot', '<button type="button" aria-label="그림 크게 보기"><img src="assets/img/' + k + '.webp" alt="' + String(c || 'QGIS 화면').replace(/<[^>]+>/g, '').replace(/"/g, '&quot;') + '" decoding="async"><span>🔍 크게</span></button>' + (c ? '<figcaption>' + c + '</figcaption>' : '')); b.appendChild(f); });
    // 두 그림이 모두 정사각형에 가까우면 옆으로 나란히 놓아 크게 보여 줌
    var im = qsa('img', b), left = im.length; if (left === 2) im.forEach(function (x) { x.addEventListener('load', function () { if (!--left && im.every(function (y) { return y.naturalWidth < y.naturalHeight * 1.75; })) b.classList.add('row2'); }); });
    return b;
  };
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.shot button'); if (!b) return; var im = b.querySelector('img'), box = el('div', 'lb', '<div class="lb-bar"><span></span><button type="button" data-z="1">원본 크기</button><button type="button" data-x="1">✕ 닫기</button></div><div class="lb-in"><img src="' + im.src + '" alt="' + im.alt.replace(/"/g, '&quot;') + '"></div>');
    box.querySelector('span').textContent = im.alt; var last = document.activeElement;
    function close() { box.remove(); document.removeEventListener('keydown', key, true); if (last) last.focus({ preventScroll: true }); } function key(ev) { ev.stopPropagation(); if (ev.key === 'Escape') close(); }
    box.addEventListener('click', function (ev) { if (ev.target.closest('[data-x]') || ev.target.classList.contains('lb-in')) return close(); if (ev.target.closest('[data-z]') || ev.target.tagName === 'IMG') { var on = box.classList.toggle('big'); box.querySelector('[data-z]').textContent = on ? '화면에 맞춤' : '원본 크기'; } });
    document.addEventListener('keydown', key, true); document.body.appendChild(box); box.querySelector('[data-x]').focus();
  });
  W.files = function (w) {
    var F = (window.COURSE || {}).files || {}, b = el('div', 'files' + (w.compact ? ' compact' : ''));
    if (w.title !== '') b.appendChild(el('div', 'w-title', w.title || '📥 이번 시간 실습 자료'));
    (w.keys || Object.keys(F)).forEach(function (k, i) {
      var f = F[k]; if (!f) return; var c = el('div', 'file');
      c.innerHTML = '<div><b>' + f.name + '</b><p>' + f.desc + '</p>' + (w.compact ? '' : '<small>' + f.src + '</small>') + '</div>' + (f.path ? '<a class="btn" href="' + f.path + '" download="' + (f.save || f.path.split('/').pop()) + '"' + (i === 0 ? ' data-tap="자료 내려받기"' : '') + '>⬇ ' + f.size + '</a>' : '<span class="tag">수업 시간에 배부</span>'); b.appendChild(c);
    }); return b;
  };
  function copyBtn(text, label) {
    var c = el('button', 'btn sm ghost', label); c.type = 'button';
    c.onclick = function () {
      function ok() { c.textContent = '✔'; setTimeout(function () { c.textContent = label; }, 1500); }
      function old() { var t = el('textarea'); t.value = text; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); ok(); } catch (e) { } t.remove(); }
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(ok, old); else old();
    };
    return c;
  }
  // 코드 상자. 모든 줄이 "이름 : 식" 꼴이면 줄마다 식만 복사하는 단추를 붙임
  W.code = function (w) {
    var b = el('div', 'codeblk'), re = /^(내용|너비|높이|(?:로고 |방위 |축척 )?[XY](?: \(\d\))?)\s*:\s*(.+)$/, L = w.code.split('\n').map(function (t) { return t.match(re); });
    if (w.title) b.appendChild(el('div', 'w-title', w.title));
    if (L.every(Boolean)) {
      var g = el('div', 'code-rows'); g.setAttribute('data-tap', w.tap || '식만 복사해서 붙여넣기');
      L.forEach(function (m) { var r = el('div', 'code-row'), k = el('b'), c = el('code'), y = copyBtn(m[2], '📋'); k.textContent = m[1]; c.textContent = m[2]; y.setAttribute('aria-label', m[1] + ' 식 복사'); r.appendChild(k); r.appendChild(c); r.appendChild(y); g.appendChild(r); });
      b.appendChild(g);
    } else {
      var p = el('pre'), y = copyBtn(w.code, '📋 복사'); p.textContent = w.code; y.setAttribute('data-tap', w.tap || '복사해서 붙여넣기'); b.appendChild(p); b.appendChild(y);
    }
    return b;
  };
  // 체크한 항목은 이 기기(브라우저)에만 저장. 문장으로 기억하므로 항목 순서를 바꿔도 됨
  W.check = function (w) {
    var KEY = 'gis-check-' + (new URLSearchParams(location.search).get('n') || '1'), plain = w.items.map(function (t) { return t.replace(/<[^>]+>/g, ''); }), saved = [];
    try { saved = JSON.parse(localStorage.getItem(KEY)); } catch (e) { }
    if (!Array.isArray(saved)) saved = [];
    var b = el('div', 'w w-check'), n = w.items.length; b.innerHTML = '<div class="w-title">' + (w.title || '✅ 스스로 점검하기') + '</div><div data-tap="' + (w.tap || '끝난 항목 체크하기') + '">' + w.items.map(function (t, i) { return '<label><input type="checkbox"' + (saved.indexOf(plain[i]) < 0 ? '' : ' checked') + '><span>' + t + '</span></label>'; }).join('') + '</div><div class="check-foot"><small>이 기기에만 저장돼요</small><button type="button" class="btn ghost sm">모두 지우기</button><div class="sort-score"><b>0</b> / ' + n + '</div></div>';
    var all = qsa('input', b), clr = b.querySelector('.check-foot button');
    function show() { var k = all.filter(function (x) { return x.checked; }).length; b.querySelector('.sort-score b').textContent = k; b.classList.toggle('all', k === n); clr.disabled = !k; }
    function save() { show(); try { localStorage.setItem(KEY, JSON.stringify(plain.filter(function (_, i) { return all[i].checked; }))); } catch (e) { } }
    b.addEventListener('change', save); clr.addEventListener('click', function () { all.forEach(function (x) { x.checked = false; }); save(); });
    show(); return b;
  };
})();
