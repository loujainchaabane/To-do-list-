/* Bloom – browser-only backend (replaces config.php, backend.py, db.py, data.db).
   All data is stored in localStorage on this device/browser. */
(function () {
  const KEY = 'bloom_db', SES = 'bloom_session';
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  const load = () => {
    try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.users) return d; } catch (e) {}
    return { users: [], tasks: [], goals: [], contacts: [], nextId: 1 };
  };
  const save = d => localStorage.setItem(KEY, JSON.stringify(d));
  const session = () => { try { return JSON.parse(localStorage.getItem(SES)); } catch (e) { return null; } };

  async function hash(pw) {
    if (window.crypto && crypto.subtle) {
      const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('bloom:' + pw));
      return Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join('');
    }
    let h = 5381; for (const ch of 'bloom:' + pw) h = ((h << 5) + h + ch.charCodeAt(0)) | 0;
    return 'x' + h;
  }

  function requireLogin() {
    const u = session();
    if (!u) { location.href = 'signup.html'; return null; }
    return u;
  }

  /* ---------- Sign up / log in ---------- */
  function authPage() {
    $('authForm').addEventListener('submit', async e => {
      e.preventDefault();
      const name = $('name').value.trim(), bday = $('birthdate').value.trim(), pw = $('password').value;
      const err = $('error');
      if (!name || !bday || !pw) { err.textContent = 'Please fill in all fields.'; err.hidden = false; return; }
      const d = load(), h = await hash(pw);
      const row = d.users.find(u => u.name === name && u.birthdate === bday);
      if (row) {
        if (row.password !== h) { err.textContent = 'Incorrect password.'; err.hidden = false; return; }
        localStorage.setItem(SES, JSON.stringify({ id: row.id, name: row.name }));
      } else {
        const user = { id: d.nextId++, name, birthdate: bday, password: h };
        d.users.push(user); save(d);
        localStorage.setItem(SES, JSON.stringify({ id: user.id, name }));
      }
      location.href = 'dashboard.html';
    });
  }

  /* ---------- Dashboard ---------- */
  function dashboardPage(u) {
    $('who').textContent = u.name;
    $('logout').addEventListener('click', e => {
      e.preventDefault();
      if (confirm('Log out?')) { localStorage.removeItem(SES); location.href = 'signup.html'; }
    });
  }

  /* ---------- Tasks & goals (shared list logic) ---------- */
  function listPage(table, u, rowHtml, getNew) {
    const list = $('list'), empty = $('empty');
    function draw() {
      const items = load()[table].filter(r => r.user_id === u.id).sort((a, b) => b.id - a.id);
      list.innerHTML = items.map(rowHtml).join('');
      empty.hidden = items.length > 0;
    }
    $('addForm').addEventListener('submit', e => {
      e.preventDefault();
      const row = getNew();
      if (!row) return;
      const d = load(); row.id = d.nextId++; row.user_id = u.id; row.done = 0;
      d[table].push(row); save(d);
      e.target.reset(); draw();
    });
    list.addEventListener('click', e => {
      const b = e.target.closest('button[data-a]'); if (!b) return;
      const id = +b.dataset.id, d = load();
      if (b.dataset.a === 'toggle') { const r = d[table].find(x => x.id === id && x.user_id === u.id); if (r) r.done = 1 - r.done; }
      else d[table] = d[table].filter(x => !(x.id === id && x.user_id === u.id));
      save(d); draw();
    });
    draw();
  }

  const btns = r => `<div class="actions">
      <button class="btn btn-secondary btn-small" data-a="toggle" data-id="${r.id}">${r.done ? 'Undo' : 'Complete'}</button>
      <button class="btn btn-danger btn-small" data-a="delete" data-id="${r.id}">Delete</button></div>`;

  function todoPage(u) {
    listPage('tasks', u,
      t => `<li class="${t.done ? 'done' : ''}"><span class="text">${esc(t.text)}</span>${btns(t)}</li>`,
      () => { const v = $('text').value.trim(); return v ? { text: v } : null; });
  }

  function goalsPage(u) {
    listPage('goals', u,
      g => `<li class="${g.done ? 'done' : ''}"><div><span class="text">${esc(g.text)}</span>${g.deadline ? `<br><small>Due ${esc(g.deadline)}</small>` : ''}</div>${btns(g)}</li>`,
      () => { const v = $('text').value.trim(); return v ? { text: v, deadline: $('deadline').value } : null; });
  }

  /* ---------- Progress ---------- */
  function progressPage(u) {
    const t = load().tasks.filter(x => x.user_id === u.id);
    const done = t.filter(x => x.done).length, total = t.length;
    const pct = total ? Math.floor(done * 100 / total) : 0;
    $('pct').textContent = pct + '%';
    $('fill').style.width = pct + '%';
    $('summary').textContent = done + ' of ' + total + ' tasks completed';
  }

  /* ---------- Contact ---------- */
  function contactPage() {
    $('contactForm').addEventListener('submit', e => {
      e.preventDefault();
      const d = load();
      d.contacts.push({ id: d.nextId++, name: $('name').value, email: $('email').value,
                        message: $('message').value, sent: new Date().toISOString() });
      save(d); e.target.reset(); $('sent').hidden = false;
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    const page = document.body.dataset.page;
    if (page === 'auth') return authPage();
    if (page === 'contact') { if (!requireLogin()) return; return contactPage(); }
    const u = requireLogin(); if (!u) return;
    ({ dashboard: dashboardPage, todo: todoPage, goals: goalsPage, progress: progressPage })[page](u);
  });
})();
