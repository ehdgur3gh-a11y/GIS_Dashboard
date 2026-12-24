/* 강의 기본 정보 — 제목·시간표·학기 일정·실습 자료는 여기서 고치세요 */
window.COURSE = {
  title: '공간정보분석및실습',
  badge: '14회차 강의 · 4개 파트 · 2027-1학기',
  info: [
    ['📚 과목', '공간정보분석및실습<br>(3학년 · 3학점, 이론 2·실습 2)'],
    ['🧑‍🏫 강의', '나라 연구교수<br><small>팀티칭 · 유승환 교수</small>'],
    ['🗓️ 수업 시간', '금 1–4교시<br>09:00–12:50'],
    ['📍 강의실', '농2-306']
  ],
  classMin: 200,
  /* 학기 일정 — [주차, 날짜, 요일, 회차 번호 또는 쉬는 이유] */
  year: 2027,
  schedule: [
    [1, '3/5', '금', 1], [2, '3/12', '금', 2], [3, '3/19', '금', 3], [4, '3/26', '금', 4], [5, '4/2', '금', 5],
    [6, '4/9', '금', 6], [7, '4/16', '금', 7], [8, '4/23', '금', '중간고사 주간'], [9, '4/30', '금', 8], [10, '5/7', '금', 9],
    [11, '5/14', '금', 10], [12, '5/21', '금', 11], [13, '5/28', '금', 12], [14, '6/4', '금', 13], [15, '6/11', '금', 14]
  ],
  subtitle: 'QGIS로 지도를 만들고, 분석하고, 농촌 현장 문제를 풀어요. 개념은 이 페이지에서 지도를 눌러 보며 익히고, 실습은 QGIS에서 직접 해요.',
  footer: '지도 자료: © OpenStreetMap contributors (ODbL), QGIS Training Data, 브이월드 · 법적 효력이 없는 교육용 자료예요<br>단축키: P 수업 모드, G 클릭 안내, ←/→ 넘기기, F 전체화면',
  parts: [
    { id: 'Ⅰ', num: 1, name: '기본 지도 만들기', desc: 'GIS가 무엇인지 알고, 레이어를 쌓아 첫 지도를 만들어요' },
    { id: 'Ⅱ', num: 2, name: '속성과 표현', desc: '속성 테이블, 라벨, 범주화, 그리고 인쇄용 조판까지' },
    { id: 'Ⅲ', num: 3, name: '데이터 만들기와 분석', desc: '직접 그리고, 좌표계를 맞추고, 버퍼·통계로 답을 찾아요' },
    { id: 'Ⅳ', num: 4, name: '현장 문제 풀기', desc: '취약성 지도, 저수지 유역, 농촌용수 수혜구역' }
  ],
  /* 실습 자료 — path를 지우면 받기 버튼 대신 ‘수업 시간에 배부’로 표시돼요 */
  files: {
    swellendam: { name: '스웰렌담 기본 자료', desc: '2~7·9·10회차 · 도로, 건물, 토지이용, 하천, 보호구역', path: 'data/swellendam.zip', size: '1.2MB', src: 'QGIS Training Data 3.40 (GPLv2) · © OpenStreetMap contributors (ODbL)' },
    aerial: { name: '항공사진', desc: '7회차 · 학교 부지 디지타이징용 래스터', path: 'data/aerial.zip', size: '13.5MB', src: 'QGIS Training Data 3.40 (GPLv2) · 원자료 남아공 NGI' },
    world: { name: '세계지도', desc: '8회차 · 대륙, 바다, 남아프리카공화국', path: 'data/world.zip', size: '14.9MB', src: 'QGIS Training Data 3.40 (GPLv2)' },
    srtm: { name: '고도 자료 (SRTM)', desc: '10회차 · 공간 통계와 보간용 DEM', path: 'data/srtm.zip', size: '1.1MB', src: 'QGIS Training Data 3.40 (GPLv2) · 원자료 NASA/USGS SRTM' },
    vulnerability: { name: '취약성 평가 자료', desc: '11회차 · 시도·시군구 경계와 평가 결과 CSV', path: 'data/vulnerability.zip', size: '1.0MB', src: '수업용 자료 · 경계를 단순화해 면적 측정에는 쓸 수 없어요' },
    watershed: { name: '백련저수지 자료', desc: '12회차 · 5 m DEM, 유역 경계, 토지이용', path: 'data/watershed.zip', size: '1.3MB', src: '수업용 자료' },
    hampyeong: { name: '함평군 경계·용도 자료', desc: '13·14회차 · 시군구·읍면동·리 경계, 농업진흥지역, 광산', path: 'data/hampyeong.zip', size: '10.1MB', src: '브이월드(국토교통부) 자료를 함평군 주변만 추출' },
    cadastral: { name: '나산면 연속지적도', desc: '14회차 · 필지 28,836개와 법정동코드 표', path: 'data/hampyeong_cadastral.zip', size: '4.3MB', src: '브이월드 연속지적도(2026-05)·행정표준코드에서 추출 · 법적 효력 없음' },
    /* 농어촌공사 시설물: 공개 배포 승인을 받으면 zip을 data/ 폴더에 넣고 path: 'data/facilities.zip' 을 추가하세요 */
    facilities: { name: '농촌용수 시설물', desc: '13·14회차 · 양수장, 용수로, 저수지, 신규시설, SVG 기호', size: '2.9MB', src: '한국농어촌공사 자료' },
    form1: { kind: 'form', name: '라벨·범주화 보고서', desc: '4·5회차 과제', path: 'data/forms/report_1_label_class.hwpx', save: '보고서_라벨과 범주화.hwpx', size: '한글', src: '' },
    form2: { kind: 'form', name: '범주화·맵 조판 보고서', desc: '5·6회차 과제', path: 'data/forms/report_2_layout.hwpx', save: '보고서_맵 조판.hwpx', size: '한글', src: '' },
    form3: { kind: 'form', name: '조판·벡터 만들기 보고서', desc: '6·7회차 과제', path: 'data/forms/report_3_digitizing.hwpx', save: '보고서_벡터 만들기.hwpx', size: '한글', src: '' },
    form4: { kind: 'form', name: '벡터 분석·공간 통계 보고서', desc: '9·10회차 과제', path: 'data/forms/report_4_vector_stat.hwpx', save: '보고서_벡터 분석과 공간 통계.hwpx', size: '한글', src: '' },
    form5: { kind: 'form', name: '농촌용수 보고서', desc: '13·14회차 과제', path: 'data/forms/report_5_rural_water.hwpx', save: '보고서_농촌용수.hwpx', size: '한글', src: '' }
  }
};
window.LESSONS = [];

/* ---------- 내용을 짧게 쓰기 위한 도우미 ---------- */
window.CARDS = function (n, list) { return '<div class="cards c' + n + '">' + list.map(function (c) { return '<div class="card"><span class="ic">' + c[0] + '</span><h4>' + c[1] + '</h4><p>' + c[2] + '</p></div>'; }).join('') + '</div>'; };
window.FLOW = function (list) { return '<div class="flow">' + list.map(function (c) { return '<div class="box">' + c[0] + (c[1] ? '<small>' + c[1] + '</small>' : '') + '</div>'; }).join('<span class="arr">→</span>') + '</div>'; };
window.TABLE = function (head, rows) { return '<table class="simple"><tr>' + head.map(function (h) { return '<th>' + h + '</th>'; }).join('') + '</tr>' + rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + c + '</td>'; }).join('') + '</tr>'; }).join('') + '</table>'; };
window.NOTE = function (t, k) { return '<div class="callout ' + (k || '') + '">' + t + '</div>'; };
window.LEAD = function (t) { return '<p class="lead">' + t + '</p>'; };
/* DO([...]) → 번호가 붙은 실습 순서. 글 안의 [메뉴]는 메뉴 모양으로 바뀜 */
window.DO = function (list) { return '<ol class="do">' + list.map(function (t) { return '<li>' + MP(t) + '</li>'; }).join('') + '</ol>'; };
window.MP = function (t) { return t.replace(/\[([^\]]+)\]/g, '<span class="mp">$1</span>'); };
window.SHOT = function (img, cap) { return { type: 'shot', img: img, cap: cap }; };
window.OSM = '배경지도 © OpenStreetMap contributors';
window.BASE = '배경지도 © OpenStreetMap contributors © CARTO';
