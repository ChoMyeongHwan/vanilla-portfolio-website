/**
 * ==========================================================================
 * 나를 소개하는 웹페이지 (Vanilla JS) - Main Script
 * 역할: 중앙 상태 관리(STATE), 네비게이션, 다크 모드, 폼 유효성 검사,
 *       GitHub API 비동기 연동, Array.filter 기반 프로젝트 필터링, 스크롤 애니메이션
 * 원칙: var 금지(const/let만 사용), HTML onclick/인라인 style 금지(addEventListener만 사용)
 * 아키텍처: 사용자 이벤트 → setState() 상태 변경 → render*() 화면 업데이트 (단방향 흐름)
 * ==========================================================================
 */

'use strict';

// --------------------------------------------------------------------------
// 1. 전역 상수 및 DOM 요소 참조 (querySelector 일원화)
// --------------------------------------------------------------------------
const GITHUB_USERNAME = 'ChoMyeongHwan';
const GITHUB_API_URL = `https://api.github.com/users/${GITHUB_USERNAME}/repos?sort=updated&per_page=12`;
const THEME_STORAGE_KEY = 'portfolio_theme';
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DEFAULT_FILTER_LANGUAGES = ['JavaScript', 'Java', 'Python', 'HTML', 'CSS'];

const FORM_FIELDS = [
  {
    id: 'name',
    requiredMsg: '이름을 입력해 주세요.'
  },
  {
    id: 'email',
    requiredMsg: '이메일을 입력해 주세요.',
    invalidMsg: '올바른 이메일 주소 형식을 입력해 주세요 (예: example@domain.com)'
  },
  {
    id: 'message',
    requiredMsg: '문의 내용을 입력해 주세요.'
  }
];

// DOM Elements (querySelector 활용)
const header = document.querySelector('#header');
const navMenu = document.querySelector('#nav-menu');
const hamburgerBtn = document.querySelector('#hamburger-btn');
const themeToggleBtn = document.querySelector('#theme-toggle');
const scrollTopBtn = document.querySelector('#scroll-top-btn');
const contactForm = document.querySelector('#contact-form');
const projectFilters = document.querySelector('#project-filters');
const projectsContainer = document.querySelector('#projects-container');
const formFeedback = document.querySelector('#form-feedback');

// 폼 성공 알림 타이머 및 모바일 메뉴 포커스 복귀 플래그
let feedbackTimeoutId = null;
let shouldRestoreMenuFocus = false;
let scrollObserver = null;

/**
 * 동적 문자열 HTML 특수문자 이스케이프 (XSS 방지 및 태그 깨짐 방어)
 * @param {string} value
 * @returns {string}
 */
const escapeHtml = (value) => String(value)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

/**
 * 언어 문자열을 CSS 클래스용 슬러그로 변환
 * @param {string} lang
 * @returns {string}
 */
const toLangSlug = (lang) => String(lang || 'other')
  .toLowerCase()
  .replace(/[^a-z0-9-]/g, '') || 'other';

// --------------------------------------------------------------------------
// 2. 중앙 상태(STATE) 객체 & 상태 관리 시스템
//    모든 핵심 UI 상태를 단일 객체에서 통합 관리하며,
//    setState()를 통해서만 상태를 변경하고 연관 렌더 함수를 일괄 호출합니다.
// --------------------------------------------------------------------------

/**
 * 앱 전체 상태를 중앙 집중 관리하는 단일 상태 객체
 */
const STATE = {
  theme: 'light',
  filter: 'all',
  repos: [],
  projectStatus: 'idle',
  errorMessage: '',
  isRateLimit: false,
  mobileMenuOpen: false,
  scrollY: 0,
  form: {
    values: { name: '', email: '', message: '' },
    errors: { name: '', email: '', message: '' },
    submitted: false
  }
};

/**
 * 상태 변경 함수 — STATE를 직접 수정하지 않고 반드시 이 함수를 통해 변경합니다.
 * Set 큐를 사용하여 한 번의 setState 호출에서 중복 렌더링을 방지합니다.
 * @param {Partial<typeof STATE>} newState
 */
const setState = (newState) => {
  const renderQueue = new Set();

  Object.keys(newState).forEach((key) => {
    const nextValue = newState[key];

    // 원시 타입 값이 기존 상태와 동일하면 불필요한 DOM 업데이트 생략
    if (typeof nextValue !== 'object' && STATE[key] === nextValue) {
      return;
    }

    STATE[key] = nextValue;

    switch (key) {
      case 'theme':
        renderQueue.add(renderTheme);
        break;
      case 'repos':
        renderQueue.add(renderFilterButtons);
        renderQueue.add(renderProjects);
        break;
      case 'filter':
        renderQueue.add(syncFilterButtons);
        renderQueue.add(renderProjects);
        break;
      case 'projectStatus':
      case 'errorMessage':
      case 'isRateLimit':
        renderQueue.add(renderProjects);
        break;
      case 'mobileMenuOpen':
        renderQueue.add(renderMobileMenu);
        break;
      case 'scrollY':
        renderQueue.add(renderScrollUI);
        break;
      case 'form':
        renderQueue.add(renderForm);
        break;
    }
  });

  renderQueue.forEach((renderFn) => renderFn());
};

// --------------------------------------------------------------------------
// 3. 렌더 함수들 — STATE에 기반한 UI 렌더링 (상태 → 뷰 단방향 흐름)
// --------------------------------------------------------------------------

/**
 * 테마 렌더: STATE.theme에 따라 루트 data-theme 속성 및 아이콘 클래스를 동기화합니다.
 */
const renderTheme = () => {
  document.documentElement.setAttribute('data-theme', STATE.theme);

  const themeIcon = themeToggleBtn ? themeToggleBtn.querySelector('.theme-icon') : null;
  if (themeIcon) {
    if (STATE.theme === 'dark') {
      themeIcon.classList.remove('fa-moon');
      themeIcon.classList.add('fa-sun');
    } else {
      themeIcon.classList.remove('fa-sun');
      themeIcon.classList.add('fa-moon');
    }
  }
};

/**
 * 모바일 메뉴 렌더: STATE.mobileMenuOpen에 따라 메뉴 표시/숨김을 동기화합니다.
 */
const renderMobileMenu = () => {
  if (!navMenu || !hamburgerBtn) return;

  navMenu.classList.toggle('active', STATE.mobileMenuOpen);
  hamburgerBtn.classList.toggle('active', STATE.mobileMenuOpen);
  hamburgerBtn.setAttribute('aria-expanded', String(STATE.mobileMenuOpen));

  if (STATE.mobileMenuOpen) {
    const firstLink = navMenu.querySelector('.nav-link');
    if (firstLink) firstLink.focus();
  } else if (shouldRestoreMenuFocus) {
    shouldRestoreMenuFocus = false;
    if (window.innerWidth < 768) {
      hamburgerBtn.focus();
    }
  }
};

/**
 * 스크롤 UI 렌더: STATE.scrollY에 따라 헤더 배경(60px), 스크롤탑 버튼(300px), 활성 메뉴를 동기화합니다.
 */
const renderScrollUI = () => {
  if (header) {
    header.classList.toggle('scrolled', STATE.scrollY > 60);
  }
  if (scrollTopBtn) {
    scrollTopBtn.classList.toggle('visible', STATE.scrollY > 300);
  }
  highlightActiveNavLink();
};

/**
 * 필터 버튼 목록 렌더: 기본 언어 목록에 저장소 내 추가 언어를 병합하여 필터 버튼을 구성합니다.
 */
const renderFilterButtons = () => {
  if (!projectFilters) return;

  const languageSet = new Map();
  DEFAULT_FILTER_LANGUAGES.forEach((lang) => {
    languageSet.set(lang.toLowerCase(), lang);
  });

  STATE.repos.forEach((repo) => {
    if (repo && repo.language) {
      const key = repo.language.toLowerCase();
      if (!languageSet.has(key)) {
        languageSet.set(key, repo.language);
      }
    }
  });

  const allBtnHtml = `
    <button class="filter-btn ${STATE.filter === 'all' ? 'active' : ''}" data-filter="all" type="button">
      <i class="fa-solid fa-layer-group" aria-hidden="true"></i> 전체
    </button>
  `;

  const langBtnsHtml = Array.from(languageSet.values()).map((lang) => {
    const isActive = STATE.filter.toLowerCase() === lang.toLowerCase();
    const safeLang = escapeHtml(lang);
    const slug = toLangSlug(lang);
    return `
      <button class="filter-btn ${isActive ? 'active' : ''}" data-filter="${safeLang}" type="button">
        <span class="lang-dot lang-${slug}" aria-hidden="true"></span> ${safeLang}
      </button>
    `;
  }).join('');

  projectFilters.innerHTML = allBtnHtml + langBtnsHtml;
};

/**
 * 필터 버튼 활성화 클래스 동기화
 */
const syncFilterButtons = () => {
  const filterBtns = document.querySelectorAll('.filter-btn');
  filterBtns.forEach((btn) => {
    const btnFilter = btn.dataset.filter || '';
    const isActive = btnFilter.toLowerCase() === STATE.filter.toLowerCase();
    btn.classList.toggle('active', isActive);
  });
};

/**
 * 프로젝트 렌더: STATE.projectStatus, STATE.repos, STATE.filter에 따라 프로젝트 목록 UI를 렌더링합니다.
 * Array.filter와 Array.map, 구조분해 할당, 템플릿 리터럴을 활용합니다.
 */
const renderProjects = () => {
  if (!projectsContainer) return;

  switch (STATE.projectStatus) {
    case 'loading':
      projectsContainer.innerHTML = `
        <div class="state-container loading-state">
          <div class="spinner" aria-hidden="true"></div>
          <p class="state-text">GitHub 저장소 목록을 불러오는 중입니다...</p>
        </div>
      `;
      return;

    case 'error':
      renderProjectError();
      return;

    case 'empty':
      renderProjectEmpty();
      return;

    case 'success':
      break;

    default:
      return;
  }

  // Array.filter 기반 언어별 필터링
  const filteredRepos = STATE.filter === 'all'
    ? STATE.repos
    : STATE.repos.filter((repo) => {
        const lang = (repo.language || '').toLowerCase();
        return lang === STATE.filter.toLowerCase();
      });

  // 선택한 언어에 해당하는 프로젝트가 없는 경우
  if (filteredRepos.length === 0) {
    projectsContainer.innerHTML = `
      <div class="filter-empty-state">
        <i class="fa-solid fa-filter-circle-xmark" aria-hidden="true"></i>
        <p class="filter-empty-text"></p>
        <button class="btn btn-secondary filter-reset-btn" type="button">
          <i class="fa-solid fa-rotate-left" aria-hidden="true"></i> 전체 보기
        </button>
      </div>
    `;

    const emptyTextEl = projectsContainer.querySelector('.filter-empty-text');
    if (emptyTextEl) {
      emptyTextEl.textContent = `'${STATE.filter}' 언어로 작성된 프로젝트가 없습니다.`;
    }

    const resetBtn = projectsContainer.querySelector('.filter-reset-btn');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        setState({ filter: 'all' });
      });
    }
    return;
  }

  // 성공 상태: ES6+ 구조분해 할당 + Array.map + 템플릿 리터럴로 카드 생성
  const cardsHtml = filteredRepos.map((repo) => {
    const {
      name = 'untitled-repo',
      description,
      html_url: htmlUrl = '#',
      language,
      stargazers_count: stargazersCount = 0
    } = repo;

    const safeName = escapeHtml(name);
    const safeDesc = escapeHtml(description || '등록된 프로젝트 설명이 없습니다.');
    const repoLang = language || '기타';
    const safeLang = escapeHtml(repoLang);
    const langSlug = toLangSlug(repoLang);
    const safeUrl = /^https?:\/\//i.test(htmlUrl) ? escapeHtml(htmlUrl) : '#';
    const safeStars = Number.isFinite(Number(stargazersCount)) ? Number(stargazersCount) : 0;

    return `
      <article class="project-card">
        <div class="project-card-top">
          <div class="project-header-row">
            <span class="project-icon-box" aria-hidden="true">
              <i class="fa-solid fa-book-bookmark"></i>
            </span>
            <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" class="project-external-btn" aria-label="${safeName} 저장소 바로가기">
              <i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i>
            </a>
          </div>
          <h3 class="project-title">
            <a href="${safeUrl}" target="_blank" rel="noopener noreferrer">${safeName}</a>
          </h3>
          <p class="project-desc">${safeDesc}</p>
        </div>
        <div class="project-meta">
          <span class="project-lang">
            <span class="lang-dot lang-${langSlug}" aria-hidden="true"></span>
            ${safeLang}
          </span>
          <span class="project-stars">
            <i class="fa-solid fa-star" aria-hidden="true"></i> ${safeStars}
          </span>
        </div>
      </article>
    `;
  }).join('');

  projectsContainer.innerHTML = cardsHtml;

  // 동적으로 생성된 카드에 스크롤 애니메이션 관찰 연결
  observeAnimatedTargets(projectsContainer);
};

/**
 * 에러 상태 UI 렌더링 ("프로젝트를 불러올 수 없습니다" 메시지 + 재시도 버튼)
 */
const renderProjectError = () => {
  if (!projectsContainer) return;

  const rateLimitNotice = STATE.isRateLimit
    ? '<p class="error-notice">GitHub API 시간당 호출 제한(60회, 403 응답)이 발생했습니다. 잠시 후 다시 시도하거나 샘플 프로젝트를 확인해 주세요.</p>'
    : '';

  projectsContainer.innerHTML = `
    <div class="state-container error-state">
      <i class="fa-solid fa-triangle-exclamation state-icon state-icon-error" aria-hidden="true"></i>
      <p class="state-text error-detail-text"></p>
      ${rateLimitNotice}
      <div class="error-actions">
        <button id="retry-btn" class="btn btn-primary" type="button">
          <i class="fa-solid fa-rotate-right" aria-hidden="true"></i> 다시 시도
        </button>
        <button id="demo-btn" class="btn btn-secondary" type="button">
          <i class="fa-solid fa-eye" aria-hidden="true"></i> 샘플 프로젝트 보기
        </button>
      </div>
    </div>
  `;

  const detailTextEl = projectsContainer.querySelector('.error-detail-text');
  if (detailTextEl) {
    detailTextEl.textContent = STATE.errorMessage
      ? `프로젝트를 불러올 수 없습니다. (${STATE.errorMessage})`
      : '프로젝트를 불러올 수 없습니다.';
  }

  const retryBtn = projectsContainer.querySelector('#retry-btn');
  if (retryBtn) {
    retryBtn.addEventListener('click', fetchGitHubProjects);
  }

  const demoBtn = projectsContainer.querySelector('#demo-btn');
  if (demoBtn) {
    demoBtn.addEventListener('click', () => {
      setState({
        repos: SAMPLE_PROJECTS,
        projectStatus: 'success',
        filter: 'all'
      });
    });
  }
};

/**
 * 빈 데이터 상태 UI 렌더링 ("표시할 프로젝트가 없습니다" 메시지)
 */
const renderProjectEmpty = () => {
  if (!projectsContainer) return;

  projectsContainer.innerHTML = `
    <div class="state-container empty-state">
      <i class="fa-solid fa-folder-open state-icon state-icon-empty" aria-hidden="true"></i>
      <p class="state-text">표시할 프로젝트가 없습니다.</p>
      <button id="empty-demo-btn" class="btn btn-secondary btn-demo-margin" type="button">
        <i class="fa-solid fa-eye" aria-hidden="true"></i> 샘플 프로젝트 불러오기
      </button>
    </div>
  `;

  const emptyDemoBtn = projectsContainer.querySelector('#empty-demo-btn');
  if (emptyDemoBtn) {
    emptyDemoBtn.addEventListener('click', () => {
      setState({
        repos: SAMPLE_PROJECTS,
        projectStatus: 'success',
        filter: 'all'
      });
    });
  }
};

/**
 * 폼 렌더: STATE.form 상태에 따라 각 필드의 invalid 스타일, 에러 문구(textContent), 성공 배너를 동기화합니다.
 */
const renderForm = () => {
  if (!contactForm) return;

  FORM_FIELDS.forEach(({ id }) => {
    const inputEl = contactForm.querySelector(`#${id}`);
    const errorEl = contactForm.querySelector(`#${id}-error`);
    if (!inputEl || !errorEl) return;

    const errorMsg = STATE.form.errors[id] || '';
    const hasError = Boolean(errorMsg);

    inputEl.classList.toggle('invalid', hasError);
    if (hasError) {
      inputEl.setAttribute('aria-invalid', 'true');
    } else {
      inputEl.removeAttribute('aria-invalid');
    }

    // textContent로 에러 메시지 텍스트 업데이트
    errorEl.textContent = errorMsg;
  });

  if (formFeedback) {
    if (STATE.form.submitted) {
      formFeedback.classList.add('success');
      formFeedback.innerHTML = `
        <i class="fa-solid fa-circle-check" aria-hidden="true"></i>
        <span><strong>메시지가 성공적으로 전송되었습니다!</strong> 빠른 시일 내에 회신드리겠습니다.</span>
      `;
    } else {
      formFeedback.classList.remove('success');
      formFeedback.textContent = '';
    }
  }
};

// --------------------------------------------------------------------------
// 4. 데모용 샘플 프로젝트 데이터 (API 403 Rate Limit 또는 오프라인/빈 저장소 대비)
// --------------------------------------------------------------------------
const SAMPLE_PROJECTS = [
  {
    name: 'mis-core-system',
    description: '사내 경영정보시스템(MIS) 데이터 흐름 및 핵심 비즈니스 로직 유지보수 프로젝트',
    html_url: `https://github.com/${GITHUB_USERNAME}/mis-core-system`,
    language: 'Java',
    stargazers_count: 3
  },
  {
    name: 'nextgen-data-migrator',
    description: '레거시 시스템에서 차세대 시스템으로의 대용량 데이터 이관 및 정합성 검증 모듈',
    html_url: `https://github.com/${GITHUB_USERNAME}/nextgen-data-migrator`,
    language: 'Python',
    stargazers_count: 5
  },
  {
    name: 'vanilla-portfolio-website',
    description: '순수 HTML/CSS/JavaScript로 구현한 반응형 포트폴리오 웹사이트 (GitHub API 연동)',
    html_url: `https://github.com/${GITHUB_USERNAME}/vanilla-portfolio-website`,
    language: 'JavaScript',
    stargazers_count: 2
  }
];

// --------------------------------------------------------------------------
// 5. 네비게이션 & 스크롤 인터랙션
// --------------------------------------------------------------------------

/**
 * 현재 스크롤 위치에 맞춰 네비게이션 활성 링크(.active) 업데이트
 */
const highlightActiveNavLink = () => {
  const sections = document.querySelectorAll('main section[id]');
  const navLinks = document.querySelectorAll('.nav-link');
  const headerHeight = header ? header.offsetHeight : 72;

  // 페이지 최하단 도달 시 마지막 메뉴(Contact) 활성화
  const isAtBottom = (window.innerHeight + STATE.scrollY) >= (document.documentElement.scrollHeight - 80);

  if (isAtBottom) {
    navLinks.forEach((link) => link.classList.remove('active'));
    const contactLink = document.querySelector('.nav-link[href="#contact"]');
    if (contactLink) {
      contactLink.classList.add('active');
    }
    return;
  }

  let currentActiveId = '';
  const triggerPoint = STATE.scrollY + headerHeight + 60;

  sections.forEach((section) => {
    const sectionTop = section.offsetTop;
    const sectionHeight = section.offsetHeight;
    if (triggerPoint >= sectionTop && triggerPoint < sectionTop + sectionHeight) {
      currentActiveId = section.getAttribute('id');
    }
  });

  if (currentActiveId) {
    navLinks.forEach((link) => {
      const href = link.getAttribute('href');
      link.classList.toggle('active', href === `#${currentActiveId}`);
    });
  }
};

/**
 * 페이지 맨 위로 부드럽게 이동
 */
const scrollToTop = () => {
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

// --------------------------------------------------------------------------
// 6. 스크롤 진입 애니메이션 (Intersection Observer, threshold: 0.2)
// --------------------------------------------------------------------------
const initScrollAnimation = () => {
  if (!('IntersectionObserver' in window)) return;

  if (!scrollObserver) {
    scrollObserver = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('fade-in-visible');
            obs.unobserve(entry.target);
          }
        });
      },
      {
        root: null,
        rootMargin: '0px',
        threshold: 0.2
      }
    );
  }

  observeAnimatedTargets(document);
};

/**
 * 지정된 루트 내부의 미노출 애니메이션 대상 요소만 관찰 등록
 * @param {ParentNode} rootNode
 */
const observeAnimatedTargets = (rootNode) => {
  if (!scrollObserver || !rootNode) return;

  const animatedElements = rootNode.querySelectorAll(
    '.about-card:not(.fade-in-visible), .skill-group:not(.fade-in-visible), .project-card:not(.fade-in-visible), .contact-wrapper:not(.fade-in-visible)'
  );

  animatedElements.forEach((el) => {
    el.classList.add('fade-in-target');
    scrollObserver.observe(el);
  });
};

// --------------------------------------------------------------------------
// 7. Contact 폼 실시간 유효성 검사 (이벤트 → STATE.form 변경 → renderForm)
// --------------------------------------------------------------------------

/**
 * 단일 필드의 입력값을 검증하여 에러 문자열 반환 (통과 시 빈 문자열 '')
 * @param {string} fieldId
 * @param {string} rawValue
 * @returns {string}
 */
const getFieldError = (fieldId, rawValue) => {
  const fieldConfig = FORM_FIELDS.find((item) => item.id === fieldId);
  if (!fieldConfig) return '';

  const value = String(rawValue || '').trim();
  if (!value) {
    return fieldConfig.requiredMsg;
  }

  if (fieldId === 'email' && !EMAIL_REGEX.test(value)) {
    return fieldConfig.invalidMsg || '올바른 이메일 형식을 입력해 주세요.';
  }

  return '';
};

/**
 * 폼 제출 이벤트 핸들러 (event.preventDefault + 전체 필드 검증 + 상태 갱신)
 * @param {Event} e
 */
const handleFormSubmit = (e) => {
  e.preventDefault();
  if (!contactForm) return;

  const nextValues = { ...STATE.form.values };
  const nextErrors = {};
  let firstInvalidEl = null;

  FORM_FIELDS.forEach(({ id }) => {
    const inputEl = contactForm.querySelector(`#${id}`);
    const trimmed = inputEl ? inputEl.value.trim() : '';
    if (inputEl) {
      inputEl.value = trimmed;
    }

    nextValues[id] = trimmed;
    const errorMsg = getFieldError(id, trimmed);
    nextErrors[id] = errorMsg;

    if (errorMsg && !firstInvalidEl && inputEl) {
      firstInvalidEl = inputEl;
    }
  });

  // 유효성 실패 시 STATE.form.errors 업데이트 후 첫 오류 필드로 포커스 이동
  if (firstInvalidEl) {
    setState({
      form: {
        values: nextValues,
        errors: nextErrors,
        submitted: false
      }
    });
    firstInvalidEl.focus();
    return;
  }

  // 유효성 통과 시 폼 초기화 및 성공 상태 렌더링
  contactForm.reset();
  if (feedbackTimeoutId) {
    clearTimeout(feedbackTimeoutId);
  }

  setState({
    form: {
      values: { name: '', email: '', message: '' },
      errors: { name: '', email: '', message: '' },
      submitted: true
    }
  });

  feedbackTimeoutId = setTimeout(() => {
    if (STATE.form.submitted) {
      setState({
        form: {
          ...STATE.form,
          submitted: false
        }
      });
    }
  }, 5000);
};

// --------------------------------------------------------------------------
// 8. GitHub API 비동기 연동 & 4대 상태(로딩/성공/에러/빈 데이터) 처리
// --------------------------------------------------------------------------

/**
 * GitHub API 비동기 호출 함수 (fetch + async/await + try/catch + 8초 타임아웃)
 */
const fetchGitHubProjects = async () => {
  setState({
    projectStatus: 'loading',
    errorMessage: '',
    isRateLimit: false
  });

  const abortController = new AbortController();
  const timeoutId = setTimeout(() => {
    abortController.abort();
  }, 8000);

  try {
    const response = await fetch(GITHUB_API_URL, {
      signal: abortController.signal
    });
    clearTimeout(timeoutId);

    // 403 Rate Limit 응답 처리
    if (response.status === 403) {
      setState({
        projectStatus: 'error',
        errorMessage: 'API 호출 횟수 초과 (403 Forbidden)',
        isRateLimit: true
      });
      return;
    }

    if (!response.ok) {
      throw new Error(`HTTP 오류 상태코드: ${response.status}`);
    }

    const repos = await response.json();

    // 빈 저장소 목록 처리
    if (!Array.isArray(repos) || repos.length === 0) {
      setState({
        projectStatus: 'empty',
        repos: []
      });
      return;
    }

    // 성공 상태 업데이트 → renderFilterButtons & renderProjects 자동 실행
    setState({
      repos,
      projectStatus: 'success',
      filter: 'all'
    });
  } catch (err) {
    clearTimeout(timeoutId);
    console.error('GitHub API 연동 오류:', err);

    const isTimeout = err && err.name === 'AbortError';
    const errorMsg = isTimeout
      ? '네트워크 요청 시간 초과 (8초 타임아웃)'
      : (err && err.message ? err.message : '네트워크 연결 실패');

    setState({
      projectStatus: 'error',
      errorMessage: errorMsg,
      isRateLimit: false
    });
  }
};

// --------------------------------------------------------------------------
// 9. 이벤트 리스너 등록 & 앱 초기화
// --------------------------------------------------------------------------
const initApp = () => {
  // 1. 테마 초기화: localStorage 저장값 우선 적용, 없으면 OS prefers-color-scheme 감지
  const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
  if (savedTheme === 'dark' || savedTheme === 'light') {
    setState({ theme: savedTheme });
  } else {
    if (savedTheme !== null) {
      localStorage.removeItem(THEME_STORAGE_KEY);
    }
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    setState({ theme: prefersDark ? 'dark' : 'light' });
  }
  // 초기 테마가 기본값('light')과 동일하더라도 data-theme 속성을 명시적으로 보장
  renderTheme();

  // OS 다크 모드 미디어 쿼리 실시간 변경 감지 (수동 저장값이 없을 때 시스템 설정 자동 동기화)
  if (window.matchMedia) {
    const colorSchemeQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleColorSchemeChange = (e) => {
      const currentStored = localStorage.getItem(THEME_STORAGE_KEY);
      if (!currentStored) {
        setState({ theme: e.matches ? 'dark' : 'light' });
      }
    };

    if (typeof colorSchemeQuery.addEventListener === 'function') {
      colorSchemeQuery.addEventListener('change', handleColorSchemeChange);
    }
  }

  // 2. 다크 모드 토글 버튼 클릭 → 테마 상태 변경 + localStorage 영속화
  if (themeToggleBtn) {
    themeToggleBtn.addEventListener('click', () => {
      const nextTheme = STATE.theme === 'dark' ? 'light' : 'dark';
      localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
      setState({ theme: nextTheme });
    });
  }

  // 3. 모바일 햄버거 메뉴 토글 및 키보드/리사이즈 제어
  if (hamburgerBtn) {
    hamburgerBtn.addEventListener('click', () => {
      if (STATE.mobileMenuOpen) {
        shouldRestoreMenuFocus = true;
      }
      setState({ mobileMenuOpen: !STATE.mobileMenuOpen });
    });
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && STATE.mobileMenuOpen) {
      shouldRestoreMenuFocus = true;
      setState({ mobileMenuOpen: false });
    }
  });

  window.addEventListener('resize', () => {
    if (window.innerWidth >= 768 && STATE.mobileMenuOpen) {
      shouldRestoreMenuFocus = false;
      setState({ mobileMenuOpen: false });
    }
  });

  const navLinks = document.querySelectorAll('.nav-link');
  navLinks.forEach((link) => {
    link.addEventListener('click', () => {
      if (STATE.mobileMenuOpen) {
        shouldRestoreMenuFocus = false;
        setState({ mobileMenuOpen: false });
      }
    });
  });

  // 4. 스크롤 이벤트 및 맨 위로 이동 버튼
  window.addEventListener('scroll', () => {
    setState({ scrollY: window.scrollY });
  }, { passive: true });
  setState({ scrollY: window.scrollY });

  if (scrollTopBtn) {
    scrollTopBtn.addEventListener('click', scrollToTop);
  }

  // 5. 프로젝트 언어 필터 클릭 이벤트 위임 (동적 추가된 언어 버튼까지 일괄 대응)
  if (projectFilters) {
    projectFilters.addEventListener('click', (e) => {
      const targetBtn = e.target.closest('.filter-btn');
      if (!targetBtn) return;

      const selectedFilter = targetBtn.dataset.filter || 'all';
      setState({ filter: selectedFilter });
    });
  }

  // 6. Contact 폼 입력(input) / 포커스 해제(blur) / 제출(submit) 이벤트 연결
  if (contactForm) {
    FORM_FIELDS.forEach(({ id }) => {
      const inputEl = contactForm.querySelector(`#${id}`);
      if (!inputEl) return;

      inputEl.addEventListener('blur', () => {
        const trimmed = inputEl.value.trim();
        inputEl.value = trimmed;
        const errorMsg = getFieldError(id, trimmed);

        setState({
          form: {
            ...STATE.form,
            values: { ...STATE.form.values, [id]: trimmed },
            errors: { ...STATE.form.errors, [id]: errorMsg },
            submitted: errorMsg ? false : STATE.form.submitted
          }
        });
      });

      inputEl.addEventListener('input', () => {
        const currentValue = inputEl.value;
        const hadError = Boolean(STATE.form.errors[id]);
        const nextError = hadError ? getFieldError(id, currentValue) : '';

        setState({
          form: {
            values: { ...STATE.form.values, [id]: currentValue },
            errors: { ...STATE.form.errors, [id]: nextError },
            submitted: false
          }
        });
      });
    });

    contactForm.addEventListener('submit', handleFormSubmit);
  }

  // 7. 스크롤 진입 애니메이션 초기화
  initScrollAnimation();

  // 8. GitHub API 호출
  fetchGitHubProjects();
};

// defer 스크립트 로드 후 앱 시작
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
