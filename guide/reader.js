// reader.js
// Load with <script src="reader.js" defer></script>. Keep #status outside #signup and #reader.
// Emails are saved to Google Sheets through a Google Apps Script web app (see google-apps-script.gs).
// If the page has a Content-Security-Policy, connect-src must allow https://script.google.com and https://script.googleusercontent.com.
(() => {
  "use strict";

  // Paste your Apps Script Web App URL here (it ends with /exec).
  const SHEET_URL = "https://script.google.com/macros/s/AKfycbw_btSpZ-zjNjrBtRHCkt5N4MuLFeoOQui-5KFQPATML7QahFLBvFHJbGjgc3ty4njKpA/exec";

  // Optional: only needed if the guide text / PDF still come from a backend.
  const backendMeta = document.querySelector('meta[name="guide-backend"]');
  const backend = backendMeta ? backendMeta.content.replace(/\/+$/, "") : "";
  const form = document.querySelector("#signup");
  const email = document.querySelector("#email");
  const status = document.querySelector("#status");
  const reader = document.querySelector("#reader");
  const sections = document.querySelector("#sections");
  const pdfControl = document.querySelector("#pdf");
  const submits = form.querySelectorAll('button, input[type="submit"]');
  let saving = false;
  let downloading = false;

  const guide = form.dataset.guide
    || location.pathname.replace(/\/index\.html$/, "").replace(/\/+$/, "").split("/").pop()
    || "guide";
  const unlockKey = "mho-unlocked:" + guide;
  const isUnlocked = () => { try { return localStorage.getItem(unlockKey) === "1"; } catch { return false; } };
  const rememberUnlock = () => { try { localStorage.setItem(unlockKey, "1"); } catch {} };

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

  function showReader() {
    reader.hidden = false;
    form.hidden = true;
  }

  async function loadReader() {
    if (backend) {
      try {
        const response = await request("/reader");
        if (response.ok) {
          const data = await response.json();
          if (Array.isArray(data.paragraphs) && data.paragraphs.length > 0) {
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
            showReader();
            return true;
          }
        }
      } catch {}
    }
    // Guide text that is already inside the page
    if (sections.children.length > 0 || sections.textContent.trim()) {
      showReader();
      return true;
    }
    return false;
  }

  async function saveToSheet(address) {
    // text/plain keeps this a "simple" request, so the browser skips the CORS preflight Apps Script can't answer.
    const response = await fetch(SHEET_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ email: address, guide, page: location.href }),
      cache: "no-store",
      signal: AbortSignal.timeout(44000),
    });
    return response.json();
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

    if (SHEET_URL.includes("PASTE_YOUR")) {
      status.textContent = "Email saving isn’t set up yet.";
      return;
    }

    setSaving(true);
    status.textContent = "Saving…";
    try {
      const result = await saveToSheet(email.value);
      if (result?.saved !== true) {
        status.textContent = result?.error === "invalid_email"
          ? "That email address wasn’t accepted."
          : "We couldn’t save your signup. Please try again.";
        return;
      }
      email.value = "";
      rememberUnlock();
      status.textContent = (await loadReader())
        ? ""
        : "Your signup was saved, but the guide didn’t load. Please reload the page.";
    } catch {
      status.textContent = "Something went wrong. Please try again.";
    } finally {
      setSaving(false);
    }
  });

  if (pdfControl && backend) pdfControl.addEventListener("click", async (event) => {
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

  // Restores the guide after a reload for visitors who already signed up on this browser.
  if (isUnlocked() || backend) loadReader().catch(() => {});
})();
