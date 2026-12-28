const form = document.querySelector('#contact-form');
const send = document.querySelector('#contact-send');
const verify = document.querySelector('#contact-verify');
const status = document.querySelector('#contact-status');
const alert = document.querySelector('#contact-error');
const fields = [...form.querySelectorAll('[required]')];
const captcha = /captcha|human verification/i;

function setFieldError(field, message = '') {
  document.getElementById(field.getAttribute('aria-describedby')).textContent = message;
  if (message) field.setAttribute('aria-invalid', 'true');
  else field.removeAttribute('aria-invalid');
}

form.addEventListener('invalid', ({ target }) => {
  status.textContent = '';
  setFieldError(target, target.validationMessage);
}, true);

form.addEventListener('input', ({ target }) => {
  if (fields.includes(target)) setFieldError(target);
  status.textContent = '';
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
    alert.textContent = 'A spam check is required. Your entries will stay here while you verify in a new tab.';
    verify.hidden = false;
    return;
  }
  if (response.ok && !result?.error && !errors.length
    && (result?.ok === true || typeof result?.next === 'string')) {
    form.reset();
    status.textContent = 'Thanks. Your message was sent.';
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
  if (event.submitter === verify) {
    alert.textContent = '';
    status.textContent = 'Finish the spam check in the new tab. When that tab confirms submission, you can close it.';
    return;
  }
  event.preventDefault();
  if (send.disabled) return;

  status.textContent = '';
  alert.textContent = '';
  verify.hidden = true;
  const emptyFields = fields.filter(({ value }) => !value.trim());
  if (emptyFields.length) {
    for (const field of emptyFields) setFieldError(field, 'Please fill out this field.');
    alert.textContent = 'Complete the required fields to send your message.';
    emptyFields[0].focus();
    return;
  }

  const body = new FormData(form);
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
  }
  firstInvalid?.focus();
});
