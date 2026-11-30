(() => {
  'use strict';
  const form = document.getElementById('guest-form');
  const status = document.getElementById('form-status');
  const submit = document.getElementById('rsvp-submit');
  const conditionalFields = ['drinks-fieldset', 'hookah-fieldset'].map(id => document.getElementById(id));
  let pending = null;
  let requestId = '';
  let fingerprint = '';
  function updateAttendance() {
    const declined = form.elements.attendance.value === 'К сожалению, не смогу';
    conditionalFields.forEach(fieldset => { fieldset.hidden = declined; fieldset.disabled = declined; });
  }
  form.addEventListener('change', updateAttendance);
  form.elements.name.addEventListener('input', () => form.elements.name.setCustomValidity(''));
  function finish(ok, message) {
    if (!pending) return;
    clearTimeout(pending.timer);
    const oldTransport = pending;
    pending = null;
    oldTransport.form.remove();
    oldTransport.frame.remove();
    submit.disabled = false;
    submit.textContent = 'Отправить ответ';
    form.removeAttribute('aria-busy');
    form.querySelectorAll('input').forEach(input => { input.disabled = false; });
    updateAttendance();
    status.textContent = message;
    status.classList.toggle('is-error', !ok);
    if (ok) {
      form.hidden = true;
      const success = document.getElementById('rsvp-success');
      success.hidden = false;
      success.focus();
    }
  }
  window.addEventListener('message', event => {
    if (!pending) return;
    let origin;
    try { origin = new URL(event.origin); } catch { return; }
    const googleOrigin = origin.protocol === 'https:' &&
      (origin.hostname === 'script.google.com' || origin.hostname === 'script.googleusercontent.com' || origin.hostname.endsWith('.googleusercontent.com'));
    const result = event.data;
    if (!googleOrigin || !result || result.type !== 'valentina-rsvp-result' || result.requestId !== pending.requestId) return;
    finish(result.ok === true, result.ok === true ? 'Спасибо! Ваш ответ сохранён.' : 'Не удалось отправить ответ. Пожалуйста, попробуйте ещё раз.');
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (pending || !form.reportValidity()) return;
    const data = new FormData(form);
    const name = String(data.get('name') || '').trim();
    if (!name) {
      form.elements.name.setCustomValidity('Пожалуйста, введите имя и фамилию.');
      form.reportValidity();
      return;
    }
    data.set('name', name);
    let endpoint;
    try {
      endpoint = new URL((window.INVITATION_CONFIG || {}).rsvpEndpoint);
      if (endpoint.origin !== 'https://script.google.com' || !/^\/macros\/s\/[\w-]+\/exec$/.test(endpoint.pathname)) throw new Error('Invalid endpoint');
    } catch {
      status.textContent = 'Отправка временно недоступна. Свяжитесь с Валентиной по номеру, указанному ниже.';
      status.classList.add('is-error');
      return;
    }
    const nextFingerprint = JSON.stringify(Array.from(data.entries()));
    if (fingerprint !== nextFingerprint || !requestId) {
      requestId = window.crypto?.randomUUID ? window.crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
      fingerprint = nextFingerprint;
    }
    data.set('requestId', requestId);
    const frame = document.createElement('iframe');
    frame.name = `rsvp-${requestId}`;
    frame.title = 'Подтверждение отправки анкеты';
    frame.hidden = true;
    const transport = document.createElement('form');
    transport.method = 'POST';
    transport.action = endpoint.href;
    transport.target = frame.name;
    transport.hidden = true;
    for (const [key, value] of data.entries()) {
      const input = document.createElement('input');
      input.type = 'hidden'; input.name = key; input.value = String(value);
      transport.appendChild(input);
    }
    document.body.append(frame, transport);
    status.textContent = 'Отправляем ваш ответ…';
    status.classList.remove('is-error');
    submit.disabled = true;
    submit.textContent = 'Отправляем…';
    form.setAttribute('aria-busy', 'true');
    form.querySelectorAll('input').forEach(input => { input.disabled = true; });
    pending = { requestId, form: transport, frame,
      timer: setTimeout(() => finish(false, 'Не удалось получить подтверждение отправки. Попробуйте ещё раз или свяжитесь с Валентиной.'), 30000) };
    transport.submit();
  });
  updateAttendance();
})();
