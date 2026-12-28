const form = document.querySelector('#contact-form');
const send = document.querySelector('#contact-send');
const turnstileContainer = document.querySelector('#contact-turnstile');
const status = document.querySelector('#contact-status');
const alert = document.querySelector('#contact-error');
const fields = [...form.querySelectorAll('[required]')];
const captcha = /captcha|turnstile|human verification/i;
let widget;
let verificationError = '';
let messageSent = false;

function resetVerification() {
  if (widget !== undefined) window.turnstile.reset(widget);
}

function loadVerification() {
  const script = document.createElement('script');
  script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=renderContactTurnstile';
  script.async = true;
  const showError = (code) => {
    if (messageSent) return;
    verificationError = String(code) === '110200'
      ? 'The spam check is unavailable on this site address.'
      : 'The spam check couldn’t load. Check whether your browser blocked it.';
    alert.textContent = verificationError;
  };
  script.addEventListener('error', () => showError());
  window.renderContactTurnstile = () => {
    widget = window.turnstile.render(turnstileContainer, {
      sitekey: turnstileContainer.dataset.sitekey,
      size: turnstileContainer.clientWidth < 300 ? 'compact' : 'flexible',
      theme: 'auto',
      appearance: 'interaction-only',
      callback: () => {
        if (messageSent) return;
        const previousError = verificationError;
        verificationError = '';
        if (previousError && alert.textContent === previousError) alert.textContent = '';
        if (alert.dataset.verification === 'waiting') {
          alert.textContent = '';
          delete alert.dataset.verification;
          status.textContent = 'Spam check complete. You can send your message.';
        }
      },
      'error-callback': showError,
    });
  };
  document.head.append(script);
}

function setFieldError(field, message = '') {
  document.getElementById(field.getAttribute('aria-describedby')).textContent = message;
  if (message) field.setAttribute('aria-invalid', 'true');
  else field.removeAttribute('aria-invalid');
}

status.addEventListener('animationend', (event) => {
  if (event.animationName !== 'contact-success-fade') return;
  status.textContent = '';
  status.classList.remove('contact-success');
});

form.addEventListener('invalid', ({ target }) => {
  if (messageSent) return;
  status.textContent = '';
  setFieldError(target, target.validationMessage);
}, true);

function startAnotherMessage() {
  if (!messageSent) return;
  messageSent = false;
  status.classList.remove('contact-success');
  resetVerification();
}

form.addEventListener('input', ({ target }) => {
  if (!fields.includes(target)) return;
  setFieldError(target);
  status.textContent = '';
  startAnotherMessage();
});

async function displayResult(response) {
  const text = await response.text();
  let result;
  try {
    result = JSON.parse(text);
  } catch {
    // A gateway or hosted verification page can return HTML.
  }
  const errors = Array.isArray(result?.errors) ? result.errors.filter(Boolean) : [];
  const needsVerification = captcha.test(result?.error ?? '')
    || errors.some(({ code, field, message }) => captcha.test(`${code} ${field} ${message}`))
    || (response.redirected && captcha.test(response.url))
    || (!result && /(?:g-recaptcha|h-captcha|cf-turnstile)/i.test(text));
  if (response.status === 429) {
    alert.textContent = 'Too many messages were sent. Please wait and try again.';
    return;
  }
  if (needsVerification) {
    alert.textContent = 'The spam check was rejected. Please try sending again once verification is ready.';
    return;
  }
  if (response.ok && !result?.error && !errors.length
    && (result?.ok === true || typeof result?.next === 'string')) {
    messageSent = true;
    form.reset();
    alert.textContent = '';
    status.classList.add('contact-success');
    status.textContent = 'Thank you! Your message has been sent.';
    return;
  }
  let firstInvalid;
  for (const error of errors) {
    const field = fields.find(({ name }) => name === error.field);
    if (!field || typeof error.message !== 'string') continue;
    setFieldError(field, error.message);
    firstInvalid ??= field;
  }
  alert.textContent = firstInvalid
    ? 'Check the highlighted fields and try again.'
    : 'Your message couldn’t be sent. Please try again.';
  return firstInvalid;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (send.disabled) return;

  status.textContent = '';
  alert.textContent = '';
  delete alert.dataset.verification;
  const emptyFields = fields.filter(({ value }) => !value.trim());
  if (emptyFields.length) {
    for (const field of emptyFields) setFieldError(field, 'Please fill out this field.');
    alert.textContent = 'Complete the required fields to send your message.';
    emptyFields[0].focus();
    return;
  }

  startAnotherMessage();
  const responseToken = widget === undefined ? '' : window.turnstile.getResponse(widget);
  if (!responseToken) {
    if (verificationError) {
      alert.textContent = verificationError;
    } else {
      alert.dataset.verification = 'waiting';
      alert.textContent = 'Wait for the spam check to complete, then send your message again.';
    }
    return;
  }

  const body = new FormData(form);
  body.set('cf-turnstile-response', responseToken);
  send.disabled = true;
  for (const field of fields) field.readOnly = true;
  status.textContent = 'Sending…';

  let firstInvalid;
  try {
    const response = await fetch(form.action, {
      method: 'POST',
      headers: { Accept: 'application/json' },
      body,
      signal: AbortSignal.timeout(20000),
    });
    status.textContent = '';
    firstInvalid = await displayResult(response);
  } catch {
    status.textContent = '';
    alert.textContent = 'The form service couldn’t be reached. Please try again.';
  } finally {
    send.disabled = false;
    for (const field of fields) field.readOnly = false;
    if (!messageSent) resetVerification();
  }
  firstInvalid?.focus();
});

send.disabled = false;
loadVerification();
