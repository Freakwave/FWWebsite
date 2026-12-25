import '@fontsource-variable/nunito';
import 'altcha';
import 'altcha/i18n/de';

const form = document.getElementById('contact-form');
const statusEl = document.getElementById('contact-status');
const submitBtn = document.getElementById('contact-submit');
const widget = document.querySelector('altcha-widget');

function setStatus(message, type = 'info') {
  if (!statusEl) return;
  statusEl.textContent = message;
  statusEl.dataset.state = type;
  statusEl.hidden = !message;
}

if (form) {
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    setStatus('');

    const formData = new FormData(form);
    const payload = {
      name: String(formData.get('name') ?? '').trim(),
      email: String(formData.get('email') ?? '').trim(),
      message: String(formData.get('message') ?? '').trim(),
      website: String(formData.get('website') ?? ''),
      altcha: String(formData.get('altcha') ?? ''),
    };

    if (!payload.name || !payload.email || !payload.message) {
      setStatus('Bitte fülle alle Pflichtfelder aus.', 'error');
      return;
    }

    if (!payload.altcha) {
      setStatus('Bitte bestätige zuerst die Bot-Prüfung.', 'error');
      return;
    }

    if (submitBtn) submitBtn.disabled = true;
    setStatus('Nachricht wird gesendet …', 'pending');

    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        setStatus(result.error || 'Die Nachricht konnte leider nicht gesendet werden.', 'error');
        widget?.reset?.();
        return;
      }

      form.reset();
      widget?.reset?.();
      setStatus('Vielen Dank! Deine Nachricht wurde gesendet.', 'success');
    } catch {
      setStatus('Verbindungsfehler. Bitte versuche es später erneut.', 'error');
      widget?.reset?.();
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });
}
