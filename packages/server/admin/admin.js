// 운영자 페이지 (빌드 없이 그대로 쓰는 브라우저 코드)
// 플레이어 이름·의견 같은 값은 믿을 수 없으므로 innerHTML을 쓰지 않고 textContent로만 화면을 만듦
const TOKEN_KEY = 'mmo-admin-token';

const KIND_LABEL = {
  tool: '도구',
  seed: '씨앗',
  crop: '작물',
  forage: '채집물',
  fish: '물고기',
  bug: '곤충',
  food: '음식',
  craft: '재료',
  decor: '장식',
  ticket: '이용권',
};

const GRADE_NAME = {
  common: '일반',
  uncommon: '고급',
  rare: '희귀',
  epic: '진귀',
  legendary: '전설',
};
const GRADE_ORDER = ['legendary', 'epic', 'rare', 'uncommon', 'common'];

const GOLD_REASON_LABEL = {
  start: '처음 골드',
  buy: '구매',
  sell: '판매',
  ship: '출하',
  trade: '거래',
  gift: '선물',
  project: '마을 의뢰',
  upgrade: '도구 강화',
  expand: '농장 확장',
  mail: '편지',
  request: '주민 부탁',
  outfit: '옷 구매',
  house: '집 고치기',
  houseFund: '집 저금통 (넣기−·꺼내기+)',
  coop: '닭장 (짓기·병아리)',
  greenhouse: '유리 온실 (짓기)',
  barn: '외양간 (짓기·데려오기)',
  island: '섬 (별점·도장·이사)',
  collection: '도감 보상',
  admin: '운영자',
};

const DURATIONS = [
  ['30분', 30 * 60_000],
  ['2시간', 2 * 3600_000],
  ['1일', 86400_000],
  ['3일', 3 * 86400_000],
  ['영구', 'forever'],
];

const WEATHER_OPTIONS = [
  ['맑음', 'sunny'],
  ['비', 'rain'],
  ['바람', 'wind'],
  ['눈', 'snow'],
];

const $ = (id) => document.getElementById(id);

// ── 화면 만들기 도우미 ───────────────────────────────

/** el('div', {class: 'x'}, '글자', child, ...) — 글자는 textContent로만 들어감 */
function el(tag, attrs, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = String(v);
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else if (k in node && typeof v !== 'string') node[k] = v;
    else node.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return node;
}

const clear = (node) => {
  while (node.firstChild) node.removeChild(node.firstChild);
};

function select(options, attrs = {}) {
  return el(
    'select',
    attrs,
    options.map(([label, value]) => el('option', { value: String(value) }, label)),
  );
}

const fmtTime = (iso) =>
  iso
    ? new Date(iso).toLocaleString('ko-KR', {
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

const fmtUntil = (iso) => {
  if (!iso) return null;
  const d = new Date(iso);
  if (d.getTime() <= Date.now()) return null;
  return d.getFullYear() >= 9999 ? '영구' : `${fmtTime(iso)}까지`;
};

const gold = (n) => `${Number(n).toLocaleString('ko-KR')}G`;

/** 요청 번호. http(보안 연결 아님)에서는 randomUUID가 없어서 직접 만듦 */
function newRequestId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

// ── 서버 요청 ────────────────────────────────────────

const getToken = () => {
  try {
    return sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};
const setToken = (t) => {
  try {
    if (t) sessionStorage.setItem(TOKEN_KEY, t);
    else sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    /* 저장 못 해도 이번 화면에서는 씀 */
  }
  memToken = t;
};
let memToken = getToken();

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// ── 새 버전 알아채기 ──────────────────────────────────
// 서버를 새로 배포했는데 전에 열어 둔 화면을 그대로 쓰면 서버 답을 잘못 읽음 → 답마다 오는 지문을 보고 새로 고침

const PAGE_VERSION = document.querySelector('meta[name="page-version"]')?.content ?? '';
const RELOAD_KEY = 'mmo-admin-reloaded';
const TAB_KEY = 'mmo-admin-tab';

function reloadPage() {
  try {
    sessionStorage.setItem(TAB_KEY, currentTab);
  } catch {
    /* 저장 못 하면 첫 화면으로 */
  }
  location.reload();
}

/** 쓰던 글이 있는지 (화면이 채운 기본값은 빼고, 사람이 고친 칸만) */
$('app').addEventListener('input', (e) => {
  e.target.dataset.edited = '1';
});
const typing = () =>
  [...document.querySelectorAll('#app input[data-edited], #app textarea[data-edited]')].some(
    (i) => i.value !== '',
  );
/** 답을 기다리는 바꾸는 요청 수: 그동안은 새로 고치지 않음 (결과를 못 보거나 로그아웃이 덜 됨) */
let writing = 0;

/** 옛 화면이면 새로 고치고 true. 쓰던 글이 있거나, 새로 고쳐도 그대로면 안내만 */
function refreshIfStale(version, canReload) {
  if (!version || !PAGE_VERSION || version === PAGE_VERSION) return false;
  try {
    const tried = sessionStorage.getItem(RELOAD_KEY) === version;
    if (canReload && !tried && !writing && !typing()) {
      sessionStorage.setItem(RELOAD_KEY, version);
      reloadPage();
      return true;
    }
  } catch {
    /* 저장이 막힌 브라우저: 되풀이해서 새로 고칠 수 있어 안내만 */
  }
  const notice = $('stale');
  if (notice) notice.hidden = false;
  return false;
}
// 배포하는 순간에 옛 index.html과 새 admin.js를 받으면 단추가 없을 수 있음
$('stale-reload')?.addEventListener('click', reloadPage);

async function api(path, { method = 'GET', body } = {}) {
  const headers = { Accept: 'application/json' };
  if (memToken) headers.Authorization = `Bearer ${memToken}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let res;
  const write = method !== 'GET';
  if (write) writing++;
  try {
    res = await fetch(path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(0, '서버에 연결하지 못했어요.');
  } finally {
    if (write) writing--;
  }
  // 새로 고치는 중이면 끝나지 않는 약속: 옛 화면이 새 답을 읽다 오류를 띄우지 않게
  if (refreshIfStale(res.headers.get('X-Admin-Page'), !write)) return new Promise(() => {});
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = (data && typeof data.error === 'string' && data.error) || `오류 (${res.status})`;
    if (res.status === 401 && path.startsWith('/api/admin')) {
      showLogin('다시 로그인해 주세요.');
    }
    throw new ApiError(res.status, msg);
  }
  return data;
}

// ── 결과 알림 ────────────────────────────────────────

function banner(ok, lines) {
  const b = $('banner');
  b.hidden = false;
  b.className = `banner ${ok ? 'ok' : 'bad'}`;
  b.textContent = (Array.isArray(lines) ? lines : [lines]).join('\n');
  b.scrollIntoView({ block: 'nearest' });
}

/**
 * 운영 요청 보내기. 누를 때마다 새 요청 번호 (보내는 동안 버튼을 막아 두 번 눌림 방지)
 * @returns {Promise<boolean>} 성공했는지
 */
async function sendAction(button, request, reason, question) {
  const why = (reason ?? '').trim();
  if (!why) {
    banner(false, '이유를 적어 주세요.');
    return false;
  }
  if (!confirm(`${question}\n이유: ${why}`)) return false;
  const requestId = newRequestId();
  if (button) button.disabled = true;
  try {
    const r = await api('/api/admin/action', {
      method: 'POST',
      body: { requestId, reason: why, request },
    });
    banner(!!r.ok, r.lines ?? []);
    return !!r.ok;
  } catch (err) {
    banner(false, err.message);
    return false;
  } finally {
    if (button) button.disabled = false;
  }
}

// ── 로그인 ───────────────────────────────────────────

function showLogin(message = '') {
  setToken(null);
  stopTimer();
  closePassword();
  $('app').hidden = true;
  $('login').hidden = false;
  $('login-error').textContent = message;
}

async function enter() {
  let status;
  try {
    status = await api('/api/admin/status');
  } catch (err) {
    if (err.status === 403) return showLogin('운영자 계정이 아니에요.');
    if (err.status === 401) return showLogin('다시 로그인해 주세요.');
    return showLogin(err.message);
  }
  $('login').hidden = true;
  $('app').hidden = false;
  $('me').textContent = status.me;
  showTab(currentTab);
}

$('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('login-btn');
  btn.disabled = true;
  $('login-error').textContent = '';
  try {
    const r = await api('/api/admin/login', {
      method: 'POST',
      body: { username: $('login-user').value, password: $('login-pass').value },
    });
    setToken(r.token);
    $('login-pass').value = '';
    await enter();
    if (r.weakPassword && !$('app').hidden)
      banner(false, '비밀번호가 짧아요. 위의 "비밀번호 바꾸기"에서 20자 이상으로 바꿔 주세요.');
  } catch (err) {
    $('login-error').textContent = err.message;
  } finally {
    btn.disabled = false;
  }
});

$('logout').addEventListener('click', async () => {
  // 서버에서도 이 로그인을 못 쓰게 한 뒤에 나감 (안 되면 화면에서만)
  const done = await api('/api/admin/logout', { method: 'POST' }).then(
    () => true,
    (err) => err.status === 401,
  );
  showLogin(
    done ? '' : '서버에 알리지 못해 이 화면에서만 나갔어요. 로그인은 2시간 안에 저절로 끝나요.',
  );
});

// ── 비밀번호 바꾸기 ──────────────────────────────────

function closePassword() {
  $('password-form').reset();
  $('password-form').hidden = true;
}
$('password').addEventListener('click', () => {
  $('password-form').hidden = !$('password-form').hidden;
  if (!$('password-form').hidden) $('password-now').focus();
});
$('password-cancel').addEventListener('click', closePassword);
$('password-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const next = $('password-next').value;
  if (next !== $('password-again').value) return banner(false, '새 비밀번호 두 칸이 서로 달라요.');
  const btn = $('password-save');
  btn.disabled = true;
  try {
    const r = await api('/api/admin/password', {
      method: 'POST',
      body: { current: $('password-now').value, next },
    });
    setToken(r.token);
    closePassword();
    banner(true, '비밀번호를 바꿨어요. 다른 기기의 로그인은 모두 끊겼어요.');
  } catch (err) {
    banner(false, err.message);
  } finally {
    btn.disabled = false;
  }
});

// ── 탭 ──────────────────────────────────────────────

const TABS = [
  ['dashboard', '대시보드', renderDashboard],
  ['online', '접속자', renderOnline],
  ['characters', '캐릭터', renderCharacters],
  ['calendar', '달력', renderCalendar],
  ['world', '월드', renderWorld],
  ['economy', '경제', renderEconomy],
  ['reports', '신고', renderReports],
  ['log', '운영 기록', renderLog],
  ['feedback', '의견함', renderFeedback],
  ['events', '이벤트', renderEvents],
  ['items', '아이템 도감', renderItems],
  ['commands', '명령어 안내', renderCommands],
];
let currentTab = 'dashboard';
try {
  // 새 버전으로 새로 고치기 전에 보던 탭
  const was = sessionStorage.getItem(TAB_KEY);
  sessionStorage.removeItem(TAB_KEY);
  if (TABS.some((t) => t[0] === was)) currentTab = was;
} catch {
  /* 첫 화면으로 */
}
let timer = null;
const stopTimer = () => {
  if (timer) clearInterval(timer);
  timer = null;
};

for (const [id, label] of TABS) {
  $('tabs').append(
    el('button', { type: 'button', 'data-tab': id, onclick: () => showTab(id) }, label),
  );
}

function showTab(id) {
  currentTab = id;
  stopTimer();
  for (const b of $('tabs').querySelectorAll('button')) {
    b.classList.toggle('active', b.dataset.tab === id);
  }
  const view = $('view');
  clear(view);
  const tab = TABS.find((t) => t[0] === id);
  tab[2](view);
}

/** 불러오기 실패를 화면에 표시 */
function loadError(container, err) {
  clear(container);
  container.append(el('p', { class: 'error' }, err.message));
}

// 아이템 목록 (한 번만 불러옴)
let itemsCache = null;
async function items() {
  if (!itemsCache) itemsCache = await api('/api/admin/items');
  return itemsCache;
}
const itemName = (id) => itemsCache?.find((i) => i.id === id)?.name ?? id;

// ── 대시보드 ────────────────────────────────────────

const LEVEL_LABEL = { bad: '급함', warn: '살펴보기', info: '알림' };
const HEALTH_LABEL = { good: '좋음', watch: '살펴볼 것 있음', bad: '문제 있음' };

/** 맨 위 네 칸과 "먼저 볼 것" (급한 차례로 서버가 골라 줌 — src/admin/inbox.ts) */
function inboxSection(d) {
  const tile = (label, value, note, level = '') =>
    el(
      'div',
      { class: `card tile ${level}` },
      el('span', { class: 'muted small' }, label),
      el('strong', {}, value),
      el('span', { class: 'muted small' }, note),
    );
  const late = d.items.some((i) => i.kind === 'backup');
  const g = d.gold;
  const go = (i) => {
    if (i.target) return openDay(i.target);
    if (i.kind === 'feedback') feedbackDays = '30';
    showTab(i.tab);
  };
  return [
    el(
      'div',
      { class: 'tiles' },
      tile('지금 접속', `${d.online}명`, `최근 1시간 최대 ${d.onlinePeak}명`),
      tile(
        '서버 상태',
        HEALTH_LABEL[d.health],
        d.health === 'good' ? '오류·느려짐 없음' : '아래 목록을 봐 주세요',
        d.health === 'good' ? 'ok' : d.health === 'bad' ? 'bad' : 'warn',
      ),
      tile(
        '골드 균형 (7일)',
        !g ? '확인 못 함' : g.created > 0 ? `${pct(g.recovery)} 다시 씀` : '기록 없음',
        g ? `번 ${gold(g.created)} · 쓴 ${gold(g.removed)}` : '잠시 뒤 다시 읽어요',
        d.items.some((i) => i.kind === 'economy') ? 'warn' : '',
      ),
      tile(
        '마지막 백업',
        d.backupKnown ? (backupAgo(d.lastBackupAt) ?? '기록 없음') : '확인 못 함',
        d.lastBackupAt
          ? fmtTime(d.lastBackupAt)
          : d.backupKnown
            ? '매일 새벽에 해요'
            : '잠시 뒤 다시 읽어요',
        late ? (d.lastBackupAt ? 'bad' : 'warn') : d.backupKnown ? 'ok' : 'warn',
      ),
    ),
    el(
      'div',
      { class: 'card' },
      el('h2', {}, d.items.length ? `먼저 볼 것 ${d.items.length}` : '먼저 볼 것'),
      d.items.length
        ? el(
            'ul',
            { class: 'inbox' },
            d.items.map((i) =>
              el(
                'li',
                { class: i.level },
                el('span', { class: 'level' }, LEVEL_LABEL[i.level]),
                el(
                  'div',
                  { class: 'what' },
                  el('strong', {}, i.title),
                  el(
                    'span',
                    { class: 'muted small' },
                    i.reason
                      ? `${i.text} · 가장 많이 번 곳: ${GOLD_REASON_LABEL[i.reason] ?? i.reason}`
                      : i.text,
                  ),
                ),
                i.tab || i.target
                  ? el(
                      'button',
                      { type: 'button', class: 'small ghost', onclick: () => go(i) },
                      i.target ? '하루 보기' : '보기',
                    )
                  : '',
              ),
            ),
          )
        : el('p', { class: 'muted' }, '지금 급한 일이 없어요.'),
    ),
  ];
}

/** 게임 안 운영 모드: 접속한 게임 안 운영자에게 30분씩 켜 줌 (src/admin/gmMode.ts) */
function gmModeCard() {
  const card = el('div', { class: 'card', hidden: true });
  let shown = '';
  const load = async () => {
    try {
      const d = await api('/api/admin/gm-mode');
      const left = (p) => (p.until ? Math.max(1, Math.ceil((p.until - Date.now()) / 60_000)) : 0);
      const now = JSON.stringify([
        d.dev,
        d.players.map((p) => [p.accountId, p.where, p.conn, left(p)]),
      ]);
      if (now === shown) return;
      shown = now;
      clear(card);
      card.hidden = false;
      const row = (p) => {
        const btn = el(
          'button',
          {
            type: 'button',
            class: p.until ? 'small ghost' : 'small',
            disabled: !p.until && !p.where,
            onclick: () => toggle(btn, p),
          },
          p.until ? '끄기' : `${d.minutes}분 켜기`,
        );
        return el(
          'li',
          { class: `mode${p.until ? ' on' : ''}` },
          el(
            'div',
            { class: 'what' },
            el(
              'strong',
              {},
              p.name,
              el(
                'span',
                { class: `tag${p.until ? ' on' : ''}` },
                p.until ? `켜짐 · ${left(p)}분 남음` : '꺼짐',
              ),
            ),
            el(
              'span',
              { class: 'muted small' },
              p.where ?? '접속 안 함 — 게임에 들어온 뒤에 켤 수 있어요',
            ),
          ),
          btn,
        );
      };
      card.append(
        el('h2', {}, '게임 안 운영 모드'),
        el(
          'p',
          { class: 'muted small' },
          d.dev
            ? '개발 서버에서는 켜지 않아도 모두가 채팅 명령을 쓸 수 있어요.'
            : '켜면 그 캐릭터가 채팅으로 보기·소환·가기·구출·추방·짧은 채팅금지를 할 수 있어요. 다른 기기에서 접속하면 바로 꺼져요.',
        ),
        d.players.length
          ? el('ul', { class: 'inbox' }, d.players.map(row))
          : el('p', { class: 'muted' }, '게임 안 운영자로 지정한 계정이 없어요 (안내서 1장).'),
      );
    } catch (err) {
      shown = '';
      card.hidden = false;
      loadError(card, err);
    }
  };
  const toggle = async (btn, p) => {
    btn.disabled = true;
    try {
      await api('/api/admin/gm-mode', {
        method: 'POST',
        body: { accountId: p.accountId, on: !p.until, conn: p.conn },
      });
      banner(true, `${p.name}의 운영 모드를 ${p.until ? '껐어요' : '켰어요'}.`);
    } catch (err) {
      banner(false, err.message);
    }
    shown = '';
    await load();
  };
  return { card, load };
}

function renderDashboard(view) {
  const mode = gmModeCard();
  const first = el('div', {}, el('p', { class: 'muted' }, '불러오는 중…'));
  const box = el('div', { class: 'grid' });
  const note = el('p', { class: 'muted' }, '10초마다 새로 고침');
  view.append(first, mode.card, box, note);
  mode.load();
  let shown = '';
  const loadFirst = async () => {
    try {
      const d = await api('/api/admin/inbox');
      // 달라진 것이 없으면 그대로 둠 (누르려던 단추가 바뀌지 않게)
      const now = JSON.stringify([d, backupAgo(d.lastBackupAt)]);
      if (now === shown) return;
      shown = now;
      clear(first);
      first.append(...inboxSection(d));
    } catch (err) {
      shown = '';
      loadError(first, err);
    }
  };
  loadFirst();
  const load = async () => {
    try {
      const [s, eco] = await Promise.all([api('/api/admin/status'), api('/api/admin/economy')]);
      clear(box);
      const up = s.uptimeSec;
      const upText = `${Math.floor(up / 86400)}일 ${Math.floor((up % 86400) / 3600)}시간 ${Math.floor((up % 3600) / 60)}분`;
      box.append(
        el(
          'div',
          { class: 'card' },
          el('h2', {}, '서버'),
          stat('버전', s.version),
          stat('켜진 지', upText),
          stat('메모리', `${s.memoryMb}MB`),
          stat('접속', `${s.online.length}명`),
          stat(
            'DB',
            s.db
              ? `응답 ${s.db.pingMs}ms${s.db.sizeMb !== null ? ` · ${s.db.sizeMb}MB` : ''}`
              : '확인 못 함',
          ),
          stat('DB 백업', backupText(s.lastBackupAt)),
          stat('켠 뒤 오류', `${s.errors?.count ?? 0}번`),
          s.errors?.count ? el('p', { class: 'muted small' }, `마지막: ${s.errors.last}`) : '',
        ),
        healthCard(s.stats ?? []),
        el(
          'div',
          { class: 'card' },
          el('h2', {}, '월드'),
          stat('게임 시각', s.gameTime),
          stat('날씨', s.weather),
          stat('진행 중 의뢰', s.activeProject ?? '모두 달성'),
          stat('해금', s.unlocks.length ? s.unlocks.join(', ') : '없음'),
        ),
        el(
          'div',
          { class: 'card' },
          el('h2', {}, '경제'),
          stat('캐릭터', `${eco.characters}명`),
          stat('전체 골드', gold(eco.totalGold)),
          el('h3', {}, '골드 많은 사람'),
          el(
            'ol',
            {},
            eco.richest.slice(0, 5).map((r) => el('li', {}, `${r.name} — ${gold(r.gold)}`)),
          ),
        ),
        el(
          'div',
          { class: 'card' },
          el('h2', {}, '최근 24시간 골드 흐름'),
          eco.byReason.length
            ? eco.byReason.map((r) =>
                stat(
                  `${GOLD_REASON_LABEL[r.reason] ?? r.reason} (${r.count}번)`,
                  `${r.total > 0 ? '+' : ''}${gold(r.total)}`,
                ),
              )
            : el('p', { class: 'muted' }, '기록 없음'),
        ),
      );
    } catch (err) {
      loadError(box, err);
    }
  };
  load();
  timer = setInterval(() => {
    loadFirst();
    mode.load();
    load();
  }, 10_000);
}

/** 최근 1시간 상태 그래프 (30초마다 한 점). 아직 모은 게 없으면 안내 */
function healthCard(samples) {
  const card = el('div', { class: 'card' }, el('h2', {}, '상태 (최근 1시간)'));
  if (samples.length < 2) {
    card.append(
      el('p', { class: 'muted' }, '서버를 켠 뒤 1분쯤 지나면 그래프가 생겨요 (30초마다).'),
    );
    return card;
  }
  const rows = [
    ['CPU', samples.map((x) => x.cpuPct), '%'],
    ['틱 지연 p99', samples.map((x) => x.lagP99Ms), 'ms'],
    ['메모리', samples.map((x) => x.rssMb), 'MB'],
    ['접속', samples.map((x) => x.online), '명'],
  ];
  for (const [label, values, unit] of rows) card.append(sparkRow(label, values, unit));
  return card;
}

/** 이름 · 작은 선 그래프 · 지금 값(최대) */
function sparkRow(label, values, unit) {
  const W = 160;
  const H = 32;
  const max = Math.max(1, ...values);
  const pts = values
    .map(
      (v, i) =>
        `${((i / (values.length - 1)) * W).toFixed(1)},${(H - (v / max) * (H - 2) - 1).toFixed(1)}`,
    )
    .join(' ');
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('class', 'spark');
  svg.setAttribute('aria-hidden', 'true');
  const line = document.createElementNS(NS, 'polyline');
  line.setAttribute('points', pts);
  svg.append(line);
  const now = values.at(-1);
  return el(
    'div',
    { class: 'stat spark-row' },
    el('span', { class: 'muted' }, label),
    svg,
    el('span', { title: `최근 1시간 최대 ${max}${unit}` }, `${now}${unit}`),
  );
}

const hoursSince = (iso) => Math.floor((Date.now() - new Date(iso).getTime()) / 3_600_000);

function backupAgo(iso) {
  if (!iso) return null;
  const hours = hoursSince(iso);
  return hours < 1 ? '방금' : hours < 48 ? `${hours}시간 전` : `${Math.floor(hours / 24)}일 전`;
}

/** 마지막 DB 백업: 시각과 몇 시간 전. 매일 새벽에 하므로 26시간이 넘으면 경고 */
function backupText(iso) {
  if (!iso) return '기록 없음';
  const hours = hoursSince(iso);
  const ago = backupAgo(iso);
  return `${fmtTime(iso)} (${ago})${hours >= 26 ? ' ⚠ 하루 넘게 백업 없음' : ''}`;
}

function stat(label, value) {
  return el('div', { class: 'stat' }, el('span', { class: 'muted' }, label), el('span', {}, value));
}

// ── 경제 ────────────────────────────────────────────

const pct = (v) => `${Math.round(v * 100)}%`;
const signed = (v) => `${v > 0 ? '+' : ''}${gold(v)}`;

/** 골드 통화량·생성/회수·회수율·플레이어 시장·쏠림 (최근 N일) */
function renderEconomy(view) {
  const period = select(
    [
      ['최근 7일', 7],
      ['최근 14일', 14],
      ['최근 30일', 30],
      ['최근 90일', 90],
    ],
    { 'aria-label': '기간' },
  );
  period.value = '14';
  const warn = el('div', {});
  const box = el('div', { class: 'grid' });
  const detail = el('div', {});
  view.append(
    el('div', { class: 'toolbar' }, el('label', {}, '기간 ', period)),
    warn,
    box,
    detail,
    el(
      'p',
      { class: 'muted small' },
      '생성 = 판매·출하·주민 부탁·마을 의뢰·도감 보상·운영자+ 등으로 새로 생긴 골드 (첫 접속 선물은 따로). ',
      '회수 = 구매·도구 강화·농장 확장·옷·우표·운영자− 등으로 사라진 골드. ',
      '거래·선물·편지는 플레이어끼리 오간 것이라 양은 "시장"에, 순합만 생성/회수에 넣음. ',
      '회수율 100%면 골드가 늘지도 줄지도 않는 균형.',
    ),
  );
  const load = async () => {
    try {
      const r = await api(`/api/admin/economy/report?days=${period.value}`);
      clear(warn);
      for (const w of r.warnings) warn.append(el('p', { class: 'banner bad' }, `⚠ ${w}`));
      clear(box);
      box.append(
        el(
          'div',
          { class: 'card' },
          el('h2', {}, '통화량 (지금)'),
          stat('전체 골드', gold(r.supply.total)),
          stat('캐릭터', `${r.supply.characters}명 (최근 7일 접속 ${r.supply.active7d}명)`),
          stat('1인 평균 · 중앙값', `${gold(r.supply.mean)} · ${gold(r.supply.median)}`),
          stat('상위 10%가 가진 비율', pct(r.supply.top10Share)),
          stat('쏠림(지니, 0~1)', String(r.supply.gini)),
        ),
        el(
          'div',
          { class: 'card' },
          el('h2', {}, `골드 흐름 (최근 ${r.period}일)`),
          stat('생성', `+${gold(r.flow.created)}`),
          stat('회수', `−${gold(r.flow.removed)}`),
          stat('순증가', signed(r.flow.net)),
          stat('회수율', pct(r.flow.recovery)),
          stat('통화량 증가율', pct(r.flow.growth)),
          stat('첫 접속 선물', `+${gold(r.flow.startGold)}`),
        ),
        el(
          'div',
          { class: 'card' },
          el('h2', {}, '플레이어 시장'),
          stat('거래', `${r.market.trades}번 · ${gold(r.market.tradeGold)} 오감`),
          stat('선물', `${r.market.gifts}번 · ${gold(r.market.giftGold)}`),
          stat('편지에 넣은 골드', gold(r.market.mailGold)),
        ),
      );
      clear(detail);
      // 날짜별: 생성(초록)·회수(빨강) 막대
      const maxDay = Math.max(1, ...r.days.map((d) => Math.max(d.created, d.removed)));
      // CSP(style-src 'self')라 style 속성 대신 스크립트로 폭을 줌
      const bar = (v, cls) => {
        const b = el('span', { class: `eco-bar ${cls}` });
        b.style.width = `${Math.round((v / maxDay) * 120)}px`;
        return b;
      };
      detail.append(
        el('h3', {}, '날짜별'),
        r.days.length
          ? el(
              'div',
              { class: 'table-wrap' },
              el(
                'table',
                {},
                el(
                  'tr',
                  {},
                  ['날짜', '생성', '회수', '순증가', '회수율', '오간 골드', ''].map((h) =>
                    el('th', {}, h),
                  ),
                ),
                r.days.map((d) =>
                  el(
                    'tr',
                    {},
                    el('td', {}, d.day),
                    el('td', {}, `+${gold(d.created)}`),
                    el('td', {}, `−${gold(d.removed)}`),
                    el('td', {}, signed(d.net)),
                    el('td', {}, d.created ? pct(d.removed / d.created) : '–'),
                    el('td', {}, gold(d.transferred)),
                    el('td', {}, bar(d.created, 'in'), el('br', {}), bar(d.removed, 'out')),
                  ),
                ),
              ),
            )
          : el('p', { class: 'muted' }, '이 기간에 골드 기록이 없어요.'),
        el('h3', {}, '이유별'),
        el(
          'ul',
          { class: 'list' },
          r.reasons.map((x) =>
            el(
              'li',
              {},
              `${GOLD_REASON_LABEL[x.reason] ?? x.reason} (${x.count}번): `,
              x.pos ? `+${gold(x.pos)} ` : '',
              x.neg ? `−${gold(-x.neg)}` : '',
            ),
          ),
        ),
        el('h3', {}, '섬 보상 흐름'),
        r.island
          ? el(
              'ul',
              { class: 'list' },
              [
                ['섬 별점 보상', r.island.stars],
                ['여행 수첩 도장 보상', r.island.stamps],
                ['예쁜 섬 1등 편지 (받은 것)', r.island.pretty],
                ['섬 이사 (쓴 골드)', r.island.move],
              ].map(([label, x]) =>
                el(
                  'li',
                  {},
                  `${label} (${x.count}번): ${x.gold > 0 ? '+' : x.gold < 0 ? '−' : ''}${gold(Math.abs(x.gold))}`,
                ),
              ),
            )
          : el('p', { class: 'muted' }, '기록 없음'),
        el('h3', {}, '오늘의 귀한 것 (시세로 더 번 골드)'),
        r.marketBonus
          ? el(
              'ul',
              { class: 'list' },
              [
                ['잡화점에 판 것', r.marketBonus.sell],
                ['출하함 정산 (2026-12-06 9712c79 뒤 정산부터)', r.marketBonus.ship],
              ].map(([label, x]) => el('li', {}, `${label} (${x.count}번): +${gold(x.gold)}`)),
              el(
                'li',
                {},
                `합: +${gold(r.marketBonus.sell.gold + r.marketBonus.ship.gold)}${
                  r.flow.created > 0
                    ? ` (새로 생긴 골드의 ${Math.round(((r.marketBonus.sell.gold + r.marketBonus.ship.gold) / r.flow.created) * 100)}%)`
                    : ''
                }`,
              ),
            )
          : el('p', { class: 'muted' }, '기록 없음'),
        el('h3', {}, '열매나무 흐름'),
        r.fruit
          ? el(
              'ul',
              { class: 'list' },
              el(
                'li',
                {},
                `묘목 산 것: ${r.fruit.saplings.quantity}그루 · −${gold(r.fruit.saplings.gold)}`,
              ),
              el(
                'li',
                {},
                `열매 판 것: ${r.fruit.fruitSold.quantity}개 · +${gold(r.fruit.fruitSold.gold)}`,
              ),
              el(
                'li',
                {},
                `열매 요리 판 것: ${r.fruit.dishSold.quantity}개 · +${gold(r.fruit.dishSold.gold)}`,
              ),
              el(
                'li',
                {},
                `지금 심긴 나무: ${
                  r.fruit.trees.length
                    ? r.fruit.trees
                        .map((t) => `${t.name} ${t.count}그루(섬 ${t.islands}곳)`)
                        .join(' · ')
                    : '없음'
                }`,
              ),
            )
          : el('p', { class: 'muted' }, '기록 없음'),
        el(
          'div',
          { class: 'grid' },
          el(
            'div',
            { class: 'card' },
            el('h3', {}, '잡화점에 많이 판 것 (판매·출하)'),
            itemRank(r.market.topSold),
          ),
          el(
            'div',
            { class: 'card' },
            el('h3', {}, '잡화점에서 많이 산 것'),
            itemRank(r.market.topBought),
          ),
        ),
      );
    } catch (err) {
      loadError(box, err);
    }
  };
  period.addEventListener('change', load);
  load();
}

function itemRank(list) {
  return list.length
    ? el(
        'ol',
        {},
        list.map((x) => el('li', {}, `${itemName(x.itemId)} ×${x.quantity} — ${gold(x.gold)}`)),
      )
    : el('p', { class: 'muted' }, '기록 없음');
}

// ── 신고 ────────────────────────────────────────────

const REPORT_LABEL = { open: '새 신고', resolved: '처리함', dismissed: '무시' };

function renderReports(view) {
  const filter = select(
    [
      ['새 신고', 'open'],
      ['처리함', 'resolved'],
      ['무시', 'dismissed'],
      ['모두', ''],
    ],
    { 'aria-label': '신고 상태' },
  );
  const head = el('div', { class: 'card' });
  const list = el('div', {});
  view.append(el('div', { class: 'toolbar' }, el('label', {}, '보기 ', filter)), head, list);

  const load = async () => {
    try {
      const data = await api(`/api/admin/reports${filter.value ? `?status=${filter.value}` : ''}`);
      clear(head);
      head.append(
        el('h2', {}, `새 신고 ${data.openCount}건`),
        data.repeat.length
          ? el(
              'p',
              {},
              '여러 번 신고된 사람: ',
              data.repeat.map((r) => `${r.name} ${r.count}건`).join(' · '),
            )
          : el('p', { class: 'muted' }, '여러 번 신고된 사람은 없어요.'),
      );
      clear(list);
      if (!data.reports.length) return list.append(el('p', { class: 'muted' }, '신고가 없어요.'));
      list.append(
        el(
          'ul',
          { class: 'list' },
          data.reports.map((r) => reportRow(r, load)),
        ),
      );
    } catch (err) {
      loadError(list, err);
    }
  };
  filter.addEventListener('change', load);
  load();
}

/** 신고 한 줄: 내용 + 바로 처리 단추 (채팅 금지 30분·차단 1일은 대상에게, 처리·무시·다시 열기는 신고에) */
function reportRow(r, reload) {
  const when = new Date(r.createdAt).toLocaleString('ko-KR');
  const li = el(
    'li',
    {},
    el('span', { class: `tag rep-${r.status}` }, REPORT_LABEL[r.status] ?? r.status),
    ' ',
    el('strong', {}, `#${r.id}`),
    ` ${when} · ${r.reporterName} → `,
    el('strong', {}, r.targetName),
    `: ${r.reason}`,
    r.handledBy
      ? el('span', { class: 'muted small' }, ` (${r.handledBy}${r.note ? `: ${r.note}` : ''})`)
      : '',
  );
  const btn = (label, fn) => {
    const b = el('button', { type: 'button', class: 'small ghost' }, label);
    b.addEventListener('click', () => fn(b));
    return b;
  };
  const resolve = (status, question) => async (b) => {
    const note = prompt(`${question} 메모 (선택)`) ?? null;
    if (note === null) return;
    if (
      await sendAction(
        b,
        { action: 'reportResolve', id: r.id, status, ...(note ? { note } : {}) },
        `신고 #${r.id}`,
        question,
      )
    )
      reload();
  };
  const punish = (action, durationMs, label) => async (b) => {
    const ok = await sendAction(
      b,
      { action, target: r.targetName, durationMs },
      `신고 #${r.id}: ${r.reason}`.slice(0, 200),
      `${r.targetName}에게 ${label}?`,
    );
    if (!ok) return;
    await sendAction(
      null,
      { action: 'reportResolve', id: r.id, status: 'resolved', note: label },
      `신고 #${r.id}`,
      `신고 #${r.id}도 "처리함"으로 바꿀까요?`,
    );
    reload();
  };
  const acts = el('span', { class: 'row-actions' });
  acts.append(btn(`${r.targetName}님의 하루`, () => openDay(r.targetName, kstDay(r.createdAt))));
  if (r.status === 'open')
    acts.append(
      btn('채팅 금지 30분', punish('mute', 30 * 60_000, '채팅 금지 30분')),
      btn('차단 1일', punish('ban', 24 * 3_600_000, '차단 1일')),
      btn('처리함', resolve('resolved', `신고 #${r.id}을(를) 처리함으로?`)),
      btn('무시', resolve('dismissed', `신고 #${r.id}을(를) 무시할까요?`)),
    );
  else acts.append(btn('다시 열기', resolve('open', `신고 #${r.id}을(를) 다시 열까요?`)));
  li.append(' ', acts);
  return li;
}

// ── 접속자 ──────────────────────────────────────────

/** 지도 칸 색 (서버 admin/mapView.ts 글자 — 섬 미리보기 색 + 광장·벽·그 밖에 막힌 것) */
const mapColors = () => ({ ...ISLAND_COLORS, z: '#c9bfae', r: '#6d655c', x: '#86603f' });
/** 이만큼 그대로면 빨간 점 */
const STILL_MS = 5 * 60_000;
const stillText = (ms) =>
  ms < 60_000
    ? '방금 움직임'
    : ms < 3_600_000
      ? `${Math.floor(ms / 60_000)}분째 그대로`
      : `${Math.floor(ms / 3_600_000)}시간 ${Math.floor((ms % 3_600_000) / 60_000)}분째 그대로`;

/** 접속자 지도: 맵을 고르면 그 맵 사람이 점으로. 5초마다 자리를 새로 */
function renderOnline(view) {
  const head = el('div', { class: 'row' });
  const stage = el('div', { class: 'live-map' });
  const people = el('ul', { class: 'live-people' });
  const box = el('div', { class: 'card' }, el('h2', {}, '접속자'), '불러오는 중…');
  view.append(box);
  let list = [];
  let place = null;
  let picked = null;
  /** 맵 그림은 한 번만 (맵|주인 → {view} 또는 null) */
  const views = new Map();
  let drawn = null;
  let shown = false;

  const placeOf = (p) => `${p.map}|${p.owner ?? ''}`;
  const pick = (name) => {
    picked = picked === name ? null : name;
    draw();
  };
  const rescue = async (btn, p) => {
    if (
      await sendAction(
        btn,
        { action: 'unstuck', target: p.name },
        `접속자 지도에서 구출 (${p.where} ${p.tileX}, ${p.tileY} · ${stillText(p.stillMs)})`,
        `${p.name}님을 마을 광장으로 옮길까요?`,
      )
    )
      load();
  };

  async function mapFor(key) {
    if (views.has(key)) return views.get(key);
    const [map, owner] = key.split('|');
    const r = await api(
      `/api/admin/map/${encodeURIComponent(map)}${owner ? `?owner=${encodeURIComponent(owner)}` : ''}`,
    );
    views.set(key, r.view);
    return r.view;
  }

  function paint(v) {
    const px = 8;
    const canvas = el('canvas', { width: String(v.width * px), height: String(v.height * px) });
    const g = canvas.getContext('2d');
    const colors = mapColors();
    if (g)
      for (let k = 0; k < v.codes.length; k++) {
        const x = (k % v.width) * px;
        const y = Math.floor(k / v.width) * px;
        g.fillStyle = colors[v.codes[k]] ?? colors.g;
        g.fillRect(x, y, px, px);
        // 막힌 칸은 아래를 조금 어둡게 → 걸을 수 있는 땅과 구분
        if ('thkbfcrx'.includes(v.codes[k])) {
          g.fillStyle = 'rgba(0, 0, 0, 0.18)';
          g.fillRect(x, y + px - 2, px, 2);
        }
      }
    return canvas;
  }

  function draw() {
    const places = new Map();
    for (const p of list) places.set(placeOf(p), { where: p.where, n: 0 });
    for (const p of list) places.get(placeOf(p)).n++;
    if (!place || !places.has(place))
      place = [...places].sort((a, b) => b[1].n - a[1].n)[0]?.[0] ?? null;
    clear(head);
    for (const [key, v] of [...places].sort((a, b) => b[1].n - a[1].n))
      head.append(
        el(
          'button',
          {
            type: 'button',
            class: key === place ? 'small' : 'small ghost',
            'aria-pressed': String(key === place),
            onclick: () => {
              place = key;
              picked = null;
              draw();
            },
          },
          `${v.where} ${v.n}명`,
        ),
      );
    const here = list.filter((p) => placeOf(p) === place);
    const v = views.get(place);
    if (place && v === undefined) {
      const want = place;
      mapFor(want)
        .then(() => want === place && draw())
        .catch((err) => loadError(stage, err));
    }
    // 땅 그림은 맵이 바뀔 때만, 점은 매번
    if (drawn !== place || !stage.firstChild || (v && !stage.querySelector('canvas'))) {
      clear(stage);
      drawn = place;
      if (v) stage.append(paint(v));
      else if (v === null)
        stage.append(
          el('p', { class: 'muted' }, '집 안은 집마다 방 모양이 달라서 목록으로만 보여요.'),
        );
      for (const e of v?.exits ?? []) {
        const mark = el('span', { class: 'exit' }, `→ ${e.name}`);
        mark.style.left = `${((e.x + e.w / 2) / v.width) * 100}%`;
        mark.style.top = `${((e.y + e.h / 2) / v.height) * 100}%`;
        if (e.x > v.width * 0.8) mark.classList.add('at-right');
        else if (e.x < v.width * 0.2) mark.classList.add('at-left');
        else if (e.y < v.height * 0.1) mark.classList.add('at-top');
        else if (e.y > v.height * 0.9) mark.classList.add('at-bottom');
        stage.append(mark);
      }
    }
    const focus = document.activeElement?.closest?.('.dot')?.dataset.name;
    for (const old of stage.querySelectorAll('.dot')) old.remove();
    // 같은 칸에 여럿이면 옆으로 조금씩
    const at = new Map();
    if (v)
      for (const p of here) {
        const k = `${p.tileX},${p.tileY}`;
        const n = at.get(k) ?? 0;
        at.set(k, n + 1);
        const dot = el('button', {
          type: 'button',
          class: `dot${p.stillMs >= STILL_MS ? ' still' : ''}${p.name === picked ? ' on' : ''}`,
          'data-name': p.name,
          title: `${p.name} · ${stillText(p.stillMs)}`,
          'aria-label': `${p.name}, ${stillText(p.stillMs)}`,
          onclick: () => pick(p.name),
        });
        dot.style.left = `${((p.tileX + 0.5) / v.width) * 100}%`;
        dot.style.top = `${((p.tileY + 0.5) / v.height) * 100}%`;
        dot.style.marginLeft = `${(n % 5) * 6}px`;
        stage.append(dot);
        if (focus === p.name) dot.focus();
      }
    const keep = document.activeElement?.closest?.('.live-people button')?.dataset.key;
    clear(people);
    for (const p of [...here].sort((a, b) => b.stillMs - a.stillMs)) {
      const li = el(
        'li',
        { class: p.name === picked ? 'on' : '' },
        el('span', { class: `mark${p.stillMs >= STILL_MS ? ' still' : ''}` }),
        el(
          'span',
          { class: 'what' },
          el(
            'button',
            {
              type: 'button',
              class: 'link',
              'data-key': `${p.name}|pick`,
              onclick: () => pick(p.name),
            },
            p.name,
          ),
          el(
            'span',
            { class: 'muted small' },
            `${p.tileX}, ${p.tileY}칸 · ${stillText(p.stillMs)}`,
          ),
        ),
      );
      const save = el(
        'button',
        { type: 'button', class: 'small', 'data-key': `${p.name}|save` },
        '구출',
      );
      save.addEventListener('click', () => rescue(save, p));
      const see = el(
        'button',
        {
          type: 'button',
          class: 'small ghost',
          'data-key': `${p.name}|see`,
          onclick: () => {
            pendingCharacter = p.name;
            showTab('characters');
          },
        },
        '보기',
      );
      li.append(el('span', { class: 'row-actions' }, save, see));
      people.append(li);
    }
    if (keep)
      for (const b of people.querySelectorAll('button')) if (b.dataset.key === keep) b.focus();
    const on = people.querySelector('li.on');
    if (on && picked !== draw.last) on.scrollIntoView({ block: 'nearest' });
    draw.last = picked;
  }

  async function load() {
    try {
      const s = await api('/api/admin/status');
      list = s.online;
      if (!shown || !list.length) {
        clear(box);
        shown = list.length > 0;
        box.append(el('h2', {}, `접속 ${list.length}명`));
        if (!list.length) return box.append(el('p', { class: 'muted' }, '접속한 사람이 없어요.'));
        box.append(
          head,
          el('div', { class: 'live' }, stage, people),
          el(
            'p',
            { class: 'muted small' },
            '초록 점 = 움직이는 사람, 빨간 점 = 5분 넘게 그대로인 사람이에요. 그냥 쉬거나 채팅하는 중일 수도 있어요. 자리는 5초마다 새로 와요.',
          ),
        );
      }
      box.querySelector('h2').textContent = `접속 ${list.length}명`;
      draw();
    } catch (err) {
      shown = false;
      loadError(box, err);
    }
  }
  load();
  timer = setInterval(load, 5_000);
}

// ── 달력 (이벤트·축제·점검·예약 공지) ─────────────────

const CAL_KIND = { event: '이벤트', festival: '축제', maintenance: '점검', notice: '공지' };
const dayStart = (t) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d;
};
const addDays = (t, n) => {
  const d = new Date(t);
  d.setDate(d.getDate() + n);
  return d;
};
/** 두 날짜 사이 날 수 (시각은 버림) */
const daysBetween = (a, b) => Math.round((dayStart(b) - dayStart(a)) / 86_400_000);
const fmtWhen = (t) =>
  new Date(t).toLocaleString('ko-KR', {
    month: 'numeric',
    day: 'numeric',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

function renderCalendar(view) {
  const card = el('div', { class: 'card' });
  const side = el('div', { class: 'card', hidden: true });
  view.append(card, side);
  const month = dayStart(Date.now());
  month.setDate(1);
  const title = el('h2', { class: 'grow' });
  const grid = el('div', { class: 'cal' });
  let list = [];
  let drag = null;

  /** 서버의 네 가지를 한 모양으로: {kind, id, name, start, end, fixed(못 옮김), note} */
  async function load() {
    try {
      const [ev, fe, sc] = await Promise.all([
        api('/api/admin/events'),
        api('/api/admin/festival'),
        api('/api/admin/schedule'),
      ]);
      const now = Date.now();
      list = [];
      for (const e of ev.events)
        list.push({
          kind: 'event',
          id: e.id,
          name: e.name,
          start: e.startsAt,
          end: e.endedAt ?? e.endsAt,
          fixed: e.status !== 'scheduled',
          past: e.status === 'done' || e.status === 'ended',
          note: `${e.effect} · ${EVENT_STATUS[e.status]}`,
        });
      const f = fe.festival;
      if (f)
        list.push({
          kind: 'festival',
          id: f.id,
          name: f.name,
          start: f.startsAt,
          end: f.endedAt ?? f.endsAt,
          fixed: f.status !== 'scheduled',
          past: f.status === 'settled',
          note: FESTIVAL_STATUS[f.status],
        });
      const m = sc.maintenance;
      if (m)
        list.push({
          kind: 'maintenance',
          id: 'maintenance',
          name: m.closed ? '하는 중' : m.text || '서버 점검',
          start: m.closed ? m.since : m.at,
          end: m.closed ? now : m.at,
          fixed: !!m.closed,
          note: m.closed
            ? '운영자만 접속할 수 있어요'
            : m.text || '시각이 되면 모두 저장하고 내보내요',
        });
      for (const n of sc.notices)
        list.push({
          kind: 'notice',
          id: n.id,
          name: n.text,
          start: n.at,
          end: n.at,
          note: `${n.by}이(가) 예약`,
        });
      draw();
    } catch (err) {
      loadError(grid, err);
    }
  }

  /** 시작을 이때로 (길이는 그대로) */
  async function move(item, start, end, why, btn) {
    const what = `${CAL_KIND[item.kind]} "${item.name}"`;
    const request =
      item.kind === 'notice'
        ? { action: 'noticeMove', id: item.id, at: start }
        : item.kind === 'maintenance'
          ? { action: 'maintenanceMove', from: item.start, at: start }
          : { action: `${item.kind}Move`, id: item.id, startsAt: start, endsAt: end };
    const range = item.end > item.start ? `${fmtWhen(start)} ~ ${fmtWhen(end)}` : fmtWhen(start);
    if (
      await sendAction(btn, request, why || '달력에서 옮김', `${what}을(를) 옮길까요?\n${range}`)
    ) {
      side.hidden = true;
      await load();
    }
  }

  const moveDays = (item, n) => {
    if (!n) return;
    const start = addDays(item.start, n).getTime();
    return move(item, start, start + (item.end - item.start));
  };

  function open(...children) {
    clear(side);
    side.append(
      ...children,
      el(
        'button',
        { type: 'button', class: 'small ghost', onclick: () => (side.hidden = true) },
        '닫기',
      ),
    );
    side.hidden = false;
    side.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  /** 띠를 누르면: 때 바꾸기·취소 (끌어 놓기가 어려운 휴대폰·키보드에서도) */
  function openItem(item) {
    const start = el('input', { type: 'datetime-local', value: localInput(item.start) });
    const end = el('input', { type: 'datetime-local', value: localInput(item.end) });
    const reason = el('input', {
      type: 'text',
      maxlength: '200',
      placeholder: '이유 (비워도 돼요)',
    });
    const long = item.kind === 'event' || item.kind === 'festival';
    const moveBtn = el('button', { type: 'button', class: 'small' }, '이때로 옮기기');
    moveBtn.addEventListener('click', () => {
      const s = new Date(start.value).getTime();
      const e = long ? new Date(end.value).getTime() : s;
      if (!Number.isFinite(s) || !Number.isFinite(e)) return banner(false, '시각을 골라 주세요.');
      move(item, s, e, reason.value.trim(), moveBtn);
    });
    const stop = {
      event: ['eventEnd', { id: item.id }],
      festival: ['festivalEnd', { id: item.id }],
      maintenance: ['maintenanceCancel', { seen: item.start }],
      notice: ['cancelNotice', { id: item.id }],
    }[item.kind];
    const stopText = item.kind === 'maintenance' && item.fixed ? '점검 끝내기' : '없애기';
    const running = long && item.fixed;
    const stopBtn = el(
      'button',
      { type: 'button', class: 'small danger' },
      running ? '지금 끝내기' : stopText,
    );
    stopBtn.addEventListener('click', async () => {
      if (
        await sendAction(
          stopBtn,
          { action: stop[0], ...stop[1] },
          reason.value.trim() || '달력에서 끝냄',
          `${CAL_KIND[item.kind]} "${item.name}"을(를) ${running ? '지금 끝낼까요?' : `${stopText.replace('기', '')}까요?`}`,
        )
      ) {
        side.hidden = true;
        load();
      }
    });
    open(
      el(
        'h3',
        {},
        el('span', { class: `cal-tag c-${item.kind}` }, CAL_KIND[item.kind]),
        ` ${item.name}`,
      ),
      el(
        'p',
        { class: 'muted' },
        item.end > item.start
          ? `${fmtWhen(item.start)} ~ ${fmtWhen(item.end)}`
          : fmtWhen(item.start),
        ` · ${item.note}`,
      ),
      item.past
        ? null
        : el('div', { class: 'row' }, el('span', { class: 'label' }, '이유'), reason, stopBtn),
      item.fixed
        ? el('p', { class: 'muted small' }, '이미 시작한 것은 옮길 수 없어요.')
        : el(
            'div',
            { class: 'row' },
            el('span', { class: 'label' }, '때'),
            start,
            long ? '~' : null,
            long ? end : null,
            moveBtn,
          ),
    );
  }

  /** 날짜를 누르거나 색 띠를 날짜에 놓으면: 새로 만들기 */
  function openNew(day, kind = 'event') {
    const now = Date.now();
    const at = new Date(day);
    at.setHours(20, 0, 0, 0);
    if (at.getTime() < now + 5 * 60_000 && daysBetween(now, day) === 0)
      at.setTime(Math.ceil((now + 10 * 60_000) / 600_000) * 600_000);
    const kindIn = select(Object.entries(CAL_KIND).map(([k, v]) => [v, k]));
    kindIn.value = kind;
    const name = el('input', { type: 'text', size: '30' });
    const luck = select([1, 1.5, 2, 3, 5].map((n) => [`행운 ×${n}`, n]));
    luck.value = '2';
    const xp = select([1, 1.5, 2, 3].map((n) => [`XP ×${n}`, n]));
    const theme = select([
      ['작물', 'crop'],
      ['물고기', 'fish'],
      ['무엇이든', 'any'],
    ]);
    const start = el('input', { type: 'datetime-local', value: localInput(at.getTime()) });
    const end = el('input', {
      type: 'datetime-local',
      value: localInput(at.getTime() + 86_400_000),
    });
    const tilde = el('span', {}, '~');
    const reason = el('input', {
      type: 'text',
      maxlength: '200',
      placeholder: '이유 (비워도 돼요)',
    });
    const make = el('button', { type: 'button' }, '만들기');
    const sync = () => {
      const k = kindIn.value;
      const long = k === 'event' || k === 'festival';
      luck.hidden = xp.hidden = k !== 'event';
      theme.hidden = k !== 'festival';
      end.hidden = tilde.hidden = !long;
      name.maxLength = { event: 30, festival: 20 }[k] ?? 200;
      name.placeholder = {
        event: '이름 (예: 주말 행운 이벤트)',
        festival: '이름 (예: 봄 수확 축제)',
        maintenance: '안내 (비워도 돼요)',
        notice: '공지 내용',
      }[k];
    };
    kindIn.addEventListener('change', sync);
    sync();
    make.addEventListener('click', async () => {
      const k = kindIn.value;
      const text = name.value.trim();
      const s = new Date(start.value).getTime();
      const e = new Date(end.value).getTime();
      if (!Number.isFinite(s) || !Number.isFinite(e)) return banner(false, '시각을 골라 주세요.');
      if (!text && k !== 'maintenance') return banner(false, '이름이나 내용을 적어 주세요.');
      const request = {
        event: {
          action: 'eventStart',
          name: text,
          luck: Number(luck.value),
          xp: Number(xp.value),
          startsAt: s,
          endsAt: e,
        },
        festival: {
          action: 'festivalStart',
          name: text,
          theme: theme.value,
          startsAt: s,
          endsAt: e,
        },
        maintenance: { action: 'maintenance', at: s, text },
        notice: { action: 'scheduleNotice', at: s, text },
      }[k];
      const range =
        k === 'event' || k === 'festival' ? `${fmtWhen(s)} ~ ${fmtWhen(e)}` : fmtWhen(s);
      const warn =
        k === 'maintenance'
          ? '\n모두에게 카운트다운이 보이고, 그 시각에 모두 저장하고 내보내요.' +
            (list.some((i) => i.kind === 'maintenance')
              ? '\n이미 정한 점검은 이것으로 바뀌어요.'
              : '')
          : '';
      if (
        await sendAction(
          make,
          request,
          reason.value.trim() || '달력에서 만듦',
          `${CAL_KIND[k]}${text ? ` "${text}"` : ''} 만들까요?\n${range}${warn}`,
        )
      ) {
        side.hidden = true;
        load();
      }
    });
    open(
      el('h3', {}, `${new Date(day).getMonth() + 1}월 ${new Date(day).getDate()}일에 만들기`),
      el('div', { class: 'row' }, el('span', { class: 'label' }, '종류'), kindIn, luck, xp, theme),
      el('div', { class: 'row' }, el('span', { class: 'label' }, '글'), name),
      el('div', { class: 'row' }, el('span', { class: 'label' }, '때'), start, tilde, end),
      el('div', { class: 'row' }, el('span', { class: 'label' }, '이유'), reason, make),
    );
    name.focus({ preventScroll: true });
  }

  function draw() {
    title.textContent = `${month.getFullYear()}년 ${month.getMonth() + 1}월`;
    clear(grid);
    for (const w of ['월', '화', '수', '목', '금', '토', '일'])
      grid.append(el('div', { class: 'cal-head' }, w));
    const first = addDays(month, -((month.getDay() + 6) % 7));
    const last = addDays(
      month,
      new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate() - 1,
    );
    const weeks = Math.ceil((daysBetween(first, last) + 1) / 7);
    const items = [...list].sort((a, b) => a.start - b.start || b.end - a.end);
    for (let w = 0; w < weeks; w++) {
      const from = addDays(first, w * 7);
      const row = el('div', { class: 'cal-week' });
      // 띠 자리: 겹치지 않는 첫 줄
      const lanes = [];
      const bars = [];
      for (const i of items) {
        const a = Math.max(0, daysBetween(from, i.start));
        // 자정에 딱 끝나는 것은 앞날까지
        const b = Math.min(6, daysBetween(from, Math.max(i.start, i.end - 1)));
        if (b < 0 || a > 6 || b < a) continue;
        let lane = lanes.findIndex((e) => e < a);
        if (lane < 0) lane = lanes.push(-1) - 1;
        lanes[lane] = b;
        const bar = el(
          'button',
          {
            type: 'button',
            class: `cal-bar c-${i.kind}${i.past ? ' past' : ''}${i.fixed ? '' : ' can'}`,
            draggable: !i.fixed,
            title: `${CAL_KIND[i.kind]} · ${i.name} · ${fmtWhen(i.start)}`,
            onclick: () => openItem(i),
          },
          el('span', { class: 'small' }, `${CAL_KIND[i.kind]} `),
          i.name,
        );
        bar.style.gridColumn = `${a + 1} / ${b + 2}`;
        bar.style.gridRow = String(lane + 2);
        bar.addEventListener('dragstart', (e) => {
          // 여러 날 띠는 잡은 날을 기준으로 옮김
          const r = bar.getBoundingClientRect();
          const col = a + Math.floor(((e.clientX - r.left) / r.width) * (b - a + 1));
          drag = { item: i, day: addDays(from, Math.min(b, Math.max(a, col))) };
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', i.name);
          grid.classList.add('dragging');
        });
        bar.addEventListener('dragend', endDrag);
        bars.push(bar);
      }
      const rows = Math.max(2, lanes.length);
      row.style.gridTemplateRows = `26px repeat(${rows}, 24px) 6px`;
      for (let d = 0; d < 7; d++) {
        const day = addDays(from, d);
        const n = daysBetween(Date.now(), day);
        const cell = el(
          'button',
          {
            type: 'button',
            class: `cal-day${n === 0 ? ' today' : ''}${n < 0 ? ' gone' : ''}${day.getMonth() === month.getMonth() ? '' : ' out'}`,
            'aria-label': `${day.getMonth() + 1}월 ${day.getDate()}일${n < 0 ? '' : '에 만들기'}`,
            disabled: n < 0,
            onclick: () => openNew(day),
          },
          String(day.getDate()),
        );
        cell.style.gridColumn = String(d + 1);
        row.append(cell);
      }
      row.append(...bars);
      const dayAt = (e) => {
        const r = row.getBoundingClientRect();
        return addDays(
          from,
          Math.min(6, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * 7))),
        );
      };
      const mark = (day) => {
        for (const c of grid.querySelectorAll('.cal-day.drop')) c.classList.remove('drop');
        if (day) row.children[daysBetween(from, day)].classList.add('drop');
      };
      row.addEventListener('dragover', (e) => {
        if (!drag) return;
        const day = dayAt(e);
        if (daysBetween(Date.now(), day) < 0) return mark(null);
        e.preventDefault();
        mark(day);
      });
      row.addEventListener('drop', (e) => {
        if (!drag) return;
        e.preventDefault();
        const { item, kind, day: grabbed } = drag;
        const day = dayAt(e);
        endDrag();
        if (item) moveDays(item, daysBetween(grabbed, day));
        else openNew(day, kind);
      });
      grid.append(row);
    }
  }

  function endDrag() {
    drag = null;
    grid.classList.remove('dragging');
    for (const c of grid.querySelectorAll('.cal-day.drop')) c.classList.remove('drop');
  }

  const step = (n) => () => {
    month.setMonth(month.getMonth() + n);
    draw();
  };
  const chips = Object.entries(CAL_KIND).map(([k, v]) => {
    const chip = el(
      'button',
      {
        type: 'button',
        class: `cal-bar can c-${k}`,
        draggable: true,
        title: '날짜에 끌어다 놓거나, 눌러서 오늘 날짜로 만들어요',
        onclick: () => openNew(dayStart(Date.now()), k),
      },
      `+ ${v}`,
    );
    chip.addEventListener('dragstart', (e) => {
      drag = { kind: k };
      e.dataTransfer.effectAllowed = 'copyMove';
      e.dataTransfer.setData('text/plain', v);
      grid.classList.add('dragging');
    });
    chip.addEventListener('dragend', endDrag);
    return chip;
  });
  card.append(
    el(
      'div',
      { class: 'row' },
      title,
      el(
        'button',
        { type: 'button', class: 'small ghost', 'aria-label': '지난달', onclick: step(-1) },
        '◀',
      ),
      el(
        'button',
        {
          type: 'button',
          class: 'small ghost',
          onclick: () => {
            const t = dayStart(Date.now());
            month.setFullYear(t.getFullYear(), t.getMonth(), 1);
            draw();
          },
        },
        '이번 달',
      ),
      el(
        'button',
        { type: 'button', class: 'small ghost', 'aria-label': '다음 달', onclick: step(1) },
        '▶',
      ),
    ),
    el('div', { class: 'row cal-chips' }, chips),
    grid,
    el(
      'p',
      { class: 'muted small' },
      '색 띠를 날짜에 끌어다 놓으면 만들고, 이미 있는 띠를 끌면 다른 날로 옮겨요 (시각은 그대로). 휴대폰에서는 날짜나 띠를 눌러 주세요. 점검은 7일 안, 공지는 31일 안까지 정할 수 있어요.',
    ),
  );
  load();
}

// ── 캐릭터 ──────────────────────────────────────────

let pendingCharacter = null;
/** 캐릭터를 열 때 볼 날짜 ("한 사람의 하루"로 바로 갈 때) */
let pendingDay = null;

/** 한국 날짜 "2026-12-26" */
const kstDay = (t = Date.now()) =>
  new Date(new Date(t).getTime() + 9 * 3_600_000).toISOString().slice(0, 10);

/** 이 사람의 하루를 엶 (신고·먼저 볼 것에서) */
function openDay(name, day = kstDay()) {
  pendingCharacter = name;
  pendingDay = day;
  showTab('characters');
}

const DAY_KIND = {
  visit: '접속',
  gold: '골드',
  mail: '편지',
  report: '신고',
  admin: '운영',
  snapshot: '스냅샷',
  feedback: '의견',
  server: '서버',
};

const fmtClock = (ms) =>
  new Date(ms).toLocaleTimeString('ko-KR', {
    timeZone: 'Asia/Seoul',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

/** 하루 동안 가진 골드 (계단 선). pts = [시각, 바뀐 뒤 골드, 바뀐 양] */
function goldLine(pts, from) {
  if (pts.length < 2) return null;
  const W = 720;
  const H = 90;
  let at = pts[0][1] - pts[0][2];
  const values = [at, ...pts.map((p) => p[1])];
  const low = Math.min(...values);
  const span = Math.max(1, Math.max(...values) - low);
  const x = (ms) => (((ms - from) / 86_400_000) * W).toFixed(1);
  const y = (v) => (H - 4 - ((v - low) / span) * (H - 8)).toFixed(1);
  let path = `M${x(pts[0][0])} ${y(at)}`;
  for (const p of pts) {
    path += `H${x(p[0])}V${y(p[1])}`;
    at = p[1];
  }
  // 마지막 값은 하루 끝(오늘이면 지금)까지 이어짐
  path += `H${x(Math.max(pts.at(-1)[0], Math.min(Date.now(), from + 86_400_000)))}`;
  const NS = 'http://www.w3.org/2000/svg';
  const make = (tag, attrs) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    return n;
  };
  const svg = make('svg', {
    viewBox: `0 0 ${W} ${H}`,
    class: 'day-gold',
    role: 'img',
    'aria-label': `가진 골드 ${gold(values[0])}에서 ${gold(at)}`,
    preserveAspectRatio: 'none',
  });
  for (const h of [6, 12, 18])
    svg.append(make('line', { x1: (W * h) / 24, x2: (W * h) / 24, y1: 0, y2: H }));
  svg.append(make('path', { d: path }));
  return el(
    'div',
    { class: 'day-chart' },
    el(
      'div',
      { class: 'muted small' },
      `가진 골드: ${gold(values[0])} → ${gold(at)} (가장 적을 때 ${gold(low)}, 가장 많을 때 ${gold(low + span)})`,
    ),
    svg,
    el(
      'div',
      { class: 'day-hours muted small' },
      ['0시', '6시', '12시', '18시', '24시'].map((t) => el('span', {}, t)),
    ),
  );
}

/** 한 사람의 하루: 접속·골드·편지·신고·운영 기록을 시각 차례로 (한국 시각) */
function daySection(name, startDay) {
  const today = kstDay();
  const day = el('input', { type: 'date', max: today, 'aria-label': '볼 날짜' });
  day.value = startDay ?? today;
  const prev = el('button', { type: 'button', class: 'small ghost' }, '◀ 전날');
  const next = el('button', { type: 'button', class: 'small ghost' }, '다음 날 ▶');
  const chips = el('div', { class: 'row chips' });
  const out = el('div', {});
  const card = el(
    'div',
    { class: 'card' },
    el('h2', {}, `${name}님의 하루`),
    el('div', { class: 'row' }, prev, day, next),
    chips,
    out,
  );
  /** 끈 갈래 (날짜를 바꿔도 그대로) */
  const off = new Set();
  let asked = 0;
  const line = (r) => {
    const g = r.gold;
    const text = g
      ? [
          GOLD_REASON_LABEL[g.reason] ?? g.reason,
          g.count > 1 ? `${g.count}번 (~${fmtClock(g.until)})` : '',
          g.detail,
        ]
          .filter(Boolean)
          .join(' · ')
      : r.text;
    return el(
      'li',
      { class: `k-${r.kind}${r.alert ? ' alert' : ''}` },
      el('time', {}, fmtClock(r.at)),
      el('span', { class: 'kind' }, DAY_KIND[r.kind] ?? r.kind),
      el('span', { class: 'what' }, text),
      g
        ? el(
            'span',
            {
              class: `num ${g.delta < 0 ? 'minus' : 'plus'}`,
              title: `남은 골드 ${gold(g.balance)}`,
            },
            signed(g.delta),
          )
        : '',
      r.kind === 'snapshot'
        ? el(
            'button',
            {
              type: 'button',
              class: 'small ghost',
              onclick: () => $('snapshots')?.scrollIntoView({ block: 'start', behavior: 'smooth' }),
            },
            '되돌리는 곳으로',
          )
        : '',
    );
  };
  const load = async () => {
    const mine = ++asked;
    next.disabled = day.value >= today;
    clear(chips);
    clear(out);
    if (!day.value) return out.append(el('p', { class: 'muted' }, '날짜를 골라 주세요.'));
    out.append(el('p', { class: 'muted' }, '불러오는 중…'));
    try {
      const d = await api(
        `/api/admin/characters/${encodeURIComponent(name)}/timeline?day=${day.value}`,
      );
      if (mine !== asked) return;
      const list = el('ul', { class: 'timeline' });
      const draw = () => {
        clear(list);
        const rows = d.rows.filter((r) => !off.has(r.kind));
        if (rows.length) list.append(...rows.map(line));
        else list.append(el('li', { class: 'muted' }, '보여 줄 기록이 없어요.'));
      };
      for (const [kind, label] of Object.entries(DAY_KIND)) {
        const n = d.rows.filter((r) => r.kind === kind).length;
        if (!n) continue;
        const b = el(
          'button',
          { type: 'button', class: 'small ghost chip', 'aria-pressed': String(!off.has(kind)) },
          `${label} ${n}`,
        );
        b.addEventListener('click', () => {
          if (!off.delete(kind)) off.add(kind);
          b.setAttribute('aria-pressed', String(!off.has(kind)));
          draw();
        });
        chips.append(b);
      }
      clear(out);
      const notes = [];
      if (d.from < d.visitsSince)
        notes.push(
          `접속 기록은 ${fmtTime(new Date(d.visitsSince).toISOString())}부터 있어요. 그 앞은 골드·편지만 보여요.`,
        );
      if (d.goldCut) notes.push('골드 기록이 아주 많아서 앞쪽 2,000개까지만 모았어요.');
      out.append(
        ...notes.map((t) => el('p', { class: 'muted small' }, t)),
        goldLine(d.goldLine, d.from) ?? '',
        d.rows.length ? list : el('p', { class: 'muted' }, '이날은 기록이 없어요.'),
      );
      draw();
    } catch (err) {
      if (mine === asked) loadError(out, err);
    }
  };
  const move = (n) => {
    const t = Date.parse(`${day.value || today}T00:00:00+09:00`) + n * 86_400_000;
    day.value = kstDay(t);
    load();
  };
  prev.addEventListener('click', () => move(-1));
  next.addEventListener('click', () => move(1));
  day.addEventListener('change', load);
  load();
  return card;
}

function renderCharacters(view) {
  const input = el('input', { type: 'search', placeholder: '이름 일부', maxlength: '40' });
  const btn = el('button', { type: 'submit' }, '찾기');
  const results = el('div', {});
  const detail = el('div', {});
  const form = el(
    'form',
    { class: 'card row' },
    el('span', { class: 'label' }, '캐릭터 찾기'),
    input,
    btn,
  );
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    search(input.value);
  });
  view.append(form, results, detail);

  async function search(q) {
    clear(results);
    results.append(el('p', { class: 'muted' }, '찾는 중…'));
    try {
      const rows = await api(`/api/admin/characters?q=${encodeURIComponent(q.trim())}`);
      clear(results);
      if (!rows.length) return results.append(el('p', { class: 'muted' }, '찾은 캐릭터가 없어요.'));
      results.append(
        el(
          'div',
          { class: 'card table-wrap' },
          el(
            'table',
            {},
            el(
              'tr',
              {},
              el('th', {}, '이름'),
              el('th', {}, '아이디'),
              el('th', {}, '골드'),
              el('th', {}, '상태'),
            ),
            rows.map((c) =>
              el(
                'tr',
                {},
                el(
                  'td',
                  {},
                  el(
                    'button',
                    { type: 'button', class: 'link', onclick: () => open(c.name) },
                    c.name,
                  ),
                ),
                el('td', {}, c.username),
                el('td', {}, gold(c.gold)),
                el('td', {}, statusTags(c)),
              ),
            ),
          ),
        ),
      );
    } catch (err) {
      loadError(results, err);
    }
  }

  async function open(name, day = null) {
    clear(detail);
    detail.append(el('p', { class: 'muted' }, '불러오는 중…'));
    try {
      await items();
      const d = await api(`/api/admin/characters/${encodeURIComponent(name)}`);
      clear(detail);
      detail.append(
        daySection(d.name, day),
        characterDetail(d, () => open(d.name, day)),
      );
    } catch (err) {
      loadError(detail, err);
    }
  }

  if (pendingCharacter) {
    input.value = pendingCharacter;
    open(pendingCharacter, pendingDay);
    pendingCharacter = null;
    pendingDay = null;
  } else {
    search('');
  }
}

function statusTags(c) {
  const tags = [];
  if (c.online) tags.push(el('span', { class: 'tag on' }, '접속 중'));
  if (c.role === 'gm') tags.push(el('span', { class: 'tag' }, '운영자'));
  if (c.role === 'gmplay') tags.push(el('span', { class: 'tag' }, '게임 안 운영자'));
  if (fmtUntil(c.mutedUntil)) tags.push(el('span', { class: 'tag warn' }, '채팅금지'));
  if (fmtUntil(c.bannedUntil)) tags.push(el('span', { class: 'tag warn' }, '차단'));
  return tags;
}

function characterDetail(d, reload) {
  const card = el('div', { class: 'card' });
  card.append(
    el('h2', {}, d.name, ' ', statusTags(d)),
    stat('아이디', d.username),
    stat('있는 곳', `${d.where} (${d.tileX}, ${d.tileY})`),
    stat('골드', gold(d.gold)),
    ...(d.energy !== null && d.energy !== undefined ? [stat('기력', d.energy)] : []),
    stat('편지', `${d.mail.total}통 (안 읽음 ${d.mail.unread})`),
    stat('채팅 금지', fmtUntil(d.mutedUntil) ?? '없음'),
    stat(
      '차단',
      fmtUntil(d.bannedUntil)
        ? `${fmtUntil(d.bannedUntil)}${d.banReason ? ` (${d.banReason})` : ''}`
        : '없음',
    ),
  );

  card.append(el('h3', {}, `가방 (${d.items.length}종)`));
  card.append(
    d.items.length
      ? el(
          'ul',
          { class: 'list' },
          d.items.map((i) => el('li', {}, `${i.name ?? itemName(i.itemId)} ×${i.quantity}`)),
        )
      : el('p', { class: 'muted' }, '비어 있어요.'),
  );

  if (d.more) card.append(...characterMoreSections(d.more));

  card.append(el('h3', {}, '골드 기록 (최근 것부터)'));
  if (!d.goldLogs.length) card.append(el('p', { class: 'muted' }, '기록 없음'));
  else {
    const goldRow = (g) =>
      el(
        'tr',
        {},
        el('td', {}, g.at ? new Date(g.at).toLocaleString('ko-KR') : `#${g.id}`),
        el('td', {}, GOLD_REASON_LABEL[g.reason] ?? g.reason),
        el('td', {}, `${g.delta > 0 ? '+' : ''}${g.delta}`),
        el('td', {}, gold(g.balance)),
        el('td', {}, g.detail ?? ''),
      );
    const table = el(
      'table',
      {},
      el(
        'tr',
        {},
        el('th', {}, '시각'),
        el('th', {}, '이유'),
        el('th', {}, '변화'),
        el('th', {}, '잔액'),
        el('th', {}, '내용'),
      ),
      d.goldLogs.map(goldRow),
    );
    let oldest = d.goldLogs.at(-1).id;
    const more = el('button', { type: 'button', class: 'small ghost' }, '더 보기 (50개)');
    more.addEventListener('click', async () => {
      more.disabled = true;
      try {
        const rows = await api(
          `/api/admin/characters/${encodeURIComponent(d.name)}/goldlog?before=${oldest}`,
        );
        for (const g of rows) table.append(goldRow(g));
        if (rows.length) oldest = rows.at(-1).id;
        if (rows.length < 50)
          more.replaceWith(el('p', { class: 'muted small' }, '처음 기록까지 다 봤어요.'));
      } catch (err) {
        banner(false, err.message);
      } finally {
        more.disabled = false;
      }
    });
    card.append(el('div', { class: 'table-wrap' }, table), more);
  }

  if (d.island) card.append(islandSection(d, reload));
  card.append(snapshotSection(d, reload));
  if (d.more) card.append(systemFixSection(d, reload));
  card.append(actionForms(d, reload));
  return card;
}

/** 섬 미리보기 색 (island.ts islandCodes 글자) */
const ISLAND_COLORS = {
  w: '#5aaad0',
  s: '#eedca4',
  d: '#a87c53',
  p: '#d9bd8f',
  l: '#9cc97f',
  g: '#7fb069',
  t: '#3b713c',
  h: '#cf6b5c',
  k: '#aea594',
  b: '#6a9c58',
  f: '#86603f',
  c: '#86603f',
};

/** 내 섬: 이름·성격·시드·별점·미리보기, 황금 워프 상태와 열기 */
function islandSection(d, reload) {
  const i = d.island;
  const px = 4;
  const rows = Math.ceil(i.codes.length / i.width);
  const canvas = el('canvas', { width: String(i.width * px), height: String(rows * px) });
  canvas.className = 'island-map';
  const g = canvas.getContext('2d');
  if (g)
    for (let k = 0; k < i.codes.length; k++) {
      g.fillStyle = ISLAND_COLORS[i.codes[k]] ?? '#7fb069';
      g.fillRect((k % i.width) * px, Math.floor(k / i.width) * px, px, px);
    }
  const stars = '★'.repeat(i.stars) + '☆'.repeat(Math.max(0, 5 - i.stars));
  const now = Date.now();
  const golden = i.goldenUntil
    ? `황금섬에 있음 (${Math.ceil((i.goldenUntil - now) / 60000)}분 남음)`
    : i.warpUntil
      ? `황금 워프 열림 (${Math.ceil((i.warpUntil - now) / 60000)}분 남음)`
      : '황금 워프 없음';
  const reason = el('input', {
    type: 'text',
    maxlength: '200',
    placeholder: '이유 (예: 이벤트 당첨)',
  });
  const warpBtn = el('button', { type: 'button', class: 'small' }, '황금 워프 열기 (1시간)');
  warpBtn.addEventListener('click', async () => {
    if (
      await sendAction(
        warpBtn,
        { action: 'golden', target: d.name },
        reason.value,
        `${d.name}의 섬에 황금 워프를 열까요? (1시간, 오늘 이미 갔어도)`,
      )
    )
      reload();
  });
  return el(
    'div',
    {},
    el('h3', {}, '섬'),
    el('p', {}, `${i.name} · ${i.mood} · 시드 `, el('code', {}, i.seed), ` · 별점 ${stars} (최고)`),
    canvas,
    el('p', { class: 'muted small' }, `${golden} · 섬 이사 기록은 골드 기록의 "island" 줄`),
    el('h4', {}, `열매나무 ${i.trees?.length ?? 0}그루`),
    i.trees?.length
      ? el(
          'ul',
          { class: 'list' },
          i.trees.map((t) =>
            el(
              'li',
              {},
              `${t.name} (${t.x}, ${t.y}) · `,
              t.grown
                ? `다 자람${t.shaken ? ' · 오늘 흔들었음' : ''}`
                : `자라는 중 (${t.daysLeft}일 남음)`,
            ),
          ),
        )
      : el('p', { class: 'muted small' }, '심은 열매나무 없음'),
    el('div', { class: 'row' }, el('span', { class: 'label' }, '이유'), reason, warpBtn),
  );
}

/** 새 시스템 고치기: 주민 친밀도 더하기·빼기, 화로·항아리 바로 끝내기 */
function systemFixSection(d, reload) {
  const reason = el('input', {
    type: 'text',
    maxlength: '200',
    placeholder: '이유 (예: 부탁 보상 누락)',
  });
  const who = select(d.more.allResidents.map((r) => [r.name, r.id]));
  const delta = el('input', { type: 'number', step: '10', value: '100', min: '-500', max: '500' });
  const bondBtn = el('button', { type: 'button', class: 'small' }, '친밀도 바꾸기');
  bondBtn.addEventListener('click', async () => {
    const n = Number(delta.value);
    if (!Number.isInteger(n) || n === 0)
      return banner(false, '점수를 적어 주세요 (+100 = 하트 1개).');
    const label = who.options[who.selectedIndex]?.textContent ?? '';
    if (
      await sendAction(
        bondBtn,
        { action: 'residentPoints', target: d.name, residentId: who.value, delta: n },
        reason.value,
        `${d.name}의 ${label} 친밀도를 ${n > 0 ? '+' : ''}${n}점 바꿀까요?`,
      )
    )
      reload();
  });
  const smeltBtn = el('button', { type: 'button', class: 'small' }, '화로·항아리 바로 끝내기');
  smeltBtn.disabled = !(d.more.smelting ?? []).length;
  smeltBtn.addEventListener('click', async () => {
    if (
      await sendAction(
        smeltBtn,
        { action: 'smeltFinish', target: d.name },
        reason.value,
        `${d.name}의 화로·절임 항아리에 넣은 것을 지금 다 된 것으로 할까요? (둘 다)`,
      )
    )
      reload();
  });
  return el(
    'div',
    {},
    el('h3', {}, '주민·화로·항아리 고치기'),
    el('div', { class: 'row' }, el('span', { class: 'label' }, '이유'), reason),
    el('div', { class: 'row' }, el('span', { class: 'label' }, '친밀도'), who, delta, bondBtn),
    el('div', { class: 'row' }, el('span', { class: 'label' }, '화로·항아리'), smeltBtn),
  );
}

const SNAPSHOT_KIND = { auto: '자동', manual: '운영자', 'before-restore': '복원 전' };

/** 스냅샷: 지금 저장 · 목록 · 복원 (접속 중이 아닐 때만) */
function snapshotSection(d, reload) {
  const box = el('div', {});
  const reason = el('input', {
    type: 'text',
    maxlength: '100',
    placeholder: '이유·메모 (예: 아이템 사라짐 문의)',
  });
  const save = el('button', { type: 'button', class: 'small' }, '지금 저장');
  save.addEventListener('click', async () => {
    if (
      await sendAction(
        save,
        { action: 'snapshot', target: d.name, note: reason.value.trim() },
        reason.value,
        `${d.name}의 지금 상태를 스냅샷으로 저장할까요?`,
      )
    )
      reload();
  });
  const list = el('div', {}, el('p', { class: 'muted' }, '불러오는 중…'));
  box.append(
    el('h3', { id: 'snapshots' }, '스냅샷 (하루 첫 접속마다 자동 · 최근 30개)'),
    el('div', { class: 'row' }, reason, save),
    list,
  );
  api(`/api/admin/characters/${encodeURIComponent(d.name)}/snapshots`)
    .then((rows) => {
      clear(list);
      if (!rows.length) return list.append(el('p', { class: 'muted' }, '아직 없어요.'));
      const table = el(
        'table',
        {},
        el(
          'tr',
          {},
          el('th', {}, '번호'),
          el('th', {}, '시각'),
          el('th', {}, '종류'),
          el('th', {}, '골드'),
          el('th', {}, '아이템'),
          el('th', {}, '메모'),
          el('th', {}, ''),
        ),
        rows.map((r) => {
          const back = el('button', { type: 'button', class: 'small ghost' }, '복원');
          back.disabled = !!d.online;
          if (d.online) back.title = '접속 중이에요. 추방한 뒤 되돌려 주세요.';
          back.addEventListener('click', async () => {
            if (
              await sendAction(
                back,
                { action: 'restore', id: r.id },
                reason.value,
                `${d.name}을(를) 스냅샷 #${r.id} (${new Date(r.createdAt).toLocaleString('ko-KR')}) 때로 되돌릴까요?
지금 상태는 새 스냅샷으로 남아요.`,
              )
            )
              reload();
          });
          return el(
            'tr',
            {},
            el('td', {}, `#${r.id}`),
            el('td', {}, new Date(r.createdAt).toLocaleString('ko-KR')),
            el('td', {}, `${SNAPSHOT_KIND[r.kind] ?? r.kind}${r.takenBy ? ` (${r.takenBy})` : ''}`),
            el('td', {}, gold(r.gold)),
            el('td', {}, `${r.items}개`),
            el('td', {}, r.note),
            el('td', {}, back),
          );
        }),
      );
      list.append(el('div', { class: 'table-wrap' }, table));
    })
    .catch((err) => loadError(list, err));
  return box;
}

const SKILL_LABEL = { farming: '농사', foraging: '채집', fishing: '낚시', cooking: '요리' };

/** 캐릭터 상세의 나머지: 숙련도·화로·주민·출하함·꾸미기·부탁·도감·의뢰 기여 (DB 기준) */
function characterMoreSections(m) {
  const out = [];
  const list = (items, empty) =>
    items.length
      ? el(
          'ul',
          { class: 'list' },
          items.map((t) => el('li', {}, t)),
        )
      : el('p', { class: 'muted' }, empty);
  out.push(
    el('h3', {}, '숙련도·기타'),
    stat(
      '숙련도 XP',
      Object.entries(m.skills)
        .map(([k, v]) => `${SKILL_LABEL[k] ?? k} ${v}`)
        .join(' · '),
    ),
    stat('농장 확장', `${m.farmLevel}단계`),
    stat('도감', `${m.collection}종`),
    stat('옷장', `${m.wardrobe}벌`),
    ...(m.house
      ? [stat('집', `${m.house.wall} · ${m.house.floor} (산 것 ${m.house.owned}개)`)]
      : []),
    stat(
      '오늘 부탁',
      m.requests && m.requests.day >= 0
        ? `${m.requests.done}/${m.requests.total} (게임 날짜 ${m.requests.day})`
        : '아직 없음',
    ),
  );
  out.push(
    el('h3', {}, '화로·절임 항아리'),
    list(
      m.smelting.map((j) => `${itemName(j.itemId)} ×${j.quantity} · ${j.readyDay}일 아침에 다 됨`),
      '비어 있어요.',
    ),
  );
  out.push(
    el('h3', {}, '주민 친밀도'),
    list(
      m.residents.map(
        (r) =>
          `${r.name} ${'♥'.repeat(r.hearts)}${'♡'.repeat(Math.max(0, 5 - r.hearts))} ${r.points}점 · 선물 ${r.gifted}개 · 대화 ${r.chats.length ? r.chats.map((h) => `하트${h}`).join('·') : '없음'}`,
      ),
      '아직 친해진 주민이 없어요.',
    ),
  );
  out.push(
    el('h3', {}, '출하함'),
    list(
      m.shipping.map((s) => `${s.name} ×${s.quantity} (${s.day}일에 넣음)`),
      '비어 있어요.',
    ),
  );
  out.push(
    el('h3', {}, `꾸미기·가구 (상자 안 아이템 ${m.chestItems}개)`),
    list(
      m.decor.map((x) => `${x.name} ×${x.count}`),
      '놓은 것이 없어요.',
    ),
  );
  out.push(
    el('h3', {}, '마을 의뢰 기여'),
    list(
      m.contributions.map((c) => `${c.projectId}: ${c.amount}개`),
      '기여 없음',
    ),
  );
  return out;
}

function actionForms(d, reload) {
  const box = el('div', {});
  const reason = el('input', {
    type: 'text',
    maxlength: '200',
    placeholder: '예: 버그 보상',
    size: '30',
  });
  box.append(
    el('h3', {}, '운영 (이유는 꼭 적어 주세요)'),
    el('div', { class: 'row' }, el('span', { class: 'label' }, '이유'), reason),
  );

  const target = d.name;
  const run = async (btn, request, question) => {
    if (await sendAction(btn, request, reason.value, question)) reload();
  };

  // 지급·회수
  const itemSel = el('select', {});
  const groups = new Map();
  for (const it of [...(itemsCache ?? [])].sort((a, b) => a.name.localeCompare(b.name, 'ko'))) {
    if (!groups.has(it.kind))
      groups.set(it.kind, el('optgroup', { label: KIND_LABEL[it.kind] ?? it.kind }));
    const tag = it.grade && it.grade !== 'common' ? `[${GRADE_NAME[it.grade] ?? it.grade}] ` : '';
    groups.get(it.kind).append(el('option', { value: it.id }, `${tag}${it.name}`));
  }
  itemSel.append(...groups.values());
  const qty = el('input', { type: 'number', min: '1', max: '999', value: '1', class: 'num' });
  const giveBtn = el('button', { type: 'button' }, '지급');
  const takeBtn = el('button', { type: 'button', class: 'ghost' }, '회수');
  giveBtn.addEventListener('click', () => {
    const q = Number(qty.value);
    run(
      giveBtn,
      { action: 'give', target, itemId: itemSel.value, quantity: q },
      `${target}에게 ${itemName(itemSel.value)} ×${q}을(를) 줄까요?`,
    );
  });
  takeBtn.addEventListener('click', () => {
    const q = Number(qty.value);
    run(
      takeBtn,
      { action: 'take', target, itemId: itemSel.value, quantity: q },
      `${target}의 가방에서 ${itemName(itemSel.value)} ×${q}을(를) 뺄까요?`,
    );
  });
  box.append(
    el(
      'div',
      { class: 'row' },
      el('span', { class: 'label' }, '아이템'),
      itemSel,
      qty,
      giveBtn,
      takeBtn,
    ),
  );

  // 골드
  const amount = el('input', { type: 'number', step: '1', placeholder: '+500 또는 -100' });
  const goldBtn = el('button', { type: 'button' }, '골드');
  goldBtn.addEventListener('click', () => {
    const delta = Number(amount.value);
    if (!Number.isInteger(delta) || delta === 0)
      return banner(false, '금액을 숫자로 적어 주세요 (빼기는 -).');
    run(
      goldBtn,
      { action: 'gold', target, delta },
      `${target}의 골드를 ${delta > 0 ? '+' : ''}${delta}G 바꿀까요?`,
    );
  });
  box.append(el('div', { class: 'row' }, el('span', { class: 'label' }, '골드'), amount, goldBtn));

  // 이동·접속
  const unstuckBtn = el('button', { type: 'button' }, '구출');
  unstuckBtn.addEventListener('click', () =>
    run(unstuckBtn, { action: 'unstuck', target }, `${target}을(를) 광장 처음 위치로 옮길까요?`),
  );
  const kickBtn = el('button', { type: 'button', class: 'danger' }, '추방');
  kickBtn.addEventListener('click', () =>
    run(kickBtn, { action: 'kick', target }, `${target}의 접속을 끊을까요?`),
  );
  box.append(
    el('div', { class: 'row' }, el('span', { class: 'label' }, '접속'), unstuckBtn, kickBtn),
  );

  // 채팅금지·차단
  const dur = select(DURATIONS);
  const durationOf = () => {
    const v = dur.value;
    return v === 'forever' ? 'forever' : Number(v);
  };
  const durLabel = () => dur.options[dur.selectedIndex].textContent;
  const muteBtn = el('button', { type: 'button', class: 'danger' }, '채팅금지');
  muteBtn.addEventListener('click', () =>
    run(
      muteBtn,
      { action: 'mute', target, durationMs: durationOf() },
      `${target}을(를) ${durLabel()} 채팅 금지할까요?`,
    ),
  );
  const banBtn = el('button', { type: 'button', class: 'danger' }, '차단');
  banBtn.addEventListener('click', () =>
    run(
      banBtn,
      { action: 'ban', target, durationMs: durationOf() },
      `${target}을(를) ${durLabel()} 차단할까요? (접속 중이면 끊겨요)`,
    ),
  );
  box.append(
    el('div', { class: 'row' }, el('span', { class: 'label' }, '제재'), dur, muteBtn, banBtn),
  );

  const unmuteBtn = el('button', { type: 'button', class: 'ghost' }, '채팅허용');
  unmuteBtn.addEventListener('click', () =>
    run(unmuteBtn, { action: 'unmute', target }, `${target}의 채팅 금지를 풀까요?`),
  );
  const unbanBtn = el('button', { type: 'button', class: 'ghost' }, '차단해제');
  unbanBtn.addEventListener('click', () =>
    run(unbanBtn, { action: 'unban', target }, `${target}의 차단을 풀까요?`),
  );
  box.append(
    el('div', { class: 'row' }, el('span', { class: 'label' }, '풀기'), unmuteBtn, unbanBtn),
  );
  return box;
}

// ── 월드 ────────────────────────────────────────────

function renderWorld(view) {
  const info = el('div', { class: 'card' }, '불러오는 중…');
  const card = el('div', { class: 'card' });
  view.append(info, card);
  let projects = [];

  const refresh = async () => {
    try {
      const s = await api('/api/admin/status');
      projects = s.projects;
      clear(info);
      info.append(
        el('h2', {}, '지금'),
        stat('게임 시각', s.gameTime),
        stat('날씨', s.weather),
        stat('진행 중 의뢰', s.activeProject ?? '모두 달성'),
      );
      clear(projSel);
      projSel.append(
        el('option', { value: '' }, '지금 의뢰'),
        projects.map((p) => el('option', { value: String(p.index) }, `${p.index}. ${p.name}`)),
      );
    } catch (err) {
      loadError(info, err);
    }
  };

  const reason = el('input', {
    type: 'text',
    maxlength: '200',
    placeholder: '예: 테스트',
    size: '30',
  });
  const run = async (btn, request, question) => {
    if (await sendAction(btn, request, reason.value, question)) refresh();
  };

  const timeIn = el('input', { type: 'time', value: '06:00' });
  const timeBtn = el('button', { type: 'button' }, '시간 바꾸기');
  timeBtn.addEventListener('click', () => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(timeIn.value);
    if (!m) return banner(false, '시각을 골라 주세요.');
    run(
      timeBtn,
      { action: 'time', hour: Number(m[1]), minute: Number(m[2]) },
      `오늘 시각을 ${timeIn.value}(으)로 바꿀까요? (모두에게)`,
    );
  });

  const daysIn = el('input', { type: 'number', min: '1', max: '365', value: '1' });
  const dayBtn = el('button', { type: 'button' }, '날짜 넘기기');
  dayBtn.addEventListener('click', () => {
    const days = Number(daysIn.value);
    run(dayBtn, { action: 'day', days }, `${days}일 뒤 아침 06:00으로 넘길까요? (작물이 자라요)`);
  });

  const seasonBtn = el('button', { type: 'button' }, '다음 계절');
  seasonBtn.addEventListener('click', () =>
    run(seasonBtn, { action: 'season' }, '다음 계절 1일 06:00으로 넘길까요?'),
  );

  const weatherSel = select(WEATHER_OPTIONS);
  const weatherBtn = el('button', { type: 'button' }, '날씨 바꾸기');
  weatherBtn.addEventListener('click', () =>
    run(
      weatherBtn,
      { action: 'weather', weather: weatherSel.value },
      `오늘 날씨를 ${weatherSel.options[weatherSel.selectedIndex].textContent}(으)로 바꿀까요?`,
    ),
  );

  const noticeIn = el('input', {
    type: 'text',
    maxlength: '200',
    placeholder: '공지 내용',
    size: '40',
  });
  const noticeBtn = el('button', { type: 'button' }, '공지 보내기');
  noticeBtn.addEventListener('click', () => {
    const text = noticeIn.value.trim();
    if (!text) return banner(false, '공지 내용을 적어 주세요.');
    run(noticeBtn, { action: 'announce', text }, `접속한 모두에게 공지할까요?\n"${text}"`).then(
      () => {},
    );
  });

  const projSel = el('select', {});
  const projBtn = el('button', { type: 'button', class: 'danger' }, '의뢰완료');
  projBtn.addEventListener('click', () => {
    const index = projSel.value ? Number(projSel.value) : undefined;
    const label = projSel.options[projSel.selectedIndex]?.textContent ?? '지금 의뢰';
    run(
      projBtn,
      index ? { action: 'project', index } : { action: 'project' },
      `마을 의뢰 "${label}"을(를) 바로 달성할까요? (해금도 켜져요)`,
    );
  });

  card.append(
    el('h2', {}, '월드 바꾸기 (이유는 꼭 적어 주세요)'),
    el('div', { class: 'row' }, el('span', { class: 'label' }, '이유'), reason),
    el('div', { class: 'row' }, el('span', { class: 'label' }, '시간'), timeIn, timeBtn),
    el(
      'div',
      { class: 'row' },
      el('span', { class: 'label' }, '날짜'),
      daysIn,
      el('span', {}, '일 뒤'),
      dayBtn,
    ),
    el('div', { class: 'row' }, el('span', { class: 'label' }, '계절'), seasonBtn),
    el('div', { class: 'row' }, el('span', { class: 'label' }, '날씨'), weatherSel, weatherBtn),
    el('div', { class: 'row' }, el('span', { class: 'label' }, '공지'), noticeIn, noticeBtn),
    el('div', { class: 'row' }, el('span', { class: 'label' }, '마을 의뢰'), projSel, projBtn),
  );
  refresh();
  view.append(scheduleCard(reason));
}

/** datetime-local 입력값 (이 브라우저 시각) */
function localInputValue(ms) {
  const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60_000);
  return d.toISOString().slice(0, 16);
}

/** 예약 공지·점검 카운트다운 (월드 탭) */
function scheduleCard(reason) {
  const card = el('div', { class: 'card' });
  const status = el('div', {}, '불러오는 중…');
  const whenIn = el('input', { type: 'datetime-local' });
  whenIn.value = localInputValue(Date.now() + 10 * 60_000);
  const when = () => {
    const at = new Date(whenIn.value).getTime();
    if (!Number.isFinite(at)) {
      banner(false, '시각을 골라 주세요.');
      return null;
    }
    return at;
  };
  const textIn = el('input', {
    type: 'text',
    maxlength: '200',
    placeholder: '공지 내용 / 점검 안내 (점검은 비워도 돼요)',
    size: '40',
  });
  const run = async (btn, request, question) => {
    if (await sendAction(btn, request, reason.value, question)) load();
  };
  const noticeBtn = el('button', { type: 'button' }, '예약 공지');
  noticeBtn.addEventListener('click', () => {
    const at = when();
    const text = textIn.value.trim();
    if (at === null) return;
    if (!text) return banner(false, '공지 내용을 적어 주세요.');
    run(
      noticeBtn,
      { action: 'scheduleNotice', at, text },
      `${new Date(at).toLocaleString('ko-KR')}에 모두에게 공지할까요?
"${text}"`,
    );
  });
  const maintBtn = el('button', { type: 'button', class: 'danger' }, '점검 예약');
  maintBtn.addEventListener('click', () => {
    const at = when();
    if (at === null) return;
    run(
      maintBtn,
      { action: 'maintenance', at, text: textIn.value.trim() },
      `${new Date(at).toLocaleString('ko-KR')}에 점검을 시작할까요?
모두에게 카운트다운이 보이고, 그 시각에 모두 저장하고 내보내요.`,
    );
  });

  async function load() {
    try {
      const s = await api('/api/admin/schedule');
      clear(status);
      const m = s.maintenance;
      const cancel = el('button', { type: 'button', class: 'small ghost' });
      cancel.addEventListener('click', () =>
        run(
          cancel,
          { action: 'maintenanceCancel', seen: m?.closed ? m.since : m?.at },
          m?.closed ? '점검을 끝내고 모두 들어올 수 있게 할까요?' : '예정한 점검을 취소할까요?',
        ),
      );
      if (!m) status.append(stat('점검', '예정 없음'));
      else if (m.closed) {
        cancel.textContent = '점검 끝내기';
        status.append(
          stat(
            '점검',
            `지금 점검 중 (${new Date(m.since).toLocaleString('ko-KR')}부터, 운영자만 접속)`,
          ),
          cancel,
        );
      } else {
        cancel.textContent = '점검 취소';
        status.append(
          stat(
            '점검',
            `${new Date(m.at).toLocaleString('ko-KR')} (${m.by})${m.text ? ` — ${m.text}` : ''}`,
          ),
          cancel,
        );
      }
      status.append(el('h3', {}, `예약 공지 (${s.notices.length})`));
      if (!s.notices.length) status.append(el('p', { class: 'muted' }, '없어요.'));
      else
        status.append(
          el(
            'ul',
            { class: 'list' },
            s.notices.map((n) => {
              const b = el('button', { type: 'button', class: 'small ghost' }, '취소');
              b.addEventListener('click', () =>
                run(b, { action: 'cancelNotice', id: n.id }, `예약 공지 #${n.id}를 취소할까요?`),
              );
              return el(
                'li',
                {},
                `#${n.id} ${new Date(n.at).toLocaleString('ko-KR')} (${n.by}) ${n.text} `,
                b,
              );
            }),
          ),
        );
    } catch (err) {
      loadError(status, err);
    }
  }

  card.append(
    el('h2', {}, '예약 공지 · 점검 카운트다운'),
    el(
      'p',
      { class: 'muted small' },
      '이유는 위 "이유" 칸에 적어요. 점검은 10·5·1분 전에 알리고, 시각이 되면 모두 내보내요.',
    ),
    el('div', { class: 'row' }, el('span', { class: 'label' }, '언제'), whenIn),
    el('div', { class: 'row' }, el('span', { class: 'label' }, '내용'), textIn),
    el('div', { class: 'row' }, el('span', { class: 'label' }, ''), noticeBtn, maintBtn),
    status,
  );
  load();
  return card;
}

// ── 운영 기록 ───────────────────────────────────────

function renderLog(view) {
  const target = el('input', {
    type: 'search',
    placeholder: '대상 이름 (비우면 전체)',
    maxlength: '40',
  });
  const btn = el('button', { type: 'submit' }, '보기');
  const form = el(
    'form',
    { class: 'card row' },
    el('span', { class: 'label' }, '운영 기록'),
    target,
    btn,
  );
  const list = el('div', { class: 'card' }, '불러오는 중…');
  view.append(form, list);

  const load = async () => {
    try {
      const q = target.value.trim();
      const rows = await api(
        `/api/admin/actions?limit=100${q ? `&target=${encodeURIComponent(q)}` : ''}`,
      );
      clear(list);
      if (!rows.length) return list.append(el('p', { class: 'muted' }, '운영자 기록이 없어요.'));
      list.append(
        el(
          'ul',
          { class: 'list' },
          // 서버가 최근 것부터 보냄
          rows.map((a) => {
            const li = el(
              'li',
              {},
              el('span', {}, a.text),
              ' ',
              el('span', { class: 'tag' }, a.source),
            );
            if (a.revertible) {
              const b = el('button', { type: 'button', class: 'small ghost' }, '되돌리기');
              b.addEventListener('click', async () => {
                const why = prompt(`#${a.id} ${a.label}을(를) 되돌리는 이유`);
                if (why === null) return;
                if (
                  await sendAction(
                    b,
                    { action: 'revert', id: a.id },
                    why,
                    `#${a.id} ${a.label}을(를) 되돌릴까요?`,
                  )
                )
                  load();
              });
              li.append(' ', b);
            }
            return li;
          }),
        ),
      );
    } catch (err) {
      loadError(list, err);
    }
  };
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    load();
  });
  load();
}

// ── 의견함 ──────────────────────────────────────────

let feedbackDays = '7';
/** 한 번에 오는 의견 수 (http.ts FEEDBACK_PAGE) */
const FEEDBACK_PAGE = 300;

function renderFeedback(view) {
  const range = select([
    ['최근 1일', 1],
    ['최근 7일', 7],
    ['최근 30일', 30],
  ]);
  range.value = feedbackDays;
  feedbackDays = '7';
  const list = el('div', { class: 'card' }, '불러오는 중…');
  view.append(
    el('div', { class: 'card row' }, el('span', { class: 'label' }, '의견함'), range),
    list,
  );
  let asked = 0;
  /** 다시 읽기. more = 지금 보이는 것 뒤에 이어 붙임 {since, before, top} */
  const load = async (more) => {
    const mine = ++asked;
    const days = range.value;
    try {
      const since = more?.since ?? new Date(Date.now() - Number(days) * 86400_000).toISOString();
      const rows = await api(
        `/api/admin/feedback?since=${encodeURIComponent(since)}${more ? `&before=${more.before}` : ''}`,
      );
      // 그 사이 기간을 바꿨거나 다른 탭으로 갔으면 버림 (못 본 것을 본 것으로 하지 않게)
      if (mine !== asked || !list.isConnected) return;
      if (more) more.button.remove();
      else clear(list);
      if (!rows.length && !more) return list.append(el('p', { class: 'muted' }, '의견이 없어요.'));
      const top = more?.top ?? rows[0].id;
      const rest = rows.length >= FEEDBACK_PAGE;
      // "먼저 볼 것"은 30일 치를 세므로, 30일 치를 끝까지 펼쳤을 때만 본 것으로
      if (days === '30' && !rest)
        api('/api/admin/feedback/seen', { method: 'POST', body: { id: top } }).catch((err) =>
          banner(false, err.message),
        );
      list.append(
        el(
          'ul',
          { class: 'list' },
          rows.map((f) =>
            el(
              'li',
              {},
              el(
                'div',
                { class: 'muted' },
                `${fmtTime(f.createdAt)} · ${f.characterName} · ${f.kind} · ${f.map} (${f.tileX}, ${f.tileY}) · ${f.gameTime} · v${f.appVersion}`,
              ),
              el('div', { class: 'feedback-text' }, f.text),
            ),
          ),
        ),
      );
      if (rest) {
        const button = el('button', { type: 'button', class: 'small ghost' }, '더 보기');
        button.addEventListener('click', () => {
          button.disabled = true;
          load({ since, before: rows.at(-1).id, top, button });
        });
        list.append(button);
      }
    } catch (err) {
      if (mine !== asked) return;
      if (more) {
        more.button.disabled = false;
        banner(false, err.message);
      } else loadError(list, err);
    }
  };
  range.addEventListener('change', () => load());
  load();
}

// ── 명령어 안내 ─────────────────────────────────────

// ── 아이템 도감 (읽기 전용) ───────────────────────────

/** 물건 그림: 게임 화면에서 뽑은 그림판(/admin/items.png)의 한 칸 (스타일은 CSSOM으로만 → CSP에 걸리지 않음) */
function itemIconEl(s, frame, size = 32) {
  const box = el('span', { class: 'item-icon' });
  if (!s || frame === null || frame === undefined) return box;
  const col = frame % s.cols;
  const row = Math.floor(frame / s.cols);
  box.style.width = `${size}px`;
  box.style.height = `${size}px`;
  box.style.backgroundImage = 'url(/admin/items.png)';
  box.style.backgroundSize = `${s.cols * size}px ${s.rows * size}px`;
  box.style.backgroundPosition = `-${col * size}px -${row * size}px`;
  return box;
}

// ── 이벤트 (행운·XP 배수) ─────────────────────────────

const EVENT_STATUS = {
  active: '진행 중',
  scheduled: '예정',
  done: '끝남',
  ended: '일찍 끝냄',
};

/** datetime-local 입력값 (지금 시각 기준) */
function localInput(ms) {
  const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60_000);
  return d.toISOString().slice(0, 16);
}

function renderEvents(view) {
  const box = el('div', {}, '불러오는 중…');
  const reason = el('input', {
    type: 'text',
    maxlength: '200',
    placeholder: '예: 주말 플레이테스트',
    size: '30',
  });
  const name = el('input', {
    type: 'text',
    maxlength: '30',
    placeholder: '예: 주말 행운 축제',
    size: '24',
  });
  const luck = select(
    [
      ['행운 그대로 (×1)', '1'],
      ['행운 ×1.5', '1.5'],
      ['행운 ×2', '2'],
      ['행운 ×3', '3'],
      ['행운 ×5', '5'],
    ],
    {},
  );
  luck.value = '2';
  const xp = select(
    [
      ['XP 그대로 (×1)', '1'],
      ['XP ×1.5', '1.5'],
      ['XP ×2', '2'],
      ['XP ×3', '3'],
    ],
    {},
  );
  const now = Date.now();
  const start = el('input', { type: 'datetime-local', value: localInput(now) });
  const end = el('input', { type: 'datetime-local', value: localInput(now + 2 * 86_400_000) });
  const startBtn = el('button', { type: 'button' }, '이벤트 만들기');
  const list = el('div', {});

  const load = async () => {
    try {
      const { events } = await api('/api/admin/events');
      clear(list);
      if (!events.length) {
        list.append(el('p', { class: 'muted' }, '아직 이벤트가 없어요.'));
        return;
      }
      const body = el('tbody');
      for (const e of events) {
        const endBtn = el('button', { type: 'button', class: 'danger' }, '지금 끝내기');
        endBtn.addEventListener('click', async () => {
          if (
            await sendAction(
              endBtn,
              { action: 'eventEnd', id: e.id },
              reason.value,
              `이벤트 "${e.name}"을(를) 지금 끝낼까요?`,
            )
          )
            load();
        });
        const live = e.status === 'active' || e.status === 'scheduled';
        body.append(
          el(
            'tr',
            { 'data-status': e.status },
            el('td', {}, el('strong', {}, e.name)),
            el('td', {}, e.effect),
            el('td', {}, new Date(e.startsAt).toLocaleString('ko-KR')),
            el('td', {}, new Date(e.endedAt ?? e.endsAt).toLocaleString('ko-KR')),
            el('td', {}, el('span', { class: `ev-status ev-${e.status}` }, EVENT_STATUS[e.status])),
            el('td', {}, live ? endBtn : ''),
          ),
        );
      }
      list.append(
        el(
          'div',
          { class: 'table-wrap' },
          el(
            'table',
            {},
            el(
              'thead',
              {},
              el(
                'tr',
                {},
                ['이름', '효과', '시작', '끝', '상태', ''].map((h) => el('th', {}, h)),
              ),
            ),
            body,
          ),
        ),
      );
    } catch (err) {
      loadError(list, err);
    }
  };

  startBtn.addEventListener('click', async () => {
    const startsAt = new Date(start.value).getTime();
    const endsAt = new Date(end.value).getTime();
    const request = {
      action: 'eventStart',
      name: name.value.trim(),
      luck: Number(luck.value),
      xp: Number(xp.value),
      startsAt,
      endsAt,
    };
    const what = [
      luck.value !== '1' ? `행운 ×${luck.value}` : '',
      xp.value !== '1' ? `XP ×${xp.value}` : '',
    ]
      .filter(Boolean)
      .join(' · ');
    if (
      await sendAction(
        startBtn,
        request,
        reason.value,
        `이벤트 "${request.name}" (${what || '효과 없음'})\n${new Date(startsAt).toLocaleString('ko-KR')} ~ ${new Date(endsAt).toLocaleString('ko-KR')}\n만들까요? 시작하면 모두에게 알림이 가요.`,
      )
    )
      load();
  });

  clear(box);
  box.append(
    el(
      'div',
      { class: 'card' },
      el('h2', {}, '새 이벤트'),
      el(
        'p',
        { class: 'muted' },
        '기간 동안 희귀·진귀·전설이 나올 확률(행운 굴림)과 숙련도 XP를 몇 배로 올려요. 기간이 겹치면 가장 큰 배수만 써요. 시작할 때 접속한 모두에게 알림이 가고, 게임 화면 위에 남은 시간이 보여요.',
      ),
      el('div', { class: 'row' }, el('span', { class: 'label' }, '이름'), name),
      el('div', { class: 'row' }, el('span', { class: 'label' }, '효과'), luck, xp),
      el('div', { class: 'row' }, el('span', { class: 'label' }, '기간'), start, '~', end),
      el('div', { class: 'row' }, el('span', { class: 'label' }, '이유'), reason, startBtn),
    ),
    el('div', { class: 'card' }, el('h2', {}, '이벤트 목록'), list),
    festivalCard(reason),
  );
  view.append(box);
  load();
}

const FESTIVAL_STATUS = {
  scheduled: '예정',
  active: '진행 중',
  ending: '정산 중',
  settled: '끝남 (상 보냄)',
};

/** 마을 축제: 열기(이름·주제·기간)·지금 끝내기, 지금 축제와 순위 */
function festivalCard(reason) {
  const card = el('div', { class: 'card' });
  const name = el('input', {
    type: 'text',
    maxlength: '20',
    placeholder: '예: 봄 수확 축제',
    size: '20',
  });
  const theme = select(
    [
      ['작물', 'crop'],
      ['물고기', 'fish'],
      ['무엇이든 (작물·물고기·채집물·요리)', 'any'],
    ],
    {},
  );
  const now = Date.now();
  const start = el('input', { type: 'datetime-local', value: localInput(now) });
  const end = el('input', { type: 'datetime-local', value: localInput(now + 86_400_000) });
  const openBtn = el('button', { type: 'button' }, '축제 열기');
  const info = el('div', {});

  const load = async () => {
    try {
      const { festival: f, top, count } = await api('/api/admin/festival');
      clear(info);
      if (!f) {
        info.append(el('p', { class: 'muted' }, '아직 연 축제가 없어요.'));
        return;
      }
      const endBtn = el('button', { type: 'button', class: 'danger' }, '지금 끝내고 상 보내기');
      endBtn.addEventListener('click', async () => {
        if (
          await sendAction(
            endBtn,
            { action: 'festivalEnd', id: f.id },
            reason.value,
            `축제 "${f.name}"을(를) 지금 끝내고 순위대로 상을 보낼까요?`,
          )
        )
          load();
      });
      info.append(
        el(
          'p',
          {},
          el('strong', {}, f.name),
          ` · ${{ crop: '작물', fish: '물고기', any: '무엇이든' }[f.theme]} · ${new Date(f.startsAt).toLocaleString('ko-KR')} ~ ${new Date(f.endedAt ?? f.endsAt).toLocaleString('ko-KR')} · `,
          el(
            'span',
            {
              class: `ev-status ev-${f.status === 'active' ? 'active' : f.status === 'scheduled' ? 'scheduled' : 'done'}`,
            },
            FESTIVAL_STATUS[f.status],
          ),
          ` · 참가 ${count}명 `,
          f.status === 'active' || f.status === 'scheduled' ? endBtn : '',
        ),
      );
      if (top.length)
        info.append(
          el(
            'ol',
            {},
            top.map((e) => el('li', {}, `${e.name} — ${itemName(e.itemId)} ${e.score}점`)),
          ),
        );
    } catch (err) {
      loadError(info, err);
    }
  };

  openBtn.addEventListener('click', async () => {
    const request = {
      action: 'festivalStart',
      name: name.value.trim(),
      theme: theme.value,
      startsAt: new Date(start.value).getTime(),
      endsAt: new Date(end.value).getTime(),
    };
    if (
      await sendAction(
        openBtn,
        request,
        reason.value,
        `마을 축제 "${request.name}" (${theme.options[theme.selectedIndex].textContent})
${new Date(request.startsAt).toLocaleString('ko-KR')} ~ ${new Date(request.endsAt).toLocaleString('ko-KR')}
열까요? 끝나면 1~3등 상금 3,000·1,500·800G와 참가상 200G를 편지로 보내요.`,
      )
    )
      load();
  });

  card.append(
    el('h2', {}, '마을 축제'),
    el(
      'p',
      { class: 'muted' },
      '기간 동안 광장이 꾸며지고, 플레이어가 마을 게시판에서 주제에 맞는 물건 하나를 출품해요 (점수 = 판매가). 끝나면 순위대로 편지로 상을 보내요. 한 번에 하나만 열 수 있어요. 위의 "이유"를 같이 써요.',
    ),
    el('div', { class: 'row' }, el('span', { class: 'label' }, '이름'), name, theme),
    el('div', { class: 'row' }, el('span', { class: 'label' }, '기간'), start, '~', end, openBtn),
    info,
  );
  load();
  return card;
}

function renderItems(view) {
  const box = el('div', {}, '불러오는 중…');
  view.append(
    el(
      'p',
      { class: 'muted' },
      '모든 아이템의 등급·가격·얻는 곳·확률이에요 (읽기 전용). 값은 게임 데이터에서 바로 계산해요. 지급은 캐릭터 화면에서 해요.',
    ),
    box,
  );
  api('/api/admin/items/catalog')
    .then(({ sheet, grades, items: list }) => {
      clear(box);
      const q = el('input', { type: 'search', placeholder: '이름이나 id로 찾기', class: 'grow' });
      const kind = select(
        [['종류 전체', ''], ...Object.entries(KIND_LABEL).map(([k, v]) => [v, k])],
        {},
      );
      const grade = select([['등급 전체', ''], ...grades.map((g) => [g.label, g.id])], {});
      const sort = select(
        [
          ['등급 높은 순', 'grade'],
          ['이름 순', 'name'],
          ['판매가 높은 순', 'price'],
        ],
        {},
      );
      const counts = el('p', { class: 'muted' });
      const body = el('tbody');
      const draw = () => {
        const text = q.value.trim().toLowerCase();
        let rows = list.filter(
          (i) =>
            (!text || i.name.toLowerCase().includes(text) || i.id.includes(text)) &&
            (!kind.value || i.kind === kind.value) &&
            (!grade.value || i.grade === grade.value),
        );
        rows = rows.sort((a, b) =>
          sort.value === 'name'
            ? a.name.localeCompare(b.name, 'ko')
            : sort.value === 'price'
              ? (b.sellPrice ?? 0) - (a.sellPrice ?? 0)
              : GRADE_ORDER.indexOf(a.grade) - GRADE_ORDER.indexOf(b.grade) ||
                (b.sellPrice ?? 0) - (a.sellPrice ?? 0),
        );
        const byGrade = GRADE_ORDER.map(
          (g) => `${GRADE_NAME[g]} ${list.filter((i) => i.grade === g).length}`,
        ).join(' · ');
        counts.textContent = `${rows.length}개 보임 / 전체 ${list.length}개 (${byGrade})`;
        clear(body);
        for (const i of rows) {
          const name = el('strong', {}, i.name);
          // 밝은 바탕용 등급 색 (admin.css의 .grade-*)
          if (i.grade !== 'common') name.className = `grade-${i.grade}`;
          body.append(
            el(
              'tr',
              { 'data-grade': i.grade },
              el('td', {}, itemIconEl(sheet, i.icon)),
              el('td', {}, name, el('div', { class: 'muted' }, el('code', {}, i.id))),
              el('td', {}, KIND_LABEL[i.kind] ?? i.kind),
              el('td', {}, el('span', { class: `grade grade-${i.grade}` }, GRADE_NAME[i.grade])),
              el('td', { class: 'num' }, i.sellPrice === null ? '–' : gold(i.sellPrice)),
              el('td', { class: 'num' }, i.buyPrice === null ? '–' : gold(i.buyPrice)),
              el(
                'td',
                {},
                i.sources.length
                  ? el(
                      'ul',
                      { class: 'sources' },
                      i.sources.map((s) => el('li', {}, s)),
                    )
                  : el('span', { class: 'muted' }, '–'),
              ),
            ),
          );
        }
      };
      for (const c of [q, kind, grade, sort]) c.addEventListener('input', draw);
      box.append(
        el('div', { class: 'card row' }, q, kind, grade, sort),
        counts,
        el(
          'div',
          { class: 'card table-wrap' },
          el(
            'table',
            { class: 'catalog' },
            el(
              'thead',
              {},
              el(
                'tr',
                {},
                ['', '이름', '종류', '등급', '판매가', '사는 값', '얻는 곳 · 확률'].map((h) =>
                  el('th', {}, h),
                ),
              ),
            ),
            body,
          ),
        ),
      );
      draw();
    })
    .catch((err) => loadError(box, err));
}

function renderCommands(view) {
  const box = el('div', {}, '불러오는 중…');
  view.append(
    el(
      'p',
      { class: 'muted' },
      '게임 채팅창에 / 로 입력하는 운영자 명령이에요. "게임 안" 표시가 있는 것은 운영 모드를 켠 동안 쓸 수 있고, 나머지는 이 페이지의 버튼으로만 해요 (개발 서버에서는 모두 채팅으로도 돼요).',
    ),
    box,
  );
  api('/api/admin/commands')
    .then(({ groups, commands, field }) => {
      clear(box);
      for (const g of groups) {
        const cmds = commands.filter((c) => c.group === g);
        if (!cmds.length) continue;
        box.append(
          el(
            'div',
            { class: 'card' },
            el('h2', {}, g),
            el(
              'ul',
              { class: 'list' },
              cmds.map((c) =>
                el(
                  'li',
                  {},
                  el(
                    'div',
                    {},
                    el('code', {}, c.usage),
                    el(
                      'span',
                      { class: 'muted' },
                      `  (영어: ${c.aliases.map((a) => `/${a}`).join(', ')})`,
                    ),
                    field.includes(c.name) ? el('span', { class: 'tag on' }, '게임 안') : '',
                  ),
                  el('div', {}, c.summary),
                  el('div', { class: 'muted' }, '예: ', el('code', {}, c.example)),
                ),
              ),
            ),
          ),
        );
      }
    })
    .catch((err) => loadError(box, err));
}

// ── 시작 ────────────────────────────────────────────

if (memToken) enter();
else showLogin('');
