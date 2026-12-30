/* =========================================================
   공간정보분석및실습 — 슬라이드 엔진 + 인터랙티브 위젯
   데이터: assets/data/*.js (window.COURSE, window.LESSONS)
   ========================================================= */
(function () {
  'use strict';

  var LESSONS = window.LESSONS || [];
  var COURSE = window.COURSE || { title: '공간정보분석및실습', parts: [] };

  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function qsa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
  };
  function rng(seed) { // 재현 가능한 난수
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function dateOf(n) { var r = (COURSE.schedule || []).find(function (x) { return x[3] === n; }); return r ? r[1] + '(' + r[2] + ')' : ''; }
  function weekOf(n) { var r = (COURSE.schedule || []).find(function (x) { return x[3] === n; }); return r ? r[0] : 0; }
  function nextClass() { // 오늘 또는 그 이후 첫 수업 (학기 시작 2주 전부터 학기 끝까지)
    if (!COURSE.year || !COURSE.schedule) return null;
    var now = new Date(), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var rows = COURSE.schedule.filter(function (r) { return typeof r[3] === 'number'; });
    var first = rows[0][1].split('/'), start = new Date(COURSE.year, first[0] - 1, first[1] - 14);
    if (today < start) return null;
    for (var i = 0; i < rows.length; i++) { var d = rows[i][1].split('/'); if (new Date(COURSE.year, d[0] - 1, d[1]) >= today) return rows[i]; }
    return null;
  }
  function partOf(id) { return (COURSE.parts || []).find(function (p) { return p.id === id; }) || {}; }

  /* =========================================================
     위젯
     ========================================================= */
  var W = {};

  /* --- 객관식 퀴즈 --- */
  W.quiz = function (w) {
    var box = el('div', 'w w-quiz');
    box.innerHTML = (w.q ? '<p class="q">Q. ' + w.q + '</p>' : '') +
      '<div class="opts" data-tap="' + (w.tap || '보기 고르기') + '">' +
      w.options.map(function (o, i) {
        return '<button class="opt" type="button" data-i="' + i + '"><span class="ol">' + 'ABCDE'[i] + '</span><span>' + o + '</span></button>';
      }).join('') + '</div><div class="fb" hidden></div>';
    var fb = box.querySelector('.fb');
    qsa('.opt', box).forEach(function (b) {
      b.addEventListener('click', function () {
        var ok = +b.dataset.i === w.answer;
        qsa('.opt', box).forEach(function (x) { x.classList.remove('right', 'wrong'); });
        b.classList.add(ok ? 'right' : 'wrong');
        fb.hidden = false;
        fb.className = 'fb ' + (ok ? 'ok' : 'no');
        fb.innerHTML = ok ? '⭕ <b>정답!</b> ' + (w.explain || '') : '❌ <b>다시 생각해 볼까요?</b> ' + (w.hint || '다른 보기를 눌러 보세요.');
      });
    });
    return box;
  };

  /* --- OX 퀴즈 --- */
  W.ox = function (w) {
    var box = el('div', 'w w-ox');
    if (w.title) box.appendChild(el('div', 'w-title', w.title));
    w.items.forEach(function (it, i) {
      var row = el('div', 'ox-row');
      if (i === 0) row.setAttribute('data-tap', w.tap || 'O / X 누르기');
      row.innerHTML = '<p>' + it.q + '</p><div class="ox-btns"><button type="button" class="ox o" data-v="O" aria-label="O">O</button><button type="button" class="ox x" data-v="X" aria-label="X">X</button></div><div class="ox-fb" hidden></div>';
      var fb = row.querySelector('.ox-fb');
      qsa('.ox', row).forEach(function (b) {
        b.addEventListener('click', function () {
          var ok = b.dataset.v === it.a;
          qsa('.ox', row).forEach(function (x) { x.classList.remove('right', 'wrong'); });
          b.classList.add(ok ? 'right' : 'wrong');
          fb.hidden = false;
          fb.className = 'ox-fb ' + (ok ? 'ok' : 'no');
          fb.innerHTML = (ok ? '⭕ 정답' : '❌ 오답') + ' · 정답은 <b>' + it.a + '</b> — ' + it.e;
        });
      });
      box.appendChild(row);
    });
    return box;
  };

  /* --- 뒤집기 카드 --- */
  W.reveal = function (w) {
    var wrap = el('div', 'col');
    var cols = w.cols || Math.min(w.items.length, 3);
    var box = el('div', 'w-reveal cols-' + cols);
    box.setAttribute('data-tap', w.tap || '카드 눌러서 뒤집기');
    box.innerHTML = w.items.map(function (it) {
      return '<button type="button" class="flip"><span class="front">' + (it.icon ? '<span class="ic">' + it.icon + '</span>' : '') +
        '<b>' + it.front + '</b><small>' + (w.hint || '눌러서 확인 👆') + '</small></span><span class="back">' + it.back + '</span></button>';
    }).join('');
    qsa('.flip', box).forEach(function (b) { b.addEventListener('click', function () { b.classList.toggle('open'); }); });
    wrap.appendChild(box);
    if (w.showAll !== false) {
      var all = el('button', 'btn ghost sm reveal-all', '모두 펼치기 / 접기');
      all.type = 'button';
      all.addEventListener('click', function () {
        var flips = qsa('.flip', box), open = flips.every(function (f) { return f.classList.contains('open'); });
        flips.forEach(function (f) { f.classList.toggle('open', !open); });
      });
      wrap.appendChild(all);
    }
    return wrap;
  };

  /* --- 분류하기 --- */
  W.sort = function (w) {
    var box = el('div', 'w w-sort' + (w.bins.length > 3 ? ' c4' : ''));
    box.innerHTML = (w.q ? '<div class="w-title">' + w.q + '</div>' : '') +
      '<div class="sort-list" data-tap="' + (w.tap || '알맞은 쪽 고르기') + '">' +
      w.items.map(function (it, i) {
        return '<div class="sort-item" data-i="' + i + '"><span class="st">' + it.text + '</span><span class="sb">' +
          w.bins.map(function (b, j) { return '<button type="button" data-j="' + j + '">' + b + '</button>'; }).join('') +
          '</span>' + (it.why ? '<span class="why" hidden>💡 ' + it.why + '</span>' : '') + '</div>';
      }).join('') + '</div><div class="sort-score">맞힌 개수 <b>0</b> / ' + w.items.length + '</div>';
    var score = box.querySelector('.sort-score b');
    qsa('.sort-item', box).forEach(function (row) {
      var it = w.items[+row.dataset.i];
      qsa('button', row).forEach(function (b) {
        b.addEventListener('click', function () {
          var ok = +b.dataset.j === it.bin;
          qsa('button', row).forEach(function (x) { x.classList.remove('right', 'wrong'); });
          b.classList.add(ok ? 'right' : 'wrong');
          row.dataset.ok = ok ? '1' : '0';
          var why = row.querySelector('.why');
          if (why) why.hidden = !ok;
          score.textContent = qsa('.sort-item[data-ok="1"]', box).length;
        });
      });
    });
    return box;
  };

  /* --- 단계별 보기 --- */
  W.steps = function (w) {
    var box = el('div', 'w w-steps' + (w.flow ? ' flow' : ''));
    box.innerHTML = '<div class="st-track">' + w.steps.map(function (s, i) {
      return '<div class="st-box" data-i="' + i + '"><span class="st-no">' + (i + 1) + '</span>' +
        (s.icon ? '<span class="st-ic">' + s.icon + '</span>' : '') + '<b>' + s.title + '</b></div>';
    }).join(w.flow ? '<span class="st-arr">' + (w.arrow || '→') + '</span>' : '') +
      '</div><div class="st-detail"></div><div class="st-ctrl"><button class="btn" type="button" data-act="next" data-tap="' +
      (w.tap || '다음 단계') + '">' + (w.nextLabel || '다음 단계 ▶') + '</button><button class="btn ghost" type="button" data-act="reset">처음부터</button></div>';
    var cur = -1, boxes = qsa('.st-box', box), det = box.querySelector('.st-detail'), next = box.querySelector('[data-act=next]');
    function show(i) {
      cur = i;
      boxes.forEach(function (b, j) { b.classList.toggle('done', j < i); b.classList.toggle('on', j === i); });
      det.innerHTML = i < 0 ? '<p class="muted">' + (w.intro || '[다음 단계] 버튼을 눌러 순서대로 살펴보세요.') + '</p>'
        : '<b>' + (i + 1) + '. ' + w.steps[i].title + '</b><p>' + w.steps[i].body + '</p>';
      var last = i >= w.steps.length - 1;
      next.innerHTML = last ? (w.loop ? '🔁 다시 반복' : '✔ 완료') : (w.nextLabel || '다음 단계 ▶');
      next.disabled = last && !w.loop;
    }
    next.addEventListener('click', function () { show(cur + 1 >= w.steps.length ? 0 : cur + 1); });
    box.querySelector('[data-act=reset]').addEventListener('click', function () { show(-1); });
    boxes.forEach(function (b, j) { b.addEventListener('click', function () { show(j); }); });
    show(-1);
    return box;
  };

  /* --- 타임라인 --- */
  W.timeline = function (w) {
    var box = el('div', 'w w-tl');
    box.innerHTML = '<div class="tl-line" data-tap="' + (w.tap || '점 누르기') + '">' + w.items.map(function (it, i) {
      return '<button type="button" class="tl-dot" data-i="' + i + '"><span class="yr">' + it.year + '</span><span class="tt">' + it.title + '</span></button>';
    }).join('') + '</div><div class="tl-detail"><p class="muted">' + (w.intro || '위의 점을 눌러 각 시기의 이야기를 확인하세요.') + '</p></div>';
    var det = box.querySelector('.tl-detail');
    qsa('.tl-dot', box).forEach(function (b) {
      b.addEventListener('click', function () {
        var it = w.items[+b.dataset.i];
        qsa('.tl-dot', box).forEach(function (x) { x.classList.toggle('on', x === b); });
        det.innerHTML = '<h4>' + (it.icon || '') + ' ' + it.year + ' · ' + it.title + '</h4><p>' + it.body + '</p>';
      });
    });
    return box;
  };

  /* --- 발표 타이머 --- */
  W.timer = function (w) {
    var total = (w.def || (w.minutes || [5])[0]) * 60, left = total, t = null;
    var box = el('div', 'w');
    box.innerHTML = '<div class="btn-row" data-tap="발표 시간 고르기">' + (w.minutes || [3, 5, 7, 10]).map(function (m) { return '<button type="button" class="chip-btn" data-m="' + m + '">' + m + '분</button>'; }).join('') + '</div>' +
      '<div class="timer-face">00:00</div><div class="btn-row"><button class="btn" type="button" data-act="go" data-tap="시작 / 멈춤">▶ 시작</button><button class="btn ghost" type="button" data-act="reset">↺ 다시</button><span class="small muted">남은 1분이 되면 주황색, 끝나면 빨간색으로 바뀝니다.</span></div>';
    var face = box.querySelector('.timer-face'), go = box.querySelector('[data-act=go]');
    function fmt(s) { var m = Math.floor(Math.abs(s) / 60), x = Math.abs(s) % 60; return (s < 0 ? '+' : '') + (m < 10 ? '0' : '') + m + ':' + (x < 10 ? '0' : '') + x; }
    function render() {
      face.textContent = left <= 0 ? '시간 종료 ' + fmt(left) : fmt(left);
      face.className = 'timer-face' + (left <= 0 ? ' end' : left <= 60 ? ' soon' : '');
      qsa('[data-m]', box).forEach(function (b) { b.classList.toggle('on', +b.dataset.m * 60 === total); });
    }
    function stop() { clearInterval(t); t = null; go.textContent = '▶ 시작'; }
    go.addEventListener('click', function () {
      if (t) return stop();
      go.textContent = '⏸ 멈춤';
      t = setInterval(function () { left--; render(); }, 1000);
    });
    box.querySelector('[data-act=reset]').addEventListener('click', function () { stop(); left = total; render(); });
    qsa('[data-m]', box).forEach(function (b) { b.addEventListener('click', function () { stop(); total = left = +b.dataset.m * 60; render(); }); });
    render();
    return box;
  };

  /* --- 동료 평가표 --- */
  W.rubric = function (w) {
    var sc = w.items.map(function () { return 0; });
    var box = el('div', 'w');
    box.innerHTML = (w.self ? '' : '<div class="btn-row"><b>발표자</b><input class="team-in" type="text" placeholder="예: 7번 또는 이름" aria-label="평가할 발표자"></div>') + '<div class="col" style="gap:.4em">' +
      w.items.map(function (it, i) {
        return '<div class="rub-row"' + (i === 0 ? ' data-tap="별 눌러 점수 주기"' : '') + '><p>' + it.t + (it.d ? '<small>' + it.d + '</small>' : '') + '</p><div class="stars" data-i="' + i + '">' +
          [1, 2, 3, 4, 5].map(function (v) { return '<button type="button" data-v="' + v + '" aria-label="' + v + '점">★</button>'; }).join('') + '</div></div>';
      }).join('') + '</div><div class="rub-total"><span>총점</span><span><b data-o="sum">0</b> / ' + w.items.length * 5 + '</span></div>' +
      '<div class="btn-row"><button class="btn ghost sm" type="button" data-act="reset">' + (w.self ? '다시 점검하기 (초기화)' : '다음 발표자 평가 (초기화)') + '</button></div>';
    function render() {
      qsa('.stars', box).forEach(function (s) { var i = +s.dataset.i; qsa('button', s).forEach(function (b) { b.classList.toggle('on', +b.dataset.v <= sc[i]); }); });
      box.querySelector('[data-o=sum]').textContent = sc.reduce(function (a, b) { return a + b; }, 0);
    }
    qsa('.stars button', box).forEach(function (b) { b.addEventListener('click', function () { sc[+b.parentNode.dataset.i] = +b.dataset.v; render(); }); });
    box.querySelector('[data-act=reset]').addEventListener('click', function () { sc = sc.map(function () { return 0; }); var t = box.querySelector('.team-in'); if (t) t.value = ''; render(); });
    return box;
  };

  /* --- 동영상 --- */
  W.video = function (w) {
    var box = el('div', 'col');
    var id = w.id;
    if (!id && w.url) { var m = String(w.url).match(/(?:youtu\.be\/|v=|embed\/)([\w-]{11})/); if (m) id = m[1]; }
    var v = el('div', 'video-box');
    if (id) {
      v.innerHTML = '<iframe src="https://www.youtube-nocookie.com/embed/' + id + '?enablejsapi=1' + (w.start ? '&start=' + w.start : '') + (w.end ? '&end=' + w.end : '') + '" title="' + (w.title || '수업 영상') + '" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>';
    } else {
      v.innerHTML = '<div class="video-ph"><span class="ic">🎬</span><b>' + (w.title || '수업 영상') + '</b><span class="small">영상 링크를 넣으면 여기에서 바로 재생돼요.<br><code>assets/data/' + (w.file || 'partX.js') + '</code> 의 <code>video.url</code> 에 유튜브 주소를 입력하세요.</span></div>';
    }
    box.appendChild(v);
    if (id) {
      var a = el('div', 'btn-row', '<a class="btn ghost sm" href="https://youtu.be/' + id + (w.start ? '?t=' + w.start : '') + '" target="_blank" rel="noopener" data-tap="영상 보기 (안 나오면 이 버튼)">↗ 유튜브에서 크게 보기</a>');
      box.appendChild(a);
    }
    return box;
  };

  window.GISW = W;

  /* =========================================================
     레슨 페이지 렌더링
     ========================================================= */
  function renderLesson() {
    var params = new URLSearchParams(location.search);
    var n = parseInt(params.get('n') || '1', 10);
    var L = LESSONS.find(function (l) { return l.n === n; });
    var root = document.getElementById('app');
    if (!L) { root.innerHTML = '<div class="hero"><h1>회차를 찾을 수 없어요</h1><p><a href="index.html">← 전체 회차로 돌아가기</a></p></div>'; return; }
    var part = partOf(L.part);
    var idx = LESSONS.indexOf(L), prev = LESSONS[idx - 1], next = LESSONS[idx + 1];
    document.title = L.n + '회차 · ' + L.title + ' | ' + COURSE.title;
    document.body.dataset.part = part.num || 1;

    var guideOn = store.get('gis-guide', true);
    document.body.classList.toggle('guide', guideOn);

    // 상단 바
    var top = el('header', 'topbar');
    top.innerHTML = '<a class="tb-btn" href="index.html" title="전체 회차">🏠<span class="t"> 전체 회차</span></a><div class="brand"><span class="pill-no">' + L.n + '회차' + (dateOf(L.n) ? ' · ' + dateOf(L.n) : '') + '</span><b>' + L.title + '</b></div>' +
      '<button type="button" class="tb-btn' + (guideOn ? ' on' : '') + '" data-act="guide" title="누르는 곳에 번호 표시 (단축키 G)">' + guideLabel(guideOn) + '</button>' +
      '<button type="button" class="tb-btn" data-act="toc" title="슬라이드 목차 (단축키 M)" aria-haspopup="dialog">☰ 목차</button>' +
      '<button type="button" class="tb-btn primary" data-act="present" title="한 장씩 크게 보기 (단축키 P)">▶ 수업<span class="t"> 모드</span></button>' +
      '<a class="tb-btn" title="이전 회차" ' + (prev ? 'href="lesson.html?n=' + prev.n + '"' : 'aria-disabled="true"') + '>‹<span class="t"> 이전 회차</span></a>' +
      '<a class="tb-btn" title="다음 회차" ' + (next ? 'href="lesson.html?n=' + next.n + '"' : 'aria-disabled="true"') + '><span class="t">다음 회차 </span>›</a>';
    root.appendChild(top);

    // 슬라이드 목록 (표지 + 본문 + 정리)
    var slides = [{ type: 'cover' }].concat(L.slides, [{ type: 'end' }]);
    var deck = el('main', 'deck');
    root.appendChild(deck);
    var total = slides.length;
    slides.forEach(function (s, i) { deck.appendChild(renderSlide(s, i, L, part, slides, next)); });

    // 수업 모드 컨트롤
    var pctl = el('div', 'pctl');
    pctl.innerHTML = '<button type="button" data-act="prev" aria-label="이전">◀</button><button type="button" class="cnt" data-act="toc" title="슬라이드 목차 (단축키 M)" aria-haspopup="dialog"></button><button type="button" data-act="next" aria-label="다음">▶</button>' +
      '<button type="button" data-act="guide" aria-label="클릭 안내">👆<span class="t"> 안내</span></button>' +
      (document.fullscreenEnabled ? '<button type="button" data-act="fs" aria-label="전체화면">⛶<span class="t"> 전체화면</span></button>' : '') +
      '<button type="button" data-act="exit" aria-label="나가기">✕<span class="t"> 나가기</span></button>';
    root.appendChild(pctl);

    var wraps = qsa('.slide-wrap', deck), cur = 0;

    // 목차 창: 읽기 모드와 수업 모드에서 함께 씀. 인쇄 단추도 여기에 둠
    var toc = el('dialog', 'toc'); toc.setAttribute('aria-label', '슬라이드 목차');
    toc.innerHTML = '<div class="toc-h"><b>☰ ' + L.n + '회차 목차</b><button type="button" class="tb-btn" data-x>✕ 닫기</button></div><ol>' + slides.map(function (x, i) {
      return '<li><button type="button" data-i="' + i + '"><span class="an">' + L.n + '-' + (i + 1) + '</span><span class="tt">' + (x.type === 'cover' ? '표지 · 학습 목표' : x.type === 'end' ? '오늘의 정리' : x.title) + '</span><span class="am">' + minText(x, L) + '</span></button></li>';
    }).join('') + '</ol><div class="toc-f"><button type="button" class="btn ghost sm" data-print>🖨️ 이 회차 인쇄 / PDF 저장</button></div>';
    root.appendChild(toc);
    function openToc() {
      if (toc.open || !toc.showModal) return;
      var now = document.body.classList.contains('present') ? cur : inView();
      qsa('[data-i]', toc).forEach(function (b, i) { b.classList.toggle('on', i === now); if (i === now) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
      toc.showModal(); var b = toc.querySelector('.on'); b.focus(); b.scrollIntoView({ block: 'center', behavior: 'instant' });
    }
    toc.addEventListener('keydown', function (e) { e.stopPropagation(); });   // 창이 열려 있을 때는 슬라이드 단축키를 쓰지 않음
    toc.addEventListener('click', function (e) {
      if (e.target === toc || e.target.closest('[data-x]')) return toc.close();
      if (e.target.closest('[data-print]')) { toc.close(); return printAll(); }
      var b = e.target.closest('[data-i]'); if (!b) return;
      toc.close(); var i = +b.dataset.i;
      if (document.body.classList.contains('present')) go(i); else { cur = i; wraps[i].scrollIntoView({ block: 'start', behavior: 'instant' }); }
    });
    // 인쇄: 아직 안 그린 지도까지 모두 그린 뒤 인쇄 창을 엶
    function printAll() { if (window.GISW_loadAll) window.GISW_loadAll(function () { window.print(); }); else window.print(); }
    // 16:9 화면에서 내용이 적으면 글자를 키우고(최대 24%), 넘치면 줄여(최대 22%) 한 화면에 맞추기.
    // 키운 크기는 카드를 모두 펼친 상태에서 재고, 퀴즈 해설이 나올 자리도 남겨 둠 → 누를 때마다 글자 크기가 바뀌지 않음
    function growStep(sec, body) {
      if (sec.dataset.grow) return +sec.dataset.grow;
      var step = 50;
      if (!body.classList.contains('has-video') && !body.querySelector('.cover-l')) {
        var flips = qsa('.flip:not(.open)', body);
        flips.forEach(function (f) { f.classList.add('open'); });
        var keep = body.querySelector('.w-quiz, .w-ox, .w-sort') ? 0.74 : body.querySelector('.w') ? 0.86 : 0.97;
        for (var k = 51; k <= 62; k++) {
          sec.style.setProperty('--fit', (k / 50).toFixed(2));
          var top = body.getBoundingClientRect().top, bottom = 0;
          [].forEach.call(body.children, function (x) { bottom = Math.max(bottom, x.getBoundingClientRect().bottom); });
          if (bottom - top > body.clientHeight * keep || body.scrollWidth > body.clientWidth + 1) break;
          step = k;
        }
        flips.forEach(function (f) { f.classList.remove('open'); });
        sec.style.removeProperty('--fit');
      }
      sec.dataset.grow = step;
      return step;
    }

    // 넘침: 스크롤 막대가 생기면 폭이 줄어 딱 맞아 보일 수 있으므로 막대가 있는지도 봄
    function spill(b) { return b.scrollHeight > b.clientHeight + 1 || b.offsetWidth > b.clientWidth; }
    function fitSlide(sec, floor) {
      var body = sec.querySelector('.slide-body'); if (!body || !sec.offsetWidth) return;   // 숨은 슬라이드는 넘길 때(go) 맞춤
      sec.style.removeProperty('--fit');
      if (getComputedStyle(sec).aspectRatio === 'auto') return;
      var step = growStep(sec, body), min = Math.round((floor || 0.82) * 50);   // 2%씩 줄이기
      if (step > 50) sec.style.setProperty('--fit', (step / 50).toFixed(2));
      while (step > min && spill(body)) { step--; sec.style.setProperty('--fit', (step / 50).toFixed(2)); }
    }
    function fitAll() { qsa('.slide', deck).forEach(function (s) { fitSlide(s, 0.78); }); }
    fitAll();
    var fitT;
    deck.addEventListener('gis-ready', function (e) { var sec = e.target.closest('.slide'); if (sec) { delete sec.dataset.grow; fitSlide(sec, 0.78); } });   // 지도가 다 그려진 뒤 다시 맞춤
    deck.addEventListener('load', function (e) { if (e.target.tagName !== 'IMG') return; var sec = e.target.closest('.slide'); if (sec) { delete sec.dataset.grow; fitSlide(sec, 0.78); } }, true);   // 그림이 늦게 도착해도 다시 맞춤
    // 지도·표처럼 나중에 커지는 내용이 있으면 넘칠 때만 다시 맞춤
    if ('ResizeObserver' in window) {
      var ro = new ResizeObserver(function (en) {
        en.forEach(function (x) {
          var sec = x.target.closest('.slide'), body = sec && sec.querySelector('.slide-body'); if (!body) return;
          clearTimeout(sec._ft); sec._ft = setTimeout(function () { if (sec.offsetWidth && spill(body)) { delete sec.dataset.grow; fitSlide(sec, 0.78); } }, 60);
        });
      });
      qsa('.slide-body > *', deck).forEach(function (x) { ro.observe(x); });
    }
    function refit() { qsa('.slide', deck).forEach(function (s) { delete s.dataset.grow; }); fitAll(); }
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(refit);
      // 한글 글꼴은 여러 조각으로 나뉘어 늦게 도착하기도 함 → 도착할 때마다 다시 맞춤
      if (document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', function () { clearTimeout(fitT); fitT = setTimeout(refit, 60); });
    }
    window.addEventListener('resize', function () { clearTimeout(fitT); fitT = setTimeout(refit, 150); });
    deck.addEventListener('click', function (e) { var sec = e.target.closest('.slide'); if (sec) setTimeout(function () { fitSlide(sec, 0.78); }, 30); });
    // 다른 슬라이드로 넘어가면 재생 중인 영상을 멈춤
    function ytSend(f, msg) { try { f.contentWindow.postMessage(JSON.stringify(msg), '*'); } catch (e) { } }
    function pauseVideos(except) {
      qsa('.video-box iframe', deck).forEach(function (f) { if (!except || !except.contains(f)) ytSend(f, { event: 'command', func: 'pauseVideo', args: [] }); });
    }
    // 영상이 끝나면 키보드(←/→)로 바로 넘길 수 있게 초점을 되찾음
    qsa('.video-box iframe', deck).forEach(function (f) { f.addEventListener('load', function () { ytSend(f, { event: 'listening', id: 1 }); }); });
    window.addEventListener('message', function (e) {
      if (!/^https:\/\/www\.youtube(-nocookie)?\.com$/.test(e.origin) || typeof e.data !== 'string') return;
      var d; try { d = JSON.parse(e.data); } catch (err) { return; }
      if (d && d.info && d.info.playerState === 0 && document.activeElement && document.activeElement.tagName === 'IFRAME') { document.activeElement.blur(); window.focus(); }
    });
    function go(i) {
      cur = Math.max(0, Math.min(total - 1, i));
      pauseVideos(wraps[cur]);
      wraps.forEach(function (w, j) { w.classList.toggle('active', j === cur); });
      fitSlide(wraps[cur].querySelector('.slide'), 0.78);
      pctl.querySelector('.cnt').textContent = (cur + 1) + ' / ' + total;
      if (document.body.classList.contains('present')) window.scrollTo(0, 0);
      try { history.replaceState(null, '', location.pathname + location.search + '#s' + (cur + 1)); } catch (e) { }
    }
    // 읽기 모드에서 보고 있는 슬라이드: 화면 위쪽 40% 지점에 걸친 것 (휴대폰에서는 슬라이드가 화면보다 길 수 있음)
    function inView() {
      if (window.innerHeight + window.pageYOffset >= document.documentElement.scrollHeight - 2) return total - 1;
      var y0 = top.getBoundingClientRect().bottom, y = y0 + (window.innerHeight - y0) * .4;
      var i = wraps.findIndex(function (w) { return w.getBoundingClientRect().bottom > y; });
      return i < 0 ? total - 1 : i;
    }
    function togglePresent() { var on = !document.body.classList.contains('present'); if (on) cur = inView(); setPresent(on); }
    function setPresent(on) {
      document.body.classList.toggle('present', on);
      if (on) go(cur);
      else { fitAll(); wraps[cur].scrollIntoView({ block: 'start' }); if (document.fullscreenElement) document.exitFullscreen().catch(function () { }); }
    }
    function toggleGuide() {
      var on = !document.body.classList.contains('guide');
      document.body.classList.toggle('guide', on);
      store.set('gis-guide', on);
      var b = top.querySelector('[data-act=guide]');
      b.classList.toggle('on', on); b.innerHTML = guideLabel(on);
      pctl.querySelector('[data-act=guide]').classList.toggle('on', on);
    }
    pctl.querySelector('[data-act=guide]').classList.toggle('on', guideOn);
    top.querySelector('[data-act=guide]').addEventListener('click', toggleGuide);
    top.querySelector('[data-act=toc]').addEventListener('click', openToc);
    top.querySelector('[data-act=present]').addEventListener('click', togglePresent);
    pctl.addEventListener('click', function (e) {
      var a = e.target.closest('[data-act]'); if (!a) return;
      var act = a.dataset.act;
      if (act === 'prev') go(cur - 1);
      else if (act === 'next') go(cur + 1);
      else if (act === 'toc') openToc();
      else if (act === 'guide') toggleGuide();
      else if (act === 'exit') setPresent(false);
      else if (act === 'fs') { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(function () { }); }
    });
    // 목차 링크
    deck.addEventListener('click', function (e) {
      var a = e.target.closest('[data-goto]'); if (!a) return;
      e.preventDefault();
      var i = +a.dataset.goto;
      if (document.body.classList.contains('present')) go(i); else { cur = i; wraps[i].scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    });
    document.addEventListener('keydown', function (e) {
      if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;
      var pres = document.body.classList.contains('present');
      if ((e.ctrlKey || e.metaKey) && /^[pPㅔ]$/.test(e.key)) { e.preventDefault(); return printAll(); }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'm' || e.key === 'M' || e.key === 'ㅡ') openToc();
      else if (e.key === 'g' || e.key === 'G' || e.key === 'ㅎ') toggleGuide();
      else if (e.key === 'p' || e.key === 'P' || e.key === 'ㅔ') togglePresent();
      else if (!pres) return;
      else if (e.key === 'ArrowRight' || e.key === 'PageDown') { go(cur + 1); e.preventDefault(); }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { go(cur - 1); e.preventDefault(); }
      else if (e.key === 'Home') go(0);
      else if (e.key === 'End') go(total - 1);
      else if (e.key === 'Escape' && !document.fullscreenElement) setPresent(false);
      else if (e.key === 'f' || e.key === 'F' || e.key === 'ㄹ') { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(function () { }); }
    });
    // 터치: 수업 모드에서 좌우로 밀어 넘기기 (그리기·슬라이더 위에서는 무시)
    var tx = null, ty = 0;
    document.addEventListener('touchstart', function (e) {
      if (!document.body.classList.contains('present') || e.touches.length !== 1) { tx = null; return; }
      if (e.target.closest('input, textarea, select, canvas, iframe, .tbl-wrap, .codeblk')) { tx = null; return; }
      tx = e.touches[0].clientX; ty = e.touches[0].clientY;
    }, { passive: true });
    document.addEventListener('touchend', function (e) {
      if (tx === null) return;
      var dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty;
      tx = null;
      if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.8) go(cur + (dx < 0 ? 1 : -1));
    }, { passive: true });
    // 마우스가 멈추면 수업 모드 컨트롤 숨기기
    var idleT;
    function wake() {
      document.body.classList.remove('idle'); clearTimeout(idleT);
      idleT = setTimeout(function () { if (document.body.classList.contains('present')) document.body.classList.add('idle'); }, 2500);
    }
    document.addEventListener('mousemove', wake);
    wake();
    // 주소의 #s번호를 바꾸거나 링크로 들어와도 그 슬라이드로 이동
    window.addEventListener('hashchange', function () {
      var m = location.hash.match(/^#s(\d+)$/); if (!m) return;
      if (document.body.classList.contains('present')) go(+m[1] - 1);
    });
    // 시작 위치
    var h = location.hash.match(/^#s(\d+)/);
    if (h) cur = Math.max(1, Math.min(total, +h[1])) - 1;
    if (params.get('mode') === 'present') setPresent(true);
    else if (h) {
      // 그림·지도가 늦게 뜨면 위치가 밀리므로 몇 번 다시 맞춤 (사용자가 움직이면 중단)
      var target = wraps[cur], moved = false;
      ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach(function (t) { window.addEventListener(t, function () { moved = true; }, { once: true, passive: true }); });
      [50, 400, 900, 1600, 2600].forEach(function (t) { setTimeout(function () { if (!moved && !document.body.classList.contains('present')) target.scrollIntoView({ block: 'start', behavior: 'instant' }); }, t); });
    }
  }

  function guideLabel(on) { return '👆<span class="t"> 클릭 안내</span> ' + (on ? 'ON' : 'OFF'); }

  /* 수업 시간: 슬라이드의 min(분) 합계. 표지 = L.coverMin(기본 2), 정리 = L.endMin(기본 3), optional 슬라이드는 제외 */
  function slideMin(x, L) { return x.type === 'cover' ? (L.coverMin || 2) : x.type === 'end' ? (L.endMin || 3) : (x.min || 0); }
  function minText(x, L) { var m = slideMin(x, L); return x.minText || (m ? m + '분' : ''); }
  function lessonMinutes(L) {
    return (L.coverMin || 2) + (L.endMin || 3) + L.slides.reduce(function (a, x) { return a + (x.optional ? 0 : (x.min || 0)); }, 0);
  }
  window.GISW_lessonMinutes = lessonMinutes;

  function renderSlide(s, i, L, part, slides, next) {
    var total = slides.length;
    var wrap = el('div', 'slide-wrap'); wrap.id = 's' + (i + 1);
    var sec = el('section', 'slide');
    var body;
    if (s.type === 'cover') {
      sec.innerHTML = '<div class="slide-body split-l center" style="flex:1">' +
        '<div class="cover-l"><div class="tags"><span class="tag">파트 ' + part.id + ' · ' + part.name + '</span>' + (L.tags || []).map(function (t) { return '<span class="tag">' + t + '</span>'; }).join('') + '</div>' +
        '<div class="cover-no">' + COURSE.title + ' · ' + L.n + '회차' + (dateOf(L.n) ? ' · ' + weekOf(L.n) + '주차 ' + dateOf(L.n) : '') + '</div><h1 class="cover-title">' + L.title + '</h1>' + (L.subtitle ? '<p class="cover-sub">' + L.subtitle + '</p>' : '') +
        (L.hook ? '<div class="big-q">💭 ' + L.hook + '</div>' : '') + '</div>' +
        '<div class="col"><div class="panel"><h3>🎯 오늘의 학습 목표</h3><ol>' + (L.goals || []).map(function (g) { return '<li>' + g + '</li>'; }).join('') + '</ol></div>' +
        '<div class="panel"><h3>🧭 오늘의 흐름 <span class="agenda-total">⏱ 총 약 ' + lessonMinutes(L) + '분' + (COURSE.classMin ? ' / 수업 ' + COURSE.classMin + '분' : '') + '</span></h3><ul class="agenda">' + slides.slice(1).map(function (x, j) {
          return '<li><span class="an">' + L.n + '-' + (j + 2) + '</span><a href="#s' + (j + 2) + '" data-goto="' + (j + 1) + '">' + (x.type === 'end' ? '오늘의 정리' : x.title) + '</a>' +
            (x.optional ? '<span class="opt-tag">선택</span>' : '') + '<span class="am">' + minText(x, L) + '</span></li>';
        }).join('') + '</ul>' + (slides.some(function (x) { return x.optional; }) ? '<p class="small muted" style="margin:.4em 0 0">‘선택’ 슬라이드는 시간이 부족하면 건너뛰어도 돼요. (총 시간에서 제외)</p>' : '') + '</div></div></div>';
      wrap.appendChild(sec);
      return wrap;
    }
    if (s.type === 'end') {
      s = {
        type: 'end', kicker: 'WRAP-UP', title: '오늘의 정리',
        html: '<div class="panel"><h3>✅ 꼭 기억할 것</h3><ol>' + (L.summary || []).map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ol></div>' +
          (L.exit ? '<div class="big-q">✍️ 한 줄 정리: ' + L.exit + '</div>' : ''),
        side: (next ? '<div class="panel"><h3>⏭️ 다음 시간 예고</h3><p style="margin:0"><b>' + next.n + '회차 · ' + next.title + '</b></p><p class="muted" style="margin:.2em 0 0">' + (next.subtitle || '') + '</p></div>' : '<div class="panel"><h3>🎓 한 학기 동안 수고 많았습니다!</h3><p style="margin:0">배운 공간분석을 내 연구와 현장 문제에 꾸준히 활용해 보세요.</p></div>') +
          (L.homework ? '<div class="callout warn"><b>📌 과제 / 준비물</b><br>' + L.homework + '</div>' : '') +
          '<a class="btn ghost" href="index.html">🏠 전체 회차 보기</a>'
      };
    }
    sec.innerHTML = '<header class="slide-head"><span class="sno">' + L.n + '-' + (i + 1) + '</span><div class="ht">' + (s.kicker ? '<p class="kicker">' + s.kicker + '</p>' : '') +
      '<h2>' + s.title + '</h2></div>' + (s.optional ? '<span class="opt-tag head">⏭ 선택</span>' : '') +
      (minText(s, L) ? '<span class="min-tag">⏱ ' + minText(s, L) + '</span>' : '') + '<span class="pgn">' + (i + 1) + ' / ' + total + '</span></header>';
    var widgets = s.widget ? (Array.isArray(s.widget) ? s.widget : [s.widget]) : [];
    var leftW = s.html ? widgets.filter(function (w) { return w.left; }) : [];   // left: true → 왼쪽 열에 배치
    widgets = widgets.filter(function (w) { return leftW.indexOf(w) < 0; });
    var hasRight = widgets.length || s.side;
    var wide = widgets.some(function (w) { return w.wide || W[w.type] && W[w.type].wide; });
    var layout = s.layout || (s.html && hasRight ? (wide ? 'split-r' : 'split') : 'stack');
    body = el('div', 'slide-body ' + layout);
    if (s.html) {
      var lcol = body.appendChild(el('div', 'col prose', s.html));
      leftW.forEach(function (w) { if (W[w.type]) lcol.appendChild(W[w.type](w)); });
    }
    if (hasRight) {
      var col = el('div', 'col');
      if (s.side) col.appendChild(el('div', 'col prose', s.side));
      widgets.forEach(function (w) {
        if (!W[w.type]) { col.appendChild(el('div', 'callout warn', '알 수 없는 위젯: ' + w.type)); return; }
        try { col.appendChild(W[w.type](w)); } catch (err) { col.appendChild(el('div', 'callout warn', '위젯 오류: ' + w.type)); if (window.console) console.error(err); }
      });
      body.appendChild(col);
      if (s.html && col.querySelector('.w-map')) body.className = 'slide-body split-r has-map';   // 지도는 넓게
    }
    sec.appendChild(body);
    // 누르는 곳 번호 + 따라 해보기 바
    var taps = qsa('[data-tap]', sec);
    // 영상 슬라이드는 ‘영상 보기 → 볼 것 확인’ 순서로 번호를 매김
    if (widgets.some(function (w) { return w.type === 'video'; })) {
      body.classList.add('has-video');
      var isV = function (t) { return /youtu/.test(t.getAttribute('href') || ''); };
      taps = taps.filter(isV).concat(taps.filter(function (t) { return !isV(t); }));
    }
    if (taps.length || s.activity) {
      taps.forEach(function (t, j) { t.setAttribute('data-tapn', j + 1); });
      var bar = el('div', 'activity');
      bar.innerHTML = (s.activity && s.activity.title ? '<span class="act-l">' + s.activity.icon + ' ' + s.activity.title + '</span><span class="act-tx">' + s.activity.text + '</span>' + (taps.length ? '<span class="act-arr">·</span>' : '') : '') + (taps.length || typeof s.activity === 'string' ? '<span class="act-l">👉 따라 해보기</span>' : '') + (typeof s.activity === 'string' ? '<span class="act-tx">' + s.activity + '</span>' + (taps.length ? '<span class="act-arr">·</span>' : '') : '') +
        taps.map(function (t, j) { return '<span class="act-i"><span class="tapn">' + (j + 1) + '</span>' + t.getAttribute('data-tap') + '</span>'; }).join('<span class="act-arr">›</span>');
      sec.appendChild(bar);
    }
    wrap.appendChild(sec);
    return wrap;
  }

  /* =========================================================
     대시보드(index) 렌더링
     ========================================================= */
  function renderIndex() {
    var root = document.getElementById('app');
    document.title = COURSE.title;
    var hero = el('header', 'hero');
    hero.innerHTML = '<span class="tag" style="justify-self:start;background:#fff;color:var(--primary)">' + (COURSE.badge || '14회차 강의') + '</span><h1>' + COURSE.title + '</h1><p>' + (COURSE.subtitle || '') + '</p>' +
      (COURSE.info ? '<dl class="class-info">' + COURSE.info.map(function (r) { return '<div><dt>' + r[0] + '</dt><dd>' + r[1] + '</dd></div>'; }).join('') + '</dl>' : '') +
      '<div class="how"><span>📖 카드를 누르면 수업 페이지가 열려요</span><span>▶ 수업 모드: 한 장씩 크게 (←/→ 키)</span><span>👆 분홍 번호 = 직접 눌러 볼 곳</span><a href="#data">📥 실습 자료 받기</a></div>';
    root.appendChild(hero);
    if (COURSE.schedule) {
      var weeks = [];
      COURSE.schedule.forEach(function (r) { (weeks[r[0]] = weeks[r[0]] || []).push(r); });
      var nx = nextClass();
      var sch = el('section', 'sched');
      sch.innerHTML = '<details' + (window.innerWidth >= 860 ? ' open' : '') + '><summary>📅 학기 일정 (' + LESSONS.length + '회차 · 금요일)' + (nx ? ' <a class="nx-link" href="lesson.html?n=' + nx[3] + '">다음 수업: ' + nx[1] + '(' + nx[2] + ') ' + nx[3] + '회차 →</a>' : '') + '</summary><div class="sched-grid">' +
        weeks.filter(Boolean).map(function (rows) {
          return '<div class="sw"><span class="wk">' + rows[0][0] + '주</span>' + rows.map(function (r) {
            if (typeof r[3] !== 'number') return '<span class="sd off"><b>' + r[1] + '(' + r[2] + ')</b> ' + r[3] + '</span>';
            var l = LESSONS.find(function (x) { return x.n === r[3]; });
            return '<a class="sd' + (nx && nx[3] === r[3] ? ' next' : '') + '" href="lesson.html?n=' + r[3] + '" style="--c:var(--p' + (l ? partOf(l.part).num : 1) + ')"><b>' + r[1] + '(' + r[2] + ')</b> <i>' + r[3] + '회차</i> ' + (l ? l.title : '') + '</a>';
          }).join('') + '</div>';
        }).join('') + '</div></details>';
      root.appendChild(sch);
    }
    var wrap = el('main', 'parts');
    (COURSE.parts || []).forEach(function (p) {
      var sec = el('section', 'part-sec');
      sec.style.setProperty('--c', 'var(--p' + p.num + ')');
      var ls = LESSONS.filter(function (l) { return l.part === p.id; });
      sec.innerHTML = '<div class="part-h"><span class="pn">파트 ' + p.id + '</span><h2>' + p.name + '</h2><p>' + (p.desc || '') + '</p></div><div class="l-grid">' +
        ls.map(function (l) {
          return '<article class="l-card"><a class="stretch" href="lesson.html?n=' + l.n + '" aria-label="' + l.n + '회차 ' + l.title + ' 열기"></a><span class="no">' + l.n + '회차' + (dateOf(l.n) ? ' <small>· ' + dateOf(l.n) + '</small>' : '') + '</span><h3>' + l.title + '</h3><p>' + (l.subtitle || '') + '</p>' +
            '<div class="tags">' + (l.tags || []).map(function (t) { return '<span class="tag">' + t + '</span>'; }).join('') + '<span class="tag">⏱ 약 ' + lessonMinutes(l) + '분</span></div>' +
            '<div class="go"><span class="main">📖 수업 열기</span><a href="lesson.html?n=' + l.n + '&mode=present">▶ 수업 모드</a></div></article>';
        }).join('') + '</div>';
      wrap.appendChild(sec);
    });
    root.appendChild(wrap);
    if (COURSE.files && W.files) {
      var lib = el('section', 'lib'); lib.id = 'data';
      lib.innerHTML = '<h2>📥 실습 자료실</h2><p>공간자료를 여기서 바로 내려받을 수 있어요. 받은 zip은 <b>반드시 압축을 푼 다음</b> QGIS에서 여세요.</p>';
      var g = function (kind) { return Object.keys(COURSE.files).filter(function (k) { return (COURSE.files[k].kind || 'data') === kind; }); };
      lib.appendChild(W.files({ title: '', keys: g('data') }));
      if (g('form').length) { lib.appendChild(el('h3', '', '📝 과제 보고서 양식 (한글)')); lib.appendChild(W.files({ title: '', keys: g('form') })); }
      root.appendChild(lib);
    }
    root.appendChild(el('footer', 'footer', COURSE.footer || ''));
  }

  /* 맨 위로 단추: 휴대폰·세로 태블릿(860px 미만)에서 한 화면쯤 내려가면 나타남. 모양과 숨김 조건은 style.css의 .totop */
  function addToTop() {
    var b = el('button', 'totop', '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19.5V5M5.5 11.5 12 5l6.5 6.5"/></svg>');
    b.type = 'button'; b.title = '맨 위로'; b.setAttribute('aria-label', '맨 위로');
    b.addEventListener('click', function () {
      var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: still ? 'instant' : 'smooth' });
    });
    function check() { b.classList.toggle('show', window.pageYOffset > window.innerHeight * .8); }
    window.addEventListener('scroll', check, { passive: true });
    window.addEventListener('resize', check);
    document.body.appendChild(b); check();
  }

  document.addEventListener('DOMContentLoaded', function () {
    if (document.body.dataset.page === 'index') renderIndex(); else renderLesson();
    addToTop();
  });
})();
