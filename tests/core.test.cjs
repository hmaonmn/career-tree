const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const migrationSource = fs.readFileSync('db-migration.js', 'utf8');
const rubricSource = fs.readFileSync('qualification-rubrics.js', 'utf8') + '\nglobalThis.matrices = QUALIFICATION_MATRICES;';
const migrationContext = {};
vm.runInNewContext(migrationSource, migrationContext);
const rubricContext = {};
vm.runInNewContext(rubricSource, rubricContext);
const grades = ['j1','j2','j3','m1','m2','m3','s1','s2','s3'];
function defaults() {
  const canonical = grades.map((id, i) => ({ id, name: id.toUpperCase(), level: i + 1 }));
  const roles = [{ id: 'qa', name: 'QA' }];
  const criteria = { qa: Object.fromEntries(canonical.map(g => [g.id, { base: g.level }])) };
  return { schemaVersion: 3, users: {}, config: { schemaVersion: 3, roles, grades: canonical, criteria, recommendations: {} } };
}
const build = (_role, level) => ({ baseline: level });

test('normalizes Intern and Junior1–Senior3 aliases to nine canonical grades', () => {
  assert.equal(migrationContext.normalizeGradeId('Intern'), 'j1');
  for (const [prefix, letter] of [['Junior','j'],['Middle','m'],['Senior','s']]) {
    for (let n = 1; n <= 3; n++) assert.equal(migrationContext.normalizeGradeId(prefix + n), letter + n);
  }
  assert.equal(migrationContext.normalizeGradeId('J3'), 'j3');
});

test('merges aliases into canonical grades and preserves user profile and criteria idempotently', () => {
  const db = defaults();
  db.config.grades = [{ id:'Junior1', name:'Junior1', level:1 }, { id:'Intern', name:'Intern', level:1 }, { id:'Senior3', name:'Senior3', level:9 }];
  db.config.criteria = { qa: { Junior1: { alpha: 7 }, Intern: { beta: 8 }, Senior3: { gamma: 9 } } };
  db.users = { u1: { id:'u1', name:'Example', email:'old@example.test', password:'legacy-hash', gradeId:'Junior1', roleId:'qa', skills:{js_ts:64}, goals:[{id:'g1'}], activity:[{text:'kept'}] } };
  const migrated = migrationContext.migrateCareerTreeDb(db, defaults(), build).db;
  assert.deepEqual(Array.from(migrated.config.grades, g => g.id), grades);
  assert.deepEqual(JSON.parse(JSON.stringify(migrated.config.criteria.qa.j1)), { baseline:1, alpha:7, beta:8 });
  assert.equal(migrated.config.criteria.qa.s3.gamma, 9);
  assert.equal(migrated.users.u1.gradeId, 'j1');
  assert.equal(migrated.users.u1.skills.js_ts, 64);
  assert.equal(migrated.users.u1.goals[0].id, 'g1');
  assert.equal(migrated.users.u1.activity[0].text, 'kept');
  assert.equal('password' in migrated.users.u1, false);
  const again = migrationContext.migrateCareerTreeDb(migrated, defaults(), build).db;
  assert.equal(JSON.stringify(again), JSON.stringify(migrated));
});

test('backs up raw data before migration and keeps the backup on repeat load', () => {
  const old = defaults();
  old.config.grades = [{ id:'Junior1', name:'Junior1', level:1 }];
  old.config.criteria = { qa: { Junior1: { preserved: 42 } } };
  const storage = new Map([['db', JSON.stringify(old)]]);
  const adapter = { getItem:k=>storage.has(k)?storage.get(k):null, setItem:(k,v)=>storage.set(k,v) };
  const options = { dbKey:'db', backupKey:'backup', createDefault:defaults, buildRequirements:build };
  const first = migrationContext.loadCareerTreeDb(adapter, options);
  assert.equal(first.blocked, false);
  assert.equal(JSON.parse(storage.get('backup')).config.grades[0].id, 'Junior1');
  assert.equal(first.db.config.criteria.qa.j1.preserved, 42);
  const second = migrationContext.loadCareerTreeDb(adapter, options);
  assert.equal(second.blocked, false);
  assert.deepEqual(second.db, first.db);
  assert.equal(JSON.parse(storage.get('backup')).config.grades[0].id, 'Junior1');
});

test('corrupt data is backed up and cannot be silently overwritten', () => {
  const storage = new Map([['db', '{broken']]);
  const adapter = { getItem:k=>storage.has(k)?storage.get(k):null, setItem:(k,v)=>storage.set(k,v) };
  const result = migrationContext.loadCareerTreeDb(adapter, { dbKey:'db', backupKey:'backup', createDefault:defaults, buildRequirements:build });
  assert.equal(result.blocked, true);
  assert.equal(storage.get('db'), '{broken');
  assert.equal(storage.get('backup'), '{broken');
  assert.match(result.warning, /повреждены|повреждены|проверку/);
});

test('incomplete profile data is backed up and blocks migration', () => {
  const damaged = defaults();
  damaged.users = { broken: null };
  const raw = JSON.stringify(damaged);
  const storage = new Map([['db', raw]]);
  const adapter = { getItem:k=>storage.has(k)?storage.get(k):null, setItem:(k,v)=>storage.set(k,v) };
  const result = migrationContext.loadCareerTreeDb(adapter, { dbKey:'db', backupKey:'backup', createDefault:defaults, buildRequirements:build });
  assert.equal(result.blocked, true);
  assert.equal(storage.get('db'), raw);
  assert.equal(storage.get('backup'), raw);
  assert.match(result.warning, /повреждён|повреждены|проверку/);
});

test('qualification matrices have nine grades and unique section/name records with grade values', () => {
  for (const roleId of ['qa','frontend','backend']) {
    const matrix = rubricContext.matrices[roleId];
    assert.deepEqual(Array.from(matrix.grades), grades);
    const keys = matrix.items.map(x => x.section + '\u0000' + x.name);
    assert.equal(new Set(keys).size, keys.length, roleId + ' has duplicate competency records');
    for (const item of matrix.items) for (const grade of grades) assert.equal(typeof item.levels[grade], 'string', roleId + '/' + item.name + '/' + grade);
  }
});

test('QA pathways explicitly identify shared scope and missing post-M1 detail', () => {
  const qa = rubricContext.matrices.qa;
  assert.deepEqual(Array.from(qa.tracks, t=>t.id), ['lead','automation','analytics']);
  assert.match(qa.tracks.find(t=>t.id==='automation').description, /не сведены/);
  assert.match(qa.tracks.find(t=>t.id==='analytics').description, /нет/);
  assert.ok(qa.items.some(x=>x.specializations?.automation?.m2 !== undefined));
  assert.ok(qa.items.some(x=>x.specializations?.analytics?.m2 !== undefined));
});

test('application exposes profile, qualification and map flows and local-demo warning', () => {
  const app = fs.readFileSync('app.js', 'utf8');
  const html = fs.readFileSync('index.html', 'utf8');
  assert.match(app, /function renderProfile\(/);
  assert.match(app, /function renderQualification\(/);
  assert.match(app, /function renderMap\(/);
  assert.match(app, /data-demo-create/);
  assert.match(app, /renderStorageWarning\(\)/);
  assert.match(html, /id="profile"/);
  assert.match(html, /id="qualification"/);
  assert.match(html, /id="map"/);
  assert.doesNotMatch(app, /admin \/ admin|hashPassword|onAuthSubmit/);
});
