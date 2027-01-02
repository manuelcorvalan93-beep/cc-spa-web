(() => {
  "use strict";
  const form = document.getElementById("contact-form");
  if (!form) return;
  const button = form.querySelector('button[type="submit"]');
  const feedback = document.getElementById("form-feedback");
  if (!button || !feedback) return;

  let sending = false;
  function show(message, state) {
    feedback.textContent = message;
    feedback.dataset.state = state;
  }
  function resetVerification() {
    try { window.turnstile?.reset(".cf-turnstile"); } catch (_) {}
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (sending || !form.reportValidity()) return;
    const fields = new FormData(form);
    const token = String(fields.get("cf-turnstile-response") || "");
    if (!token) {
      show("Completa la verificación de seguridad antes de enviar. Si no aparece, recarga la página o usa el correo de contacto.", "error");
      return;
    }

    const body = new URLSearchParams();
    for (const key of ["name", "email", "message", "_honey", "cf-turnstile-response"]) {
      body.set(key, String(fields.get(key) || ""));
    }

    sending = true;
    button.disabled = true;
    form.setAttribute("aria-busy", "true");
    show("Enviando tu consulta…", "pending");
    try {
      const response = await fetch(form.action, {
        method: "POST",
        body,
        credentials: "omit",
        redirect: "error",
        cache: "no-store"
      });
      const result = await response.json();
      if (response.ok && result.ok === true) {
        form.reset();
        show("Tu consulta fue enviada. Gracias por contactarnos.", "success");
      } else {
        show(typeof result.message === "string" ? result.message : "No pudimos enviar tu consulta. Intenta nuevamente o usa el correo de contacto.", "error");
      }
    } catch (_) {
      show("No pudimos confirmar el envío. Puedes escribir a contacto@cycindustrialspa.cl o usar WhatsApp.", "error");
    } finally {
      resetVerification();
      sending = false;
      button.disabled = false;
      form.removeAttribute("aria-busy");
    }
  });
  button.disabled = false;
})();
