/* ============================================================
   Career Tree — приложение (auth + admin + employee)
   ============================================================ */
const DB_KEY = 'career_tree_db_v4';
const BACKUP_KEY = 'career_tree_db_backup_v4';
const PREVIOUS_DB_KEYS = ['career_tree_db_v3','career_tree_db_v2'];
const SESSION_KEY = 'career_tree_session_v2';

let db = null;
let session = null;
let activeTab = 'profile';
let adminTab = 'users';
let wizard = null;
let criteriaRoleId = null;
let qualificationGradeId = null;
let storageWarning = '';
let storageBlocked = false;
let qualificationTrackId = 'lead';
let weightRoleId = null;

/* ---------- DB ---------- */
function createDefaultDb() {
 const config={schemaVersion:4,roles:DEFAULT_ROLES.map(r=>({...r})),grades:DEFAULT_GRADES.map(g=>({...g})),criteria:{},recommendations:{},categoryWeights:JSON.parse(JSON.stringify(DEFAULT_CATEGORY_WEIGHTS))};
 config.roles.forEach(role=>{config.criteria[role.id]={};config.grades.forEach(grade=>config.criteria[role.id][grade.id]=buildDefaultRequirements(role.id,grade.level));});
 Object.keys(SKILL_CATALOG).forEach(id=>{const d=DEFAULT_RECOMMENDATIONS[id]||FALLBACK_RECOMMENDATION;config.recommendations[id]={low:[...d.low],mid:[...d.mid],high:[...d.high]};});
 return {schemaVersion:4,users:{},config,reviewTests:[],reviewAssignments:[]};
}
function loadDb(){const storage={getItem(key){const current=localStorage.getItem(key);if(current!=null||key!==DB_KEY)return current;for(const oldKey of PREVIOUS_DB_KEYS){const legacy=localStorage.getItem(oldKey);if(legacy!=null)return legacy;}return null;},setItem(key,value){localStorage.setItem(key,value);},removeItem(key){localStorage.removeItem(key);}};const r=loadCareerTreeDb(storage,{dbKey:DB_KEY,backupKey:BACKUP_KEY,createDefault:createDefaultDb,buildRequirements:buildDefaultRequirements});storageWarning=r.warning;storageBlocked=r.blocked;return r.db;}
function saveDb(){if(storageBlocked){toast(storageWarning||'Сохранение заблокировано: проверьте резервную копию.');return false;}try{db.schemaVersion=4;db.config.schemaVersion=4;localStorage.setItem(DB_KEY,JSON.stringify(db));return true;}catch(error){storageWarning='Не удалось сохранить данные в браузере. Освободите место или экспортируйте резервную копию; изменения могут быть потеряны.';storageBlocked=true;toast(storageWarning);renderStorageWarning();return false;}}
function renderStorageWarning(){const el=document.getElementById('storage-warning');if(el){el.hidden=!storageWarning;el.textContent=storageWarning;}}
/* ---------- Session ---------- */
function loadSession() { try { const raw=localStorage.getItem(SESSION_KEY); return raw?JSON.parse(raw):null; } catch(error) { storageWarning=storageWarning||'Не удалось прочитать состояние входа в локальном хранилище.'; return null; } }
function saveSession() { try { if(session)localStorage.setItem(SESSION_KEY,JSON.stringify(session));else localStorage.removeItem(SESSION_KEY); } catch(error) { storageWarning='Не удалось сохранить состояние входа в локальное хранилище.'; renderStorageWarning(); } }
function getMode() {
  if (!session) return 'auth';
  if (session.role === 'admin') return session.viewAs ? 'viewAs' : 'admin';
  if (session.role === 'reviewer') return 'reviewer';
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
function getCategoryWeights(roleId, gradeId) {
  return db.config.categoryWeights?.[roleId]?.[gradeId]
    || DEFAULT_CATEGORY_WEIGHTS[roleId]?.[gradeId]
    || { Hard:50, Soft:25, Project:25 };
}
function positionReadiness(roleId, gradeId, skills) {
  return calculateWeightedReadiness(getRequirements(roleId, gradeId), skills, getCategoryWeights(roleId, gradeId), SKILL_CATALOG);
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
   LOCAL DEMO ENTRY
   ============================================================ */
function showAuth(){
 document.getElementById('app-header').style.display='none';document.querySelectorAll('.tab-panel').forEach(p=>p.classList.remove('active'));document.getElementById('auth').classList.add('active');
 document.getElementById('auth').innerHTML=`<div class="auth-wrap"><div class="auth-card"><img class="auth-logo" src="https://bivgroup.ru/local/templates/biv/static/images/shared/logo.webp" alt="BIV Group"><h1 class="auth-title">Career Tree</h1><p class="auth-sub">Локальная демонстрационная версия</p><div class="note-error">Данные хранятся только в этом браузере. Вход не защищает данные: не вводите реальные пароли, персональные или корпоративные сведения.</div>${storageWarning?'<div class="note-error" role="alert">'+escapeHtml(storageWarning)+'</div>':''}<button class="btn auth-submit" data-demo-reviewer>Открыть демо‑панель ревьюера</button><button class="btn btn-primary auth-submit" data-demo-create>Создать демонстрационный профиль</button><button class="btn auth-submit" data-demo-admin>Открыть настройки демо</button><div class="auth-hint">Профили этого браузера</div>${Object.values(db.users).map(u=>'<button class="btn btn-ghost auth-submit" data-demo-user="'+escapeHtml(u.id)+'">'+escapeHtml(u.name||'Без имени')+' · открыть профиль</button>').join('')||'<p class="muted small">Профилей пока нет.</p>'}</div></div>`;
}
function createDemoUser(){const id='u'+Date.now()+Math.random().toString(36).slice(2,6);db.users[id]={id,email:'demo-'+id+'@local.invalid',name:'Демо сотрудник',department:'',roleId:null,gradeId:null,avatar:'🧑‍💻',xp:100,skills:{},goals:[],activity:[{icon:'🏁',text:'Создан демонстрационный профиль',time:Date.now()}],createdAt:Date.now(),updatedAt:Date.now()};if(!saveDb()){delete db.users[id];return;}session={role:'user',userId:id};saveSession();route();}
function logout(){session=null;saveSession();wizard=null;route();}

/* ============================================================
   ADMIN PANEL
   ============================================================ */
function showAdmin() {
  document.getElementById('app-header').style.display = 'flex';
  document.getElementById('tabs').style.display = 'none';
  document.getElementById('header-actions').style.display = 'flex';
  document.getElementById('edit-profile-btn').style.display = 'none';
  document.getElementById('logout-btn').style.display = '';
  document.getElementById('header-subtitle').textContent = 'Настройки локального демо';
  const banner = document.getElementById('view-as-banner');
  if (banner) banner.style.display = 'none';
  renderStorageWarning();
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
        <p class="muted">Канонический набор фиксирован: J1–J3, M1–M3, S1–S3. Алиасы импортируются при миграции и не создаются повторно.</p>
        ${getSortedGrades().map(g => `
          <div class="list-item">
            <div class="list-item-info">
              <div class="list-item-name">${escapeHtml(g.name)}</div>
              <div class="list-item-sub">Уровень ${g.level} · ID: ${g.id}</div>
            </div>
            <div class="list-item-actions">
              
            </div>
          </div>`).join('')}
      </div>`;
  } else if (adminTab === 'criteria') {
    content = renderCriteriaEditor();
  } else if (adminTab === 'weights') {
    content = renderCategoryWeightsEditor();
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
      <button class="admin-nav-btn ${adminTab === 'weights' ? 'active' : ''}" data-admin-tab="weights">⚖️ Веса навыков</button>
      <button class="admin-nav-btn ${adminTab === 'recommendations' ? 'active' : ''}" data-admin-tab="recommendations">💡 Рекомендации</button>
      <button class="admin-nav-btn ${adminTab === 'import-export' ? 'active' : ''}" data-admin-tab="import-export">📥 Импорт / Экспорт</button>
    </div>
    ${content}`;
}

/* ---------- Grade category weights ---------- */
function renderCategoryWeightsEditor() {
  const roles=db.config.roles, grades=getSortedGrades();
  if(!roles.length||!grades.length)return '<div class="card"><p class="muted">Сначала настройте роли и канонические грейды.</p></div>';
  if(!weightRoleId||!getRoleById(weightRoleId))weightRoleId=roles[0].id;
  const role=getRoleById(weightRoleId);
  const rows=grades.map(grade=>{
    const values=getCategoryWeights(role.id,grade.id);
    return '<tr data-weight-row="'+grade.id+'"><th scope="row">'+escapeHtml(grade.name)+'</th>'+['Hard','Soft','Project'].map(category=>'<td class="num"><label class="sr-only" for="weight-'+grade.id+'-'+category+'">'+escapeHtml(role.name)+' '+escapeHtml(grade.name)+' '+category+'</label><input id="weight-'+grade.id+'-'+category+'" type="number" min="0" max="100" step="1" value="'+Number(values[category])+'" data-weight-grade="'+grade.id+'" data-category-weight="'+category+'"><span>%</span></td>').join('')+'</tr>';
  }).join('');
  return `<div class="card">
    <h2>Веса категорий по роли и грейду</h2>
    <p class="muted">Базовые доли Hard, Soft и Project Skills для числовой самооценки. В каждой строке сумма должна быть 100%. Матрица квалификации оценивается отдельно.</p>
    <div class="admin-selector"><label>Роль<select id="weights-role-select">${roles.map(r=>'<option value="'+escapeHtml(r.id)+'"'+(r.id===role.id?' selected':'')+'>'+escapeHtml(r.name)+'</option>').join('')}</select></label></div>
    <div class="weight-table-wrap"><table class="weights-table"><thead><tr><th>Грейд</th><th>Hard</th><th>Soft</th><th>Project</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="small muted">Внутри категории вес каждого навыка рассчитывается пропорционально требуемому уровню этого грейда. Навыки с требованием 0 исключаются; если в категории нет требований, её вес перераспределяется между активными категориями.</p>
    <button class="btn btn-primary" data-save-category-weights>Сохранить веса роли</button>
  </div>`;
}
function saveCategoryWeights() {
  const next={};
  for(const grade of getSortedGrades()) {
    next[grade.id]={};
    for(const category of ['Hard','Soft','Project']) {
      const input=document.querySelector('[data-weight-grade="'+grade.id+'"][data-category-weight="'+category+'"]');
      const value=Number(input?.value);
      if(!Number.isFinite(value)||value<0||value>100){toast('Укажите для '+grade.name+' значения от 0 до 100.');return;}
      next[grade.id][category]=value;
    }
    const sum=next[grade.id].Hard+next[grade.id].Soft+next[grade.id].Project;
    if(sum!==100){toast('Сумма весов для '+grade.name+' должна быть ровно 100%.');return;}
  }
  db.config.categoryWeights ||= {};
  const hadPrevious=Object.prototype.hasOwnProperty.call(db.config.categoryWeights,weightRoleId);
  const old=hadPrevious?JSON.parse(JSON.stringify(db.config.categoryWeights[weightRoleId])):null;
  db.config.categoryWeights[weightRoleId]=next;
  if(!saveDb()){if(hadPrevious)db.config.categoryWeights[weightRoleId]=old;else delete db.config.categoryWeights[weightRoleId];return;}
  toast('Веса роли сохранены');renderAdmin();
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
      <p class="muted">Числовая самооценка навыков (0–100) для визуальных рекомендаций. Она не подтверждает соответствие качественным критериям квалификационной матрицы.</p>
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
    categoryWeights: db.config.categoryWeights,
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
  if (data.categoryWeights) { const weightError=validateCategoryWeightSet(data.categoryWeights); if(weightError)return {ok:false,error:weightError}; }
  const canonical = DEFAULT_GRADES.map(g => g.id);
  if (data.grades.length !== 9 || canonical.some(id => !data.grades.some(g => g.id === id)) || new Set(data.grades.map(g => g.id)).size !== 9) return { ok:false, error:'Импорт должен содержать ровно девять канонических грейдов J1–J3, M1–M3, S1–S3.' };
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
    db.config.grades = DEFAULT_GRADES.map(g => ({ ...g }));
    db.config.criteria = data.criteria;
    if (data.recommendations) db.config.recommendations = data.recommendations;
    if (data.categoryWeights) db.config.categoryWeights = data.categoryWeights;
    else db.config.categoryWeights = JSON.parse(JSON.stringify(DEFAULT_CATEGORY_WEIGHTS));
    Object.values(db.users).forEach(u => {
      if (u.roleId  && !getRoleById(u.roleId))   u.roleId  = null;
      if (u.gradeId && !getGradeById(u.gradeId)) u.gradeId = null;
    });
  } else {
    data.roles.forEach(nr => { if (!getRoleById(nr.id))  db.config.roles.push(nr); });
    // Canonical grades are fixed; imported aliases are handled only by migration.
    Object.entries(data.criteria).forEach(([roleId, gradeMap]) => {
      if (!db.config.criteria[roleId]) db.config.criteria[roleId] = {};
      Object.entries(gradeMap).forEach(([gradeId, skillMap]) => {
        db.config.criteria[roleId][gradeId] = { ...(db.config.criteria[roleId][gradeId] || {}), ...skillMap };
      });
    });
    if (data.categoryWeights) { db.config.categoryWeights ||= {}; Object.entries(data.categoryWeights).forEach(([roleId, byGrade]) => { db.config.categoryWeights[roleId] ||= {}; Object.entries(byGrade).forEach(([gradeId, values]) => { db.config.categoryWeights[roleId][gradeId] = { ...values }; }); }); }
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

function addGrade(){toast('Набор грейдов фиксирован: J1–J3, M1–M3, S1–S3.');}
function deleteGrade(){toast('Канонический грейд нельзя удалить.');}
function editGrade(){toast('Канонический грейд нельзя переименовать.');}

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

  if (e.target.closest('[data-save-category-weights]')) { saveCategoryWeights(); return; }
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
  if (e.target.id === 'weights-role-select') { weightRoleId=e.target.value; renderAdmin(); return; }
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
      const cur = (wizard.skills[id] !== undefined) ? wizard.skills[id] : Math.max(0, Math.min(100, Math.round(Number(required) || 0)));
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
    : 'Локальное демо · данные в этом браузере';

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
  const tab = ['profile','radar','map','qualification','plan','feed','reviews'].includes(activeTab) ? activeTab : 'profile';
  document.getElementById(tab).classList.add('active');
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab));

  if (tab === 'profile') renderProfile();
  else if (tab === 'radar') renderRadar();
  else if (tab === 'map') renderMap();
  else if (tab === 'qualification') renderQualification();
  else if (tab === 'plan') renderPlan();
  else if (tab === 'feed') renderFeed();
  else if (tab === 'reviews') renderMyReviews();
}

function renderRadar() {
  const u = getCurrentUser();
  if (!u) return;
  const panel = document.getElementById('radar');
  const role = getRoleById(u.roleId);
  const grades = getSortedGrades();
  const currentIndex = grades.findIndex(g => g.id === u.gradeId);
  const currentGrade = currentIndex >= 0 ? grades[currentIndex] : null;
  if (!role || !currentGrade) {
    panel.innerHTML = '<div class="card"><h2>Роза навыков</h2><p class="muted">Выберите роль и грейд в профиле, чтобы построить график.</p></div>';
    return;
  }

  const gradeSeries = [
    { grade: grades[currentIndex - 1], kind: 'prev', label: 'Грейд −1' },
    { grade: currentGrade, kind: 'current', label: 'Текущий грейд' },
    { grade: grades[currentIndex + 1], kind: 'next', label: 'Грейд +1' }
  ].filter(item => item.grade);
  const requirements = Object.fromEntries(gradeSeries.map(item => [
    item.grade.id, getRequirements(role.id, item.grade.id)
  ]));
  const skillIds = [...new Set(gradeSeries.flatMap(item =>
    Object.entries(requirements[item.grade.id])
      .filter(([, value]) => Number(value) > 0)
      .map(([id]) => id)
  ))];
  if (!skillIds.length) {
    panel.innerHTML = '<div class="card"><h2>Роза навыков</h2><p class="muted">Для выбранной роли и грейда пока нет числовых требований для построения графика.</p></div>';
    return;
  }

  const cx = 300, cy = 270, radius = 175, labelRadius = 222;
  const polar = (index, value, outer = radius) => {
    const angle = -Math.PI / 2 + (Math.PI * 2 * index / skillIds.length);
    const r = outer * Math.max(0, Math.min(100, Number(value) || 0)) / 100;
    return [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r];
  };
  const polygonPoints = values => skillIds.map((id, index) =>
    polar(index, values[id] || 0).map(n => n.toFixed(1)).join(',')
  ).join(' ');
  const grid = [20, 40, 60, 80, 100].map(level => {
    const points = skillIds.map((_, index) =>
      polar(index, level).map(n => n.toFixed(1)).join(',')
    ).join(' ');
    const label = polar(0, level, radius + 16);
    return '<polygon class="radar-grid" points="' + points + '"></polygon>' +
      '<text class="radar-grid-label" x="' + label[0].toFixed(1) + '" y="' + label[1].toFixed(1) + '">' + level + '</text>';
  }).join('');
  const axes = skillIds.map((id, index) => {
    const end = polar(index, 100);
    const label = polar(index, 100, labelRadius);
    const anchor = label[0] < cx - 8 ? 'end' : label[0] > cx + 8 ? 'start' : 'middle';
    const name = SKILL_SHORT_NAMES[id] || SKILL_CATALOG[id]?.name || id;
    return '<line class="radar-axis" x1="' + cx + '" y1="' + cy + '" x2="' + end[0].toFixed(1) + '" y2="' + end[1].toFixed(1) + '"></line>' +
      '<text class="radar-label" text-anchor="' + anchor + '" x="' + label[0].toFixed(1) + '" y="' + (label[1] + 3).toFixed(1) + '">' + escapeHtml(name) + '</text>';
  }).join('');
  const selfValues = Object.fromEntries(skillIds.map(id => [id, Number(u.skills?.[id]) || 0]));
  const selfShape = '<polygon class="radar-series radar-self" data-radar-series="self" aria-label="Самооценка" points="' + polygonPoints(selfValues) + '"></polygon>';
  const colors = { prev: '#7D838A', current: '#17A5E4', next: '#45B7E9' };
  const gradeShapes = gradeSeries.map(item => {
    const vals = requirements[item.grade.id];
    return '<polygon class="radar-series radar-' + item.kind + '" data-radar-series="' + item.kind + '" data-radar-grade="' + item.grade.id + '" style="--series-color:' + colors[item.kind] + '" points="' + polygonPoints(vals) + '"></polygon>';
  }).join('');
  const legend = gradeSeries.map(item =>
    '<li class="radar-legend-entry"><span class="radar-legend-swatch radar-swatch-' + item.kind + '" aria-hidden="true"></span><span>' +
    item.label + ' · ' + escapeHtml(item.grade.name) + '</span></li>'
  ).join('');
  const tableRows = skillIds.map(id => {
    const name = SKILL_SHORT_NAMES[id] || SKILL_CATALOG[id]?.name || id;
    const values = gradeSeries.map(item =>
      '<td>' + (requirements[item.grade.id][id] == null ? '—' : Number(requirements[item.grade.id][id]) + '%') + '</td>'
    ).join('');
    return '<tr><th scope="row">' + escapeHtml(name) + '</th><td>' + selfValues[id] + '%</td>' + values + '</tr>';
  }).join('');
  const headers = gradeSeries.map(item => '<th>' + item.label + '</th>').join('');

  panel.innerHTML = '<div class="card"><div class="section-head"><div><h2>Роза навыков</h2><p class="muted">Сравнение самооценки с уровнями навыков в матрице грейдов.</p></div></div>' +
    '<div class="radar-layout"><div class="radar-wrap"><svg class="radar-svg" viewBox="0 0 600 540" role="img" aria-label="График самооценки навыков и требований грейдов">' +
    '<g>' + grid + axes + gradeShapes + selfShape + '</g></svg></div>' +
    '<div><ul class="radar-legend">' + legend + '</ul><p class="radar-note">Самооценка — числовая оценка сотрудника. Контур грейда показывает уровни из матрицы; график помогает сравнивать навыки и сам по себе не подтверждает квалификацию.</p>' +
    '<div class="radar-table-wrap"><table class="radar-table"><thead><tr><th>Навык</th><th>Самооценка</th>' + headers + '</tr></thead><tbody>' + tableRows + '</tbody></table></div></div></div></div>';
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
      <h3 style="margin-top:20px">Числовая самооценка для текущего грейда</h3>
      <div class="progress-big"><div style="width:${Math.round(readiness * 100)}%"></div></div>
      <p class="muted small">${Math.round(readiness * 100)}% числовых целей навыков · не оценка квалификации</p>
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
 const next=getNextGrade(u.gradeId),matrix=QUALIFICATION_MATRICES[u.roleId],transition=matrix?.transitions?.[u.gradeId];
 const req=next?getRequirements(u.roleId,next.id):{};
 const transitionSkills=Array.isArray(transition?.skills)?transition.skills:(typeof transition?.skills==='string'?transition.skills.replace(/\\n/g,'\n').split(/\n+/).filter(Boolean):[]);
 const gaps=Object.entries(req).map(([skillId,required])=>({skillId,current:u.skills[skillId]||0,required,gap:required-(u.skills[skillId]||0)})).filter(x=>x.gap>0).sort((a,b)=>b.gap-a.gap).slice(0,5);
 let out=next?'<p class="muted">Цель перехода: <strong>'+escapeHtml(getGradeById(u.gradeId)?.name||'')+' → '+escapeHtml(next.name)+'</strong>.</p>':'<p class="muted">Для S3 следующего канонического грейда нет.</p>';
 out+='<p class="note-info">Числовая самооценка показывает разницу с числовыми целями навыков. Она не подтверждает соответствие качественным критериям матрицы.</p>';
 if(transition)out+='<div class="gap-card"><strong>Фокус перехода из документа</strong>'+(transition.focus?'<p>'+escapeHtml(transition.focus)+'</p>':'')+(transition.nextStep?'<p>'+escapeHtml(transition.nextStep)+'</p>':'')+(transitionSkills.length?'<ul>'+transitionSkills.map(x=>'<li>'+escapeHtml(x)+'</li>').join('')+'</ul>':'')+'</div>';
 else if(next)out+='<p class="muted">Отдельная рекомендация перехода для этой роли в источнике не приведена.</p>';
 if(!next)return out;
 if(!gaps.length)return out+'<p class="muted">Числовые цели следующего грейда достигнуты; качественную матрицу нужно оценить отдельно.</p>';
 return out+gaps.map(g=>{const recs=getRecommendationsForSkill(g.skillId,g.current,g.required,db.config.recommendations);return '<div class="gap-card"><div class="gap-card-title">'+escapeHtml(SKILL_CATALOG[g.skillId]?.name||g.skillId)+'</div><div class="gap-card-group">'+escapeHtml(SKILL_CATALOG[g.skillId]?.group||'')+' · '+g.current+'% / числовая цель '+g.required+'% · разница '+Math.round(g.gap)+'%</div><ul>'+recs.map(x=>'<li>'+escapeHtml(x.text)+'</li>').join('')+'</ul></div>';}).join('');
}

function renderQualification(){
 const u=getCurrentUser();if(!u)return;const panel=document.getElementById('qualification'),matrix=QUALIFICATION_MATRICES[u.roleId],role=getRoleById(u.roleId);
 if(!matrix){panel.innerHTML='<div class="card"><h2>Квалификационные требования</h2><p class="muted">Для роли «'+escapeHtml(role?.name||'не выбрана')+'» матрица ещё не добавлена.</p></div>';return;}
 const grades=getSortedGrades().filter(g=>matrix.grades.includes(g.id));
 const selected=grades.find(g=>g.id===qualificationGradeId)||grades.find(g=>g.id===u.gradeId)||grades[0];if(!selected){panel.innerHTML='<div class="card"><p>Грейды не настроены.</p></div>';return;}qualificationGradeId=selected.id;
 const track=matrix.tracks?.find(t=>t.id===qualificationTrackId)||matrix.tracks?.[0];if(track)qualificationTrackId=track.id;
 let items=matrix.items;
 if(u.roleId==='qa'&&track&&selected.level>4&&track.id!=='lead')items=items.filter(item=>item.specializations?.[track.id]);
 const sections=[];for(const item of items){let section=sections.find(x=>x.name===item.section);if(!section){section={name:item.section,items:[]};sections.push(section);}section.items.push(item);}
 const trackSelect=u.roleId==='qa'?'<label class="qualification-picker">Траектория<select id="qualification-track">'+matrix.tracks.map(t=>'<option value="'+t.id+'"'+(t.id===track.id?' selected':'')+'>'+escapeHtml(t.name)+'</option>').join('')+'</select></label>':'';
 let note='Матрица содержит описательные критерии из исходного документа. Числовая самооценка навыков не является подтверждением квалификации.';
 if(track)note+=' '+track.description;
 panel.innerHTML='<div class="card qualification-card"><div class="panel-head qualification-head"><div><h2>Квалификационные требования</h2><p class="muted">'+escapeHtml(role?.name||'')+'</p></div><div class="qualification-picker">'+trackSelect+'<label class="qualification-picker">Грейд<select id="qualification-grade">'+grades.map(g=>'<option value="'+g.id+'"'+(g.id===selected.id?' selected':'')+'>'+escapeHtml(g.name)+'</option>').join('')+'</select></label></div></div><p class="qualification-note">'+escapeHtml(note)+'</p>'
 +sections.map(section=>'<section class="qualification-section"><h3>'+escapeHtml(section.name)+'</h3><div class="qualification-list">'+section.items.map(item=>{
   let text=item.levels?.[selected.id]||'В источнике нет описания для этого грейда.';
   const specialization=item.specializations?.[track?.id]?.[selected.id];
   if(u.roleId==='qa'&&track?.id==='lead'&&specialization!==undefined)text='В документе эта позиция отмечена как относящаяся к траектории '+track.name+'; отдельное требование для лидерской траектории не приведено.';
   if(u.roleId==='qa'&&track?.id!=='lead'&&selected.level>4&&!specialization)return '';
   if(specialization!==undefined&&!text)text='В документе траектория отмечена, но отдельное описание требования для этого грейда отсутствует.';
   return '<article class="qualification-item"><h4>'+escapeHtml(item.name)+'</h4><p>'+escapeHtml(text)+'</p></article>';
 }).join('')+'</div></section>').join('')+'</div>';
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
      <p class="muted">Текущий грейд и следующий показаны отдельно. Проценты отражают числовую самооценку навыков относительно настроенных значений, не решение о квалификации. Клик по ячейке — детали.</p>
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
      <div><h3>${escapeHtml(grade.name)} ${escapeHtml(role.name)}</h3><p class="muted small" style="margin:0">Числовая самооценка ${Math.round(rdy * 100)}%</p></div>
    </div>
    <div class="progress-big"><div style="width:${Math.round(rdy * 100)}%"></div></div>
    <p class="note-info">Процент — только числовая самооценка навыков, а не подтверждение квалификации.</p><h3 style="margin-top:20px">Числовые навыки для развития</h3>
    ${gaps.length === 0 ? '<p class="muted">Числовые цели навыков выполнены; качественные критерии оцените отдельно.</p>' : `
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
  renderStorageWarning();
  const mode = getMode();
  if (mode === 'auth')   { showAuth(); return; }
  if (mode === 'admin')  { showAdmin(); return; }
  if (mode === 'reviewer') { showReviewerApp(); return; }
  const u = getCurrentUser();
  if (!u) { logout(); return; }
  if (!u.roleId || !u.gradeId) { startWizard(u.id); return; }
  showUserApp();
}

function init() {
  db = loadDb();
  session = loadSession();

  // Local demo entry actions
  document.body.addEventListener('click', e => {
    const demoUser=e.target.closest('[data-demo-user]'); if(demoUser){session={role:'user',userId:demoUser.dataset.demoUser};saveSession();route();return;}
    if(e.target.closest('[data-demo-create]')){createDemoUser();return;}
    if(e.target.closest('[data-demo-admin]')){session={role:'admin'};saveSession();route();return;}
    if(e.target.closest('[data-demo-reviewer]')){session={role:'reviewer'};saveSession();route();return;}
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
    if (e.target.id === 'qualification-track') { qualificationTrackId = e.target.value; renderQualification(); }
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
