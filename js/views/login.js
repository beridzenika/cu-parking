/* Sign-in screen. Three steps, one visible at a time:
     email  →  code   (students and staff: js/auth/auth.js)
     admin            (administrators: username + password, js/auth/admin-auth.js)
   This file only handles the page; every rule lives in the auth modules. */

/* ================= SETUP ================= */

/* Storage can throw just by being accessed (blocked cookies); hand the auth modules a stub
   that throws on use so they fall back to memory instead of crashing. */
function safeStore(name) {
  try { const s = window[name]; s.getItem('x'); return s; }
  catch (e) { const fail = () => { throw e; }; return { getItem: fail, setItem: fail, removeItem: fail }; }
}
const STORES = { local: safeStore('localStorage'), session: safeStore('sessionStorage') };
const AUTH       = CUAuth.createAuth({ directory: DIRECTORY, code: SEED_CODE, ...STORES });
const ADMIN_AUTH = CUAdminAuth.createAdminAuth({ admins: ADMINS, ...STORES });

const LG = { started: false, timer: null, email: '', onSuccess: null };
const RESEND_SECONDS = 30; // must match RESEND_COOLDOWN in auth.js (the real rule is enforced there)

/* ================= MESSAGES ================= */

const lgErr = (sel, key, params) => { $(sel).innerHTML = key ? t(key, params) : ''; };

/* Turn a failed result from either auth module into a translated message. */
function lgFail(result, sel) {
  const minutes = Math.max(1, Math.ceil((result.retryIn || 0) / 60));
  const messages = {
    invalid_email: ['auth_err_email'],
    unknown_email: ['auth_err_unknown'],
    wrong:         ['auth_err_wrong', { n: result.left }],
    expired:       ['auth_err_expired'],
    no_challenge:  ['auth_err_nochal'],
    locked:        ['auth_err_locked', { m: minutes }],
    cooldown:      ['auth_err_cooldown', { s: result.retryIn }],
    invalid:       ['auth_err_admin', { n: result.left }],
    invalid_input: ['auth_err_admin_input'],
  };
  const [key, params] = messages[result.reason] || ['auth_err_nochal'];
  lgErr(sel, key, params);
}

/* ================= STEPS ================= */

const STEPS = { email: '#emailForm', code: '#codeForm', admin: '#adminForm' };
const FOCUS = { email: '#lgEmail', code: '#lgCode', admin: '#lgAdmin' };

function lgShow(step) {
  clearInterval(LG.timer);
  for (const [name, sel] of Object.entries(STEPS)) $(sel).hidden = name !== step;
  lgErr('#emailErr'); lgErr('#codeErr'); lgErr('#adminErr');
  if (step === 'code') { $('#lgCode').value = ''; lgCountdown(RESEND_SECONDS); }
  $(FOCUS[step]).focus();
}

/* Disable "send again" while the cooldown runs. */
function lgCountdown(seconds) {
  const button = $('#resendBtn');
  let left = seconds;
  const draw = () => {
    button.disabled = left > 0;
    button.textContent = left > 0 ? t('auth_resend_in', { s: left }) : t('auth_resend');
  };
  draw();
  LG.timer = setInterval(() => { left--; draw(); if (left <= 0) clearInterval(LG.timer); }, 1000);
}

/* ================= ENTERING THE APP ================= */

/* Role comes from which sign-in succeeded, never from anything the user can type. */
function enterApp(person, role) {
  if (LG.started) return;
  LG.started = true;
  ROLE = role;
  ME = person;
  startChatFor(role, person);
  applyRole(person);
  $('#login').hidden = true;
  LG.onSuccess();
}

/* ================= THE ACCOUNT CHIP (header) ================= */

/* The chip shows an avatar and the name; its menu shows who exactly is signed in and offers sign out.
   Redrawn on every render so a language change also updates the role text. */
function renderAccount() {
  if (!ME) return;
  const initials = initialsOf(ME.name);
  $('#whoAvatar').textContent = initials;
  $('#whoAvatar2').textContent = initials;
  $('#whoName').textContent = ME.name;
  $('#whoFull').textContent = ME.name;
  $('#whoId').textContent = ME.email || ME.username;
  $('#whoRoleText').textContent = ROLE === 'admin' ? t('auth_role_admin') : roleLab(ME.role);
  $('#whoRole').hidden = ROLE !== 'admin';
}

function setAccountMenu(open) {
  $('#acctMenu').hidden = !open;
  $('#acctBtn').setAttribute('aria-expanded', String(open));
}
const accountMenuOpen = () => !$('#acctMenu').hidden;

/* Show the signed-in person, and the admin-only links only to administrators. */
function applyRole(person) {
  const isAdmin = ROLE === 'admin';
  document.body.dataset.role = ROLE;                 // lets CSS adapt the layout per role
  $('#who').hidden = false;
  renderAccount();
  $$('[data-admin]').forEach(el => { el.hidden = !isAdmin; });
  $$('[data-user]').forEach(el => { el.hidden = ROLE !== 'user'; });
}

/* Each person gets their own conversation: the assistant's history can mention bookings and cars. */
function startChatFor(role, person) {
  const who = role === 'admin' ? 'admin:' + person.username : 'user:' + person.email;
  if (S.chatFor === who) return;
  S.chat = []; S.pend = null; S.chatFor = who;
}

/* The current session, administrators first. */
function savedSession() {
  const admin = ADMIN_AUTH.currentAdmin();
  if (admin) return { person: admin, role: 'admin' };
  const user = AUTH.currentUser();
  return user ? { person: user, role: 'user' } : null;
}

const signOut = () => { AUTH.logout(); ADMIN_AUTH.logout(); location.reload(); };

/* ================= START ================= */

function initLogin(onSuccess) {
  LG.onSuccess = onSuccess;
  $('#logoutBtn').addEventListener('click', signOut);

  /* Signing out in another tab signs this one out too. */
  window.addEventListener('storage', () => { if (LG.started && !savedSession()) location.reload(); });

  const saved = savedSession();
  if (saved) { enterApp(saved.person, saved.role); return; }

  $('#login').hidden = false;
  bindLoginForms();
  lgLangMark();
  $('#lgEmail').focus();
}

function bindLoginForms() {
  $$('[data-llang]').forEach(b => b.addEventListener('click', () => {
    S.lang = b.dataset.llang; applyI18n(); lgLangMark(); save();
  }));

  /* students and staff: email → code */
  $('#emailForm').addEventListener('submit', e => {
    e.preventDefault(); lgErr('#emailErr');
    const r = AUTH.requestCode($('#lgEmail').value);
    if (!r.ok) { lgFail(r, '#emailErr'); return; }
    LG.email = r.email;
    $('#codeSent').innerHTML = t('auth_code_sent', { email: r.email });
    lgShow('code');
  });
  $('#codeForm').addEventListener('submit', e => {
    e.preventDefault(); lgErr('#codeErr');
    const r = AUTH.verifyCode($('#lgCode').value, { remember: $('#lgRemember').checked });
    if (!r.ok) { lgFail(r, '#codeErr'); $('#lgCode').select(); return; }
    enterApp(r.user, 'user');
  });
  $('#lgCode').addEventListener('input', e => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4); });
  $('#resendBtn').addEventListener('click', () => {
    const r = AUTH.requestCode(LG.email);
    if (!r.ok) { lgFail(r, '#codeErr'); return; }
    lgErr('#codeErr'); lgCountdown(RESEND_SECONDS); $('#lgCode').focus();
  });
  $('#changeBtn').addEventListener('click', () => lgShow('email'));

  /* administrators: username + password */
  $('#toAdmin').addEventListener('click', () => lgShow('admin'));
  $('#toUser').addEventListener('click', () => lgShow('email'));
  $('#adminForm').addEventListener('submit', e => {
    e.preventDefault(); lgErr('#adminErr');
    const r = ADMIN_AUTH.login($('#lgAdmin').value, $('#lgPass').value);
    $('#lgPass').value = '';                         // never leave the password sitting in the field
    if (!r.ok) { lgFail(r, '#adminErr'); $('#lgPass').focus(); return; }
    enterApp(r.admin, 'admin');
  });
}

function lgLangMark() {
  $$('[data-llang]').forEach(b => b.classList.toggle('on', b.dataset.llang === S.lang));
}
