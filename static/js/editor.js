/* =========================================================================
   Editor Dashboard — Student Master Data Entry, Editing & Archiving
   ========================================================================= */

window.EditorModule = (function () {
  const { esc, fmtINR, statusBadge, toast, showModal, confirmDialog, icons } = window.Utils;

  const TABS = [
    { id: "add", label: "Add New Student", icon: icons.userPlus },
    { id: "manage", label: "Manage / Remove Students", icon: icons.users },
  ];

  let state = {
    tab: "add",
    classes: [],
    routes: [],
    statusFilter: "Active",
    classFilter: "",
    query: "",
  };

  function getTabs() {
    return TABS;
  }

  async function render(container, tabId) {
    if (tabId) state.tab = tabId;
    try {
      const [classes, routes] = await Promise.all([
        API.get("/api/classes"),
        API.get("/api/routes"),
      ]);
      state.classes = classes;
      state.routes = routes;
      if (state.tab === "manage") await renderManageStudents(container);
      else await renderAddStudent(container);
    } catch (err) {
      container.innerHTML = `<div class="alert alert-danger">${esc(err.message)}</div>`;
    }
  }

  async function renderAddStudent(container) {
    const classOptions = state.classes
      .map((c) => `<option value="${c.id}" data-fee="${c.tuition_fee}">${esc(c.name)} (${esc(fmtINR(c.tuition_fee))}/yr)</option>`)
      .join("");
    const routeOptions = state.routes
      .map((r) => `<option value="${r.id}" data-fee="${r.annual_fee}">${esc(r.route_name)} (${esc(fmtINR(r.annual_fee))}/yr)</option>`)
      .join("");

    container.innerHTML = `
      <div class="dash-header">
        <div class="dash-header-left">
          <img src="/assets/school-logo.jpg" alt="Logo" class="dash-logo" />
          <div>
            <h2>Add New Student</h2>
            <p>Assign a Unique Student Code, enter student &amp; parent details, class, and optional bus route.</p>
          </div>
        </div>
        <div class="dash-actions">
          <button class="btn btn-outline" id="btn-ed-list">${icons.users} View All Students</button>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h3>Student Registration Form</h3></div>
        <div class="card-body">
          <form id="form-add-student">
            <div class="form-grid">
              <div class="form-group">
                <label>Unique Student Code <span class="req">*</span></label>
                <input type="text" id="st-code" class="form-control" placeholder="e.g. SK-115" style="text-transform:uppercase;font-weight:700;" required autocomplete="off" />
                <div id="st-code-hint" class="form-hint">Must be unique for each student.</div>
              </div>
              <div class="form-group">
                <label>Student Name <span class="req">*</span></label>
                <input type="text" id="st-name" class="form-control" placeholder="Full Name of Student" required />
              </div>
              <div class="form-group">
                <label>Parent / Guardian Name <span class="req">*</span></label>
                <input type="text" id="st-parent" class="form-control" placeholder="Father / Mother / Guardian Name" required />
              </div>
              <div class="form-group">
                <label>Class (Nursery to 10th) <span class="req">*</span></label>
                <select id="st-class" class="form-control" required>
                  <option value="">-- Select Class --</option>
                  ${classOptions}
                </select>
              </div>
              <div class="form-group">
                <label>Mobile / Phone Number <span class="req">*</span></label>
                <input type="tel" id="st-phone" class="form-control" placeholder="e.g. 9848012345" required />
              </div>
              <div class="form-group">
                <label>Transport / Bus Route (Optional)</label>
                <select id="st-route" class="form-control">
                  <option value="" data-fee="0">None (Not using school bus)</option>
                  ${routeOptions}
                </select>
              </div>
            </div>

            <div class="alert alert-info mt-3" id="fee-preview-box">
              Annual Fee Preview: Tuition <strong>₹0</strong> + Transport <strong>₹0</strong> = Total <strong>₹0</strong>
            </div>

            <div class="flex-gap mt-3">
              <button type="submit" id="btn-st-submit" class="btn btn-primary btn-lg">+ Save Student Record</button>
              <button type="reset" class="btn btn-outline btn-lg">Clear Form</button>
            </div>
          </form>
        </div>
      </div>
    `;

    container.querySelector("#btn-ed-list").onclick = () => App.switchTab("manage");

    const codeInput = container.querySelector("#st-code");
    const codeHint = container.querySelector("#st-code-hint");
    const clsSel = container.querySelector("#st-class");
    const rtSel = container.querySelector("#st-route");
    const preview = container.querySelector("#fee-preview-box");
    const submitBtn = container.querySelector("#btn-st-submit");

    function updatePreview() {
      const cOpt = clsSel.options[clsSel.selectedIndex];
      const rOpt = rtSel.options[rtSel.selectedIndex];
      const tf = Number(cOpt && cOpt.dataset.fee ? cOpt.dataset.fee : 0);
      const rf = Number(rOpt && rOpt.dataset.fee ? rOpt.dataset.fee : 0);
      preview.innerHTML = `Annual Fee Preview: Tuition <strong>${esc(fmtINR(tf))}</strong> + Transport <strong>${esc(fmtINR(rf))}</strong> = Total <strong>${esc(fmtINR(tf + rf))}</strong>`;
    }
    clsSel.onchange = updatePreview;
    rtSel.onchange = updatePreview;

    let dupTimer = null;
    let isDuplicate = false;
    codeInput.oninput = () => {
      clearTimeout(dupTimer);
      const code = codeInput.value.trim().toUpperCase();
      if (!code) {
        codeHint.className = "form-hint";
        codeHint.textContent = "Must be unique for each student.";
        isDuplicate = false;
        return;
      }
      dupTimer = setTimeout(async () => {
        try {
          const res = await API.get(`/api/students/check-code?code=${encodeURIComponent(code)}`);
          if (res.exists) {
            isDuplicate = true;
            codeHint.className = "form-hint warn";
            codeHint.textContent = `⚠ Duplicate! '${code}' is already assigned to ${res.student_name} (${res.status}).`;
          } else {
            isDuplicate = false;
            codeHint.className = "form-hint ok";
            codeHint.textContent = `✓ Code '${code}' is available.`;
          }
        } catch (_) {}
      }, 220);
    };

    const form = container.querySelector("#form-add-student");
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (isDuplicate) {
        toast("Please choose a different Unique Student Code — duplicate detected!", "warning");
        codeInput.focus();
        return;
      }
      submitBtn.disabled = true;
      try {
        const res = await API.post("/api/students", {
          unique_code: codeInput.value.trim().toUpperCase(),
          student_name: container.querySelector("#st-name").value.trim(),
          parent_name: container.querySelector("#st-parent").value.trim(),
          class_id: Number(clsSel.value),
          phone: container.querySelector("#st-phone").value.trim(),
          bus_route_id: rtSel.value ? Number(rtSel.value) : null,
        });
        toast(`Student ${res.unique_code} saved & backed up to Excel!`, "success");
        form.reset();
        updatePreview();
        codeHint.className = "form-hint";
        codeHint.textContent = "Must be unique for each student.";
        codeInput.focus();
      } catch (err) {
        toast(err.message, "error");
      } finally {
        submitBtn.disabled = false;
      }
    };
  }

  async function renderManageStudents(container) {
    container.innerHTML = `
      <div class="dash-header">
        <div class="dash-header-left">
          <img src="/assets/school-logo.jpg" alt="Logo" class="dash-logo" />
          <div>
            <h2>Manage / Remove Students</h2>
            <p>Search, edit student details, or archive removed students safely (past payment records are preserved).</p>
          </div>
        </div>
        <div class="dash-actions">
          <button class="btn btn-primary" id="btn-ed-add">${icons.userPlus} Add New Student</button>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="filter-bar" style="width:100%;">
            <select id="ed-status" class="form-control">
              <option value="Active">Active Students</option>
              <option value="Removed">Archived / Removed</option>
              <option value="Graduated">Graduated (10th Passed Out)</option>
              <option value="All">All Records</option>
            </select>
            <select id="ed-class" class="form-control">
              <option value="">All Classes</option>
              ${state.classes.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join("")}
            </select>
            <input type="text" id="ed-q" class="form-control" style="flex:1;min-width:200px;" placeholder="Search code, student name, parent, or phone..." value="${esc(state.query)}" />
          </div>
        </div>
        <div class="table-wrap" id="ed-table-wrap"></div>
      </div>
    `;

    container.querySelector("#btn-ed-add").onclick = () => App.switchTab("add");
    container.querySelector("#ed-status").value = state.statusFilter;
    container.querySelector("#ed-class").value = state.classFilter;

    let students = [];

    async function loadTable() {
      const qs = new URLSearchParams({ status: state.statusFilter });
      if (state.classFilter) qs.set("class_id", state.classFilter);
      if (state.query) qs.set("q", state.query);
      students = await API.get(`/api/students?${qs.toString()}`);

      container.querySelector("#ed-table-wrap").innerHTML = `
        <table class="data-table">
          <thead>
            <tr>
              <th>Unique Code</th><th>Student Name</th><th>Parent Name</th><th>Class</th>
              <th>Phone</th><th>Bus Route</th><th class="center">Status</th><th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${students.map((s) => `
              <tr>
                <td><span class="code-chip">${esc(s.unique_code)}</span></td>
                <td><strong>${esc(s.student_name)}</strong></td>
                <td>${esc(s.parent_name)}</td>
                <td class="no-wrap">${esc(s.class_name)}</td>
                <td class="no-wrap">${esc(s.phone)}</td>
                <td>${esc(s.bus_route_name)}</td>
                <td class="center">${statusBadge(s.status)}</td>
                <td class="no-wrap">
                  <button class="btn btn-sm btn-outline btn-edit-st" data-id="${s.id}">Edit</button>
                  ${s.status === "Active"
                    ? `<button class="btn btn-sm btn-soft-danger btn-rem-st" data-id="${s.id}" data-name="${esc(s.student_name)}" data-code="${esc(s.unique_code)}">Remove</button>`
                    : `<button class="btn btn-sm btn-soft-primary btn-res-st" data-id="${s.id}" data-name="${esc(s.student_name)}">Restore</button>`
                  }
                </td>
              </tr>
            `).join("") || `<tr><td colspan="8" class="center text-muted" style="padding:26px;">No students found.</td></tr>`}
          </tbody>
        </table>
      `;

      container.querySelectorAll(".btn-edit-st").forEach((btn) => {
        btn.onclick = () => {
          const s = students.find((x) => String(x.id) === btn.dataset.id);
          openEditModal(s, loadTable);
        };
      });

      container.querySelectorAll(".btn-rem-st").forEach((btn) => {
        btn.onclick = () => {
          confirmDialog({
            title: "Remove / Archive Student?",
            messageHtml: `Are you sure you want to remove <strong>${esc(btn.dataset.name)}</strong> (<span class="code-chip">${esc(btn.dataset.code)}</span>) from the active list?<br/><br/>Their past payment records and receipts will stay <strong>safely archived</strong>.`,
            confirmText: "Yes, Remove & Archive",
            onConfirm: async () => {
              await API.post(`/api/students/${btn.dataset.id}/remove`, { reason: "Removed by Editor" });
              toast(`${btn.dataset.name} archived safely.`, "success");
              loadTable();
            },
          });
        };
      });

      container.querySelectorAll(".btn-res-st").forEach((btn) => {
        btn.onclick = () => {
          confirmDialog({
            title: "Restore Student?",
            messageHtml: `Restore <strong>${esc(btn.dataset.name)}</strong> back to the Active students list?`,
            confirmText: "Restore to Active",
            confirmClass: "btn-primary",
            onConfirm: async () => {
              await API.post(`/api/students/${btn.dataset.id}/restore`, {});
              toast(`${btn.dataset.name} restored to Active!`, "success");
              loadTable();
            },
          });
        };
      });
    }

    container.querySelector("#ed-status").onchange = (e) => { state.statusFilter = e.target.value; loadTable(); };
    container.querySelector("#ed-class").onchange = (e) => { state.classFilter = e.target.value; loadTable(); };
    container.querySelector("#ed-q").oninput = (e) => { state.query = e.target.value.trim(); loadTable(); };
    await loadTable();
  }

  function openEditModal(student, onSaved) {
    showModal({
      title: `Edit Student — ${student.unique_code}`,
      bodyHtml: `
        <div class="form-grid">
          <div class="form-group">
            <label>Unique Student Code <span class="req">*</span></label>
            <input id="es-code" class="form-control" value="${esc(student.unique_code)}" style="text-transform:uppercase;font-weight:700;" />
          </div>
          <div class="form-group">
            <label>Student Name <span class="req">*</span></label>
            <input id="es-name" class="form-control" value="${esc(student.student_name)}" />
          </div>
          <div class="form-group">
            <label>Parent Name <span class="req">*</span></label>
            <input id="es-parent" class="form-control" value="${esc(student.parent_name)}" />
          </div>
          <div class="form-group">
            <label>Class <span class="req">*</span></label>
            <select id="es-class" class="form-control">
              ${state.classes.map((c) => `<option value="${c.id}" ${c.id === student.class_id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}
            </select>
          </div>
          <div class="form-group">
            <label>Mobile / Phone <span class="req">*</span></label>
            <input id="es-phone" class="form-control" value="${esc(student.phone)}" />
          </div>
          <div class="form-group">
            <label>Bus Route</label>
            <select id="es-route" class="form-control">
              <option value="">None (Not using bus)</option>
              ${state.routes.map((r) => `<option value="${r.id}" ${r.id === student.bus_route_id ? "selected" : ""}>${esc(r.route_name)} (${esc(fmtINR(r.annual_fee))})</option>`).join("")}
            </select>
          </div>
        </div>
      `,
      footerHtml: `
        <button class="btn btn-outline" id="es-cancel">Cancel</button>
        <button class="btn btn-primary" id="es-save">Save Student Changes</button>
      `,
      onOpen: (root, close) => {
        root.querySelector("#es-cancel").onclick = close;
        root.querySelector("#es-save").onclick = async () => {
          const btn = root.querySelector("#es-save");
          btn.disabled = true;
          try {
            await API.put(`/api/students/${student.id}`, {
              unique_code: root.querySelector("#es-code").value.trim().toUpperCase(),
              student_name: root.querySelector("#es-name").value.trim(),
              parent_name: root.querySelector("#es-parent").value.trim(),
              class_id: Number(root.querySelector("#es-class").value),
              phone: root.querySelector("#es-phone").value.trim(),
              bus_route_id: root.querySelector("#es-route").value ? Number(root.querySelector("#es-route").value) : null,
            });
            toast("Student record updated!", "success");
            close();
            if (onSaved) onSaved();
          } catch (err) {
            btn.disabled = false;
            toast(err.message, "error");
          }
        };
      },
    });
  }

  return { getTabs, render };
})();
