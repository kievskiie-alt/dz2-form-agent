(() => {
  const form = document.getElementById('regForm');
  const statusEl = document.getElementById('formStatus');
  const submitBtn = document.getElementById('submitBtn');
  const tokenInput = document.getElementById('form_token');
  const eventSelect = document.getElementById('event');
  const messageInput = document.getElementById('message');
  const msgCount = document.getElementById('msgCount');

  const limits = { name: 80, email: 120, telegram: 64, message: 1000 };

  function setStatus(text, type) {
    statusEl.textContent = text;
    statusEl.className = 'form-status' + (type ? ' ' + type : '');
  }

  function setError(field, message) {
    const el = document.querySelector(`[data-error-for="${field}"]`);
    const input = form.elements.namedItem(field);
    if (el) el.textContent = message || '';
    if (input && input instanceof HTMLElement) {
      input.classList.toggle('has-error', Boolean(message));
    }
  }

  function clearErrors() {
    ['name', 'email', 'telegram', 'event', 'message'].forEach((f) => setError(f, ''));
  }

  function valueOf(name) {
    const el = form.elements.namedItem(name);
    return el ? String(el.value).trim() : '';
  }

  function validate() {
    clearErrors();
    let ok = true;
    const name = valueOf('name');
    const email = valueOf('email');
    const telegram = valueOf('telegram');
    const event = valueOf('event');
    const message = valueOf('message');

    if (name.length < 2) { setError('name', 'Укажите имя (минимум 2 символа).'); ok = false; }
    else if (name.length > limits.name) { setError('name', 'Слишком длинное имя.'); ok = false; }

    if (!email) { setError('email', 'Email обязателен.'); ok = false; }
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setError('email', 'Проверьте формат email.'); ok = false; }
    else if (email.length > limits.email) { setError('email', 'Слишком длинный email.'); ok = false; }

    const tg = telegram ? (telegram.startsWith('@') ? telegram : '@' + telegram) : '';
    if (tg && !/^@[A-Za-z0-9_]{3,32}$/.test(tg)) {
      setError('telegram', 'Формат: @username (латиница, цифры, подчёркивание).');
      ok = false;
    }

    if (!event) { setError('event', 'Выберите мероприятие.'); ok = false; }

    if (message.length < 5) { setError('message', 'Напишите пару слов (минимум 5 символов).'); ok = false; }
    else if (message.length > limits.message) { setError('message', 'Сообщение слишком длинное.'); ok = false; }

    return ok;
  }

  function updateCounter() {
    msgCount.textContent = String(messageInput.value.length);
  }

  async function loadConfig() {
    try {
      const res = await fetch('/api/form-config', { headers: { 'Accept': 'application/json' } });
      if (!res.ok) throw new Error('config load failed');
      const cfg = await res.json();
      tokenInput.value = cfg.token || '';

      // Populate events from server (source of truth)
      while (eventSelect.options.length > 1) eventSelect.remove(1);
      (cfg.events || []).forEach((ev) => {
        const opt = document.createElement('option');
        opt.value = ev;
        opt.textContent = ev;
        eventSelect.appendChild(opt);
      });
    } catch (err) {
      setStatus('Не удалось загрузить форму. Обновите страницу.', 'error');
      submitBtn.disabled = true;
    }
  }

  form.addEventListener('input', (e) => {
    const target = e.target;
    if (target && target.name) setError(target.name, '');
    if (target === messageInput) updateCounter();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    setStatus('', '');
    if (!validate()) {
      setStatus('Проверьте выделенные поля.', 'error');
      return;
    }

    submitBtn.disabled = true;
    submitBtn.querySelector('.btn-text').textContent = 'Отправляем...';

    try {
      const formData = new FormData(form);
      const res = await fetch('/api/submit', {
        method: 'POST',
        body: formData,
        headers: { 'Accept': 'application/json' },
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data && data.detail ? data.detail : 'Ошибка отправки. Попробуйте ещё раз.';
        setStatus(msg, 'error');
        return;
      }

      form.reset();
      updateCounter();
      clearErrors();
      await loadConfig(); // refresh token for next submission
      setStatus('Заявка отправлена. Агент уже получил ваш ответ.', 'success');
    } catch (err) {
      setStatus('Сеть недоступна или сервер не отвечает. Попробуйте ещё раз.', 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.querySelector('.btn-text').textContent = 'Отправить заявку';
    }
  });

  updateCounter();
  loadConfig();
})();
