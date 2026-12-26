/* =========================================================================
   Sri Keerthana High School — Main App Controller, Auth & Frosted Glass Login
   ========================================================================= */

window.App = (function () {
  const { esc, fmtDateTime, toast, showModal, icons } = window.Utils;

  let currentUser = null;
  let schoolSettings = {
    school_name: "Sri Keerthana High School",
    school_subtitle: "English Medium • Knowledge Is Power",
    academic_year: "2026-27",
  };
  let activeTab = "";
  let lastBackupAt = "";

  function getUser() { return currentUser; }
  function getSettings() { return schoolSettings; }
  function setSettings(s) {
    schoolSettings = s || schoolSettings;
    const yrEl = document.getElementById("topbar-year");
    if (yrEl) yrEl.textContent = schoolSettings.academic_year || "";
    const nmEl = document.getElementById("topbar-school-name");
    if (nmEl) nmEl.textContent = schoolSettings.school_name || "Sri Keerthana High School";
  }
  function updateAcademicYear(y) {
    schoolSettings.academic_year = y;
    const yrEl = document.getElementById("topbar-year");
    if (yrEl) yrEl.textContent = y;
  }

  function getRoleModule() {
    if (!currentUser) return null;
    if (currentUser.role === "admin") return window.AdminModule;
    if (currentUser.role === "editor") return window.EditorModule;
    return window.AccountantModule;
  }

  async function init() {
    try {
      const pub = await API.get("/api/public/school");
      schoolSettings = { ...schoolSettings, ...pub };
    } catch (_) {}

    if (API.getToken()) {
      try {
        const me = await API.get("/api/auth/me");
        currentUser = me.user;
        schoolSettings = me.settings || schoolSettings;
        lastBackupAt = me.last_backup_at || "";
        renderAppShell();
        return;
      } catch (_) {
        API.setToken("");
      }
    }
    renderLoginPage();
  }

  function onUnauthorized() {
    currentUser = null;
    renderLoginPage();
  }

  // -----------------------------------------------------------------------
  // LOGIN PAGE (Matches uploaded campus frosted-glass design reference)
  // -----------------------------------------------------------------------
  function renderLoginPage(errorMsg = "") {
    const app = document.getElementById("app");
    app.innerHTML = `
      <div class="login-page">
        <div class="login-brand-top">
          <img src="/assets/school-logo.jpg" alt="Sri Keerthana High School Logo" class="login-brand-logo" />
          <div>
            <div class="login-brand-title">${esc(schoolSettings.school_name || "Sri Keerthana High School")}</div>
            <div class="login-brand-sub">Fee Billing &amp; Management Portal &bull; Nursery to 10th Class</div>
          </div>
        </div>

        <div class="login-card">
          <h1>Staff Login</h1>
          ${errorMsg ? `<div class="login-error">${esc(errorMsg)}</div>` : ""}

          <form id="login-form" autocomplete="on">
            <div class="login-field">
              <svg class="field-icon" viewBox="0 0 24 24" fill="currentColor"><path d="M12 12a5 5 0 100-10 5 5 0 000 10zm0 2c-5.33 0-8 2.67-8 5v1h16v-1c0-2.33-2.67-5-8-5z"/></svg>
              <input type="text" id="login-user" name="username" placeholder="User Name" required autocomplete="username" />
            </div>

            <div class="login-field">
              <svg class="field-icon" viewBox="0 0 24 24" fill="currentColor"><path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1s3.1 1.39 3.1 3.1v2z"/></svg>
              <input type="password" id="login-pass" name="password" placeholder="Password" required autocomplete="current-password" />
              <button type="button" class="pw-toggle" id="pw-toggle" title="Show/Hide Password" aria-label="Toggle password visibility">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
              </button>
            </div>

            <div class="login-actions-row">
              <span style="font-size:12px;opacity:0.9;">Academic Year ${esc(schoolSettings.academic_year || "2026-27")}</span>
              <button type="submit" id="login-submit" class="login-btn">
                Login
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="9"/><path d="M10 8l4 4-4 4"/></svg>
              </button>
            </div>
          </form>

          <div class="login-role-pills">
            <div class="login-role-label">Quick Select Staff Account</div>
            <div class="role-pill-grid">
              <button type="button" class="role-pill" data-u="admin" data-p="admin123">Principal (Admin)</button>
              <button type="button" class="role-pill" data-u="editor" data-p="editor123">Editor (Students)</button>
              <button type="button" class="role-pill" data-u="accountant1" data-p="acc123">Accountant 1</button>
              <button type="button" class="role-pill" data-u="accountant2" data-p="acc234">Accountant 2</button>
            </div>
          </div>

          <div class="login-forgot">
            <strong>Forgot your password ?</strong>
            no worries, <button type="button" class="login-help-btn" id="login-help-btn">click here</button> for account help.
          </div>
        </div>

        <div class="login-footer">
          Copyright &copy; 2026 ${esc(schoolSettings.school_name || "Sri Keerthana High School")}<br/>
          All rights reserved.
        </div>
      </div>
    `;

    const uInput = document.getElementById("login-user");
    const pInput = document.getElementById("login-pass");
    const toggle = document.getElementById("pw-toggle");
    toggle.onclick = () => {
      pInput.type = pInput.type === "password" ? "text" : "password";
    };

    document.querySelectorAll(".role-pill").forEach((pill) => {
      pill.onclick = () => {
        uInput.value = pill.dataset.u;
        pInput.value = pill.dataset.p;
        uInput.focus();
      };
    });

    document.getElementById("login-help-btn").onclick = () => {
      showModal({
        title: "Staff Login Help & Password Reset",
        bodyHtml: `
          <p style="margin-top:0;">If you forgot your password, please contact the <strong>Principal (Admin)</strong> to reset it from <em>Settings &amp; Audit &rarr; Staff Login Accounts</em>.</p>
          <table class="data-table">
            <thead><tr><th>Role</th><th>Username</th><th>Default Password</th></tr></thead>
            <tbody>
              <tr><td><strong>Principal / Admin</strong></td><td><code>admin</code></td><td><code>admin123</code></td></tr>
              <tr><td><strong>Editor (Student Records)</strong></td><td><code>editor</code></td><td><code>editor123</code></td></tr>
              <tr><td><strong>Accountant 1</strong></td><td><code>accountant1</code></td><td><code>acc123</code></td></tr>
              <tr><td><strong>Accountant 2</strong></td><td><code>accountant2</code></td><td><code>acc234</code></td></tr>
            </tbody>
          </table>
          <div class="form-hint mt-2">Recommended: Change default passwords after first login inside the Admin Settings panel.</div>
        `,
        footerHtml: `<button class="btn btn-primary" onclick="Utils.closeModal()">Close</button>`,
      });
    };

    document.getElementById("login-form").onsubmit = async (e) => {
      e.preventDefault();
      const btn = document.getElementById("login-submit");
      btn.disabled = true;
      try {
        const res = await API.post("/api/auth/login", {
          username: uInput.value.trim(),
          password: pInput.value,
        });
        API.setToken(res.token);
        currentUser = res.user;
        schoolSettings = res.settings || schoolSettings;
        lastBackupAt = schoolSettings.last_backup_at || "";
        activeTab = "";
        toast(`Welcome, ${currentUser.display_name}!`, "success");
        renderAppShell();
      } catch (err) {
        renderLoginPage(err.message);
      }
    };
  }

  // -----------------------------------------------------------------------
  // AUTHENTICATED APP SHELL
  // -----------------------------------------------------------------------
  function renderAppShell() {
    const mod = getRoleModule();
    const tabs = mod.getTabs();
    if (!activeTab || !tabs.some((t) => t.id === activeTab)) {
      activeTab = tabs[0].id;
    }
    const initials = (currentUser.display_name || currentUser.username).slice(0, 2).toUpperCase();
    const canDownloadBackup = currentUser.role === "admin" || currentUser.role === "accountant";

    document.getElementById("app").innerHTML = `
      <div class="app-shell">
        <header class="topbar">
          <div class="topbar-inner">
            <div class="brand-group">
              <img src="/assets/school-logo.jpg" alt="Logo" class="brand-logo" />
              <div class="brand-text">
                <h1 id="topbar-school-name">${esc(schoolSettings.school_name || "Sri Keerthana High School")}</h1>
                <div class="brand-meta">
                  <span>Fee Billing &amp; Management</span>
                  <span class="year-pill" id="topbar-year">${esc(schoolSettings.academic_year || "2026-27")}</span>
                </div>
              </div>
            </div>

            <div class="topbar-right">
              ${canDownloadBackup ? `
                <button class="backup-chip" id="topbar-backup-btn" title="Last backup: ${esc(fmtDateTime(lastBackupAt))}">
                  ${icons.sheet}
                  <span>Excel Backup</span>
                </button>
              ` : ""}

              <div class="user-chip">
                <div class="user-avatar">${esc(initials)}</div>
                <div class="user-info">
                  <div class="name">${esc(currentUser.display_name)}</div>
                  <div class="role">${esc(currentUser.role)} &bull; ${esc(currentUser.username)}</div>
                </div>
              </div>

              <button class="btn btn-sm btn-soft-danger" id="btn-logout">${icons.logout} Logout</button>
            </div>
          </div>
        </header>

        <nav class="subnav" aria-label="Role navigation">
          <div class="subnav-inner" id="subnav-tabs">
            ${tabs.map((t) => `
              <button type="button" class="nav-tab ${t.id === activeTab ? "active" : ""}" data-tab="${esc(t.id)}">
                ${t.icon} <span>${esc(t.label)}</span>
              </button>
            `).join("")}
          </div>
        </nav>

        <main class="main-content" id="tab-content"></main>
      </div>
    `;

    const bBtn = document.getElementById("topbar-backup-btn");
    if (bBtn) bBtn.onclick = downloadExcelBackup;

    document.getElementById("btn-logout").onclick = logout;
    document.querySelectorAll("#subnav-tabs .nav-tab").forEach((b) => {
      b.onclick = () => switchTab(b.dataset.tab);
    });

    mod.render(document.getElementById("tab-content"), activeTab);
  }

  function switchTab(tabId) {
    activeTab = tabId;
    document.querySelectorAll("#subnav-tabs .nav-tab").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === tabId);
    });
    const mod = getRoleModule();
    if (mod) mod.render(document.getElementById("tab-content"), tabId);
  }

  async function refreshBackupChip() {
    try {
      const st = await API.get("/api/backup/status");
      lastBackupAt = st.last_backup_at || "";
      const el = document.getElementById("topbar-backup-btn");
      if (el) el.title = `Last Excel backup: ${fmtDateTime(lastBackupAt)}`;
    } catch (_) {}
  }

  function downloadExcelBackup() {
    toast("Downloading latest 4-sheet Excel backup (.xlsx)...", "success");
    window.open("/api/backup/download", "_blank");
  }

  async function logout() {
    try { await API.post("/api/auth/logout", {}); } catch (_) {}
    API.setToken("");
    currentUser = null;
    activeTab = "";
    renderLoginPage();
  }

  return { init, onUnauthorized, getUser, getSettings, setSettings, updateAcademicYear, switchTab, refreshBackupChip, downloadExcelBackup, logout };
})();

document.addEventListener("DOMContentLoaded", () => window.App.init());
