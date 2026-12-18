// reader.js
// Load with <script src="reader.js" defer></script>. Keep #status outside #signup and #reader.
// The shell's CSP needs connect-src for the backend origin.
(() => {
  "use strict";

  const backend = document.querySelector('meta[name="guide-backend"]').content.replace(/\/+$/, "");
  const form = document.querySelector("#signup");
  const email = document.querySelector("#email");
  const status = document.querySelector("#status");
  const reader = document.querySelector("#reader");
  const sections = document.querySelector("#sections");
  const pdfControl = document.querySelector("#pdf");
  const submits = form.querySelectorAll('button, input[type="submit"]');
  let saving = false;
  let downloading = false;

  reader.hidden = true;
  status.setAttribute("aria-live", "polite");

  function request(path, options = {}) {
    return fetch(backend + path, {
      ...options,
      credentials: "include",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(44000),
    });
  }

  async function loadReader() {
    const response = await request("/reader");
    if (!response.ok) return false;
    const data = await response.json();
    if (!Array.isArray(data.paragraphs) || data.paragraphs.length === 0) return false;

    const fragment = document.createDocumentFragment();
    for (const item of data.paragraphs) {
      const section = document.createElement("section");
      if (item.heading) {
        const heading = document.createElement("h2");
        heading.textContent = item.heading;
        section.append(heading);
      }
      const body = document.createElement("p");
      body.textContent = item.body;
      body.style.whiteSpace = "pre-line";
      section.append(body);
      fragment.append(section);
    }
    sections.replaceChildren(fragment);
    reader.hidden = false;
    form.hidden = true;
    return true;
  }

  function setSaving(value) {
    saving = value;
    submits.forEach((button) => { button.disabled = value; });
    form.setAttribute("aria-busy", String(value));
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (saving) return;
    email.value = email.value.trim();
    if (!email.value || !email.checkValidity()) {
      status.textContent = "Enter a valid email address.";
      email.focus();
      return;
    }

    setSaving(true);
    status.textContent = "Saving…";
    try {
      const response = await request("/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.value }),
      });
      const result = response.ok ? await response.json() : null;
      if (result?.saved !== true) {
        status.textContent = response.status === 400
          ? "That email address wasn’t accepted."
          : "We couldn’t save your signup. Please try again.";
        return;
      }
      email.value = "";
      status.textContent = (await loadReader())
        ? ""
        : "Your signup was saved, but the guide didn’t load. Please reload the page.";
    } catch {
      status.textContent = "Something went wrong. Please try again.";
    } finally {
      setSaving(false);
    }
  });

  pdfControl.addEventListener("click", async (event) => {
    event.preventDefault();
    if (downloading) return;
    downloading = true;
    pdfControl.setAttribute("aria-disabled", "true");
    status.textContent = "Preparing your PDF…";
    try {
      const response = await request("/pdf");
      if (response.status === 401) {
        reader.hidden = true;
        sections.replaceChildren();
        form.hidden = false;
        status.textContent = "Your session expired. Please sign up again.";
        return;
      }
      if (!response.ok || !response.headers.get("Content-Type")?.startsWith("application/pdf")) {
        throw new Error("download_failed");
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = /*guide-filename-whitelist*/(function(){var n=document.getElementById("pdf"),f=n&&n.getAttribute("data-filename");return ["mixed-signals-guide.pdf","almost-relationship-guide.pdf"].indexOf(f)>-1?f:"mixed-signals-guide.pdf";})();
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      status.textContent = "";
    } catch {
      status.textContent = "The PDF didn’t download. Please try again.";
    } finally {
      downloading = false;
      pdfControl.removeAttribute("aria-disabled");
    }
  });

  // Restores the guide after a reload while the session cookie is still valid.
  loadReader().catch(() => {});
})();
