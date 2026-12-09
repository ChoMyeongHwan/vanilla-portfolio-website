# 나를 소개하는 웹페이지 처음부터 만들기

> 순수 HTML5, CSS3, Vanilla JavaScript(ES6+)만으로 구현한 반응형 포트폴리오 웹사이트 (중앙 STATE 아키텍처, GitHub API 비동기 연동, 언어별 프로젝트 필터링, 다크 모드 지원)

---

## 📖 프로젝트 소개

본 프로젝트는 외부 UI 프레임워크나 라이브러리(React, Vue, jQuery, Bootstrap, Tailwind CSS 등) 없이 웹 표준 기술인 **순수 HTML5, CSS3, Vanilla JavaScript**만으로 완성한 반응형 포트폴리오 웹사이트입니다.

단순 정적 화면 구성을 넘어 **사용자 이벤트 -> 상태 변경 -> 화면 업데이트**(`setState` 및 `render`)로 이어지는 단방향 데이터 흐름 아키텍처를 순수 자바스크립트로 설계했습니다. 또한 GitHub REST API를 연동하여 4대 비동기 상태(로딩, 성공, 에러/레이트 리밋, 빈 데이터)를 UI로 표현하며, `Array.filter` 기반 언어별 필터링과 실시간 폼 유효성 검사를 지원합니다.

- **GitHub 저장소 URL**: [https://github.com/ChoMyeongHwan/vanilla-portfolio-website](https://github.com/ChoMyeongHwan/vanilla-portfolio-website)
- **배포 사이트 URL (GitHub Pages)**: [https://chomyeonghwan.github.io/vanilla-portfolio-website/](https://chomyeonghwan.github.io/vanilla-portfolio-website/)

### 📚 학습 및 아키텍처 문서 (`docs/`)
- **[웹 프론트엔드 핵심 기초 개념서](docs/basic-concepts.md)**: 시맨틱 태그, CSS 변수, Flexbox vs Grid, 모바일 퍼스트, DOM/이벤트, 비동기, 상태 관리 기초 개념 정리
- **[탑다운(Top-Down) 아키텍처 & 구술 대비 학습 가이드](docs/study-guide.md)**: 전체 시스템 구조, 기능 시연 동선, 핵심 설계 원리 및 코드 라인별 흐름 추적 가이드

---

## 🖼️ 화면 스크린샷

### 1. 데스크톱 화면 (라이트 모드)
![데스크톱 라이트 모드 스크린샷](images/screenshot-desktop-light.png)

### 2. 데스크톱 화면 (다크 모드)
![데스크톱 다크 모드 스크린샷](images/screenshot-desktop-dark.png)

### 3. 모바일 반응형 화면 (`390x844`)
![모바일 반응형 화면 스크린샷](images/screenshot-mobile.png)

---

## 🎯 핵심 학습 및 설계 목표

- **시맨틱 마크업과 웹 접근성**: `div` 남발을 지양하고 `<header>`, `<nav>`, `<main>`, `<section>`, `<article>`, `<footer>` 시맨틱 태그와 WAI-ARIA 속성, `<label for="...">` 매칭, 키보드 `Escape` 모바일 메뉴 닫기, 폼 오류 필드 자동 포커스를 적용했습니다.
- **CSS 변수와 모바일 퍼스트 반응형**: `:root` 및 `[data-theme="dark"]` 디자인 토큰으로 색상, 폰트, 간격을 관리하고, 모바일 기본 스타일 위에 태블릿(`768px`)과 데스크톱(`1024px`) 브레이크포인트를 설계했습니다.
- **단방향 중앙 상태 관리**: 분산된 전역 변수 대신 단일 `STATE` 객체와 `setState()` 배치 큐를 통해 다크 모드, GitHub 프로젝트 상태, 언어 필터, Contact 폼 유효성 상태, 모바일 메뉴, 스크롤 UI를 일관되게 동기화합니다.
- **ES6+ 문법 및 배열 고차 함수 활용**: 화살표 함수, 구조분해 할당, 템플릿 리터럴, `Array.filter`, `Array.map`, `Array.forEach`를 적재적소에 활용했습니다.
- **비동기 통신 및 예외 방어**: `fetch`, `async/await`, `try/catch`, `AbortController`(8초 타임아웃)를 결합하여 네트워크 오류 및 GitHub API `403` 레이트 리밋 상황에서도 안내 문구와 재시도/샘플 보기 UI를 제공합니다.

---

## 🏗️ 아키텍처: 중앙 집중형 STATE 패턴

모든 주요 인터랙션은 **이벤트 -> 상태 변경 -> DOM 렌더링** 흐름으로 동작합니다.

```mermaid
flowchart LR
    A["사용자 이벤트 / API 응답"] --> B["setState(newState)"]
    B --> C["단일 STATE 객체"]
    C --> D["renderTheme()"]
    C --> E["renderFilterButtons() / renderProjects()"]
    C --> F["renderForm()"]
    C --> G["renderMobileMenu() / renderScrollUI()"]
```

### 상태 객체 (`STATE`) 구조

```javascript
const STATE = {
  theme: 'light',           // 'light' | 'dark'
  filter: 'all',            // 'all' | 'JavaScript' | 'Java' | 'Python' | ...
  repos: [],                // GitHub API 또는 샘플 저장소 배열
  projectStatus: 'idle',    // 'idle' | 'loading' | 'success' | 'error' | 'empty'
  errorMessage: '',         // 에러 발생 시 상세 메시지
  isRateLimit: false,       // GitHub API 403 호출 제한 여부
  mobileMenuOpen: false,    // 모바일 햄버거 메뉴 열림 여부
  scrollY: 0,               // 현재 수직 스크롤 위치 (px)
  form: {                   // Contact 문의 폼 상태
    values: { name: '', email: '', message: '' },
    errors: { name: '', email: '', message: '' },
    submitted: false
  }
};
```

### 대표 상태 흐름 4가지

1. **다크 모드 토글**: `#theme-toggle` 클릭 -> `localStorage` 저장 및 `setState({ theme })` -> `renderTheme()`에서 `<html data-theme>` 및 아이콘 클래스(`classList.add`/`remove`) 업데이트
2. **GitHub API 호출**: `fetchGitHubProjects()` 실행 -> `setState({ projectStatus: 'loading' | 'success' | 'error' | 'empty', repos })` -> `renderProjects()`에서 스피너, 카드 목록, 에러/재시도, 빈 상태 UI 렌더링
3. **Contact 폼 유효성 검사**: `input`/`blur`/`submit` 이벤트 -> `setState({ form })` -> `renderForm()`에서 `.invalid` 클래스 토글, `textContent` 에러 메시지 표시, 성공 배너 렌더링
4. **언어별 프로젝트 필터링 (보너스)**: `.filter-btn` 클릭 -> `setState({ filter })` -> `renderProjects()` 내부 `STATE.repos.filter(...)` 결과로 카드 목록 재렌더링

---

## 🌟 주요 구현 기능 및 인터랙션 기준값

1. **6대 필수 섹션 구성**:
   - **Hero**: 직무 소개, 인사말, 프로젝트/문의 섹션 이동 CTA 버튼, 데스크톱 엔지니어 프로필 터미널 카드
   - **About**: 프로필 이미지(`alt` 적용), 개발 가치관, MIS 유지보수 및 차세대 개발 실무 경험(1년), Codyssey 동료학습 도전, 취미 소개 카드
   - **Skills**: Backend, Database, Web & Frontend, Tools 4개 분야 기술 스택 목록
   - **Projects**: GitHub REST API 연동 저장소 카드 및 언어별 동적 필터 바
   - **Contact**: 연락처 안내 카드 및 실시간 유효성 검사 문의 폼(이름, 이메일, 문의 내용)
   - **Footer**: 저작권 표기 및 GitHub, 이메일 소셜 링크

2. **인터랙션 세부 기준값 명시**:
   - **네비게이션 스타일 변경 기준값**: 스크롤 **`60px`** 초과 시(`STATE.scrollY > 60`) 헤더에 `.scrolled` 클래스를 부여하여 배경색 및 그림자 강조
   - **스크롤 탑 버튼 노출 기준값**: 스크롤 **`300px`** 초과 시(`STATE.scrollY > 300`) 우측 하단 맨 위로 가기 버튼 노출, 클릭 시 최상단 부드러운 이동
   - **스크롤 애니메이션 임계값**: `IntersectionObserver` 임계값 **`threshold: 0.2`** 적용 (요소가 20% 이상 뷰포트에 진입할 때 `.fade-in-visible` 클래스 부여)
   - **반응형 브레이크포인트**: 모바일 기본(`< 768px`, 햄버거 메뉴 노출), 태블릿(`768px-1023px`, 수평 메뉴 전환), 데스크톱(`>= 1024px`, 히어로 2열 및 스킬 4열 확장)

3. **보너스 과제 구현 내역**:
   - **프로젝트 언어별 필터링**: `Array.filter()`를 활용하여 전체 및 저장소 언어별 실시간 카드 필터링 지원
   - **시스템 다크 모드 감지**: `window.matchMedia('(prefers-color-scheme: dark)')`를 통해 초기 시스템 테마를 자동 감지하고, 수동 설정 전 OS 테마 변경 시 실시간 동기화

---

## 🎨 레이아웃 설계 전략 (Flexbox vs Grid)

| 영역 | 적용 레이아웃 | 선택 이유 및 동작 방식 |
| :--- | :---: | :--- |
| **Header / Nav** | **Flexbox** | 로고(좌측)와 메뉴 및 테마/햄버거 버튼(우측)의 1차원 수평 정렬(`justify-content: space-between`)에 적합 |
| **Hero 섹션** | **Flexbox & Grid** | 모바일/태블릿에서는 Flexbox 세로 배치, 데스크톱(`1024px` 이상)에서는 Grid(`1.15fr 0.85fr`)로 소개글과 터미널 카드 비대칭 2열 구성 |
| **About 섹션** | **Flexbox** | 모바일 세로 스택(`column`)에서 태블릿 이상 가로 배치(`row`)로 전환하며 좌측 `sticky` 프로필 영역과 우측 소개 카드 흐름 구성 |
| **Skills 섹션** | **Grid** | 브레이크포인트에 따라 1열(`모바일`) -> 2열(`768px`) -> 4열(`1024px`)로 균일한 카드 너비와 높이를 유지하는 2차원 정렬에 적합 |
| **Projects 섹션** | **Grid** | `repeat(auto-fit, minmax(280px, 1fr))`을 적용하여 뷰포트 너비에 따라 1-3열로 자동 반응형 줄바꿈 처리 |
| **Contact / Footer** | **Flexbox** | 연락처 카드와 입력 폼(1:1), 저작권 문구와 소셜 링크의 세로/가로 축 전환에 최적화 |

---

## 🛠️ 사용 기술 및 제약 사항 준수

| 구분 | 적용 기술 | 제약 사항 준수 내역 |
| :--- | :--- | :--- |
| **HTML** | HTML5 Semantic Markup, WAI-ARIA | 외부 템플릿 미사용, 인라인 이벤트(`onclick`) 0건, 인라인 스타일(`style=`) 0건 |
| **CSS** | CSS3 (`:root` 변수, Flexbox, Grid, Media Queries, Transition) | Bootstrap/Tailwind 등 외부 CSS 프레임워크 미사용, 모바일 퍼스트 작성 |
| **JavaScript** | Vanilla JS (ES6+, `querySelector`, `fetch`, `async/await`, `IntersectionObserver`) | `var` 사용 0건(`const`/`let`만 사용), `defer` 스크립트 연결, `textContent` 및 `innerHTML` 활용 |
| **Fonts / Icons** | Google Fonts (`Inter`, `Noto Sans KR`), Font Awesome 6 | 과제 명세상 허용된 웹 폰트 및 아이콘만 사용 |
| **Deploy** | Git, GitHub Pages | 정적 호스팅 상대 경로 구성 및 외부 접속 URL 배포 완료 |

---

## 📁 프로젝트 폴더 구조

```text
vanilla-portfolio-website/
├── index.html                          # 시맨틱 6대 섹션 마크업 메인 페이지
├── README.md                           # 프로젝트 소개, 아키텍처, 기준값 및 스크린샷 문서
│
├── css/
│   └── style.css                       # CSS 변수(:root, 다크 모드), 모바일 퍼스트 반응형 스타일시트
│
├── js/
│   └── main.js                         # 중앙 STATE, GitHub API 연동, 필터링, 폼 검증 스크립트
│
├── images/
│   ├── profile.png                     # About 섹션 프로필 이미지
│   ├── screenshot-desktop-light.png    # 데스크톱 라이트 모드 스크린샷
│   ├── screenshot-desktop-dark.png     # 데스크톱 다크 모드 스크린샷
│   └── screenshot-mobile.png           # 모바일 반응형 뷰포트 스크린샷
│
└── docs/
    ├── basic-concepts.md               # 비전공자 눈높이 웹 프론트엔드 핵심 기초 개념서
    └── study-guide.md                  # 탑다운 아키텍처 분석 및 평가 대비 심화 학습 가이드
```
