/* ============================================================
   PLANTÃO CHECK — Tela de login
   Código por e-mail (Supabase Auth OTP) ou Google (OAuth/PKCE).
   O código é gerado, enviado e conferido pelo servidor; o navegador
   nunca tem acesso a ele.
   ============================================================ */

const DEFAULT_SUFFIX = '@policiacivil.sp.gov.br';
const RESEND_WAIT_S = 60;

const $ = (id) => document.getElementById(id);

function normalizeEmail(raw) {
  let v = String(raw || '').trim().toLowerCase();
  if (v && !v.includes('@')) v += DEFAULT_SUFFIX;
  return v;
}

function showMsg(id, text, type = 'error') {
  const el = $(id);
  if (!el) return;
  el.textContent = text;
  el.className = `auth-msg ${type}`;
}
function hideMsg(id) { $(id)?.classList.add('hidden'); }

function setBusy(btn, busy, label) {
  if (!btn) return;
  if (busy) { btn.dataset.label = btn.textContent; btn.textContent = label; btn.disabled = true; }
  else { btn.textContent = btn.dataset.label || btn.textContent; btn.disabled = false; }
}

function switchPanel(panelId) {
  ['emailPanel', 'verifyPanel'].forEach(id => $(id)?.classList.toggle('hidden', id !== panelId));
  if (panelId === 'emailPanel') { stopCountdown(); $('loginEmail')?.focus(); }
  else $('otpCode')?.focus();
}

function friendlyError(err) {
  const m = String(err?.message || err || '').toLowerCase();
  if (m.includes('rate') || m.includes('seconds') || m.includes('security purposes'))
    return 'Muitas tentativas. Aguarde um minuto e tente novamente.';
  if (m.includes('expired') || m.includes('invalid') || m.includes('token'))
    return 'Código inválido ou expirado. Confira o e-mail mais recente ou peça um novo código.';
  if (m.includes('database error') || m.includes('institucion') || m.includes('gov.br'))
    return 'O código por e-mail é só para endereços .gov.br. Para outros e-mails, use “Continuar com Google”.';
  if (m.includes('signups not allowed')) return 'Cadastro de novos usuários desativado.';
  if (m.includes('fetch') || m.includes('network')) return 'Sem conexão com o servidor. Verifique sua internet.';
  return 'Não foi possível concluir o acesso. Tente novamente.';
}

// ── PASSO 1: pedir código ─────────────────────────────────────
async function requestCode(e) {
  e?.preventDefault();
  hideMsg('emailMsg');
  const email = normalizeEmail($('loginEmail').value);
  if (!Auth.emailPermitido(email)) {
    return showMsg('emailMsg', 'Informe um e-mail institucional válido (.gov.br).');
  }
  const btn = $('btnRequestCode');
  setBusy(btn, true, 'Enviando…');
  const { error } = await Auth.sendCode(email).catch(err => ({ error: err }));
  setBusy(btn, false);
  if (error) return showMsg('emailMsg', friendlyError(error));

  $('verifyEmailDisplay').textContent = email;
  $('otpCode').value = '';
  hideMsg('verifyMsg');
  switchPanel('verifyPanel');
  startCountdown();
}

// ── PASSO 2: validar código ───────────────────────────────────
async function verifyCode(e) {
  e?.preventDefault();
  hideMsg('verifyMsg');
  const token = $('otpCode').value.replace(/\D/g, '');
  if (token.length < 6) return showMsg('verifyMsg', 'Digite o código completo recebido por e-mail.');
  const email = $('verifyEmailDisplay').textContent;
  const btn = $('btnVerify');
  setBusy(btn, true, 'Verificando…');
  const { error } = await Auth.verifyCode(email, token).catch(err => ({ error: err }));
  if (error) { setBusy(btn, false); return showMsg('verifyMsg', friendlyError(error)); }
  window.location.replace('app.html');
}

async function resendCode() {
  const email = $('verifyEmailDisplay').textContent;
  if (!email) return switchPanel('emailPanel');
  const btn = $('btnResend');
  btn.disabled = true;
  const { error } = await Auth.sendCode(email).catch(err => ({ error: err }));
  btn.disabled = false;
  if (error) return showMsg('verifyMsg', friendlyError(error));
  showMsg('verifyMsg', 'Novo código enviado.', 'success');
  startCountdown();
}

// ── CONTAGEM PARA REENVIO ─────────────────────────────────────
let _timer = null;
function startCountdown() {
  clearInterval(_timer);
  let remaining = RESEND_WAIT_S;
  $('resendCountdown').classList.remove('hidden');
  $('btnResend').classList.add('hidden');
  const tick = () => {
    const m = Math.floor(remaining / 60), s = remaining % 60;
    $('resendTimer').textContent = `${m}:${String(s).padStart(2, '0')}`;
    if (remaining-- <= 0) stopCountdown();
  };
  tick();
  _timer = setInterval(tick, 1000);
}
function stopCountdown() {
  clearInterval(_timer);
  $('resendCountdown')?.classList.add('hidden');
  $('btnResend')?.classList.remove('hidden');
}

// ── GOOGLE ────────────────────────────────────────────────────
async function loginGoogle() {
  hideMsg('emailMsg');
  const btn = $('btnGoogle');
  btn.disabled = true;
  const { error } = await Auth.google().catch(err => ({ error: err }));
  if (error) { btn.disabled = false; showMsg('emailMsg', friendlyError(error)); }
}

// ── SESSÃO EXISTENTE / RETORNO DO GOOGLE ──────────────────────
async function checkExistingSession() {
  const params = new URLSearchParams(window.location.search + '&' + window.location.hash.slice(1));
  const oauthError = params.get('error_description') || params.get('error');
  const hasCode = params.has('code');
  if (hasCode) $('authLoading').classList.remove('hidden');

  try {
    const user = await Auth.user();
    if (user) {
      if (!Auth.acessoPermitido(user)) {
        await Auth.signOut();
        showMsg('emailMsg', `O acesso por código é exclusivo para e-mails .gov.br. Use o botão do Google para entrar com ${user.email}.`);
      } else {
        window.location.replace('app.html');
        return;
      }
    }
  } catch (err) {
    showMsg('emailMsg', friendlyError(err));
  }
  $('authLoading').classList.add('hidden');
  if (oauthError) showMsg('emailMsg', friendlyError(oauthError));
  if (hasCode || oauthError) history.replaceState(null, '', window.location.pathname);
}

// ── INIT ──────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  hydrateIcons();
  $('emailForm').addEventListener('submit', requestCode);
  $('verifyForm').addEventListener('submit', verifyCode);
  $('btnGoogle').addEventListener('click', loginGoogle);
  $('btnResend').addEventListener('click', resendCode);
  $('btnBack').addEventListener('click', () => switchPanel('emailPanel'));
  $('otpCode').addEventListener('input', (e) => {
    e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10);
  });
  $('loginEmail').addEventListener('input', (e) => {
    const v = e.target.value.trim();
    $('emailHint').textContent = v && !v.includes('@')
      ? `Será usado: ${normalizeEmail(v)}`
      : 'Digitando só o usuário, completamos com @policiacivil.sp.gov.br.';
  });
  checkExistingSession();
  setupInstallBanner();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
});

// ── PWA ───────────────────────────────────────────────────────
function setupInstallBanner() {
  let deferred = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    if (window.matchMedia('(max-width: 768px)').matches) $('installBanner').classList.remove('hidden');
  });
  $('btnInstall').addEventListener('click', async () => {
    if (!deferred) return;
    deferred.prompt();
    await deferred.userChoice.catch(() => {});
    deferred = null;
    $('installBanner').classList.add('hidden');
  });
  $('btnInstallClose').addEventListener('click', () => $('installBanner').classList.add('hidden'));
}
