/** Study Planner — application controller. */
import { api, ApiError } from './api.js';
import { DAYS, SHORT_DAYS, COLOURS, mondayIndex, dayKey, minutes, dateLabel, relativeDue, toLocalInput, escapeHtml } from './format.js';
import { $, $$, toast, openDialog, wireDialog, clearErrors, showErrors, withBusy, emptyState, showBanner, hideBanner } from './ui.js';

const state = {
  user: null,
  view: 'today',
  subjects: [],
  taskFilters: { sort: 'dueDate' },
  editing: { task: null, subject: null, slot: null },
};

/* ------------------------------------------------------------------ auth */

const authForm = $('#auth-form');
let authMode = 'login';

function renderAuthMode() {
  const isLogin = authMode === 'login';
  $('#auth-heading').textContent = isLogin ? 'Sign in' : 'Create your account';
  $('#auth-sub').textContent = isLogin ? 'Your planner is private to your account.' : 'One account keeps your subjects, tasks and study log together.';
  $('#auth-submit').textContent = isLogin ? 'Sign in' : 'Create account';
  $('#name-field').hidden = isLogin;
  $('#institution-field').hidden = isLogin;
  $('#auth-switch-text').textContent = isLogin ? 'New here?' : 'Already have an account?';
  $('#auth-switch').textContent = isLogin ? 'Create an account' : 'Sign in instead';
  clearErrors(authForm);
  hideBanner($('#auth-error'));
}

$('#auth-switch').addEventListener('click', () => { authMode = authMode === 'login' ? 'register' : 'login'; renderAuthMode(); });

$('#guest-signin').addEventListener('click', async () => {
  try {
    api.enterGuest();
    const { user } = await api.me();
    state.user = user;
    await startApp();
  } catch (err) {
    showBanner($('#auth-error'), escapeHtml(err.message));
  }
});

authForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearErrors(authForm);
  hideBanner($('#auth-error'));
  const data = Object.fromEntries(new FormData(authForm));
  if (authMode === 'login') { delete data.name; delete data.institution; }
  try {
    await withBusy($('#auth-submit'), 'Please wait…', async () => {
      const r = authMode === 'login' ? await api.login(data) : await api.register(data);
      state.user = r.user;
    });
    await startApp();
  } catch (err) {
    if (err instanceof ApiError && err.details?.length) showErrors(authForm, err.fieldErrors);
    showBanner($('#auth-error'), escapeHtml(err.message));
  }
});

$('#logout').addEventListener('click', async () => {
  await api.logout().catch(() => {});
  clearInterval(reminderTimer);
  $('#app-view').hidden = true;
  $('#auth-view').hidden = false;
  authMode = 'login'; authForm.reset(); renderAuthMode();
});

/* ------------------------------------------------------------------ boot */

async function startApp() {
  $('#auth-view').hidden = true;
  $('#app-view').hidden = false;
  await loadSubjects();
  await switchView('today');
  startReminderPolling();
}

async function loadSubjects() {
  try {
    const { subjects } = await api.subjects();
    state.subjects = subjects;
    const options = subjects.filter((s) => !s.archived)
      .map((s) => `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join('');
    $('#t-subject').innerHTML = `<option value="">No subject</option>${options}`;
    $('#sl-subject').innerHTML = options || '<option value="">Create a subject first</option>';
    $('#l-subject').innerHTML = options || '<option value="">Create a subject first</option>';
    $('#tf-subject').innerHTML = `<option value="">All</option>${options}`;
  } catch (err) { handleError(err, 'Could not load subjects.'); }
}

async function switchView(view) {
  state.view = view;
  $$('.tab').forEach((t) => t.setAttribute('aria-selected', String(t.dataset.view === view)));
  $$('.view').forEach((v) => { v.hidden = v.id !== `view-${view}`; });
  const loaders = { today: renderToday, tasks: renderTasks, timetable: renderTimetable, subjects: renderSubjects, progress: renderProgress };
  await loaders[view]();
}

$$('.tab').forEach((tab) => tab.addEventListener('click', () => switchView(tab.dataset.view)));

/* ----------------------------------------------------------------- today */

function goalRing(percent, achieved) {
  const r = 46, c = 2 * Math.PI * r;
  const pct = Math.min(100, percent);
  const met = percent >= 100;
  return `
    <svg viewBox="0 0 108 108" width="108" height="108" role="img" aria-label="${percent}% of today's study goal reached">
      <circle cx="54" cy="54" r="${r}" fill="none" stroke="#efe9df" stroke-width="10"/>
      <circle cx="54" cy="54" r="${r}" fill="none" stroke="${met ? '#15803d' : '#4f46e5'}" stroke-width="10"
        stroke-linecap="round" stroke-dasharray="${(c * pct / 100).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 54 54)"/>
    </svg>
    <div class="ring__label"><span class="ring__value">${minutes(achieved)}</span><span class="ring__caption">${percent}% of goal</span></div>`;
}

async function renderToday() {
  const now = new Date();
  $('#today-date').textContent = now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

  try {
    const [goal, overview, tasks, slots, lessons, reminders] = await Promise.all([
      api.goal(dayKey()), api.overview(4), api.tasks({ due: 'upcoming', limit: 6 }),
      api.timetable(), api.lessons({ limit: 5 }), api.reminders(),
    ]);

    $('#goal-ring').innerHTML = goalRing(goal.percent, goal.achievedMinutes);
    $('#goal-note').textContent = goal.targetMinutes
      ? `${goal.note || `Target ${minutes(goal.targetMinutes)}`}${goal.met ? ' · reached 🎉' : ''}`
      : 'No goal set for today yet.';
    $('#today-sub').textContent = `${overview.tasks.todo + overview.tasks.doing} open task(s) · ${overview.tasks.overdue} overdue · ${minutes(overview.weekMinutes)} studied this week`;

    $('#today-metrics').innerHTML = [
      ['Study streak', `${overview.streak}`, overview.streak === 1 ? 'day in a row' : 'days in a row'],
      ['This week', minutes(overview.weekMinutes), 'logged across subjects'],
      ['Due this week', `${overview.tasks.dueThisWeek}`, 'deadlines ahead'],
      ['Completion', `${overview.tasks.completionRate}%`, `${overview.tasks.done}/${overview.tasks.total} tasks done`],
    ].map(([label, value, meta]) => `<article class="card metric">
        <div class="metric__label">${label}</div><div class="metric__value">${value}</div>
        <div class="metric__meta">${meta}</div></article>`).join('');

    $('#due-soon').innerHTML = tasks.items.length
      ? `<ul class="list">${tasks.items.map(taskRow).join('')}</ul>`
      : emptyState('Nothing due', 'No upcoming deadlines — add a task to plan ahead.',
        '<button class="btn btn--primary btn--sm" data-open-task>Add a task</button>');

    const today = mondayIndex(now);
    const todaySlots = slots.slots.filter((s) => s.day === today);
    $('#today-slots').innerHTML = todaySlots.length
      ? `<ul class="list">${todaySlots.map((s) => `
          <li class="list__item">
            <span class="swatch" style="background:${s.subject.colour}"></span>
            <div>
              <div class="item__title">${escapeHtml(s.subject.name)}</div>
              <div class="item__meta"><span class="num">${s.start}–${s.end}</span>
                <span class="pill pill--task">${escapeHtml(s.kind)}</span>
                ${s.location ? `<span>${escapeHtml(s.location)}</span>` : ''}</div>
            </div>
          </li>`).join('')}</ul>`
      : emptyState('Free day', 'No timetable blocks scheduled for today.');

    $('#recent-lessons').innerHTML = lessons.items.length
      ? `<ul class="list">${lessons.items.map(lessonRow).join('')}</ul>`
      : emptyState('No study logged yet', 'Log a session to start tracking progress and streaks.',
        '<button class="btn btn--primary btn--sm" data-open-lesson>Log study</button>');

    renderReminders(reminders.reminders);
    hideBanner($('#global-error'));
  } catch (err) { handleError(err, 'Could not load today.'); }
}

const taskRow = (t) => {
  const due = relativeDue(t.dueDate);
  return `<li class="list__item ${t.status === 'done' ? 'done' : ''}">
    <button class="check" data-cycle="${t.id}" data-status="${t.status}" aria-label="Change status of ${escapeHtml(t.title)}">
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2"><path d="m4 12 5 5L20 6"/></svg>
    </button>
    <div style="min-width:0">
      <div class="item__title">${escapeHtml(t.title)}</div>
      <div class="item__meta">
        ${t.subject?.name ? `<span class="pill" style="background:${t.subject.colour}1a;color:${t.subject.colour};border-color:${t.subject.colour}40">${escapeHtml(t.subject.name)}</span>` : ''}
        <span class="pill pill--${t.kind}">${t.kind}</span>
        <span class="pill pill--${t.priority}">${t.priority}</span>
        <span class="${due.tone === 'overdue' ? 'pill pill--overdue' : ''}">${due.text}</span>
      </div>
    </div>
    <span class="item__actions">
      <button class="btn btn--sm btn--ghost" data-edit-task="${t.id}">Edit</button>
      <button class="btn btn--sm btn--ghost" data-del-task="${t.id}" aria-label="Delete task">&#10005;</button>
    </span>
  </li>`;
};

const lessonRow = (l) => `<li class="list__item">
  <span class="swatch" style="background:${l.subject?.colour || '#94a3b8'}"></span>
  <div style="min-width:0">
    <div class="item__title">${escapeHtml(l.topic)}</div>
    <div class="item__meta"><span>${escapeHtml(l.subject?.name || 'Unknown')}</span>
      <span class="num">${minutes(l.minutes)}</span><span>${dateLabel(l.date)}</span>
      <span title="Confidence">${'★'.repeat(l.confidence)}${'☆'.repeat(5 - l.confidence)}</span></div>
  </div>
  <span class="item__actions"><button class="btn btn--sm btn--ghost" data-del-lesson="${l.id}" aria-label="Delete lesson">&#10005;</button></span>
</li>`;

function renderReminders(reminders) {
  const pending = reminders.filter((r) => !r.acknowledgedAt);
  $('#reminder-list').innerHTML = pending.length
    ? `<ul class="list">${pending.map((r) => `
        <li class="list__item">
          <div style="min-width:0">
            <div class="item__title">${escapeHtml(r.message)}</div>
            <div class="item__meta">${new Date(r.remindAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
              ${new Date(r.remindAt) <= new Date() ? '<span class="pill pill--overdue">due</span>' : ''}</div>
          </div>
          <span class="item__actions">
            <button class="btn btn--sm" data-ack="${r.id}">Done</button>
            <button class="btn btn--sm btn--ghost" data-del-reminder="${r.id}" aria-label="Delete reminder">&#10005;</button>
          </span>
        </li>`).join('')}</ul>`
    : emptyState('No reminders', 'Set one so you do not miss a submission.');
}

/* ----------------------------------------------------------------- tasks */

async function renderTasks() {
  const host = $('#task-list');
  host.innerHTML = '<div class="skeleton" style="height:72px;margin-bottom:.6rem"></div><div class="skeleton" style="height:72px"></div>';
  try {
    const data = await api.tasks(state.taskFilters);
    host.innerHTML = data.items.length
      ? `<p class="hint" style="margin:0 0 .5rem">${data.counts.todo} to do · ${data.counts.doing} in progress · ${data.counts.done} done</p>
         <ul class="list">${data.items.map(taskRow).join('')}</ul>`
      : emptyState('No tasks match', 'Adjust the filters, or add a new task or assignment deadline.',
        '<button class="btn btn--primary btn--sm" data-open-task>Add a task</button>');
  } catch (err) { handleError(err, 'Could not load tasks.'); }
}

let taskFilterTimer;
$('#task-filters').addEventListener('input', (e) => {
  const { name, value } = e.target;
  if (!name) return;
  if (value) state.taskFilters[name] = value; else delete state.taskFilters[name];
  clearTimeout(taskFilterTimer);
  taskFilterTimer = setTimeout(renderTasks, e.target.type === 'search' ? 300 : 0);
});

/* ------------------------------------------------------------- timetable */

const START_HOUR = 7, END_HOUR = 21, ROW_H = 44;

async function renderTimetable() {
  const host = $('#timetable');
  host.innerHTML = '<div class="skeleton" style="height:420px"></div>';
  try {
    const { slots } = await api.timetable();
    const todayIdx = mondayIndex();
    let html = '<div class="tt-grid"><div class="tt-head"></div>';
    SHORT_DAYS.forEach((d, i) => { html += `<div class="tt-head ${i === todayIdx ? 'tt-head--today' : ''}">${d}</div>`; });

    html += '<div>';
    for (let h = START_HOUR; h < END_HOUR; h += 1) html += `<div class="tt-hour">${String(h).padStart(2, '0')}:00</div>`;
    html += '</div>';

    for (let day = 0; day < 7; day += 1) {
      html += '<div class="tt-col">';
      for (let h = START_HOUR; h < END_HOUR; h += 1) {
        html += `<div class="tt-cell" data-new-slot="${day}" data-hour="${h}" title="Add a block at ${String(h).padStart(2, '0')}:00"></div>`;
      }
      slots.filter((s) => s.day === day).forEach((s) => {
        const [sh, sm] = s.start.split(':').map(Number);
        const [eh, em] = s.end.split(':').map(Number);
        const top = ((sh * 60 + sm) - START_HOUR * 60) / 60 * ROW_H;
        const height = Math.max(22, ((eh * 60 + em) - (sh * 60 + sm)) / 60 * ROW_H - 3);
        html += `<button class="tt-block" data-edit-slot="${s.id}" style="top:${top}px;height:${height}px;background:${s.subject.colour}">
          <strong>${escapeHtml(s.subject.name)}</strong><span>${s.start}–${s.end}${s.location ? ` · ${escapeHtml(s.location)}` : ''}</span></button>`;
      });
      html += '</div>';
    }
    html += '</div>';
    host.innerHTML = slots.length ? html : `${html}<div style="padding-top:1rem">${emptyState('Empty timetable',
      'Click any cell above to schedule a class or study block.',
      '<button class="btn btn--primary btn--sm" data-open-slot>Add a block</button>')}</div>`;
  } catch (err) { handleError(err, 'Could not load the timetable.'); }
}

/* -------------------------------------------------------------- subjects */

async function renderSubjects() {
  const host = $('#subject-list');
  host.innerHTML = '<div class="skeleton" style="height:120px"></div>';
  await loadSubjects();
  if (!state.subjects.length) {
    host.innerHTML = emptyState('No subjects yet', 'Subjects group your tasks, timetable blocks and study log.',
      '<button class="btn btn--primary btn--sm" data-open-subject>Add your first subject</button>');
    return;
  }
  host.innerHTML = `<ul class="list">${state.subjects.map((s) => `
    <li class="list__item">
      <span class="swatch" style="background:${s.colour};width:14px;height:14px"></span>
      <div style="min-width:0">
        <div class="item__title">${escapeHtml(s.name)} ${s.code ? `<span class="pill pill--task">${escapeHtml(s.code)}</span>` : ''}</div>
        <div class="item__meta">
          ${s.teacher ? `<span>${escapeHtml(s.teacher)}</span>` : ''}
          <span>Target ${minutes(s.weeklyTargetMinutes)}/week</span>
          ${s.archived ? '<span class="pill pill--todo">archived</span>' : ''}
        </div>
      </div>
      <span class="item__actions">
        <button class="btn btn--sm btn--ghost" data-edit-subject="${s.id}">Edit</button>
        <button class="btn btn--sm btn--ghost" data-del-subject="${s.id}" aria-label="Delete subject">&#10005;</button>
      </span>
    </li>`).join('')}</ul>`;
}

/* -------------------------------------------------------------- progress */

function barChart(series) {
  if (!series.length) return '<p class="hint">No data yet.</p>';
  const W = 620, H = 180, padL = 38, padB = 24, padT = 8;
  const max = Math.max(60, ...series.map((s) => s.minutes));
  const step = (W - padL - 8) / series.length;
  const bars = series.map((s, i) => {
    const h = (s.minutes / max) * (H - padB - padT);
    const x = padL + i * step;
    const weekday = new Date(`${s.day}T00:00:00`).getDay();
    return `<rect x="${x + step * 0.12}" y="${H - padB - h}" width="${Math.max(2, step * 0.72)}" height="${Math.max(0, h)}"
      rx="2" fill="${weekday === 0 || weekday === 6 ? '#a5b4fc' : '#4f46e5'}">
      <title>${new Date(`${s.day}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}: ${minutes(s.minutes)}</title></rect>`;
  }).join('');
  const gridlines = [0, 0.5, 1].map((f) => {
    const y = H - padB - f * (H - padB - padT);
    return `<line x1="${padL}" x2="${W - 8}" y1="${y}" y2="${y}" stroke="#e4dcd0"/>
      <text x="${padL - 6}" y="${y + 3}" text-anchor="end" font-size="9" fill="#8d8377">${Math.round(max * f)}m</text>`;
  }).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" height="180" role="img"
    aria-label="Study minutes per day for the selected period">${gridlines}${bars}</svg>`;
}

async function renderProgress() {
  const weeks = Number($('#progress-weeks').value || 4);
  $('#progress-chart').innerHTML = '<div class="skeleton" style="height:180px"></div>';
  try {
    const [overview, lessons] = await Promise.all([api.overview(weeks), api.lessons({ limit: 25 })]);
    const total = overview.series.reduce((s, d) => s + d.minutes, 0);
    const activeDays = overview.series.filter((d) => d.minutes > 0).length;

    $('#progress-metrics').innerHTML = [
      ['Total studied', minutes(total), `over ${weeks} week(s)`],
      ['Daily average', minutes(Math.round(total / Math.max(1, overview.series.length))), `${activeDays} active day(s)`],
      ['Current streak', `${overview.streak}`, 'consecutive days'],
      ['Lessons logged', `${lessons.total}`, `${minutes(lessons.totalMinutes)} recorded`],
    ].map(([l, v, m]) => `<article class="card metric"><div class="metric__label">${l}</div>
      <div class="metric__value">${v}</div><div class="metric__meta">${m}</div></article>`).join('');

    $('#progress-chart').innerHTML = barChart(overview.series);

    $('#subject-progress').innerHTML = overview.bySubject.length
      ? overview.bySubject.map((s) => `
        <div style="margin-bottom:.85rem">
          <div style="display:flex;justify-content:space-between;font-size:.88rem">
            <strong>${escapeHtml(s.name)}</strong>
            <span class="num">${minutes(s.minutes)}${s.targetMinutes ? ` / ${minutes(s.targetMinutes)}` : ''}</span>
          </div>
          <div class="bar"><div class="bar__fill ${s.percent >= 100 ? 'bar__fill--met' : ''}"
            style="width:${Math.min(100, s.percent ?? 0)}%;background:${s.percent >= 100 ? '' : s.colour}"></div></div>
          <div class="hint">${s.sessions} session(s)${s.percent != null ? ` · ${s.percent}% of weekly target` : ''}</div>
        </div>`).join('')
      : emptyState('Nothing logged this week', 'Log a study session to see subject progress.');

    $('#lesson-history').innerHTML = lessons.items.length
      ? `<ul class="list">${lessons.items.map(lessonRow).join('')}</ul>`
      : emptyState('No completed lessons', 'Each logged session appears here with its topic and duration.');
  } catch (err) { handleError(err, 'Could not load progress.'); }
}

$('#progress-weeks').addEventListener('change', renderProgress);

/* --------------------------------------------------------------- dialogs */

['task-dialog', 'subject-dialog', 'slot-dialog', 'lesson-dialog', 'goal-dialog', 'reminder-dialog']
  .forEach((id) => wireDialog($(`#${id}`)));

$('#colour-picker').innerHTML = COLOURS.map((c, i) => `
  <span><input type="radio" name="colour" id="c-${i}" value="${c}" ${i === 0 ? 'checked' : ''} />
  <label for="c-${i}" style="background:${c}" title="${c}"></label></span>`).join('');

function openTaskDialog(task = null) {
  state.editing.task = task?.id || null;
  const f = $('#task-form');
  clearErrors(f);
  $('#task-dialog-title').textContent = task ? 'Edit task' : 'New task';
  f.elements.title.value = task?.title || '';
  f.elements.details.value = task?.details || '';
  f.elements.subject.value = task?.subject?.id || task?.subject || '';
  f.elements.kind.value = task?.kind || 'task';
  f.elements.priority.value = task?.priority || 'medium';
  f.elements.estimatedMinutes.value = task?.estimatedMinutes ?? 60;
  f.elements.dueDate.value = toLocalInput(task?.dueDate);
  openDialog($('#task-dialog'));
}

$('#task-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  clearErrors(f);
  const body = {
    title: f.elements.title.value.trim(),
    details: f.elements.details.value.trim(),
    subject: f.elements.subject.value || null,
    kind: f.elements.kind.value,
    priority: f.elements.priority.value,
    estimatedMinutes: f.elements.estimatedMinutes.value || 0,
    dueDate: f.elements.dueDate.value ? new Date(f.elements.dueDate.value).toISOString() : null,
  };
  if (!body.title) return showErrors(f, { title: 'Give the task a title' });
  try {
    await withBusy($('#task-save'), 'Saving…', () => (state.editing.task
      ? api.updateTask(state.editing.task, body) : api.createTask(body)));
    $('#task-dialog').close();
    toast(state.editing.task ? 'Task updated.' : 'Task added.', 'success');
    await switchView(state.view);
  } catch (err) {
    if (err instanceof ApiError && err.details?.length) showErrors(f, err.fieldErrors);
    else toast(escapeHtml(err.message), 'error');
  }
});

function openSubjectDialog(subject = null) {
  state.editing.subject = subject?.id || null;
  const f = $('#subject-form');
  clearErrors(f);
  $('#subject-dialog-title').textContent = subject ? 'Edit subject' : 'New subject';
  f.elements.name.value = subject?.name || '';
  f.elements.code.value = subject?.code || '';
  f.elements.teacher.value = subject?.teacher || '';
  f.elements.weeklyTargetMinutes.value = subject?.weeklyTargetMinutes ?? 180;
  const chosen = COLOURS.indexOf(subject?.colour) >= 0 ? COLOURS.indexOf(subject.colour) : 0;
  $(`#c-${chosen}`).checked = true;
  openDialog($('#subject-dialog'));
}

$('#subject-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  clearErrors(f);
  const body = {
    name: f.elements.name.value.trim(),
    code: f.elements.code.value.trim(),
    teacher: f.elements.teacher.value.trim(),
    weeklyTargetMinutes: f.elements.weeklyTargetMinutes.value || 0,
    colour: f.elements.colour.value,
  };
  if (!body.name) return showErrors(f, { name: 'Give the subject a name' });
  try {
    await withBusy($('#subject-save'), 'Saving…', () => (state.editing.subject
      ? api.updateSubject(state.editing.subject, body) : api.createSubject(body)));
    $('#subject-dialog').close();
    toast('Subject saved.', 'success');
    await loadSubjects();
    await switchView(state.view);
  } catch (err) {
    if (err instanceof ApiError && err.details?.length) showErrors(f, err.fieldErrors);
    else toast(escapeHtml(err.message), 'error');
  }
});

function openSlotDialog(slot = null, preset = null) {
  if (!state.subjects.filter((s) => !s.archived).length) {
    toast('Add a subject first — timetable blocks belong to a subject.', 'error');
    return openSubjectDialog();
  }
  state.editing.slot = slot?.id || null;
  const f = $('#slot-form');
  clearErrors(f);
  $('#slot-dialog-title').textContent = slot ? 'Edit timetable block' : 'Add timetable block';
  $('#slot-delete').hidden = !slot;
  f.elements.subject.value = slot?.subject?.id || state.subjects.find((s) => !s.archived)?.id || '';
  f.elements.day.value = String(slot?.day ?? preset?.day ?? mondayIndex());
  f.elements.start.value = slot?.start || preset?.start || '09:00';
  f.elements.end.value = slot?.end || preset?.end || '10:00';
  f.elements.kind.value = slot?.kind || 'study';
  f.elements.location.value = slot?.location || '';
  openDialog($('#slot-dialog'));
}

$('#slot-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  clearErrors(f);
  const body = {
    subject: f.elements.subject.value,
    day: Number(f.elements.day.value),
    start: f.elements.start.value,
    end: f.elements.end.value,
    kind: f.elements.kind.value,
    location: f.elements.location.value.trim(),
  };
  if (body.end <= body.start) return showErrors(f, { end: 'End time must be after the start time' });
  try {
    await withBusy($('#slot-save'), 'Saving…', () => (state.editing.slot
      ? api.updateSlot(state.editing.slot, body) : api.createSlot(body)));
    $('#slot-dialog').close();
    toast('Timetable updated.', 'success');
    await renderTimetable();
  } catch (err) {
    if (err instanceof ApiError && err.details?.length) showErrors(f, err.fieldErrors);
    else toast(escapeHtml(err.message), 'error'); // e.g. the overlap conflict from the server
  }
});

$('#slot-delete').addEventListener('click', async () => {
  if (!state.editing.slot || !confirm('Remove this timetable block?')) return;
  await api.deleteSlot(state.editing.slot);
  $('#slot-dialog').close();
  toast('Block removed.', 'success');
  await renderTimetable();
});

function openLessonDialog() {
  if (!state.subjects.filter((s) => !s.archived).length) {
    toast('Add a subject first — lessons belong to a subject.', 'error');
    return openSubjectDialog();
  }
  const f = $('#lesson-form');
  clearErrors(f);
  f.elements.topic.value = '';
  f.elements.minutes.value = 45;
  f.elements.confidence.value = 3;
  f.elements.notes.value = '';
  f.elements.date.value = dayKey();
  openDialog($('#lesson-dialog'));
}

$('#lesson-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  clearErrors(f);
  const body = {
    subject: f.elements.subject.value,
    topic: f.elements.topic.value.trim(),
    minutes: f.elements.minutes.value,
    confidence: f.elements.confidence.value,
    notes: f.elements.notes.value.trim(),
    date: f.elements.date.value ? new Date(`${f.elements.date.value}T12:00:00`).toISOString() : undefined,
  };
  if (!body.topic) return showErrors(f, { topic: 'What did you study?' });
  try {
    await withBusy($('#lesson-save'), 'Saving…', () => api.createLesson(body));
    $('#lesson-dialog').close();
    toast('Lesson logged. Nice work!', 'success');
    await switchView(state.view);
  } catch (err) {
    if (err instanceof ApiError && err.details?.length) showErrors(f, err.fieldErrors);
    else toast(escapeHtml(err.message), 'error');
  }
});

$('#goal-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  clearErrors(f);
  try {
    await withBusy($('#goal-save'), 'Saving…', () => api.saveGoal({
      day: dayKey(), targetMinutes: f.elements.targetMinutes.value, note: f.elements.note.value.trim(),
    }));
    $('#goal-dialog').close();
    toast('Daily goal saved.', 'success');
    await renderToday();
  } catch (err) {
    if (err instanceof ApiError && err.details?.length) showErrors(f, err.fieldErrors);
    else toast(escapeHtml(err.message), 'error');
  }
});

$('#reminder-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  clearErrors(f);
  if (!f.elements.remindAt.value) return showErrors(f, { remindAt: 'Choose a date and time' });
  try {
    await withBusy($('#reminder-save'), 'Saving…', () => api.createReminder({
      message: f.elements.message.value.trim(),
      remindAt: new Date(f.elements.remindAt.value).toISOString(),
    }));
    $('#reminder-dialog').close();
    toast('Reminder set.', 'success');
    if (window.Notification && Notification.permission === 'default') Notification.requestPermission();
    await renderToday();
  } catch (err) {
    if (err instanceof ApiError && err.details?.length) showErrors(f, err.fieldErrors);
    else toast(escapeHtml(err.message), 'error');
  }
});

/* ------------------------------------------------------------ reminders */

let reminderTimer;
const notified = new Set();

async function pollReminders() {
  try {
    const { reminders } = await api.dueReminders();
    $('#reminder-count').hidden = reminders.length === 0;
    $('#reminder-count').textContent = String(reminders.length);
    reminders.forEach((r) => {
      if (notified.has(r.id)) return;
      notified.add(r.id);
      toast(`⏰ ${escapeHtml(r.message)}`, 'info', 10000);
      if (window.Notification && Notification.permission === 'granted') {
        new Notification('Studybook reminder', { body: r.message });
      }
    });
  } catch { /* silent: polling must never break the UI */ }
}

function startReminderPolling() {
  pollReminders();
  clearInterval(reminderTimer);
  reminderTimer = setInterval(pollReminders, 60000);
}

/* ---------------------------------------------------------- global events */

$('#quick-log').addEventListener('click', openLessonDialog);
$('#add-task').addEventListener('click', () => openTaskDialog());
$('#add-task-today').addEventListener('click', () => openTaskDialog());
$('#add-subject').addEventListener('click', () => openSubjectDialog());
$('#add-slot').addEventListener('click', () => openSlotDialog());
$('#add-reminder').addEventListener('click', () => {
  const f = $('#reminder-form');
  f.reset();
  const inAnHour = new Date(Date.now() + 3600000);
  f.elements.remindAt.value = toLocalInput(inAnHour);
  openDialog($('#reminder-dialog'));
});
$('#edit-goal').addEventListener('click', async () => {
  const { goal } = await api.goal(dayKey());
  $('#goal-form').elements.targetMinutes.value = goal.targetMinutes || 120;
  $('#goal-form').elements.note.value = goal.note || '';
  openDialog($('#goal-dialog'));
});
$('#reminder-bell').addEventListener('click', () => switchView('today'));

document.addEventListener('click', async (e) => {
  const t = e.target;
  const data = (attr) => t.closest(`[${attr}]`)?.getAttribute(attr);

  if (t.closest('[data-open-task]')) return openTaskDialog();
  if (t.closest('[data-open-subject]')) return openSubjectDialog();
  if (t.closest('[data-open-slot]')) return openSlotDialog();
  if (t.closest('[data-open-lesson]')) return openLessonDialog();

  const cycleId = data('data-cycle');
  if (cycleId) {
    try { await api.cycleTask(cycleId); await switchView(state.view); }
    catch (err) { toast(escapeHtml(err.message), 'error'); }
    return;
  }
  const editTask = data('data-edit-task');
  if (editTask) {
    const { items } = await api.tasks({ limit: 200 });
    const task = items.find((x) => x.id === editTask);
    if (task) openTaskDialog(task);
    return;
  }
  const delTask = data('data-del-task');
  if (delTask && confirm('Delete this task?')) {
    await api.deleteTask(delTask); toast('Task deleted.', 'success'); return switchView(state.view);
  }
  const editSubject = data('data-edit-subject');
  if (editSubject) return openSubjectDialog(state.subjects.find((s) => s.id === editSubject));
  const delSubject = data('data-del-subject');
  if (delSubject && confirm('Delete this subject? Its timetable blocks and logged lessons are removed; tasks are kept but unlinked.')) {
    await api.deleteSubject(delSubject); toast('Subject deleted.', 'success');
    await loadSubjects(); return switchView(state.view);
  }
  const editSlot = data('data-edit-slot');
  if (editSlot) {
    const { slots } = await api.timetable();
    return openSlotDialog(slots.find((s) => s.id === editSlot));
  }
  const newSlotDay = data('data-new-slot');
  if (newSlotDay !== null && newSlotDay !== undefined) {
    const hour = Number(t.closest('[data-hour]').dataset.hour);
    return openSlotDialog(null, {
      day: Number(newSlotDay),
      start: `${String(hour).padStart(2, '0')}:00`,
      end: `${String(hour + 1).padStart(2, '0')}:00`,
    });
  }
  const delLesson = data('data-del-lesson');
  if (delLesson && confirm('Delete this logged lesson?')) {
    await api.deleteLesson(delLesson); toast('Lesson removed.', 'success'); return switchView(state.view);
  }
  const ack = data('data-ack');
  if (ack) { await api.ackReminder(ack); toast('Reminder cleared.', 'success'); await pollReminders(); return renderToday(); }
  const delReminder = data('data-del-reminder');
  if (delReminder) { await api.deleteReminder(delReminder); return renderToday(); }
});

function handleError(err, fallback) {
  if (err instanceof ApiError && err.status === 401) {
    $('#app-view').hidden = true;
    $('#auth-view').hidden = false;
    return;
  }
  showBanner($('#global-error'), `${fallback} ${escapeHtml(err.message)}`);
}

/* ----------------------------------------------------------------- start */

(async function boot() {
  try {
    const { user } = await api.me();
    state.user = user;
    await startApp();
  } catch {
    $('#auth-view').hidden = false;
    renderAuthMode();
  }
})();
