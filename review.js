/* Reviewer workflow — локальный демонстрационный контур */
let reviewerEditingTestId = null;
let reviewerAttemptId = null;
let reviewerResultDetailId = null;

function ensureReviewStore() {
  if (!Array.isArray(db.reviewTests)) db.reviewTests = [];
  if (!Array.isArray(db.reviewAssignments)) db.reviewAssignments = [];
}

function reviewId(prefix) {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function showReviewerApp() {
  ensureReviewStore();
  document.getElementById('app-header').style.display = 'flex';
  document.getElementById('tabs').style.display = 'none';
  document.getElementById('header-actions').style.display = 'flex';
  document.getElementById('edit-profile-btn').style.display = 'none';
  document.getElementById('logout-btn').style.display = '';
  document.getElementById('header-subtitle').textContent = 'Демо · роль ревьюера · хранение в этом браузере';
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
  document.getElementById('reviewer').classList.add('active');
  renderReviewerPanel();
}

function reviewQuestionRow(question = {}) {
  const options = Array.isArray(question.options) ? question.options.join('\n') : '';
  return '<div class="review-question-row">' +
    '<label>Вопрос<textarea rows="2" data-review-question-text placeholder="Введите вопрос">' + escapeHtml(question.text || '') + '</textarea></label>' +
    '<label>Варианты ответа (каждый с новой строки)<textarea rows="3" data-review-question-options placeholder="Вариант 1&#10;Вариант 2">' + escapeHtml(options) + '</textarea></label>' +
    '<label>Номер правильного ответа<input type="number" min="1" value="' + (Number(question.correctIndex) + 1 || 1) + '" data-review-question-correct></label>' +
    '<button type="button" class="btn btn-ghost btn-sm" data-review-remove-question>Удалить вопрос</button></div>';
}

function renderReviewerPanel() {
  ensureReviewStore();
  const editing = db.reviewTests.find(t => t.id === reviewerEditingTestId) || null;
  const questions = editing?.questions?.length ? editing.questions : [{}];
  const roles = db.config.roles || [];
  const grades = getSortedGrades();
  const employees = Object.values(db.users).filter(u => u.roleId && u.gradeId);
  const assignments = [...db.reviewAssignments].sort((a,b) => (b.createdAt || 0) - (a.createdAt || 0));
  const tests = [...db.reviewTests].sort((a,b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const assignmentForm = db.reviewTests.length && employees.length
    ? '<div class="review-form-grid"><label>Тест<select id="review-assign-test">' + db.reviewTests.map(t => '<option value="' + escapeHtml(t.id) + '">' + escapeHtml(t.title) + '</option>').join('') + '</select></label>' +
      '<label>Сотрудник<select id="review-assign-user">' + employees.map(u => '<option value="' + escapeHtml(u.id) + '">' + escapeHtml(u.name) + ' · ' + escapeHtml(getRoleById(u.roleId)?.name || '') + ' · ' + escapeHtml(getGradeById(u.gradeId)?.name || '') + '</option>').join('') + '</select></label>' +
      '<label>Срок прохождения<input type="date" id="review-assign-deadline" min="' + new Date().toISOString().slice(0,10) + '" required></label>' +
      '<button class="btn btn-primary" data-review-assign>Назначить ревью</button></div>'
    : '<p class="muted small">' + (!db.reviewTests.length ? 'Сначала создайте тест.' : 'Нет сотрудников с заполненным профилем.') + '</p>';
  const list = tests.length ? tests.map(t => {
    const assigned = db.reviewAssignments.filter(a => a.testId === t.id).length;
    return '<article class="review-test-card"><div><h3>' + escapeHtml(t.title) + '</h3><p class="muted small">' +
      (t.roleId ? escapeHtml(getRoleById(t.roleId)?.name || 'Роль удалена') : 'Все роли') + ' · ' +
      (t.gradeId ? escapeHtml(getGradeById(t.gradeId)?.name || '') : 'Все грейды') + ' · ' + (t.questions?.length || 0) + ' вопросов · назначено: ' + assigned +
      (t.description ? '<br>' + escapeHtml(t.description) : '') + '</p></div><div class="list-item-actions">' +
      '<button class="btn btn-sm" data-review-edit="' + escapeHtml(t.id) + '">Редактировать</button>' +
      (assigned ? '' : '<button class="btn btn-ghost btn-sm" data-review-delete="' + escapeHtml(t.id) + '">Удалить</button>') +
      '</div></article>';
  }).join('') : '<p class="muted">Тестов пока нет. Создайте тест и добавьте вопросы с вариантами ответа.</p>';
  const detail = reviewerResultDetailId ? renderReviewerResultDetail(reviewerResultDetailId) : '';
  const rows = assignments.length ? assignments.map(a => {
    const u = db.users[a.userId], t = db.reviewTests.find(x => x.id === a.testId);
    const due = a.deadline ? new Date(a.deadline + 'T23:59:59').toLocaleDateString('ru-RU') : '—';
    const result = a.result ? Math.round(a.result.score / Math.max(1,a.result.total) * 100) + '% (' + a.result.score + '/' + a.result.total + ')' : 'Ожидает прохождения';
    return '<div class="review-assignment-row"><div><strong>' + escapeHtml(u?.name || 'Сотрудник удалён') + '</strong><div class="muted small">' + escapeHtml(t?.title || 'Тест удалён') + ' · срок: ' + due + '</div></div><div class="review-result">' + result +
      (a.result ? '<button class="btn btn-ghost btn-sm" data-review-result="' + escapeHtml(a.id) + '">Ответы</button>' : '') + '</div></div>';
  }).join('') : '<p class="muted">Пока нет назначенных ревью.</p>';

  document.getElementById('reviewer').innerHTML = '<div class="card"><div class="panel-head"><div><h2 style="margin:0">Ревью сотрудников</h2><p class="muted small">Создавайте тесты, назначайте срок и просматривайте результаты.</p></div><span class="badge">Локальное демо</span></div>' +
    '<div class="note-error">Демо-режим: данные ревью доступны только в этом браузере. Для реальных оценок нужны серверная авторизация и общая база.</div>' +
    '<section class="review-section"><h3>' + (editing ? 'Редактирование теста' : 'Создать тест') + '</h3><form id="review-test-form">' +
    '<label>Название теста<input type="text" id="review-test-title" maxlength="120" required value="' + escapeHtml(editing?.title || '') + '" placeholder="Например, Основы тест-дизайна"></label>' +
    '<div class="review-form-grid"><label>Роль<select id="review-test-role"><option value="">Любая роль</option>' + roles.map(r => '<option value="' + escapeHtml(r.id) + '"' + (editing?.roleId === r.id ? ' selected' : '') + '>' + escapeHtml(r.name) + '</option>').join('') + '</select></label>' +
    '<label>Грейд<select id="review-test-grade"><option value="">Любой грейд</option>' + grades.map(g => '<option value="' + escapeHtml(g.id) + '"' + (editing?.gradeId === g.id ? ' selected' : '') + '>' + escapeHtml(g.name) + '</option>').join('') + '</select></label></div>' +
    '<label>Описание (необязательно)<textarea id="review-test-description" rows="2" maxlength="500">' + escapeHtml(editing?.description || '') + '</textarea></label>' +
    '<div class="review-section-head"><h4>Вопросы</h4><button type="button" class="btn btn-sm" data-review-add-question>+ Добавить вопрос</button></div>' +
    '<div id="review-question-list">' + questions.map(reviewQuestionRow).join('') + '</div>' +
    '<div class="review-actions"><button type="submit" class="btn btn-primary" data-review-save-test>Сохранить тест</button>' + (editing ? '<button type="button" class="btn btn-ghost" data-review-cancel-edit>Отмена</button>' : '') + '</div></form></section>' +
    '<section class="review-section"><h3>Тесты</h3>' + list + '</section>' +
    '<section class="review-section"><h3>Назначить тест</h3>' + assignmentForm + '</section>' +
    '<section class="review-section"><h3>Назначения и результаты</h3>' + rows + detail + '</section></div>';
}

function renderReviewerResultDetail(assignmentId) {
  const a = db.reviewAssignments.find(x => x.id === assignmentId), liveTest = db.reviewTests.find(x => x.id === a?.testId), t = a?.testSnapshot || liveTest;
  if (!a?.result || !t) return '';
  const items = t.questions.map((q,i) => {
    const selected = a.result.answers?.[q.id];
    const correct = selected === q.correctIndex;
    return '<div class="review-answer ' + (correct ? 'is-correct' : 'is-wrong') + '"><strong>' + (i+1) + '. ' + escapeHtml(q.text) + '</strong><p>Ответ сотрудника: ' + escapeHtml(q.options[selected] ?? 'Не указан') + '</p>' + (!correct ? '<p>Правильный ответ: ' + escapeHtml(q.options[q.correctIndex] ?? '') + '</p>' : '') + '</div>';
  }).join('');
  return '<div class="review-result-detail"><h4>Детали результата</h4>' + items + '</div>';
}

function saveReviewerTest() {
  const title = document.getElementById('review-test-title')?.value.trim();
  const description = document.getElementById('review-test-description')?.value.trim() || '';
  const roleId = document.getElementById('review-test-role')?.value || null;
  const gradeId = document.getElementById('review-test-grade')?.value || null;
  if (!title) { toast('Введите название теста.'); return; }
  const questions = [...document.querySelectorAll('.review-question-row')].map((row, i) => {
    const text = row.querySelector('[data-review-question-text]').value.trim();
    const options = row.querySelector('[data-review-question-options]').value.split('\n').map(x => x.trim()).filter(Boolean);
    const correctIndex = Number(row.querySelector('[data-review-question-correct]').value) - 1;
    return { id: reviewId('q'), text, options, correctIndex, order: i };
  });
  const invalid = questions.find(q => !q.text || q.options.length < 2 || !Number.isInteger(q.correctIndex) || q.correctIndex < 0 || q.correctIndex >= q.options.length);
  if (invalid) { toast('Для каждого вопроса укажите текст, не менее двух вариантов и номер правильного ответа.'); return; }
  const old = db.reviewTests.find(t => t.id === reviewerEditingTestId);
  const record = { id: old?.id || reviewId('test'), title, description, roleId, gradeId, questions, createdAt: old?.createdAt || Date.now(), updatedAt: Date.now() };
  if (old) db.reviewTests[db.reviewTests.indexOf(old)] = record; else db.reviewTests.unshift(record);
  if (!saveDb()) { if (old) db.reviewTests[db.reviewTests.indexOf(record)] = old; else db.reviewTests.shift(); return; }
  reviewerEditingTestId = null;
  toast('Тест сохранён');
  renderReviewerPanel();
}

function assignReviewerTest() {
  ensureReviewStore();
  const testId = document.getElementById('review-assign-test')?.value;
  const userId = document.getElementById('review-assign-user')?.value;
  const deadline = document.getElementById('review-assign-deadline')?.value;
  const test = db.reviewTests.find(t => t.id === testId), user = db.users[userId];
  if (!test || !user || !deadline) { toast('Выберите тест, сотрудника и срок прохождения.'); return; }
  const existing = db.reviewAssignments.find(a => a.testId === testId && a.userId === userId && !a.result);
  if (existing) { toast('Для этого сотрудника уже есть незавершённое назначение такого теста.'); return; }
  if (test.roleId && test.roleId !== user.roleId) { toast('Тест предназначен для другой роли.'); return; }
  if (test.gradeId && test.gradeId !== user.gradeId) { toast('Тест предназначен для другого грейда.'); return; }
  const assignment = { id: reviewId('assignment'), testId, userId, deadline, status: 'assigned', createdAt: Date.now(), testSnapshot: JSON.parse(JSON.stringify(test)), result: null };
  db.reviewAssignments.unshift(assignment);
  if (!saveDb()) { db.reviewAssignments.shift(); return; }
  toast('Ревью назначено');
  renderReviewerPanel();
}

function renderMyReviews() {
  ensureReviewStore();
  const user = getCurrentUser(), panel = document.getElementById('reviews');
  if (!user) return;
  const attempt = db.reviewAssignments.find(a => a.id === reviewerAttemptId && a.userId === user.id);
  if (attempt) {
    const liveTest = db.reviewTests.find(t => t.id === attempt.testId), test = attempt.testSnapshot || liveTest;
    if (!test || attempt.result) { reviewerAttemptId = null; renderMyReviews(); return; }
    panel.innerHTML = '<div class="card"><button class="btn btn-ghost btn-sm" data-review-back>← К списку ревью</button><h2>' + escapeHtml(test.title) + '</h2><p class="muted">' + escapeHtml(test.description || '') + '</p><p class="note-info">Срок прохождения: ' + escapeHtml(attempt.deadline) + '. После отправки ответы нельзя изменить.</p><form id="review-attempt-form">' +
      test.questions.map((q,i) => '<fieldset class="review-attempt-question"><legend>' + (i+1) + '. ' + escapeHtml(q.text) + '</legend>' + q.options.map((option,idx) => '<label><input type="radio" name="answer-' + escapeHtml(q.id) + '" value="' + idx + '" required> ' + escapeHtml(option) + '</label>').join('') + '</fieldset>').join('') +
      '<button type="submit" class="btn btn-primary">Отправить ответы</button></form></div>';
    return;
  }
  const mine = db.reviewAssignments.filter(a => a.userId === user.id).sort((a,b) => (b.createdAt || 0) - (a.createdAt || 0));
  const content = mine.length ? mine.map(a => {
    const test = db.reviewTests.find(t => t.id === a.testId);
    const isLate = !a.result && a.deadline && a.deadline < new Date().toISOString().slice(0,10);
    return '<article class="review-test-card"><div><h3>' + escapeHtml(test?.title || 'Тест недоступен') + '</h3><p class="muted small">Срок: ' + escapeHtml(a.deadline || '—') + (isLate ? ' · срок истёк' : '') + '</p>' +
      (a.result ? '<p class="review-score">Результат: ' + a.result.score + ' из ' + a.result.total + ' (' + Math.round(a.result.score/Math.max(1,a.result.total)*100) + '%)</p>' : '') + '</div>' +
      (!a.result && test ? '<button class="btn btn-primary btn-sm" data-review-start="' + escapeHtml(a.id) + '">Пройти тест</button>' : a.result ? '<span class="badge">Завершено</span>' : '<span class="badge">Недоступно</span>') + '</article>';
  }).join('') : '<p class="muted">Вам пока не назначено ревью.</p>';
  panel.innerHTML = '<div class="card"><h2>Мои ревью</h2><p class="muted">Назначенные тесты, сроки и результаты.</p>' + content + '</div>';
}

function submitReviewAttempt() {
  const user = getCurrentUser(), assignment = db.reviewAssignments.find(a => a.id === reviewerAttemptId && a.userId === user?.id);
  const liveTest = db.reviewTests.find(t => t.id === assignment?.testId), test = assignment?.testSnapshot || liveTest;
  if (!assignment || !test || assignment.result) return;
  const answers = {};
  for (const q of test.questions) {
    const selected = document.querySelector('input[name="answer-' + q.id + '"]:checked');
    if (!selected) { toast('Ответьте на все вопросы перед отправкой.'); return; }
    answers[q.id] = Number(selected.value);
  }
  const result = { answers, score: test.questions.reduce((sum,q) => sum + (answers[q.id] === q.correctIndex ? 1 : 0),0), total: test.questions.length, completedAt: Date.now() };
  assignment.result = result;
  assignment.status = 'completed';
  if (!saveDb()) { assignment.result = null; assignment.status = 'assigned'; return; }
  reviewerAttemptId = null;
  toast('Ответы отправлены');
  renderMyReviews();
}

function onReviewerClick(e) {
  if (e.target.closest('[data-review-add-question]')) {
    document.getElementById('review-question-list')?.insertAdjacentHTML('beforeend', reviewQuestionRow());
    return;
  }
  if (e.target.closest('[data-review-remove-question]')) {
    const rows = document.querySelectorAll('.review-question-row');
    if (rows.length <= 1) { toast('В тесте должен остаться хотя бы один вопрос.'); return; }
    e.target.closest('.review-question-row')?.remove(); return;
  }
  if (e.target.closest('[data-review-cancel-edit]')) { reviewerEditingTestId = null; renderReviewerPanel(); return; }
  const edit = e.target.closest('[data-review-edit]');
  if (edit) { reviewerEditingTestId = edit.dataset.reviewEdit; reviewerResultDetailId = null; renderReviewerPanel(); return; }
  const del = e.target.closest('[data-review-delete]');
  if (del) {
    const i = db.reviewTests.findIndex(t => t.id === del.dataset.reviewDelete);
    if (i >= 0 && !db.reviewAssignments.some(a => a.testId === del.dataset.reviewDelete)) {
      const removed = db.reviewTests.splice(i,1)[0];
      if (!saveDb()) db.reviewTests.splice(i,0,removed);
      else renderReviewerPanel();
    }
    return;
  }
  const detail = e.target.closest('[data-review-result]');
  if (detail) { reviewerResultDetailId = reviewerResultDetailId === detail.dataset.reviewResult ? null : detail.dataset.reviewResult; renderReviewerPanel(); return; }
  if (e.target.closest('[data-review-assign]')) { assignReviewerTest(); return; }
  const start = e.target.closest('[data-review-start]');
  if (start) { reviewerAttemptId = start.dataset.reviewStart; renderMyReviews(); return; }
  if (e.target.closest('[data-review-back]')) { reviewerAttemptId = null; renderMyReviews(); return; }
}

document.body.addEventListener('click', e => {
  if (e.target.closest('#reviewer')) { onReviewerClick(e); return; }
  if (e.target.closest('#reviews')) { onReviewerClick(e); return; }
});
document.body.addEventListener('submit', e => {
  if (e.target.id === 'review-test-form') { e.preventDefault(); saveReviewerTest(); }
  if (e.target.id === 'review-attempt-form') { e.preventDefault(); submitReviewAttempt(); }
});
