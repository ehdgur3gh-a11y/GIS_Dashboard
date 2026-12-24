# 공간정보분석및실습 · 웹 강의자료

2027학년도 1학기 · 3학년 · 금요일 1–4교시 · 14회차 (중간고사 주간 제외)

PC, 태블릿, 휴대폰에서 바로 열리는 강의자료입니다. 설치나 빌드 과정이 없는 정적 웹페이지입니다.

## 여는 방법

- **내 PC**: `index.html`을 두 번 누르면 열립니다.
- **웹**: GitHub 저장소의 Settings › Pages에서 Source를 `Deploy from a branch`, Branch를 `main` / `(root)`로 정하면 1~2분 뒤 주소가 생깁니다.
- **수업 모드**: 회차 화면에서 `P` 키 또는 [수업 모드]. `←` `→`로 넘깁니다.

## 폴더

| 위치 | 내용 |
|---|---|
| `index.html`, `lesson.html` | 첫 화면, 회차 화면 |
| `assets/data/course.js` | 과목 정보, 일정, 자료실 목록 |
| `assets/data/part1.js` ~ `part4.js` | 1–3 / 4–6 / 7–10 / 11–14회차 본문 |
| `assets/data/geo-*.js` | 웹 지도용으로 줄인 자료 |
| `assets/app.js`, `assets/map.js` | 화면 엔진, 지도 체험 도구 |
| `assets/img/` | QGIS 화면 그림 |
| `data/`, `data/forms/` | 학생이 내려받는 실습 자료, 보고서 양식 |

## 고치는 방법

- **글·퀴즈**: `assets/data/part*.js`에서 해당 회차의 글을 고칩니다.
- **날짜·강의실**: `assets/data/course.js`에서 고칩니다.
- 고친 뒤 학생 화면에 바로 반영되게 하려면 `index.html`과 `lesson.html`의 `?v=숫자`를 1 올립니다.

## 올리지 말아야 할 것

`0_참고자료/`에는 원본 강의자료와 공개 여부를 확인하지 않은 자료가 있습니다. `.gitignore`에 넣어 두었습니다. 웹페이지에서 파일을 끌어다 올리면 `.gitignore`가 적용되지 않으니 이 폴더를 빼고 올리세요.

## 농촌용수 시설물 자료 공개로 바꾸기

한국농어촌공사 시설물 자료는 공개 배포 허용 여부를 확인하지 못해 자료실에 "수업 시간에 배부"로 표시했습니다. 허용을 확인하면 다음과 같이 바꿉니다.

1. `0_참고자료/09_배부용(비공개)/facilities.zip`을 `data/`로 복사합니다.
2. `assets/data/course.js`의 `facilities` 항목에 `path: 'data/facilities.zip'`을 추가합니다.

## 자료 출처

- 스웰렌담·항공사진·세계지도·SRTM: QGIS Training Data 3.40 (GPLv2), © OpenStreetMap contributors (ODbL), NGI, NASA/USGS
- 함평군 경계·농업진흥지역·광산·연속지적도: 브이월드(국토교통부). 공개 배포 전에 자료별 이용 조건을 확인하세요.
- 연속지적도는 참고용이며 법적 효력이 없습니다.
