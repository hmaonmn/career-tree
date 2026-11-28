/* ============================================================
   Career Tree — справочники и дефолты
   ============================================================ */

const ADMIN_CREDENTIALS = { login: 'admin', password: 'admin' };

const SKILL_CATALOG = {
  algorithms:       { name: 'Алгоритмы и структуры данных', group: 'Hard' },
  api_design:       { name: 'Проектирование API',           group: 'Hard' },
  databases:        { name: 'Базы данных',                  group: 'Hard' },
  architecture:     { name: 'Архитектура систем',           group: 'Hard' },
  backend_testing:  { name: 'Тестирование бэкенда',         group: 'Hard' },
  html_css:         { name: 'HTML / CSS',                   group: 'Hard' },
  js_ts:            { name: 'JavaScript / TypeScript',      group: 'Hard' },
  ui_ux:            { name: 'UI / UX',                      group: 'Hard' },
  frontend_perf:    { name: 'Производительность фронтенда', group: 'Hard' },
  accessibility:    { name: 'Доступность (a11y)',           group: 'Hard' },
  sql:              { name: 'SQL',                          group: 'Hard' },
  python:           { name: 'Python',                       group: 'Hard' },
  ml:               { name: 'Машинное обучение',            group: 'Hard' },
  statistics:       { name: 'Статистика',                   group: 'Hard' },
  visualization:    { name: 'Визуализация данных',          group: 'Hard' },
  discovery:        { name: 'Product Discovery',            group: 'Hard' },
  analytics:        { name: 'Продуктовая аналитика',        group: 'Hard' },
  roadmap:          { name: 'Roadmap-планирование',         group: 'Hard' },
  stakeholder:      { name: 'Работа со стейкхолдерами',     group: 'Hard' },
  metrics:          { name: 'Продуктовые метрики',          group: 'Hard' },
  test_design:      { name: 'Тест-дизайн',                  group: 'Hard' },
  automation:       { name: 'Автоматизация тестов',         group: 'Hard' },
  api_testing:      { name: 'API-тестирование',             group: 'Hard' },
  perf_testing:     { name: 'Нагрузочное тестирование',     group: 'Hard' },
  communication:    { name: 'Коммуникация',                 group: 'Soft' },
  ownership:        { name: 'Ownership',                    group: 'Soft' },
  mentoring:        { name: 'Менторство',                   group: 'Soft' },
  teamwork:         { name: 'Командная работа',             group: 'Soft' },
  systems_thinking: { name: 'Системное мышление',           group: 'Soft' },
  project_planning: { name: 'Планирование проектов',        group: 'Project' },
  estimation:       { name: 'Оценка задач и сроков',        group: 'Project' },
  risk_management:  { name: 'Управление рисками',           group: 'Project' },
  requirements:     { name: 'Работа с требованиями',        group: 'Project' },
  delivery:         { name: 'Управление поставкой',         group: 'Project' },
  quality:          { name: 'Контроль качества',            group: 'Project' },
  documentation:    { name: 'Документирование',             group: 'Project' },
};

const SKILL_SHORT_NAMES = {
  algorithms: 'Алгоритмы',     api_design: 'API-дизайн',    databases: 'БД',
  architecture: 'Архитектура', backend_testing: 'Тестирование',
  html_css: 'HTML/CSS',        js_ts: 'JS/TS',              ui_ux: 'UI/UX',
  frontend_perf: 'Performance', accessibility: 'A11y',
  sql: 'SQL',                  python: 'Python',            ml: 'ML',
  statistics: 'Статистика',    visualization: 'Визуализация',
  discovery: 'Discovery',      analytics: 'Аналитика',      roadmap: 'Roadmap',
  stakeholder: 'Стейкхолдеры', metrics: 'Метрики',
  test_design: 'Тест-дизайн',  automation: 'Автотесты',
  api_testing: 'API-тесты',    perf_testing: 'Нагрузка',
  communication: 'Коммуникация', ownership: 'Ownership',    mentoring: 'Менторство',
  teamwork: 'Командность',     systems_thinking: 'Сист. мышление',
  project_planning: 'Планирование', estimation: 'Оценка', risk_management: 'Риски',
  requirements: 'Требования', delivery: 'Delivery', quality: 'Качество',
  documentation: 'Документация',
};

const DEFAULT_ROLES = [
  { id: 'backend',  name: 'Backend',  icon: '⚙️', color: '#0057FF' },
  { id: 'frontend', name: 'Frontend', icon: '🎨', color: '#00C2FF' },
  { id: 'qa',       name: 'QA',       icon: '🔍', color: '#10B981' },
  { id: 'analytic', name: 'Analytic', icon: '📊', color: '#0EA5E9' },
];

const DEFAULT_GRADES = [
  { id: 'junior', name: 'Junior', level: 1 },
  { id: 'middle', name: 'Middle', level: 2 },
  { id: 'senior', name: 'Senior', level: 3 },
];

const ROLE_HARD_SKILLS = {
  backend:  ['algorithms','api_design','databases','architecture','backend_testing'],
  frontend: ['html_css','js_ts','ui_ux','frontend_perf','accessibility'],
  qa:       ['test_design','automation','api_testing','perf_testing'],
  analytic: ['sql','python','ml','statistics','visualization'],
};

const SOFT_SKILLS = ['communication','ownership','mentoring','teamwork','systems_thinking'];
const PROJECT_SKILLS = ['project_planning','estimation','risk_management','requirements','delivery','quality','documentation'];

/* ============================================================
   Рекомендации по развитию (по уровням освоения)
   ============================================================ */

const RECOMMENDATION_LEVELS = ['low', 'mid', 'high'];
const RECOMMENDATION_LEVEL_LABELS = {
  low:  'Низкое освоение (менее 50% от требуемого)',
  mid:  'Среднее освоение (50–79% от требуемого)',
  high: 'Высокое освоение (80%+ от требуемого)',
};

const DEFAULT_RECOMMENDATIONS = {
  algorithms: {
    low:  ['Пройти базовый курс по алгоритмам и структурам данных', 'Решать 2–3 задачи на LeetCode/HackerRank в неделю'],
    mid:  ['Разбирать алгоритмически сложные задачи в code review', 'Изучить продвинутые структуры данных: деревья, графы, heap'],
    high: ['Проводить внутренние воркшопы по алгоритмам', 'Оптимизировать критические по производительности участки кода'],
  },
  api_design: {
    low:  ['Изучить REST и принципы проектирования API', 'Разобрать OpenAPI/Swagger на примерах'],
    mid:  ['Проектировать API для новых фич под ревью старших коллег', 'Изучить версионирование и обратную совместимость'],
    high: ['Задать стандарт API в команде', 'Наставничество по дизайну API'],
  },
  databases: {
    low:  ['Пройти курс по SQL и реляционным БД', 'Разобрать план запроса через EXPLAIN'],
    mid:  ['Оптимизировать запросы и индексы в проде', 'Изучить транзакции и уровни изоляции'],
    high: ['Проектировать схемы БД под нагрузку', 'Наставничество по работе с БД'],
  },
  architecture: {
    low:  ['Изучить базовые архитектурные паттерны', 'Разобрать архитектуру текущего проекта'],
    mid:  ['Участвовать в проектировании новых сервисов', 'Изучить микросервисные паттерны'],
    high: ['Вести архитектурные решения команды', 'Проводить architecture review'],
  },
  backend_testing: {
    low:  ['Освоить unit-тесты на практике', 'Изучить пирамиду тестирования'],
    mid:  ['Покрывать тестами сложные сценарии', 'Внедрять интеграционные тесты'],
    high: ['Задать стандарт тестирования на бэкенде', 'Менторить команду по качеству кода'],
  },
  html_css: {
    low:  ['Пройти курс по современному HTML/CSS', 'Разобрать Flexbox и Grid на практике'],
    mid:  ['Внедрять адаптивную вёрстку без фреймворков', 'Изучить CSS-переменные и каскад'],
    high: ['Задать стайлгайд вёрстки в команде', 'Менторить джунов по HTML/CSS'],
  },
  js_ts: {
    low:  ['Освоить основы JavaScript и TypeScript', 'Разобрать замыкания, промисы, async/await'],
    mid:  ['Писать типобезопасный код на TS', 'Изучить продвинутые типы и generics'],
    high: ['Задать стандарт типизации в проекте', 'Проводить code review по TS'],
  },
  ui_ux: {
    low:  ['Изучить базовые принципы UX', 'Разобрать гайдлайны дизайн-системы'],
    mid:  ['Участвовать в UX-ревью фич', 'Работать в паре с дизайнером'],
    high: ['Вести UX-стандарты в команде', 'Проводить пользовательские исследования'],
  },
  frontend_perf: {
    low:  ['Изучить метрики Core Web Vitals', 'Освоить Chrome DevTools Performance'],
    mid:  ['Оптимизировать бандл и рендеринг', 'Внедрять lazy-loading'],
    high: ['Задать performance-бюджет проекта', 'Проводить performance-ревью'],
  },
  accessibility: {
    low:  ['Изучить WCAG-гайдлайны', 'Освоить семантическую вёрстку и ARIA'],
    mid:  ['Проводить a11y-аудит своих компонентов', 'Использовать скринридеры'],
    high: ['Задать a11y-стандарт проекта', 'Обучать команду доступности'],
  },
  test_design: {
    low:  ['Изучить техники тест-дизайна (эквивалентные классы, границы)', 'Практиковаться в написании тест-кейсов'],
    mid:  ['Применять продвинутые техники (pairwise, state transition)', 'Проводить ревью тест-планов'],
    high: ['Задать стандарт тест-дизайна в команде', 'Менторить QA-инженеров'],
  },
  automation: {
    low:  ['Освоить фреймворк автотестов проекта', 'Писать простые UI/API автотесты'],
    mid:  ['Внедрять автотесты в CI', 'Оптимизировать существующие тесты'],
    high: ['Проектировать архитектуру тестового фреймворка', 'Задать стандарт автоматизации'],
  },
  api_testing: {
    low:  ['Освоить Postman/Insomnia', 'Изучить контрактное тестирование'],
    mid:  ['Писать комплексные API-тесты', 'Тестировать негативные сценарии'],
    high: ['Внедрять contract testing в CI', 'Менторить по API-тестированию'],
  },
  perf_testing: {
    low:  ['Изучить основы нагрузочного тестирования', 'Освоить JMeter или k6'],
    mid:  ['Проводить нагрузочные тесты под руководством', 'Анализировать результаты'],
    high: ['Проектировать нагрузочные стратегии', 'Задать performance-стандарты'],
  },
  sql: {
    low:  ['Пройти курс по SQL', 'Практиковаться на реальных запросах'],
    mid:  ['Писать сложные запросы с оконными функциями', 'Оптимизировать запросы'],
    high: ['Проектировать структуры данных для аналитики', 'Менторить по SQL'],
  },
  python: {
    low:  ['Освоить базовый Python', 'Практиковаться в pandas/numpy'],
    mid:  ['Писать production-ready аналитический код', 'Изучить продвинутые библиотеки'],
    high: ['Задать стандарт аналитического кода', 'Менторить аналитиков'],
  },
  ml: {
    low:  ['Изучить базовые ML-алгоритмы', 'Пройти курс по машинному обучению'],
    mid:  ['Применять ML на практике', 'Разбираться в метриках качества моделей'],
    high: ['Проектировать ML-пайплайны', 'Проводить ML-ревью'],
  },
  statistics: {
    low:  ['Освоить базовую статистику', 'Изучить A/B-тестирование'],
    mid:  ['Применять статистические тесты на практике', 'Проводить дизайн экспериментов'],
    high: ['Задать стандарт экспериментов в компании', 'Менторить по статистике'],
  },
  visualization: {
    low:  ['Освоить один инструмент визуализации (Tableau, Power BI)', 'Изучить принципы дизайна дашбордов'],
    mid:  ['Строить сложные интерактивные дашборды', 'Работать с self-service аналитикой'],
    high: ['Задать стандарт визуализации', 'Менторить по визуализации'],
  },
  communication: {
    low:  ['Активнее участвовать в обсуждениях команды', 'Пройти тренинг по коммуникации'],
    mid:  ['Выступать с презентациями на командных встречах', 'Развивать письменную коммуникацию'],
    high: ['Фасилитировать сложные обсуждения', 'Менторить коллег по коммуникации'],
  },
  ownership: {
    low:  ['Брать ответственность за небольшие задачи end-to-end', 'Доводить дела до конца'],
    mid:  ['Вести крупные фичи от идеи до релиза', 'Брать ответственность за результат команды'],
    high: ['Вести продуктовые инициативы', 'Менторить по ownership'],
  },
  mentoring: {
    low:  ['Помогать джунам с онбордингом', 'Делиться знаниями на внутренних митапах'],
    mid:  ['Быть ментором для джуна/стажёра', 'Проводить регулярные one-on-one'],
    high: ['Выстраивать программу менторства в команде', 'Менторить менторов'],
  },
  teamwork: {
    low:  ['Активнее участвовать в командных активностях', 'Практиковать конструктивную обратную связь'],
    mid:  ['Выступать медиатором в конфликтах', 'Помогать команде достигать целей'],
    high: ['Формировать здоровую атмосферу в команде', 'Менторить по командной работе'],
  },
  systems_thinking: {
    low:  ['Изучить основы системного мышления', 'Разбирать взаимосвязи в проекте'],
    mid:  ['Видеть влияние своих решений на смежные команды', 'Учитывать долгосрочные последствия'],
    high: ['Проектировать изменения на уровне компании', 'Менторить по системному мышлению'],
  },
  project_planning: {
    low:  ['Освоить базовое планирование задач', 'Изучить методологии Agile'],
    mid:  ['Планировать спринты и итерации', 'Работать с зависимостями'],
    high: ['Планировать крупные программы', 'Задать стандарт планирования'],
  },
  estimation: {
    low:  ['Практиковаться в оценке задач', 'Изучить story points и планирование покером'],
    mid:  ['Оценивать крупные фичи с декомпозицией', 'Учитывать риски в оценке'],
    high: ['Задать стандарт оценки в команде', 'Менторить по оценке'],
  },
  risk_management: {
    low:  ['Изучить базовые риски проектов', 'Вести простой risk-лог'],
    mid:  ['Проводить risk-ревью проектов', 'Формировать mitigation-планы'],
    high: ['Задать процесс управления рисками', 'Менторить по risk management'],
  },
  requirements: {
    low:  ['Учиться задавать уточняющие вопросы', 'Изучить user story mapping'],
    mid:  ['Формулировать требования для крупных фич', 'Проводить requirements review'],
    high: ['Задать процесс работы с требованиями', 'Менторить по требованиям'],
  },
  delivery: {
    low:  ['Следить за сроками своих задач', 'Изучить процессы delivery'],
    mid:  ['Вести delivery крупных фич', 'Работать с блокерами'],
    high: ['Оптимизировать delivery-процесс', 'Менторить по delivery'],
  },
  quality: {
    low:  ['Следить за качеством своих задач', 'Изучить принципы QA'],
    mid:  ['Внедрять практики качества в команде', 'Проводить quality review'],
    high: ['Задать стандарт качества', 'Менторить по качеству'],
  },
  documentation: {
    low:  ['Документировать свои задачи', 'Изучить инструменты документации'],
    mid:  ['Вести документацию крупных фич', 'Проводить doc review'],
    high: ['Задать стандарт документации', 'Менторить по документации'],
  },
};

const FALLBACK_RECOMMENDATION = {
  low:  ['Изучить основы по теме', 'Найти ментора или наставника', 'Регулярно практиковаться'],
  mid:  ['Применять навык в реальных задачах', 'Пройти продвинутый курс', 'Участвовать в профильных митапах'],
  high: ['Делиться опытом с командой', 'Углубить экспертизу в узких темах', 'Менторить коллег'],
};

function getRecommendationLevel(current, required) {
  if (!required || required <= 0) return null;
  const ratio = current / required;
  if (ratio < 0.5) return 'low';
  if (ratio < 0.8) return 'mid';
  return 'high';
}

function getRecommendationsForSkill(skillId, current, required, dbRecommendations) {
  const level = getRecommendationLevel(current, required);
  if (!level) return [];
  const fromDb = dbRecommendations?.[skillId]?.[level];
  const fromDefault = DEFAULT_RECOMMENDATIONS[skillId]?.[level];
  const recs = (fromDb && fromDb.length) ? fromDb
             : (fromDefault && fromDefault.length) ? fromDefault
             : FALLBACK_RECOMMENDATION[level];
  return recs.map(text => ({ text, level }));
}

function allHardSkills() {
  return Object.entries(SKILL_CATALOG).filter(([, v]) => v.group === 'Hard').map(([k]) => k);
}

function defaultLevelForGrade(group, gradeLevel) {
  const lvl = gradeLevel - 1;
  if (group === 'Hard') return Math.min(95, 30 + lvl * 22);
  if (group === 'Soft') return Math.min(92, 35 + lvl * 18);
  return Math.min(90, 30 + lvl * 20);
}

function buildDefaultRequirements(roleId, gradeLevel) {
  const req = {};
  const hard = ROLE_HARD_SKILLS[roleId] || allHardSkills();
  hard.forEach(id => req[id] = defaultLevelForGrade('Hard', gradeLevel));
  SOFT_SKILLS.forEach(id => req[id] = defaultLevelForGrade('Soft', gradeLevel));
  PROJECT_SKILLS.forEach(id => req[id] = defaultLevelForGrade('Project', gradeLevel));
  return req;
}
