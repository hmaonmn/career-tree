/* ============================================================
   Career Tree — приложение (auth + admin + employee)
   ============================================================ */
const DB_KEY = 'career_tree_db_v2';
const SESSION_KEY = 'career_tree_session_v2';

let db = null;
let session = null;
let activeTab = 'profile';
let adminTab = 'users';
let wizard = null;
let criteriaRoleId = null;
let qualificationGradeId = null;

/* ---------- Хеш пароля (простой, только для демо) ---------- */
function hashPassword(pwd) {
  let h = 0;
  for (let i = 0; i < pwd.length; i++) { h = ((h << 5) - h) + pwd.charCodeAt(i); h |= 0; }
  return 'h' + Math.abs(h).toString(36) + pwd.length.toString(36);
}

/* ---------- DB ---------- */
function createDefaultDb() {
  const config = {
    roles: DEFAULT_ROLES.map(r => ({ ...r })),
    grades: DEFAULT_GRADES.map(g => ({ ...g })),
    criteria: {},
    recommendations: {},
  };
  config.roles.forEach(role => {
    config.criteria[role.id] = {};
    config.grades.forEach(grade => {
      config.criteria[role.id][grade.id] = buildDefaultRequirements(role.id, grade.level);
    });
  });
  Object.keys(SKILL_CATALOG).forEach(skillId => {
    const def = DEFAULT_RECOMMENDATIONS[skillId] || FALLBACK_RECOMMENDATION;
    config.recommendations[skillId] = { low: [...def.low], mid: [...def.mid], high: [...def.high] };
  });
  return { users: {}, config };
}
function normalizeGradeId(id, name = '') {
  const clean = value => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const tokens = [clean(id), clean(name)];
  for (const token of tokens) {
    if (token === 'intern' || token === 'internship') return 'j1';
    if (token === 'junior') return 'j1';
    if (token === 'middle') return 'm1';
    if (token === 'senior') return 's1';
    const match = token.match(/(?:junior|middle|senior|j|m|s)([123])$/);
    if (match) {
      const n = match[1];
      if (token.endsWith('j' + n) || token.endsWith('junior' + n)) return 'j' + n;
      if (token.endsWith('m' + n) || token.endsWith('middle' + n)) return 'm' + n;
      if (token.endsWith('s' + n) || token.endsWith('senior' + n)) return 's' + n;
    }
  }
  return null;
}
function loadDb() {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (!raw) return createDefaultDb();
    const parsed = JSON.parse(raw);
    if (!parsed.users || !parsed.config) return createDefaultDb();

    const defaults = createDefaultDb();
    const roles = Array.isArray(parsed.config.roles) && parsed.config.roles.length
      ? parsed.config.roles
      : defaults.config.roles;
    const savedGrades = Array.isArray(parsed.config.grades) ? parsed.config.grades : [];
    const customGrades = savedGrades.filter(g => g && !normalizeGradeId(g.id, g.name));
    const grades = [...DEFAULT_GRADES, ...customGrades];
    const criteria = {};

    for (const role of roles) {
      criteria[role.id] = {};
      const savedByRole = parsed.config.criteria?.[role.id] || {};
      for (const grade of grades) {
        const migrated = {};
        for (const savedGrade of savedGrades) {
          if (normalizeGradeId(savedGrade?.id, savedGrade?.name) === grade.id) {
            Object.assign(migrated, savedByRole[savedGrade.id] || {});
          }
        }
        Object.assign(migrated, savedByRole[grade.id] || {});
        criteria[role.id][grade.id] = {
          ...buildDefaultRequirements(role.id, grade.level),
          ...migrated,
        };
      }
    }

    const users = Object.fromEntries(Object.entries(parsed.users).map(([id, user]) => {
      const gradeId = normalizeGradeId(user.gradeId, user.gradeName) || user.gradeId || null;
      return [id, {
        ...user,
        gradeId: grades.some(g => g.id === gradeId) ? gradeId : null,
        skills: user.skills || {},
        goals: user.goals || [],
        activity: user.activity || [],
      }];
    }));

    const recommendations = { ...defaults.config.recommendations };
    for (const [skillId, levels] of Object.entries(parsed.config.recommendations || {})) {
      recommendations[skillId] = { ...(recommendations[skillId] || {}), ...levels };
    }

    return {
      users,
      config: { ...defaults.config, ...parsed.config, roles, grades, criteria, recommendations },
    };
  } catch {
    return createDefaultDb();
  }
}
function saveDb() { localStorage.setItem(DB_KEY, JSON.stringify(db)); }

/* ---------- Session ---------- */
function loadSession() {
  try { const raw = localStorage.getItem(SESSION_KEY); return raw ? JSON.parse(raw) : null; }
  catch { return null; }
}
function saveSession() {
  if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  else localStorage.removeItem(SESSION_KEY);
}
function getMode() {
  if (!session) return 'auth';
  if (session.role === 'admin') return session.viewAs ? 'viewAs' : 'admin';
  return 'user';
}
function getCurrentUserId() {
  if (!session) return null;
  if (session.role === 'admin' && session.viewAs) return session.viewAs;
  if (session.role === 'user') return session.userId;
  return null;
}
function getCurrentUser() {
  const id = getCurrentUserId();
  return id ? db.users[id] : null;
}

/* ---------- Config helpers ---------- */
const getRoles = () => db.config.roles;
const getGrades = () => db.config.grades;
const getRoleById = (id) => db.config.roles.find(r => r.id === id);
const getGradeById = (id) => db.config.grades.find(g => g.id === id);
const getRequirements = (roleId, gradeId) => db.config.criteria[roleId]?.[gradeId] || {};
function getSortedGrades() { return [...db.config.grades].sort((a, b) => a.level - b.level); }
function getNextGrade(gradeId) {
  const sorted = getSortedGrades();
  const index = sorted.findIndex(g => g.id === gradeId);
  return index >= 0 ? sorted[index + 1] || null : null;
}
function positionReadiness(roleId, gradeId, skills) {
  const req = getRequirements(roleId, gradeId);
  const entries = Object.entries(req).filter(([, v]) => v > 0);
  if (!entries.length) return 1;
  let sum = 0;
  for (const [s, r] of entries) sum += Math.min(1, (skills[s] || 0) / r);
  return sum / entries.length;
}

/* ---------- UI ---------- */
function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
const avatarLevel = xp => Math.floor(Math.sqrt(xp / 100)) + 1;
let toastTimer;
function toast(msg) {
  let el = document.getElementById('toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; document.body.appendChild(el); }
  el.textContent = msg; el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
}
function timeAgo(ts) {
  const m = Math.floor((Date.now() - ts) / 60000);
  if (m < 1) return 'только что';
  if (m < 60) return `${m} мин назад`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} ч назад`;
  return `${Math.floor(h / 24)} дн назад`;
}
function openModal(html) {
  const m = document.getElementById('modal');
  m.querySelector('.modal-content').innerHTML = `<button class="modal-close" data-close-modal>×</button>${html}`;
  m.classList.remove('hidden');
}
function closeModal() { document.getElementById('modal').classList.add('hidden'); }

/* ============================================================
   AUTH
   ============================================================ */
function showAuth(mode = 'login', error = null) {
  document.getElementById('app-header').style.display = 'none';
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
  document.getElementById('auth').classList.add('active');

  document.getElementById('auth').innerHTML = `
    <div class="auth-wrap">
      <div class="auth-card">
        <div class="auth-logo">◈</div>
        <h1 class="auth-title">Career Tree</h1>
        <p class="auth-sub">Система карьерного развития</p>
        ${error ? `<div class="note-error">${escapeHtml(error)}</div>` : ''}
        ${mode === 'login' ? renderLoginForm() : renderRegisterForm()}
        <div class="auth-hint">Вход для администратора: <strong>admin / admin</strong></div>
      </div>
    </div>`;
}

function renderLoginForm() {
  return `
    <form id="login-form" autocomplete="on">
      <div class="auth-field">
        <label>Корпоративная почта</label>
        <input type="text" name="email" placeholder="ivan.petrov@biv.ru" required autocomplete="username">
      </div>
      <div class="auth-field">
        <label>Пароль</label>
        <input type="password" name="password" placeholder="••••••••" required autocomplete="current-password">
      </div>
      <button type="submit" class="btn btn-primary auth-submit">Войти</button>
    </form>
    <div class="auth-switch">Нет аккаунта? <a data-auth-mode="register">Зарегистрироваться</a></div>`;
}
function renderRegisterForm() {
  return `
    <form id="register-form" autocomplete="on">
      <div class="auth-field">
        <label>Имя и фамилия</label>
        <input type="text" name="name" placeholder="Иван Петров" required autocomplete="name">
      </div>
      <div class="auth-field">
        <label>Корпоративная почта</label>
        <input type="email" name="email" placeholder="ivan.petrov@biv.ru" required autocomplete="email">
      </div>
      <div class="auth-field">
        <label>Пароль (мин. 6 символов)</label>
        <input type="password" name="password" placeholder="••••••••" required minlength="6" autocomplete="new-password">
      </div>
      <div class="auth-field">
        <label>Повторите пароль</label>
        <input type="password" name="password2" placeholder="••••••••" required minlength="6">
      </div>
      <button type="submit" class="btn btn-primary auth-submit">Создать аккаунт</button>
    </form>
    <div class="auth-switch">Уже есть аккаунт? <a data-auth-mode="login">Войти</a></div>`;
}

function onAuthSubmit(e) {
  e.preventDefault();
  const isLogin = e.target.id === 'login-form';
  const fd = new FormData(e.target);

  if (isLogin) {
    const login = String(fd.get('email') || '').trim().toLowerCase();
    const password = String(fd.get('password') || '');
    if (login === ADMIN_CREDENTIALS.login && password === ADMIN_CREDENTIALS.password) {
      session = { role: 'admin' }; saveSession(); route(); return;
    }
    const found = Object.values(db.users).find(u => u.email === login);
    if (!found) return showAuth('login', 'Пользователь с такой почтой не найден');
    if (found.password !== hashPassword(password)) return showAuth('login', 'Неверный пароль');
    session = { role: 'user', userId: found.id };
    saveSession(); route();
  } else {
    const name = String(fd.get('name') || '').trim();
    const email = String(fd.get('email') || '').trim().toLowerCase();
    const password = String(fd.get('password') || '');
    const password2 = String(fd.get('password2') || '');
    if (!name) return showAuth('register', 'Укажите имя');
    if (!email.includes('@')) return showAuth('register', 'Укажите корректный email');
    if (password.length < 6) return showAuth('register', 'Пароль должен содержать минимум 6 символов');
    if (password !== password2) return showAuth('register', 'Пароли не совпадают');
    if (Object.values(db.users).some(u => u.email === email)) return showAuth('register', 'Пользователь с такой почтой уже существует');

    const id = 'u' + Date.now() + Math.random().toString(36).slice(2, 6);
    db.users[id] = {
      id, email, password: hashPassword(password), name,
      department: '', roleId: null, gradeId: null,
      avatar: '🧑‍💻', xp: 100, skills: {}, goals: [],
      activity: [{ icon: '🏁', text: 'Регистрация в Career Tree', time: Date.now() }],
      createdAt: Date.now(), updatedAt: Date.now(),
    };
    saveDb();
    session = { role: 'user', userId: id };
    saveSession(); route();
  }
}

function logout() {
  session = null; saveSession(); wizard = null; route();
}

/* ============================================================
   ADMIN PANEL
   ============================================================ */
function showAdmin() {
  document.getElementById('app-header').style.display = 'flex';
  document.getElementById('tabs').style.display = 'none';
  document.getElementById('header-actions').style.display = 'flex';
  document.getElementById('edit-profile-btn').style.display = 'none';
  document.getElementById('logout-btn').style.display = '';
  document.getElementById('header-subtitle').textContent = 'Админ-панель · BIV';
  const banner = document.getElementById('view-as-banner');
  if (banner) banner.style.display = 'none';
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
  document.getElementById('admin').classList.add('active');
  renderAdmin();
}

function renderAdmin() {
  const users = Object.values(db.users);
  let content = '';

  if (adminTab === 'users') {
    content = `
      <div class="card">
        <div class="panel-head"><h2 style="margin:0">Сотрудники (${users.length})</h2></div>
        ${users.length === 0
          ? `<div class="empty-list"><div class="empty-list-icon">👥</div><p>Пока нет зарегистрированных сотрудников.<br>Предложите сотрудникам зарегистрироваться по корпоративной почте.</p></div>`
          : users.map(u => {
              const role = u.roleId ? getRoleById(u.roleId) : null;
              const grade = u.gradeId ? getGradeById(u.gradeId) : null;
              const sub = !role
                ? 'Профиль не заполнен (ожидает онбординга)'
                : `${role.icon} ${role.name} · ${grade?.name || '—'} · ${u.department || '—'}`;
              return `
                <div class="list-item">
                  <div class="list-item-info">
                    <div class="list-item-name">${escapeHtml(u.name)} · <span class="muted small">${escapeHtml(u.email)}</span></div>
                    <div class="list-item-sub">${sub}</div>
                  </div>
                  <div class="list-item-actions">
                    <button class="btn btn-sm" data-view-user="${u.id}">Открыть профиль →</button>
                    <button class="btn btn-ghost btn-sm" data-delete-user="${u.id}">Удалить</button>
                  </div>
                </div>`;
            }).join('')}
      </div>`;
  } else if (adminTab === 'roles') {
    content = `
      <div class="card">
        <h2>Роли</h2>
        <p class="muted">Список должностей в системе.</p>
        <div class="inline-form">
          <input id="new-role-name" placeholder="Название, например: Designer">
          <input id="new-role-icon" placeholder="Иконка" value="🆕" style="max-width:100px;flex:0 0 auto">
          <button class="btn btn-primary" data-add-role>+ Добавить</button>
        </div>
        ${db.config.roles.map(r => `
          <div class="list-item">
            <div class="list-item-info">
              <div class="list-item-name">${r.icon} ${escapeHtml(r.name)}</div>
              <div class="list-item-sub">ID: ${r.id}</div>
            </div>
            <div class="list-item-actions">
              <button class="btn btn-sm" data-edit-role="${r.id}">Переименовать</button>
              <button class="btn btn-ghost btn-sm" data-delete-role="${r.id}">Удалить</button>
            </div>
          </div>`).join('')}
      </div>`;
  } else if (adminTab === 'grades') {
    content = `
      <div class="card">
        <h2>Грейды</h2>
        <p class="muted">Уровни развития.</p>
        <div class="inline-form">
          <input id="new-grade-name" placeholder="Название, например: Junior+">
          <button class="btn btn-primary" data-add-grade>+ Добавить</button>
        </div>
        ${getSortedGrades().map(g => `
          <div class="list-item">
            <div class="list-item-info">
              <div class="list-item-name">${escapeHtml(g.name)}</div>
              <div class="list-item-sub">Уровень ${g.level} · ID: ${g.id}</div>
            </div>
            <div class="list-item-actions">
              <button class="btn btn-sm" data-edit-grade="${g.id}">Переименовать</button>
              <button class="btn btn-ghost btn-sm" data-delete-grade="${g.id}">Удалить</button>
            </div>
          </div>`).join('')}
      </div>`;
  } else if (adminTab === 'criteria') {
    content = renderCriteriaEditor();
  } else if (adminTab === 'recommendations') {
    content = renderRecommendationsTab();
  } else if (adminTab === 'import-export') {
    content = renderImportExportTab();
  }

  document.getElementById('admin').innerHTML = `
    <div class="admin-nav">
      <button class="admin-nav-btn ${adminTab === 'users' ? 'active' : ''}" data-admin-tab="users">👥 Сотрудники</button>
      <button class="admin-nav-btn ${adminTab === 'roles' ? 'active' : ''}" data-admin-tab="roles">🎭 Роли</button>
      <button class="admin-nav-btn ${adminTab === 'grades' ? 'active' : ''}" data-admin-tab="grades">📊 Грейды</button>
      <button class="admin-nav-btn ${adminTab === 'criteria' ? 'active' : ''}" data-admin-tab="criteria">🎯 Критерии</button>
      <button class="admin-nav-btn ${adminTab === 'recommendations' ? 'active' : ''}" data-admin-tab="recommendations">💡 Рекомендации</button>
      <button class="admin-nav-btn ${adminTab === 'import-export' ? 'active' : ''}" data-admin-tab="import-export">📥 Импорт / Экспорт</button>
    </div>
    ${content}`;
}

/* ---------- Criteria editor ---------- */
function renderCriteriaEditor() {
  const roles = db.config.roles;
  if (!roles.length) return `<div class="card"><p class="muted">Сначала добавьте хотя бы одну роль.</p></div>`;
  if (!criteriaRoleId || !getRoleById(criteriaRoleId)) criteriaRoleId = roles[0].id;

  const role = getRoleById(criteriaRoleId);
  const grades = getSortedGrades();
  const req = db.config.criteria[role.id] || {};

  const hardSkills = Object.keys(SKILL_CATALOG).filter(id => SKILL_CATALOG[id].group === 'Hard');
  const softSkills = Object.keys(SKILL_CATALOG).filter(id => SKILL_CATALOG[id].group === 'Soft');
  const projSkills = Object.keys(SKILL_CATALOG).filter(id => SKILL_CATALOG[id].group === 'Project');

  const rowFor = (skillId) => {
    const cells = grades.map(g => {
      const val = req[g.id]?.[skillId] ?? 0;
      return `<td class="num"><input type="number" min="0" max="100" value="${val}" data-criteria="${g.id}" data-skill="${skillId}"></td>`;
    }).join('');
    return `<tr><td>${SKILL_CATALOG[skillId].name}</td>${cells}</tr>`;
  };

  return `
    <div class="card">
      <h2>Критерии по ролям и грейдам</h2>
      <p class="muted">Укажите требуемый уровень каждого навыка (0–100) для каждой роли и грейда. 0 = навык не требуется.</p>
      <div class="admin-selector">
        <label>Роль:</label>
        <select id="criteria-role-select">
          ${roles.map(r => `<option value="${r.id}" ${r.id === role.id ? 'selected' : ''}>${r.icon} ${r.name}</option>`).join('')}
        </select>
      </div>
      <div style="overflow-x:auto">
        <table class="criteria-table">
          <thead>
            <tr>
              <th>Навык</th>
              ${grades.map(g => `<th class="num">${escapeHtml(g.name)}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            <tr class="group-row"><td colspan="${grades.length + 1}">Hard skills</td></tr>
            ${hardSkills.map(rowFor).join('')}
            <tr class="group-row"><td colspan="${grades.length + 1}">Soft skills</td></tr>
            ${softSkills.map(rowFor).join('')}
            <tr class="group-row"><td colspan="${grades.length + 1}">Проектные навыки</td></tr>
            ${projSkills.map(rowFor).join('')}
          </tbody>
        </table>
      </div>
      <div class="save-bar">
        <button class="btn btn-ghost" data-reset-criteria>Сбросить к дефолту</button>
        <button class="btn btn-primary" data-save-criteria>💾 Сохранить критерии</button>
      </div>
    </div>`;
}

function saveCriteria() {
  const roleId = criteriaRoleId;
  const role = getRoleById(roleId);
  if (!role) return;
  const inputs = document.querySelectorAll('[data-criteria]');
  const newReq = {};
  inputs.forEach(input => {
    const gradeId = input.dataset.criteria;
    const skillId = input.dataset.skill;
    const val = Math.max(0, Math.min(100, parseInt(input.value) || 0));
    if (!newReq[gradeId]) newReq[gradeId] = {};
    if (val > 0) newReq[gradeId][skillId] = val;
  });
  db.config.criteria[roleId] = newReq;
  saveDb();
  toast(`Критерии для роли «${role.name}» сохранены`);
  renderAdmin();
}

function resetCriteriaForRole() {
  const roleId = criteriaRoleId;
  const role = getRoleById(roleId);
  if (!role) return;
  if (!confirm(`Сбросить критерии для роли «${role.name}» к дефолтным?`)) return;
  db.config.criteria[roleId] = {};
  db.config.grades.forEach(g => {
    db.config.criteria[roleId][g.id] = buildDefaultRequirements(roleId, g.level);
  });
  saveDb();
  toast('Критерии сброшены к дефолту');
  renderAdmin();
}

/* ---------- Recommendations tab ---------- */
function renderRecommendationsTab() {
  const recs = db.config.recommendations || {};
  const groups = { Hard: [], Soft: [], Project: [] };
  Object.entries(SKILL_CATALOG).forEach(([id, s]) => groups[s.group].push(id));

  const rowFor = (skillId) => {
    const r = recs[skillId] || {};
    const counts = RECOMMENDATION_LEVELS.map(lvl => (r[lvl] || []).length).join(' / ');
    return `
      <div class="list-item">
        <div class="list-item-info">
          <div class="list-item-name">${SKILL_CATALOG[skillId].name}</div>
          <div class="list-item-sub">${SKILL_CATALOG[skillId].group} · low/mid/high: ${counts}</div>
        </div>
        <div class="list-item-actions">
          <button class="btn btn-sm" data-edit-recommendation="${skillId}">✎ Редактировать</button>
        </div>
      </div>`;
  };

  return `
    <div class="card">
      <h2>💡 Рекомендации по развитию</h2>
      <p class="muted">Для каждого навыка задаются рекомендации на трёх уровнях освоения. Уровень определяется автоматически относительно требуемого: <strong>low</strong> &lt; 50%, <strong>mid</strong> 50–79%, <strong>high</strong> ≥ 80%.</p>
      <div class="note">Эти рекомендации видят сотрудники в профиле и в карточке позиции при наличии гэпа по навыку.</div>
    </div>
    <div class="card"><h3>Hard skills</h3>${groups.Hard.map(rowFor).join('')}</div>
    <div class="card"><h3>Soft skills</h3>${groups.Soft.map(rowFor).join('')}</div>
    <div class="card"><h3>Проектные навыки</h3>${groups.Project.map(rowFor).join('')}</div>`;
}

function openRecommendationModal(skillId) {
  const skill = SKILL_CATALOG[skillId];
  if (!skill) return;
  const recs = db.config.recommendations?.[skillId] || { low: [], mid: [], high: [] };
  const content = `
    <div class="modal-head">
      <div class="modal-icon" style="background:var(--biv-blue-soft)">💡</div>
      <div>
        <h3>${escapeHtml(skill.name)}</h3>
        <p class="muted small" style="margin:0">${skill.group} · рекомендации по уровням освоения</p>
      </div>
    </div>
    <div id="rec-editor">
      ${RECOMMENDATION_LEVELS.map(level => `
        <div class="rec-section">
          <div class="rec-head"><strong>${RECOMMENDATION_LEVEL_LABELS[level]}</strong></div>
          <div class="rec-list" data-rec-list="${level}">
            ${(recs[level] || []).map(text => `
              <div class="rec-item">
                <input type="text" value="${escapeHtml(text)}" data-rec-input="${level}">
                <button class="icon-btn" data-remove-rec title="Удалить">×</button>
              </div>`).join('')}
          </div>
          <button class="btn btn-sm" data-add-rec="${level}">+ Добавить рекомендацию</button>
        </div>`).join('')}
    </div>
    <div class="modal-actions">
      <button class="btn btn-ghost" data-rec-reset>Сбросить к дефолту</button>
      <button class="btn btn-primary" data-save-rec>💾 Сохранить</button>
    </div>`;
  openModal(content);
  document.querySelector('.modal-content')._skillId = skillId;
}

function saveRecommendationModal() {
  const content = document.querySelector('.modal-content');
  const skillId = content?._skillId;
  if (!skillId) return;
  const result = {};
  RECOMMENDATION_LEVELS.forEach(level => {
    const inputs = content.querySelectorAll(`[data-rec-input="${level}"]`);
    result[level] = Array.from(inputs).map(i => i.value.trim()).filter(Boolean);
  });
  if (!db.config.recommendations) db.config.recommendations = {};
  db.config.recommendations[skillId] = result;
  saveDb();
  closeModal();
  toast('Рекомендации сохранены');
  if (adminTab === 'recommendations') renderAdmin();
}

function resetRecommendationModal() {
  const content = document.querySelector('.modal-content');
  const skillId = content?._skillId;
  if (!skillId) return;
  if (!confirm('Сбросить рекомендации по этому навыку к дефолтным?')) return;
  const def = DEFAULT_RECOMMENDATIONS[skillId] || FALLBACK_RECOMMENDATION;
  if (!db.config.recommendations) db.config.recommendations = {};
  db.config.recommendations[skillId] = { low: [...def.low], mid: [...def.mid], high: [...def.high] };
  saveDb();
  closeModal();
  toast('Рекомендации сброшены');
  renderAdmin();
}

/* ---------- Import / Export ---------- */
function renderImportExportTab() {
  return `
    <div class="card">
      <h2>📥 Импорт конфигурации</h2>
      <p class="muted">Загрузите JSON с грейдами, ролями, критериями и рекомендациями. После импорта всё можно отредактировать вручную.</p>
      <div class="import-zone" id="import-zone">
        <input type="file" id="import-file" accept=".json,application/json" hidden>
        <div class="import-zone-inner">
          <div class="import-icon">📁</div>
          <p><strong>Выберите файл</strong> или перетащите сюда</p>
          <p class="small muted">Только JSON, до 5 МБ</p>
          <button class="btn btn-primary" data-pick-file>Выбрать файл</button>
        </div>
      </div>
      <div id="import-preview"></div>
    </div>

    <div class="card">
      <h2>📤 Экспорт и шаблоны</h2>
      <p class="muted">Скачайте текущую конфигурацию или шаблон для заполнения.</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px">
        <button class="btn" data-download-template>📄 Скачать шаблон JSON</button>
        <button class="btn btn-primary" data-export-config>📤 Экспорт текущей конфигурации</button>
      </div>
      <div class="note">
        <strong>Структура JSON:</strong> <code>version</code>, <code>grades</code>, <code>roles</code>,
        <code>criteria</code> (роль → грейд → навык → 0–100),
        <code>recommendations</code> (навык → low/mid/high → массив строк).
        Пороги уровня: <code>current / required</code> &lt; 0.5 → low, 0.5–0.79 → mid, ≥ 0.8 → high.
      </div>
    </div>`;
}

function exportConfig() {
  downloadJson({
    version: 1,
    exportedAt: new Date().toISOString(),
    grades: db.config.grades,
    roles: db.config.roles,
    criteria: db.config.criteria,
    recommendations: db.config.recommendations,
  }, `career-tree-config-${Date.now()}.json`);
  toast('Конфигурация экспортирована');
}

function downloadTemplate() {
  downloadJson({
    version: 1,
    grades: [
      { id: 'junior', name: 'Junior', level: 1 },
      { id: 'middle', name: 'Middle', level: 2 },
      { id: 'senior', name: 'Senior', level: 3 },
    ],
    roles: [
      { id: 'backend',  name: 'Backend',  icon: '⚙️' },
      { id: 'frontend', name: 'Frontend', icon: '🎨' },
    ],
    criteria: {
      backend: {
        junior: { algorithms: 30, api_design: 30, databases: 30, architecture: 20 },
        middle: { algorithms: 55, api_design: 55, databases: 55, architecture: 45 },
        senior: { algorithms: 75, api_design: 75, databases: 75, architecture: 70 },
      },
      frontend: {
        junior: { html_css: 40, js_ts: 35, ui_ux: 30 },
        middle: { html_css: 65, js_ts: 60, ui_ux: 55 },
        senior: { html_css: 85, js_ts: 80, ui_ux: 75 },
      },
    },
    recommendations: {
      algorithms: {
        low:  ['Базовый курс по алгоритмам', 'LeetCode: 2–3 задачи в неделю'],
        mid:  ['Разбор сложных задач в code review', 'Продвинутые структуры данных'],
        high: ['Внутренние воркшопы по алгоритмам', 'Оптимизация критичных участков'],
      },
      api_design: {
        low:  ['Изучить REST и OpenAPI', 'Разобрать примеры Swagger'],
        mid:  ['Проектировать API для новых фич', 'Изучить версионирование'],
        high: ['Задать стандарт API в команде', 'Наставничество по дизайну'],
      },
    },
  }, 'career-tree-template.json');
  toast('Шаблон скачан');
}

function downloadJson(data, filename) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function handleImportFile(file) {
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) { toast('Файл больше 5 МБ'); return; }
  const reader = new FileReader();
  reader.onload = ev => {
    try {
      const parsed = JSON.parse(ev.target.result);
      const v = validateImportedConfig(parsed);
      if (!v.ok) { showImportPreview(null, v.error); return; }
      showImportPreview(parsed, null);
    } catch (err) {
      showImportPreview(null, 'Ошибка парсинга JSON: ' + err.message);
    }
  };
  reader.readAsText(file);
}

function validateImportedConfig(data) {
  if (typeof data !== 'object' || data === null) return { ok: false, error: 'Файл не является JSON-объектом' };
  if (!Array.isArray(data.grades) || !data.grades.length) return { ok: false, error: 'Поле "grades" должно быть непустым массивом' };
  if (!Array.isArray(data.roles)  || !data.roles.length)  return { ok: false, error: 'Поле "roles" должно быть непустым массивом' };
  if (typeof data.criteria !== 'object' || data.criteria === null) return { ok: false, error: 'Поле "criteria" обязательно (объект)' };
  if (data.recommendations && typeof data.recommendations !== 'object') return { ok: false, error: 'Поле "recommendations" должно быть объектом' };
  for (const g of data.grades) {
    if (!g.id || !g.name || typeof g.level !== 'number') return { ok: false, error: `Грейд должен содержать id, name, level: ${JSON.stringify(g)}` };
  }
  for (const r of data.roles) {
    if (!r.id || !r.name) return { ok: false, error: `Роль должна содержать id, name: ${JSON.stringify(r)}` };
  }
  return { ok: true };
}

function showImportPreview(data, error) {
  const el = document.getElementById('import-preview');
  if (!el) return;
  if (error) { el.innerHTML = `<div class="note-error">⚠ ${escapeHtml(error)}</div>`; return; }
  const stats = {
    grades: data.grades.length,
    roles: data.roles.length,
    recommendations: data.recommendations ? Object.keys(data.recommendations).length : 0,
  };
  el.innerHTML = `
    <div class="card-inner">
      <h3 style="margin-top:0">Проверьте данные перед импортом</h3>
      <div class="summary-grid">
        <div class="summary-item"><span>Грейдов</span><strong>${stats.grades}</strong></div>
        <div class="summary-item"><span>Ролей</span><strong>${stats.roles}</strong></div>
        <div class="summary-item"><span>Навыков с рекомендациями</span><strong>${stats.recommendations}</strong></div>
      </div>
      <p class="small muted">При «Заменить» — все роли/грейды/критерии/рекомендации будут перезаписаны. Сотрудники сохранятся, но привязки к удалённым ролям/грейдам сбросятся. При «Объединить» — новые элементы добавятся, существующие обновятся поверх.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:16px">
        <button class="btn btn-primary" data-apply-import="replace">🔄 Заменить конфигурацию</button>
        <button class="btn" data-apply-import="merge">➕ Объединить с текущей</button>
        <button class="btn btn-ghost" data-cancel-import>Отмена</button>
      </div>
    </div>`;
  el._pendingImport = data;
}

function applyImport(mode) {
  const el = document.getElementById('import-preview');
  const data = el?._pendingImport;
  if (!data) return;

  if (mode === 'replace') {
    db.config.roles  = data.roles;
    db.config.grades = data.grades.map((g, i) => ({ ...g, level: typeof g.level === 'number' ? g.level : i + 1 }));
    db.config.criteria = data.criteria;
    if (data.recommendations) db.config.recommendations = data.recommendations;
    Object.values(db.users).forEach(u => {
      if (u.roleId  && !getRoleById(u.roleId))   u.roleId  = null;
      if (u.gradeId && !getGradeById(u.gradeId)) u.gradeId = null;
    });
  } else {
    data.roles.forEach(nr => { if (!getRoleById(nr.id))  db.config.roles.push(nr); });
    data.grades.forEach(ng => { if (!getGradeById(ng.id)) db.config.grades.push(ng); });
    Object.entries(data.criteria).forEach(([roleId, gradeMap]) => {
      if (!db.config.criteria[roleId]) db.config.criteria[roleId] = {};
      Object.entries(gradeMap).forEach(([gradeId, skillMap]) => {
        db.config.criteria[roleId][gradeId] = { ...(db.config.criteria[roleId][gradeId] || {}), ...skillMap };
      });
    });
    if (data.recommendations) {
      if (!db.config.recommendations) db.config.recommendations = {};
      Object.entries(data.recommendations).forEach(([skillId, levels]) => {
        db.config.recommendations[skillId] = { ...(db.config.recommendations[skillId] || {}), ...levels };
      });
    }
  }
  saveDb();
  toast(`Конфигурация ${mode === 'replace' ? 'заменена' : 'объединена'}: ${data.roles.length} ролей, ${data.grades.length} грейдов`);
  adminTab = 'roles';
  renderAdmin();
}

/* ---------- Admin actions ---------- */
function addRole() {
  const nameInput = document.getElementById('new-role-name');
  const iconInput = document.getElementById('new-role-icon');
  const name = (nameInput?.value || '').trim();
  const icon = (iconInput?.value || '🆕').trim() || '🆕';
  if (!name) { toast('Введите название'); return; }
  const id = 'role_' + name.toLowerCase().replace(/[^a-z0-9]/g, '_') + '_' + Date.now().toString(36);
  db.config.roles.push({ id, name, icon, color: '#0057FF' });
  db.config.criteria[id] = {};
  db.config.grades.forEach(g => {
    db.config.criteria[id][g.id] = buildDefaultRequirements(id, g.level);
  });
  saveDb();
  toast(`Роль «${name}» добавлена`);
  renderAdmin();
}

function deleteRole(roleId) {
  const role = getRoleById(roleId);
  if (!role) return;
  if (!confirm(`Удалить роль «${role.name}»? Критерии и привязки сотрудников будут сброшены.`)) return;
  db.config.roles = db.config.roles.filter(r => r.id !== roleId);
  delete db.config.criteria[roleId];
  Object.values(db.users).forEach(u => { if (u.roleId === roleId) u.roleId = null; });
  if (criteriaRoleId === roleId) criteriaRoleId = null;
  saveDb();
  toast(`Роль «${role.name}» удалена`);
  renderAdmin();
}

function editRole(roleId) {
  const role = getRoleById(roleId);
  if (!role) return;
  const newName = prompt('Новое название роли:', role.name);
  if (!newName || !newName.trim()) return;
  role.name = newName.trim();
  saveDb(); renderAdmin();
}

function addGrade() {
  const input = document.getElementById('new-grade-name');
  const name = (input?.value || '').trim();
  if (!name) { toast('Введите название грейда'); return; }
  const sorted = getSortedGrades();
  const maxLevel = sorted.length ? sorted[sorted.length - 1].level : 0;
  const id = 'grade_' + name.toLowerCase().replace(/[^a-z0-9]/g, '_') + '_' + Date.now().toString(36);
  db.config.grades.push({ id, name, level: maxLevel + 1 });
  db.config.roles.forEach(r => {
    if (!db.config.criteria[r.id]) db.config.criteria[r.id] = {};
    db.config.criteria[r.id][id] = buildDefaultRequirements(r.id, maxLevel + 1);
  });
  saveDb();
  toast(`Грейд «${name}» добавлен`);
  renderAdmin();
}

function deleteGrade(gradeId) {
  const grade = getGradeById(gradeId);
  if (!grade) return;
  if (!confirm(`Удалить грейд «${grade.name}»?`)) return;
  db.config.grades = db.config.grades.filter(g => g.id !== gradeId);
  db.config.roles.forEach(r => {
    if (db.config.criteria[r.id]) delete db.config.criteria[r.id][gradeId];
  });
  Object.values(db.users).forEach(u => { if (u.gradeId === gradeId) u.gradeId = null; });
  saveDb();
  toast(`Грейд «${grade.name}» удалён`);
  renderAdmin();
}

function editGrade(gradeId) {
  const grade = getGradeById(gradeId);
  if (!grade) return;
  const newName = prompt('Новое название грейда:', grade.name);
  if (!newName || !newName.trim()) return;
  grade.name = newName.trim();
  saveDb(); renderAdmin();
}

function deleteUser(userId) {
  const u = db.users[userId];
  if (!u) return;
  if (!confirm(`Удалить сотрудника «${u.name}»?`)) return;
  delete db.users[userId];
  saveDb();
  toast('Сотрудник удалён');
  renderAdmin();
}

function viewAsUser(userId) {
  if (!db.users[userId]) return;
  session.viewAs = userId;
  saveSession(); route();
}

function exitViewAs() {
  if (session) { delete session.viewAs; saveSession(); }
  route();
}

/* ---------- Admin click handler ---------- */
function onAdminClick(e) {
  const navBtn = e.target.closest('[data-admin-tab]');
  if (navBtn) { adminTab = navBtn.dataset.adminTab; renderAdmin(); return; }

  const viewUser = e.target.closest('[data-view-user]');
  if (viewUser) { viewAsUser(viewUser.dataset.viewUser); return; }

  const delUser = e.target.closest('[data-delete-user]');
  if (delUser) { deleteUser(delUser.dataset.deleteUser); return; }

  if (e.target.closest('[data-add-role]')) { addRole(); return; }
  const delRole = e.target.closest('[data-delete-role]');
  if (delRole) { deleteRole(delRole.dataset.deleteRole); return; }
  const editRoleBtn = e.target.closest('[data-edit-role]');
  if (editRoleBtn) { editRole(editRoleBtn.dataset.editRole); return; }

  if (e.target.closest('[data-add-grade]')) { addGrade(); return; }
  const delGrade = e.target.closest('[data-delete-grade]');
  if (delGrade) { deleteGrade(delGrade.dataset.deleteGrade); return; }
  const editGradeBtn = e.target.closest('[data-edit-grade]');
  if (editGradeBtn) { editGrade(editGradeBtn.dataset.editGrade); return; }

  if (e.target.closest('[data-save-criteria]')) { saveCriteria(); return; }
  if (e.target.closest('[data-reset-criteria]')) { resetCriteriaForRole(); return; }

  if (e.target.closest('[data-pick-file]')) { document.getElementById('import-file')?.click(); return; }
  if (e.target.closest('[data-export-config]')) { exportConfig(); return; }
  if (e.target.closest('[data-download-template]')) { downloadTemplate(); return; }
  const applyBtn = e.target.closest('[data-apply-import]');
  if (applyBtn) { applyImport(applyBtn.dataset.applyImport); return; }
  if (e.target.closest('[data-cancel-import]')) {
    const el = document.getElementById('import-preview'); if (el) el.innerHTML = ''; return;
  }

  const editRecBtn = e.target.closest('[data-edit-recommendation]');
  if (editRecBtn) { openRecommendationModal(editRecBtn.dataset.editRecommendation); return; }
}

/* ---------- Criteria role switcher ---------- */
function onAdminChange(e) {
  if (e.target.id === 'criteria-role-select') {
    criteriaRoleId = e.target.value;
    renderAdmin();
  }
}

/* ============================================================
   WIZARD
   ============================================================ */
function startWizard(userId) {
  const u = db.users[userId];
  wizard = {
    userId,
    step: 0,
    department: u?.department || '',
    roleId: u?.roleId || null,
    gradeId: u?.gradeId || null,
    skills: u?.skills ? { ...u.skills } : {},
  };
  document.getElementById('app-header').style.display = 'flex';
  document.getElementById('tabs').style.display = 'none';
  document.getElementById('header-actions').style.display = 'none';
  const banner = document.getElementById('view-as-banner');
  if (banner) banner.style.display = 'none';
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
  document.getElementById('onboarding').classList.add('active');
  renderWizard();
}

function renderWizardSteps(active) {
  const labels = ['О тебе', 'Роль и грейд', 'Навыки'];
  return `<div class="wizard-steps">${labels.map((l, i) => `
    <div class="wizard-step ${i === active ? 'active' : i < active ? 'done' : ''}">
      <div class="wizard-step-num">${i < active ? '✓' : i + 1}</div>
      <div class="wizard-step-label">${l}</div>
    </div>`).join('')}</div>`;
}

function renderWizard() {
  const grades = getSortedGrades();
  const roles  = db.config.roles;
  const u = db.users[wizard.userId];
  if (!u) return;

  if (wizard.step === 0) {
    document.getElementById('onboarding').innerHTML = `
      <div class="wizard">
        ${renderWizardSteps(0)}
        <div class="card">
          <h2>Расскажи о себе</h2>
          <p class="muted">Данные видны только тебе и администратору.</p>
          <div class="form-grid">
            <label><span>Отдел (необязательно)</span><input class="input" id="w-dept" value="${escapeHtml(wizard.department)}" placeholder="Например: Платформа"></label>
          </div>
          <div class="wizard-footer">
            <button class="btn btn-primary" data-wizard-next>Далее →</button>
          </div>
        </div>
      </div>`;
  } else if (wizard.step === 1) {
    document.getElementById('onboarding').innerHTML = `
      <div class="wizard">
        ${renderWizardSteps(1)}
        <div class="card">
          <h2>Роль и грейд</h2>
          <p class="muted">Выбери свою текущую позицию.</p>
          <h3>Роль</h3>
          <div class="track-grid">
            ${roles.map(r => `<button class="track-option ${wizard.roleId === r.id ? 'active' : ''}" data-wizard-role="${r.id}"><span class="track-option-icon">${r.icon}</span>${escapeHtml(r.name)}</button>`).join('')}
          </div>
          <h3>Грейд</h3>
          <div class="grade-grid">
            ${grades.map(g => `<button class="grade-option ${wizard.gradeId === g.id ? 'active' : ''}" data-wizard-grade="${g.id}">${escapeHtml(g.name)}</button>`).join('')}
          </div>
          <div class="wizard-footer">
            <button class="btn btn-ghost" data-wizard-prev>← Назад</button>
            <button class="btn btn-primary" data-wizard-next ${(!wizard.roleId || !wizard.gradeId) ? 'disabled' : ''}>Далее →</button>
          </div>
        </div>
      </div>`;
  } else {
    const req = getRequirements(wizard.roleId, wizard.gradeId);
    const entries = Object.entries(req);
    const hard = entries.filter(([id]) => SKILL_CATALOG[id]?.group === 'Hard');
    const soft = entries.filter(([id]) => SKILL_CATALOG[id]?.group === 'Soft');
    const proj = entries.filter(([id]) => SKILL_CATALOG[id]?.group === 'Project');
    const slider = ([id, required]) => {
      const cur = (wizard.skills[id] !== undefined) ? wizard.skills[id] : Math.round(required * 0.6);
      return `<div class="slider-row">
        <label title="${escapeHtml(SKILL_CATALOG[id]?.name || id)}">${SKILL_SHORT_NAMES[id] || id} <span class="muted small">(треб. ${required}%)</span></label>
        <input type="range" min="0" max="100" value="${cur}" data-wizard-skill="${id}">
        <span class="slider-val">${cur}%</span>
      </div>`;
    };
    const section = (title, list) => list.length ? `
      <div class="wizard-section">
        <h3>${title}</h3>
        <div class="slider-list">${list.map(slider).join('')}</div>
      </div>` : '';
    document.getElementById('onboarding').innerHTML = `
      <div class="wizard">
        ${renderWizardSteps(2)}
        <div class="card">
          <h2>Оцени текущий уровень навыков</h2>
          <p class="muted">Это самопроверка. Значения можно менять позже.</p>
          ${section('Hard skills', hard)}
          ${section('Soft skills', soft)}
          ${section('Проектные навыки', proj)}
          <div class="wizard-footer">
            <button class="btn btn-ghost" data-wizard-prev>← Назад</button>
            <button class="btn btn-primary" data-wizard-finish>Завершить →</button>
          </div>
        </div>
      </div>`;
  }
}

function onWizardClick(e) {
  const nextBtn = e.target.closest('[data-wizard-next]');
  if (nextBtn) {
    if (wizard.step === 0) {
      wizard.department = document.getElementById('w-dept')?.value.trim() || '';
    }
    wizard.step++; renderWizard(); return;
  }
  const prevBtn = e.target.closest('[data-wizard-prev]');
  if (prevBtn) { wizard.step--; renderWizard(); return; }
  const roleBtn = e.target.closest('[data-wizard-role]');
  if (roleBtn) { wizard.roleId = roleBtn.dataset.wizardRole; renderWizard(); return; }
  const gradeBtn = e.target.closest('[data-wizard-grade]');
  if (gradeBtn) { wizard.gradeId = gradeBtn.dataset.wizardGrade; renderWizard(); return; }
  if (e.target.closest('[data-wizard-finish]')) { finishWizard(); return; }
}

function onWizardInput(e) {
  const slider = e.target.closest('[data-wizard-skill]');
  if (!slider) return;
  wizard.skills[slider.dataset.wizardSkill] = parseInt(slider.value);
  const valEl = slider.parentElement.querySelector('.slider-val');
  if (valEl) valEl.textContent = slider.value + '%';
}

function finishWizard() {
  const u = db.users[wizard.userId];
  if (!u) return;
  // Считываем текущие значения всех слайдеров (не только изменённых)
  document.querySelectorAll('[data-wizard-skill]').forEach(input => {
    wizard.skills[input.dataset.wizardSkill] = parseInt(input.value);
  });
  u.department = wizard.department;
  u.roleId     = wizard.roleId;
  u.gradeId    = wizard.gradeId;
  u.skills     = { ...wizard.skills };
  u.updatedAt  = Date.now();
  u.activity.unshift({ icon: '🎉', text: 'Профиль обновлён', time: Date.now() });
  saveDb();
  wizard = null;
  toast('Профиль сохранён');
  route();
}

/* ============================================================
   USER APP
   ============================================================ */
function showUserApp() {
  const mode = getMode();
  document.getElementById('app-header').style.display = 'flex';
  document.getElementById('tabs').style.display = mode === 'viewAs' ? 'none' : 'flex';
  document.getElementById('header-actions').style.display = 'flex';
  document.getElementById('edit-profile-btn').style.display = '';
  document.getElementById('logout-btn').style.display = '';

  const u = getCurrentUser();
  if (!u) return;
  document.getElementById('header-subtitle').textContent = mode === 'viewAs'
    ? `Просмотр: ${u.name}`
    : 'Система карьерного развития · BIV';

  let banner = document.getElementById('view-as-banner');
  if (mode === 'viewAs') {
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'view-as-banner';
      banner.className = 'view-as-banner';
      document.querySelector('main').prepend(banner);
    }
    banner.innerHTML = `Режим просмотра от имени <strong>${escapeHtml(u.name)}</strong>
      <button data-exit-view-as>← Вернуться в админку</button>`;
    banner.style.display = 'flex';
  } else if (banner) {
    banner.style.display = 'none';
  }

  document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
  const tab = ['profile','radar','map','qualification','plan','feed'].includes(activeTab) ? activeTab : 'profile';
  document.getElementById(tab).classList.add('active');
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab));

  if (tab === 'profile') renderProfile();
  else if (tab === 'radar') renderRadar();
  else if (tab === 'map') renderMap();
  else if (tab === 'qualification') renderQualification();
  else if (tab === 'plan') renderPlan();
  else if (tab === 'feed') renderFeed();
}

function renderProfile() {
  const u = getCurrentUser();
  if (!u) return;
  const role = getRoleById(u.roleId);
  const grade = getGradeById(u.gradeId);
  const readiness = u.roleId && u.gradeId ? positionReadiness(u.roleId, u.gradeId, u.skills) : 0;
  const lvl = avatarLevel(u.xp || 0);
  const req = getRequirements(u.roleId, u.gradeId);

  document.getElementById('profile').innerHTML = `
    <div class="card">
      <div class="hero">
        <div class="avatar-wrap">
          <div class="avatar">${u.avatar || '🧑‍💻'}</div>
          <span class="level-badge">LVL ${lvl}</span>
        </div>
        <div class="hero-info">
          <h2>${escapeHtml(u.name)}</h2>
          <p class="muted">${escapeHtml(u.email)}${u.department ? ' · ' + escapeHtml(u.department) : ''}</p>
          <div class="chips">
            ${role ? `<span class="chip chip-grade">${role.icon} ${escapeHtml(role.name)}</span>` : ''}
            ${grade ? `<span class="chip">${escapeHtml(grade.name)}</span>` : ''}
          </div>
        </div>
      </div>
      <h3 style="margin-top:20px">Готовность к текущей позиции</h3>
      <div class="progress-big"><div style="width:${Math.round(readiness * 100)}%"></div></div>
      <p class="muted small">${Math.round(readiness * 100)}% требований грейда выполнено</p>
    </div>

    <div class="card">
      <h2>Рекомендации по развитию</h2>
      ${renderProfileRecommendations(u)}
    </div>

    <div class="card">
      <h2>Навыки</h2>
      <div class="skills-cols">
        ${['Hard', 'Soft', 'Project'].map(group => {
          const list = Object.entries(req)
            .filter(([id]) => SKILL_CATALOG[id]?.group === group)
          if (!list.length) return '';
          return `<div><h3>${group}</h3>${list.map(([id, r]) => `
            <div class="skill-row">
              <span>${SKILL_SHORT_NAMES[id] || id}</span>
              <div class="skill-bar"><div class="skill-fill" style="width:${u.skills[id] || 0}%"></div></div>
              <span class="skill-val">${u.skills[id] || 0}%</span>
            </div>`).join('')}</div>`;
        }).join('')}
      </div>
    </div>`;
}

function renderProfileRecommendations(u) {
  const nextGrade = getNextGrade(u.gradeId);
  const targetGrade = nextGrade || getGradeById(u.gradeId);
  const req = targetGrade ? getRequirements(u.roleId, targetGrade.id) : {};
  const gaps = Object.entries(req)
    .map(([skillId, required]) => {
      const current = u.skills[skillId] || 0;
      return { skillId, current, required, gap: required - current, ratio: required ? current / required : 1 };
    })
    .filter(g => g.gap > 0)
    .sort((a, b) => b.gap - a.gap)
    .slice(0, 5);
  if (!gaps.length) return '<p class="muted">' + (nextGrade ? 'Все требования следующего грейда ' + escapeHtml(nextGrade.name) + ' выполнены 🎉' : 'Все требования текущего грейда выполнены 🎉') + '</p>';
  return gaps.map(g => {
    const level = getRecommendationLevel(g.current, g.required);
    const recs = getRecommendationsForSkill(g.skillId, g.current, g.required, db.config.recommendations);
    const badgeClass = level === 'low' ? '' : level === 'mid' ? 'med' : 'low';
    return `
      <div class="gap-card">
        <div class="gap-card-head">
          <div>
            <div class="gap-card-title">${escapeHtml(SKILL_CATALOG[g.skillId].name)}</div>
            <div class="gap-card-group">${SKILL_CATALOG[g.skillId].group} · цель: ${escapeHtml(targetGrade?.name || 'следующий грейд')} · ${g.current}% / требуется ${g.required}%</div>
          </div>
          <span class="gap-badge ${badgeClass}">−${Math.round(g.gap)}%</span>
        </div>
        <ul style="margin:6px 0 0;padding-left:18px;font-size:13px">
          ${recs.map(r => `<li>${escapeHtml(r.text)}</li>`).join('')}
        </ul>
      </div>`;
  }).join('');
}

function renderQualification() {
  const u = getCurrentUser();
  if (!u) return;
  const panel = document.getElementById('qualification');
  const matrix = QUALIFICATION_MATRICES[u.roleId];
  const role = getRoleById(u.roleId);
  if (!matrix) {
    panel.innerHTML = '<div class="card"><h2>Квалификационные требования</h2><p class="muted">Для роли «' + escapeHtml(role?.name || 'не выбрана') + '» матрица ещё не добавлена.</p></div>';
    return;
  }

  const grades = getSortedGrades().filter(g => matrix.grades.includes(g.id));
  const selected = grades.find(g => g.id === qualificationGradeId)
    || grades.find(g => g.id === u.gradeId)
    || grades[0];
  if (!selected) {
    panel.innerHTML = '<div class="card"><p class="muted">Грейды не настроены.</p></div>';
    return;
  }
  qualificationGradeId = selected.id;
  const sections = [];
  for (const item of matrix.items) {
    let section = sections.find(entry => entry.name === item.section);
    if (!section) { section = { name: item.section, items: [] }; sections.push(section); }
    section.items.push(item);
  }

  panel.innerHTML = '<div class="card qualification-card">'
    + '<div class="panel-head qualification-head"><div><h2>Квалификационные требования</h2>'
    + '<p class="muted">' + escapeHtml(role?.name || '') + ' · описательные критерии из матрицы.</p></div>'
    + '<label class="qualification-picker">Грейд<select id="qualification-grade">'
    + grades.map(g => '<option value="' + escapeHtml(g.id) + '"' + (g.id === selected.id ? ' selected' : '') + '>' + escapeHtml(g.name) + '</option>').join('')
    + '</select></label></div>'
    + '<p class="qualification-note">Критерии приведены по грейдам. Процент готовности на карте рассчитывается отдельно по числовой шкале навыков.</p>'
    + sections.map(section => '<section class="qualification-section"><h3>' + escapeHtml(section.name) + '</h3><div class="qualification-list">'
      + section.items.map(item => '<article class="qualification-item"><h4>' + escapeHtml(item.name) + '</h4>'
        + '<p>' + escapeHtml(item.levels[selected.id] || 'Критерий не указан в документе.') + '</p></article>').join('')
      + '</div></section>').join('')
    + (matrix.notes?.length ? '<p class="qualification-note">' + matrix.notes.map(escapeHtml).join(' ') + '</p>' : '')
    + '</div>';
}

function renderRadar() {
  const u = getCurrentUser();
  if (!u) return;
  const req = getRequirements(u.roleId, u.gradeId);
  const grades = getSortedGrades();
  const skills = Object.keys(req).filter(s => (u.skills[s] ?? 0) > 0 || (req[s] ?? 0) > 0).slice(0, 12);
  if (!skills.length) {
    document.getElementById('radar').innerHTML = '<div class="card"><p class="muted">Нет данных для отображения. Заполните профиль.</p></div>';
    return;
  }
  const labels = skills.map(s => SKILL_SHORT_NAMES[s] || s);
  const size = 520, cx = size / 2, cy = size / 2, r = 190;
  const angle = i => (Math.PI * 2 * i) / skills.length - Math.PI / 2;
  const point = (i, v) => {
    const a = angle(i), rr = (v / 100) * r;
    return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)];
  };
  const polyline = pts => pts.map(p => p.join(',')).join(' ');

  const userPts = skills.map((s, i) => point(i, u.skills[s] || 0));
  const gradeLines = grades.map((g, idx) => ({
    name: g.name,
    color: GRADE_COLORS[idx % GRADE_COLORS.length],
    pts: skills.map((s, i) => point(i, db.config.criteria[u.roleId]?.[g.id]?.[s] || 0)),
  }));

  const grid = [25,50,75,100].map(lvl => `<polygon points="${polyline(skills.map((_, i) => point(i, lvl)))}" fill="none" stroke="#DCE5F0" stroke-width="1"/>`).join('');
  const axes = skills.map((_, i) => { const [x, y] = point(i, 100); return `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="#DCE5F0" stroke-width="1"/>`; }).join('');
  const labelsSvg = skills.map((s, i) => {
    const [x, y] = point(i, 115);
    return `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="middle" font-size="11" font-weight="600" fill="#6B7280">${escapeHtml(labels[i])}</text>`;
  }).join('');

  document.getElementById('radar').innerHTML = `
    <div class="card">
      <div class="panel-head">
        <h2 style="margin:0">Роза навыков</h2>
        <div class="legend legend-v">
          <span><span class="dot radar-user"></span> Ты</span>
          ${grades.map((g, i) => `<span><span class="dot" style="background:${GRADE_COLORS[i % GRADE_COLORS.length]}"></span> ${escapeHtml(g.name)}</span>`).join('')}
        </div>
      </div>
      <div class="radar-layout">
        <div class="radar-wrap">
          <svg class="radar-svg" viewBox="0 0 ${size} ${size}">
            ${grid}${axes}
            ${gradeLines.map(gl => `<polygon points="${polyline(gl.pts)}" fill="none" stroke="${gl.color}" stroke-width="1.5" stroke-dasharray="4 3"/>`).join('')}
            <polygon points="${polyline(userPts)}" fill="rgba(0,87,255,.18)" stroke="#0057FF" stroke-width="2"/>
            ${userPts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="#0057FF"/>`).join('')}
            ${labelsSvg}
          </svg>
        </div>
        <div class="radar-table-wrap">
          <table class="radar-table">
            <thead><tr><th>Навык</th><th class="num">Ты</th>${grades.map(g => `<th class="num">${escapeHtml(g.name[0])}</th>`).join('')}</tr></thead>
            <tbody>
              ${skills.map(s => `
                <tr>
                  <td>${escapeHtml(SKILL_SHORT_NAMES[s] || s)}</td>
                  <td class="num you">${u.skills[s] || 0}</td>
                  ${grades.map(g => {
                    const reqVal = db.config.criteria[u.roleId]?.[g.id]?.[s] || 0;
                    const cur = u.skills[s] || 0;
                    const cls = cur >= reqVal ? 'ok' : 'gap';
                    return `<td class="num ${cls}">${reqVal}</td>`;
                  }).join('')}
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>`;
}

function renderMap() {
  const u = getCurrentUser();
  if (!u) return;
  const roles = db.config.roles;
  const grades = getSortedGrades();
  const nextGrade = getNextGrade(u.gradeId);
  const gridStyle = `grid-template-columns:120px repeat(${roles.length},1fr)`;

  document.getElementById('map').innerHTML = `
    <div class="card">
      <h2>Карта роста</h2>
      <p class="muted">Сравни позиции по всем ролям и грейдам. Клик по ячейке — детали и рекомендации.</p>
      <div class="map-scroll">
        <div class="map-grid" style="${gridStyle}">
          <div class="cell cell-head"></div>
          ${roles.map(r => `<div class="cell cell-head">${r.icon} ${escapeHtml(r.name)}</div>`).join('')}
          ${grades.map(g => `
            <div class="cell cell-grade">${escapeHtml(g.name)}</div>
            ${roles.map(r => {
              const rdy = positionReadiness(r.id, g.id, u.skills);
              const isCurrent = u.roleId === r.id && u.gradeId === g.id;
              const isNext = u.roleId === r.id && nextGrade?.id === g.id;
              return `<div class="cell cell-pos ${isCurrent ? 'current' : ''} ${isNext ? 'next' : ''}" data-position="${r.id}|${g.id}">
                <div class="pos-pct">${Math.round(rdy * 100)}%</div>
                <div class="pos-label">${isCurrent ? 'Текущая' : isNext ? 'Следующий грейд' : ''}</div>
              </div>`;
            }).join('')}
          `).join('')}
        </div>
      </div>
    </div>`;
}

function openPositionModal(roleId, gradeId) {
  const u = getCurrentUser();
  if (!u) return;
  const role = getRoleById(roleId), grade = getGradeById(gradeId);
  if (!role || !grade) return;
  const rdy = positionReadiness(roleId, gradeId, u.skills);
  const req = getRequirements(roleId, gradeId);
  const gaps = Object.entries(req)
    .map(([skillId, required]) => {
      const current = u.skills[skillId] || 0;
      return { skillId, current, required, gap: required - current };
    })
    .filter(g => g.gap > 0)
    .sort((a, b) => b.gap - a.gap);
  openModal(`
    <div class="modal-head">
      <div class="modal-icon" style="background:var(--biv-blue-soft)">${role.icon}</div>
      <div><h3>${escapeHtml(grade.name)} ${escapeHtml(role.name)}</h3><p class="muted small" style="margin:0">Готовность ${Math.round(rdy * 100)}%</p></div>
    </div>
    <div class="progress-big"><div style="width:${Math.round(rdy * 100)}%"></div></div>
    <h3 style="margin-top:20px">Что подтянуть</h3>
    ${gaps.length === 0 ? '<p class="muted">Все требования выполнены 🎉</p>' : `
      <div class="gap-list">
        ${gaps.map(g => {
          const recs = getRecommendationsForSkill(g.skillId, g.current, g.required, db.config.recommendations);
          return `<div class="gap-card">
            <div class="gap-card-head">
              <div>
                <div class="gap-card-title">${escapeHtml(SKILL_CATALOG[g.skillId].name)}</div>
                <div class="gap-card-group">${g.current}% / ${g.required}%</div>
              </div>
              <span class="gap-badge">−${Math.round(g.gap)}%</span>
            </div>
            <ul style="margin:6px 0 0;padding-left:18px;font-size:13px">
              ${recs.map(r => `<li>${escapeHtml(r.text)}</li>`).join('')}
            </ul>
          </div>`;
        }).join('')}
      </div>`}
  `);
}

function renderPlan() {
  const u = getCurrentUser();
  if (!u) return;
  const goals = u.goals || [];
  document.getElementById('plan').innerHTML = `
    <div class="card">
      <div class="panel-head"><h2 style="margin:0">План развития</h2></div>
      <p class="muted">Цели на ближайшие месяцы.</p>
      <div class="goals">
        ${goals.length === 0 ? '<p class="muted">Пока нет целей.</p>' : goals.map((g, i) => `
          <div class="goal ${g.done ? 'done' : ''}">
            <div class="goal-head">
              <div>
                <div class="goal-title">${escapeHtml(g.title)}</div>
                <p class="muted small">${escapeHtml(g.desc || '')}</p>
              </div>
              ${g.done ? '<span class="badge-done">✓ Готово</span>' : ''}
            </div>
            ${!g.done ? `<div class="goal-actions"><button class="btn btn-sm" data-complete-goal="${i}">Отметить готово</button></div>` : ''}
          </div>`).join('')}
      </div>
    </div>`;
}

function renderFeed() {
  const u = getCurrentUser();
  if (!u) return;
  const activity = u.activity || [];
  document.getElementById('feed').innerHTML = `
    <div class="card">
      <h2>Активность</h2>
      <ul class="feed">
        ${activity.length === 0 ? '<li>Пока нет событий</li>' : activity.map(a => `
          <li><span class="feed-icon">${a.icon || '•'}</span><div>${escapeHtml(a.text)}<div class="muted small">${timeAgo(a.time)}</div></div></li>`).join('')}
      </ul>
    </div>`;
}

function completeGoal(idx) {
  const u = getCurrentUser();
  if (!u || !u.goals?.[idx]) return;
  u.goals[idx].done = true;
  u.xp = (u.xp || 0) + 50;
  u.activity.unshift({ icon: '✅', text: `Цель достигнута: ${u.goals[idx].title}`, time: Date.now() });
  saveDb();
  toast('Цель выполнена! +50 XP');
  renderPlan();
}

/* ============================================================
   MODAL CLICK HANDLER
   ============================================================ */
function onModalClick(e) {
  if (e.target.closest('[data-save-rec]'))  { saveRecommendationModal(); return; }
  if (e.target.closest('[data-rec-reset]')) { resetRecommendationModal(); return; }

  const addRec = e.target.closest('[data-add-rec]');
  if (addRec) {
    const level = addRec.dataset.addRec;
    const list = document.querySelector(`[data-rec-list="${level}"]`);
    if (!list) return;
    const div = document.createElement('div');
    div.className = 'rec-item';
    div.innerHTML = `<input type="text" value="" placeholder="Текст рекомендации" data-rec-input="${level}"><button class="icon-btn" data-remove-rec title="Удалить">×</button>`;
    list.appendChild(div);
    div.querySelector('input').focus();
    return;
  }
  const removeRec = e.target.closest('[data-remove-rec]');
  if (removeRec) { removeRec.closest('.rec-item')?.remove(); return; }
}

/* ============================================================
   ROUTER & INIT
   ============================================================ */
function route() {
  const mode = getMode();
  if (mode === 'auth')   { showAuth(); return; }
  if (mode === 'admin')  { showAdmin(); return; }
  const u = getCurrentUser();
  if (!u) { logout(); return; }
  if (!u.roleId || !u.gradeId) { startWizard(u.id); return; }
  showUserApp();
}

function init() {
  db = loadDb();
  session = loadSession();

  // Auth forms
  document.addEventListener('submit', e => {
    if (e.target.id === 'login-form' || e.target.id === 'register-form') onAuthSubmit(e);
  });

  // Переключение логин/регистрация
  document.body.addEventListener('click', e => {
    const switchLink = e.target.closest('[data-auth-mode]');
    if (switchLink) { showAuth(switchLink.dataset.authMode); return; }
    if (e.target.closest('[data-close-modal]')) { closeModal(); return; }
    if (e.target.closest('[data-exit-view-as]')) { exitViewAs(); return; }

    const tab = e.target.closest('[data-tab]');
    if (tab) { activeTab = tab.dataset.tab; showUserApp(); return; }

    if (e.target.closest('#logout-btn')) { logout(); return; }
    if (e.target.closest('#edit-profile-btn')) {
      const u = getCurrentUser();
      if (u) startWizard(u.id);
      return;
    }

    const pos = e.target.closest('[data-position]');
    if (pos) {
      const [r, g] = pos.dataset.position.split('|');
      openPositionModal(r, g); return;
    }

    const comp = e.target.closest('[data-complete-goal]');
    if (comp) { completeGoal(parseInt(comp.dataset.completeGoal)); return; }

    if (e.target.closest('#admin'))      onAdminClick(e);
    if (e.target.closest('#onboarding')) onWizardClick(e);
    if (e.target.closest('#modal .modal-content')) onModalClick(e);
  });

  // Смена селектора роли в критериях
  document.body.addEventListener('change', e => {
    if (e.target.closest('#admin')) onAdminChange(e);
    if (e.target.id === 'qualification-grade') { qualificationGradeId = e.target.value; renderQualification(); }
    if (e.target.id === 'import-file') handleImportFile(e.target.files[0]);
  });

  // Слайдеры визарда
  document.body.addEventListener('input', e => {
    if (e.target.closest('#onboarding')) onWizardInput(e);
  });

  // Drag & drop в зоне импорта
  document.body.addEventListener('dragover', e => {
    const z = e.target.closest('#import-zone');
    if (z) { e.preventDefault(); z.classList.add('dragover'); }
  });
  document.body.addEventListener('dragleave', e => {
    const z = e.target.closest('#import-zone');
    if (z) z.classList.remove('dragover');
  });
  document.body.addEventListener('drop', e => {
    const z = e.target.closest('#import-zone');
    if (z) {
      e.preventDefault(); z.classList.remove('dragover');
      const file = e.dataTransfer.files[0];
      if (file) handleImportFile(file);
    }
  });

  route();
}

init();
