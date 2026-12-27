function validateCategoryWeightSet(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return 'Веса категорий должны быть объектом ролей.';
  for (const [roleId, byGrade] of Object.entries(value)) {
    if (!byGrade || typeof byGrade !== 'object' || Array.isArray(byGrade)) return 'Веса роли ' + roleId + ' должны быть объектом грейдов.';
    for (const [gradeId, weights] of Object.entries(byGrade)) {
      if (!weights || typeof weights !== 'object' || Array.isArray(weights)) return 'Веса ' + roleId + '/' + gradeId + ' повреждены.';
      const values = ['Hard','Soft','Project'].map(key => weights[key]);
      if (values.some(v => !Number.isFinite(Number(v)) || Number(v) < 0 || Number(v) > 100)) return 'Веса ' + roleId + '/' + gradeId + ' должны быть числами от 0 до 100.';
      if (values.reduce((sum,v)=>sum+Number(v),0) !== 100) return 'Сумма весов ' + roleId + '/' + gradeId + ' должна быть 100%.';
    }
  }
  return null;
}

function calculateWeightedReadiness(requirements, skills, categoryWeights, skillCatalog) {
  const groups = {};
  for (const [skillId, requiredValue] of Object.entries(requirements || {})) {
    const required = Number(requiredValue) || 0;
    const group = skillCatalog?.[skillId]?.group;
    if (required <= 0 || !['Hard','Soft','Project'].includes(group)) continue;
    (groups[group] ||= []).push({ skillId, required });
  }
  const active = Object.entries(groups);
  if (!active.length) return 1;
  let configuredTotal = active.reduce((sum,[group]) => sum + Math.max(0,Number(categoryWeights?.[group])||0),0);
  const equalFallback = configuredTotal <= 0;
  if (equalFallback) configuredTotal = active.length;
  let readiness = 0;
  for (const [group, items] of active) {
    const categoryWeight = equalFallback ? 1 : Math.max(0,Number(categoryWeights?.[group])||0);
    const requiredTotal = items.reduce((sum,item)=>sum+item.required,0);
    const categoryReadiness = items.reduce((sum,item)=>sum+(item.required/requiredTotal)*Math.min(1,Math.max(0,Number(skills?.[item.skillId])||0)/item.required),0);
    readiness += (categoryWeight/configuredTotal)*categoryReadiness;
  }
  return Math.max(0,Math.min(1,readiness));
}

// Shared, testable migration and storage helpers for the local demo.
function normalizeGradeId(id, name = '') {
  const clean = value => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  for (const token of [clean(id), clean(name)]) {
    if (token === 'intern' || token === 'internship' || token === 'junior') return 'j1';
    if (token === 'middle') return 'm1';
    if (token === 'senior') return 's1';
    const match = token.match(/(?:junior|middle|senior|j|m|s)([123])$/);
    if (!match) continue;
    const n = match[1];
    if (token.endsWith('j' + n) || token.endsWith('junior' + n)) return 'j' + n;
    if (token.endsWith('m' + n) || token.endsWith('middle' + n)) return 'm' + n;
    if (token.endsWith('s' + n) || token.endsWith('senior' + n)) return 's' + n;
  }
  return null;
}

function validateDbEnvelope(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return 'Сохранённые данные должны быть JSON-объектом.';
  if (!value.users || typeof value.users !== 'object' || Array.isArray(value.users)) return 'В сохранённых данных отсутствует объект пользователей.';
  if (!value.config || typeof value.config !== 'object' || Array.isArray(value.config)) return 'В сохранённых данных отсутствует конфигурация.';
  if (!Array.isArray(value.config.roles) || !Array.isArray(value.config.grades)) return 'Конфигурация должна содержать массивы ролей и грейдов.';
  if (value.config.criteria != null && (typeof value.config.criteria !== 'object' || Array.isArray(value.config.criteria))) return 'Критерии должны быть объектом.';
  if (value.config.recommendations != null && (typeof value.config.recommendations !== 'object' || Array.isArray(value.config.recommendations))) return 'Рекомендации должны быть объектом.';
  if (value.config.categoryWeights != null) { const weightError = validateCategoryWeightSet(value.config.categoryWeights); if (weightError) return weightError; }
  const roleIds = new Set();
  for (const role of value.config.roles) {
    if (!role || typeof role.id !== 'string' || !role.id.trim() || typeof role.name !== 'string' || !role.name.trim()) return 'Каждая роль должна содержать ID и название.';
    if (roleIds.has(role.id)) return 'В конфигурации есть повторяющийся ID роли: ' + role.id;
    roleIds.add(role.id);
  }
  const gradeIds = new Set();
  for (const grade of value.config.grades) {
    if (!grade || typeof grade.id !== 'string' || !grade.id.trim() || typeof grade.name !== 'string' || !grade.name.trim() || !Number.isFinite(Number(grade.level))) return 'Каждый грейд должен содержать ID, название и числовой уровень.';
    if (gradeIds.has(grade.id)) return 'В конфигурации есть повторяющийся ID грейда: ' + grade.id;
    gradeIds.add(grade.id);
  }
  for (const [userId, user] of Object.entries(value.users)) {
    if (!user || typeof user !== 'object' || Array.isArray(user)) return 'Профиль ' + userId + ' повреждён; миграция остановлена.';
  }
  for (const [roleId, byGrade] of Object.entries(value.config.criteria || {})) {
    if (!byGrade || typeof byGrade !== 'object' || Array.isArray(byGrade)) return 'Критерии роли ' + roleId + ' повреждены.';
    for (const [gradeId, skills] of Object.entries(byGrade)) if (!skills || typeof skills !== 'object' || Array.isArray(skills)) return 'Критерии ' + roleId + '/' + gradeId + ' повреждены.';
  }
  return null;
}

function migrateCareerTreeDb(parsed, defaults, buildRequirements) {
  const error = validateDbEnvelope(parsed);
  if (error) throw new Error(error);
  const roles = parsed.config.roles.length ? parsed.config.roles : defaults.config.roles;
  const canonicalGrades = defaults.config.grades.map(g => ({ ...g }));
  const savedGrades = parsed.config.grades;
  const gradeFor = (id, name, level) => {
    const normalized = normalizeGradeId(id, name);
    if (normalized && canonicalGrades.some(g => g.id === normalized)) return normalized;
    const numericLevel = Number(level);
    return canonicalGrades.find(g => g.level === numericLevel)?.id || null;
  };
  const criteria = {};
  for (const role of roles) {
    criteria[role.id] = {};
    const savedByRole = parsed.config.criteria?.[role.id] || {};
    const mapped = Object.fromEntries(canonicalGrades.map(g => [g.id, {}]));
    for (const savedGrade of savedGrades) {
      const target = gradeFor(savedGrade.id, savedGrade.name, savedGrade.level);
      if (target && savedByRole[savedGrade.id] && typeof savedByRole[savedGrade.id] === 'object') {
        Object.assign(mapped[target], savedByRole[savedGrade.id]);
      }
    }
    for (const [savedId, skills] of Object.entries(savedByRole)) {
      if (!skills || typeof skills !== 'object' || Array.isArray(skills)) continue;
      const savedGrade = savedGrades.find(g => g.id === savedId);
      const target = gradeFor(savedId, savedGrade?.name, savedGrade?.level);
      if (target) Object.assign(mapped[target], skills);
    }
    for (const grade of canonicalGrades) {
      const fallback = defaults.config.criteria?.[role.id]?.[grade.id] || buildRequirements(role.id, grade.level);
      criteria[role.id][grade.id] = { ...fallback, ...mapped[grade.id] };
    }
  }

  const users = {};
  for (const [id, source] of Object.entries(parsed.users)) {
    if (!source || typeof source !== 'object' || Array.isArray(source)) continue;
    const savedGrade = savedGrades.find(g => g.id === source.gradeId);
    const gradeId = gradeFor(source.gradeId, source.gradeName || savedGrade?.name, savedGrade?.level);
    const { password, ...user } = source;
    users[id] = {
      ...user,
      id: user.id || id,
      gradeId,
      ...(source.gradeId && !gradeId ? { legacyGradeId: source.gradeId, migrationNotice: 'Не удалось сопоставить старый грейд; выберите J1–S3 в профиле.' } : {}),
      skills: user.skills && typeof user.skills === 'object' && !Array.isArray(user.skills) ? user.skills : {},
      goals: Array.isArray(user.goals) ? user.goals : [],
      activity: Array.isArray(user.activity) ? user.activity : [],
    };
  }

  const recommendations = { ...defaults.config.recommendations };
  for (const [skillId, levels] of Object.entries(parsed.config.recommendations || {})) {
    if (levels && typeof levels === 'object' && !Array.isArray(levels)) recommendations[skillId] = { ...(recommendations[skillId] || {}), ...levels };
  }
  const categoryWeights = {};
  const fallbackWeights = { Hard:50, Soft:25, Project:25 };
  for (const role of roles) {
    categoryWeights[role.id] = {};
    const roleSaved = parsed.config.categoryWeights?.[role.id] || {};
    for (const savedGrade of savedGrades) {
      const target = gradeFor(savedGrade.id, savedGrade.name, savedGrade.level);
      if (target && roleSaved[savedGrade.id]) categoryWeights[role.id][target] = { ...roleSaved[savedGrade.id] };
    }
    for (const grade of canonicalGrades) {
      const defaultWeight = defaults.config.categoryWeights?.[role.id]?.[grade.id] || fallbackWeights;
      categoryWeights[role.id][grade.id] = { ...defaultWeight, ...(categoryWeights[role.id][grade.id] || {}), ...(roleSaved[grade.id] || {}) };
    }
  }
  const db = {
    ...parsed,
    schemaVersion: 4,
    users,
    config: { ...defaults.config, ...parsed.config, schemaVersion: 4, roles, grades: canonicalGrades, criteria, recommendations, categoryWeights },
  };
  return { db, changed: JSON.stringify(parsed) !== JSON.stringify(db) };
}

function writeCareerTreeBackup(storage, backupKey, raw) {
  try {
    const existing = storage.getItem(backupKey);
    if (existing == null) { storage.setItem(backupKey, raw); return true; }
    if (existing === raw) return true;
    for (let i = 1; i < 1000; i++) {
      const key = backupKey + '_' + i;
      if (storage.getItem(key) == null) { storage.setItem(key, raw); return true; }
    }
  } catch (_) {}
  return false;
}

function loadCareerTreeDb(storage, options) {
  const { dbKey, backupKey, createDefault, buildRequirements } = options;
  const fallback = () => createDefault();
  let raw;
  try { raw = storage.getItem(dbKey); }
  catch (error) { return { db: fallback(), warning: 'Браузер не разрешил чтение локального хранилища. Демо доступно только до перезагрузки.', blocked: true, backupSaved: false }; }
  if (raw == null) return { db: fallback(), warning: '', blocked: false, backupSaved: false };

  let parsed;
  try { parsed = JSON.parse(raw); }
  catch (error) {
    const backupSaved = writeCareerTreeBackup(storage, backupKey, raw);
    return { db: fallback(), warning: backupSaved ? 'Сохранённые данные повреждены. Исходная копия сохранена; изменения заблокированы, чтобы не перезаписать её.' : 'Сохранённые данные повреждены, резервную копию создать не удалось. Изменения заблокированы.', blocked: true, backupSaved };
  }

  try {
    const validationError = validateDbEnvelope(parsed);
    if (validationError) throw new Error(validationError);
    const result = migrateCareerTreeDb(parsed, fallback(), buildRequirements);
    if (result.changed) {
      const backupSaved = writeCareerTreeBackup(storage, backupKey, raw);
      if (!backupSaved) return { db: fallback(), warning: 'Миграция остановлена: резервную копию сохранить не удалось.', blocked: true, backupSaved: false };
      try { storage.setItem(dbKey, JSON.stringify(result.db)); }
      catch (error) { return { db: result.db, warning: 'Миграция выполнена в памяти, но сохранить её не удалось. Старая копия сохранена.', blocked: true, backupSaved: true }; }
      return { db: result.db, warning: '', blocked: false, backupSaved };
    }
    return { db: result.db, warning: '', blocked: false, backupSaved: false };
  } catch (error) {
    const backupSaved = writeCareerTreeBackup(storage, backupKey, raw);
    return { db: fallback(), warning: (backupSaved ? 'Данные не прошли проверку (' + error.message + '). Исходная копия сохранена; изменения заблокированы.' : 'Данные не прошли проверку (' + error.message + '), резервная копия не создана; изменения заблокированы.'), blocked: true, backupSaved };
  }
}
