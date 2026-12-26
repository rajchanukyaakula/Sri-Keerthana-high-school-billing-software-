/* =========================================================================
   Admin Dashboard — Principal / Owner (Full System Control)
   ========================================================================= */

window.AdminModule = (function () {
  const { esc, fmtINR, fmtDate, fmtDateTime, todayISO, statusBadge, toast, showModal, confirmDialog, icons } = window.Utils;

  const TABS = [
    { id: "overview", label: "Overview", icon: icons.home },
    { id: "students", label: "Paid / Unpaid List", icon: icons.users },
    { id: "fees", label: "Tuition Fees", icon: icons.money },
    { id: "routes", label: "Bus Routes", icon: icons.bus },
    { id: "recovery", label: "Receipt Recovery", icon: icons.history },
    { id: "daily", label: "Daily Summary", icon: icons.calendar },
    { id: "settings", label: "Settings & Audit", icon: icons.settings },
  ];

  let state = {
    tab: "overview",
    classes: [],
    routes: [],
    dailyDate: todayISO(),
    dailyAcc: "",
    reportFilter: "all",
    reportClass: "",
    reportRoute: "",
    reportQuery: "",
    recoveryQuery: "",
    recoveryData: null,
  };

  function getTabs() {
    return TABS;
  }

  async function render(container, tabId) {
    if (tabId) state.tab = tabId;
    container.innerHTML = `<div class="empty-state"><p>Loading...</p></div>`;
    try {
      const [classes, routes] = await Promise.all([
        API.get("/api/classes"),
        API.get("/api/routes"),
      ]);
      state.classes = classes;
      state.routes = routes;

      switch (state.tab) {
        case "overview": return await renderOverview(container);
        case "students": return await renderStudentsReport(container);
        case "fees": return await renderFeeSetup(container);
        case "routes": return await renderRoutesSetup(container);
        case "recovery": return await renderRecovery(container);
        case "daily": return await renderDailySummary(container);
        case "settings": return await renderSettingsAudit(container);
        default: return await renderOverview(container);
      }
    } catch (err) {
      container.innerHTML = `<div class="alert alert-danger">${esc(err.message)}</div>`;
    }
  }

  // -----------------------------------------------------------------------
  // OVERVIEW
  // -----------------------------------------------------------------------
  async function renderOverview(container) {
    const ov = await API.get("/api/admin/overview");
    const pct = ov.gross_total_due > 0 ? Math.min(100, Math.round(((ov.total_collected + ov.total_discount) / ov.gross_total_due) * 100)) : 0;

    container.innerHTML = `
      <div class="dash-header">
        <div class="dash-header-left">
          <img src="/assets/school-logo.jpg" alt="Logo" class="dash-logo" />
          <div>
            <h2>Principal / Admin Financial Overview</h2>
            <p>${esc(App.getSettings().school_name)} &bull; Academic Year <strong>${esc(ov.academic_year)}</strong> &bull; ${ov.total_active_students} Active Students</p>
          </div>
        </div>
        <div class="dash-actions">
          <button class="btn btn-outline" id="btn-ov-refresh">Refresh</button>
          <button class="btn btn-success" id="btn-ov-backup">${icons.download} Download Latest Excel Backup</button>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card navy">
          <div class="kpi-label">Total Annual Fees (Combined)</div>
          <div class="kpi-value">${esc(fmtINR(ov.gross_total_due))}</div>
          <div class="kpi-sub">Tuition: ${esc(fmtINR(ov.total_tuition_due))} &bull; Bus: ${esc(fmtINR(ov.total_transport_due))}</div>
        </div>
        <div class="kpi-card green">
          <div class="kpi-label">Total Collected This Year</div>
          <div class="kpi-value" style="color:var(--green-text);">${esc(fmtINR(ov.total_collected))}</div>
          <div class="kpi-sub">Tuition: ${esc(fmtINR(ov.tuition_collected))} &bull; Bus: ${esc(fmtINR(ov.transport_collected))}</div>
        </div>
        <div class="kpi-card red">
          <div class="kpi-label">Total Pending / Remaining</div>
          <div class="kpi-value" style="color:var(--red-text);">${esc(fmtINR(ov.total_pending))}</div>
          <div class="kpi-sub">Discounts Given: ${esc(fmtINR(ov.total_discount))}</div>
        </div>
        <div class="kpi-card amber">
          <div class="kpi-label">Student Payment Status</div>
          <div class="kpi-value">${ov.paid_count} / ${ov.total_active_students} Paid</div>
          <div class="kpi-sub">${ov.partial_count} Partial &bull; ${ov.pending_count} Zero Paid &bull; ${pct}% Settled</div>
        </div>
      </div>

      <div class="promotion-banner">
        <div>
          <h3>Annual Class Upgrade (Promote All Students)</h3>
          <p>Current Year: <strong>${esc(ov.academic_year)}</strong> &rarr; Next Year: <strong>${esc(ov.next_suggested_year)}</strong>. Promotes Nursery &rarr; LKG &rarr; UKG &rarr; 1st &rarr; ... &rarr; 10th, marks 10th Class as Graduated, preserves payment history &amp; updates tuition fees automatically.</p>
        </div>
        <button class="btn btn-warning btn-lg" id="btn-promote-all">${icons.arrowUp} Upgrade / Promote All Students</button>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <h3>${icons.calendar} Today's Collection (${esc(fmtDate(ov.today_date))})</h3>
            <button class="btn btn-sm btn-soft-primary" id="btn-go-daily">Full Daily Report</button>
          </div>
          <div class="card-body">
            <div class="fee-summary-strip">
              <div class="fee-box paid">
                <div class="lbl">Combined Today</div>
                <div class="val">${esc(fmtINR(ov.today_total))}</div>
                <div class="form-hint">${ov.today_count} receipts</div>
              </div>
              ${ov.today_by_accountant.map((a) => `
                <div class="fee-box">
                  <div class="lbl">${esc(a.display_name)}</div>
                  <div class="val">${esc(fmtINR(a.today_total))}</div>
                  <div class="form-hint">${a.today_count} receipts (${esc(a.username)})</div>
                </div>
              `).join("")}
            </div>
            <div class="mt-2">
              <div class="form-hint mb-2">Overall Annual Collection Progress: <strong>${pct}%</strong></div>
              <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h3>${icons.history} Recent Class Promotions &amp; Backup</h3>
          </div>
          <div class="card-body">
            <div class="alert alert-success">
              <strong>Automatic Excel Crash Protection Active</strong><br/>
              Last updated: <strong>${esc(fmtDateTime(ov.last_backup_at))}</strong>
            </div>
            <div class="flex-gap mb-3">
              <span class="badge badge-green">Active: ${ov.total_active_students}</span>
              <span class="badge badge-blue">Graduated: ${ov.graduated_count}</span>
              <span class="badge badge-slate">Archived/Removed: ${ov.removed_count}</span>
            </div>
            ${ov.promotions.length ? `
              <table class="data-table">
                <thead><tr><th>From &rarr; To</th><th>Promoted</th><th>Graduated</th><th>Date</th></tr></thead>
                <tbody>
                  ${ov.promotions.map((p) => `
                    <tr>
                      <td><strong>${esc(p.from_year)} &rarr; ${esc(p.to_year)}</strong></td>
                      <td>${p.promoted_count}</td>
                      <td>${p.graduated_count}</td>
                      <td>${esc(fmtDateTime(p.performed_at))}</td>
                    </tr>
                  `).join("")}
                </tbody>
              </table>
            ` : `<div class="form-hint">No annual promotions recorded yet.</div>`}
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3>Class-Wise Fee Collection Summary (Nursery to 10th Class)</h3>
          <button class="btn btn-sm btn-outline" id="btn-go-fees">Edit Tuition Fees</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Class</th>
                <th class="num">Annual Tuition</th>
                <th class="center">Students</th>
                <th class="num">Total Due</th>
                <th class="num">Discount</th>
                <th class="num">Collected</th>
                <th class="num">Pending</th>
                <th style="min-width:120px;">Progress</th>
              </tr>
            </thead>
            <tbody>
              ${ov.class_summary.map((c) => {
                const cp = c.total_due > 0 ? Math.min(100, Math.round(((c.collected + c.discount) / c.total_due) * 100)) : 0;
                return `
                  <tr>
                    <td><strong>${esc(c.class_name)}</strong></td>
                    <td class="num">${esc(fmtINR(c.tuition_fee))}</td>
                    <td class="center">${c.students}</td>
                    <td class="num">${esc(fmtINR(c.total_due))}</td>
                    <td class="num text-amber">${esc(fmtINR(c.discount))}</td>
                    <td class="num text-green">${esc(fmtINR(c.collected))}</td>
                    <td class="num ${c.pending > 0 ? "text-red" : "text-green"}">${esc(fmtINR(c.pending))}</td>
                    <td>
                      <div class="progress-track"><div class="progress-fill" style="width:${cp}%"></div></div>
                    </td>
                  </tr>
                `;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;

    container.querySelector("#btn-ov-refresh").onclick = () => renderOverview(container);
    container.querySelector("#btn-ov-backup").onclick = () => App.downloadExcelBackup();
    container.querySelector("#btn-go-daily").onclick = () => App.switchTab("daily");
    container.querySelector("#btn-go-fees").onclick = () => App.switchTab("fees");
    container.querySelector("#btn-promote-all").onclick = () => openPromoteModal(ov);
  }

  function openPromoteModal(ov) {
    showModal({
      title: "Confirm Annual Class Upgrade (Promote All Students)",
      bodyHtml: `
        <div class="alert alert-warning">
          <strong>Warning:</strong> This action promotes ALL <strong>${ov.total_active_students}</strong> active students to the next class and marks all <strong>10th Class</strong> students as <strong>Graduated / Passed Out</strong>.
        </div>
        <p style="font-size:13.5px;">Previous academic year records and payment receipts will be safely preserved in student history, and each student's annual tuition fee will recalculate for the new class.</p>
        <div class="form-group mt-3">
          <label>New Academic Year <span class="req">*</span></label>
          <input type="text" class="form-control" id="promo-new-year" value="${esc(ov.next_suggested_year)}" placeholder="e.g. 2027-28" />
        </div>
        <div class="form-group mt-3">
          <label>Type <strong>PROMOTE</strong> to confirm this upgrade <span class="req">*</span></label>
          <input type="text" class="form-control" id="promo-confirm-text" placeholder="PROMOTE" autocomplete="off" />
        </div>
      `,
      footerHtml: `
        <button class="btn btn-outline" id="promo-cancel">Cancel</button>
        <button class="btn btn-danger" id="promo-submit">Yes, Promote All Students</button>
      `,
      onOpen: (root, close) => {
        root.querySelector("#promo-cancel").onclick = close;
        root.querySelector("#promo-submit").onclick = async () => {
          const newYear = root.querySelector("#promo-new-year").value.trim();
          const confirmTxt = root.querySelector("#promo-confirm-text").value.trim().toUpperCase();
          if (confirmTxt !== "PROMOTE") {
            toast("Please type PROMOTE in the confirmation box.", "warning");
            return;
          }
          if (!newYear) {
            toast("Please enter the new academic year.", "warning");
            return;
          }
          const btn = root.querySelector("#promo-submit");
          btn.disabled = true;
          try {
            const res = await API.post("/api/admin/promote", { confirm: true, new_academic_year: newYear });
            App.updateAcademicYear(res.to_year);
            toast(`Promoted ${res.promoted_count} students; ${res.graduated_count} graduated to ${res.to_year}!`, "success", 5000);
            close();
            renderOverview(document.getElementById("tab-content"));
          } catch (err) {
            btn.disabled = false;
            toast(err.message, "error");
          }
        };
      },
    });
  }

  // -----------------------------------------------------------------------
  // PAID / UNPAID STUDENT REPORT
  // -----------------------------------------------------------------------
  async function renderStudentsReport(container) {
    container.innerHTML = `
      <div class="dash-header">
        <div class="dash-header-left">
          <img src="/assets/school-logo.jpg" alt="Logo" class="dash-logo" />
          <div>
            <h2>Paid &amp; Unpaid / Pending Students Report</h2>
            <p>Filter active students by payment status, class, and bus route</p>
          </div>
        </div>
        <div class="dash-actions">
          <button class="btn btn-outline" id="btn-rep-print">${icons.printer} Print Follow-Up Call Sheet</button>
          <button class="btn btn-success" id="btn-rep-excel">${icons.download} Export Excel</button>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="filter-bar" style="width:100%;">
            <select id="rep-status" class="form-control">
              <option value="all">All Active Students</option>
              <option value="Paid">Fully Paid Only</option>
              <option value="unpaid_all">All Unpaid / Pending (Partial + Zero)</option>
              <option value="Partial">Partial Paid Only</option>
              <option value="Pending">Zero Paid Only</option>
            </select>
            <select id="rep-class" class="form-control">
              <option value="">All Classes</option>
              ${state.classes.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join("")}
            </select>
            <select id="rep-route" class="form-control">
              <option value="">All Bus Routes</option>
              <option value="none">No Bus (Self Transport)</option>
              ${state.routes.map((r) => `<option value="${r.id}">${esc(r.route_name)}</option>`).join("")}
            </select>
            <input type="text" id="rep-q" class="form-control" style="flex:1;min-width:180px;" placeholder="Search code, student, parent, phone..." value="${esc(state.reportQuery)}" />
          </div>
        </div>
        <div class="table-wrap" id="rep-table-wrap"></div>
      </div>
    `;

    container.querySelector("#rep-status").value = state.reportFilter;
    container.querySelector("#rep-class").value = state.reportClass;
    container.querySelector("#rep-route").value = state.reportRoute;

    let currentList = [];

    async function loadTable() {
      const qs = new URLSearchParams({ status: "Active" });
      if (state.reportFilter !== "all") qs.set("fee_status", state.reportFilter);
      if (state.reportClass) qs.set("class_id", state.reportClass);
      if (state.reportRoute) qs.set("route_id", state.reportRoute);
      if (state.reportQuery) qs.set("q", state.reportQuery);
      currentList = await API.get(`/api/students?${qs.toString()}`);

      const sumDue = currentList.reduce((a, s) => a + s.gross_total_fee, 0);
      const sumDisc = currentList.reduce((a, s) => a + s.discount_given, 0);
      const sumPaid = currentList.reduce((a, s) => a + s.total_paid, 0);
      const sumRem = currentList.reduce((a, s) => a + s.remaining_balance, 0);

      container.querySelector("#rep-table-wrap").innerHTML = `
        <table class="data-table">
          <thead>
            <tr>
              <th>Code</th><th>Student Name</th><th>Class</th><th>Parent &amp; Phone</th>
              <th>Bus Route</th><th class="num">Tuition</th><th class="num">Transport</th>
              <th class="num">Discount</th><th class="num">Paid</th><th class="num">Remaining</th>
              <th class="center">Status</th>
            </tr>
          </thead>
          <tbody>
            ${currentList.map((s) => `
              <tr>
                <td><span class="code-chip">${esc(s.unique_code)}</span></td>
                <td><strong>${esc(s.student_name)}</strong></td>
                <td class="no-wrap">${esc(s.class_name)}</td>
                <td>${esc(s.parent_name)}<div class="form-hint">${esc(s.phone)}</div></td>
                <td>${esc(s.bus_route_name)}</td>
                <td class="num">${esc(fmtINR(s.tuition_fee_annual))}</td>
                <td class="num">${esc(fmtINR(s.transport_fee_annual))}</td>
                <td class="num text-amber">${esc(fmtINR(s.discount_given))}</td>
                <td class="num text-green">${esc(fmtINR(s.total_paid))}</td>
                <td class="num ${s.remaining_balance > 0 ? "text-red" : "text-green"}">${esc(fmtINR(s.remaining_balance))}</td>
                <td class="center">${statusBadge(s.fee_status)}</td>
              </tr>
            `).join("") || `<tr><td colspan="11" class="center text-muted" style="padding:28px;">No students match the selected filters.</td></tr>`}
          </tbody>
          <tfoot>
            <tr>
              <td colspan="5">Total (${currentList.length} students)</td>
              <td class="num" colspan="2">${esc(fmtINR(sumDue))}</td>
              <td class="num text-amber">${esc(fmtINR(sumDisc))}</td>
              <td class="num text-green">${esc(fmtINR(sumPaid))}</td>
              <td class="num text-red">${esc(fmtINR(sumRem))}</td>
              <td></td>
            </tr>
          </tfoot>
        </table>
      `;
    }

    container.querySelector("#rep-status").onchange = (e) => { state.reportFilter = e.target.value; loadTable(); };
    container.querySelector("#rep-class").onchange = (e) => { state.reportClass = e.target.value; loadTable(); };
    container.querySelector("#rep-route").onchange = (e) => { state.reportRoute = e.target.value; loadTable(); };
    container.querySelector("#rep-q").oninput = (e) => { state.reportQuery = e.target.value.trim(); loadTable(); };
    container.querySelector("#btn-rep-excel").onclick = () => App.downloadExcelBackup();
    container.querySelector("#btn-rep-print").onclick = () => {
      const pending = currentList.filter((s) => s.remaining_balance > 0.009);
      PrintTemplates.printCallFollowUpSheet(pending, App.getSettings(), "Admin Pending Fee Report");
    };

    await loadTable();
  }

  // -----------------------------------------------------------------------
  // TUITION FEE SETUP
  // -----------------------------------------------------------------------
  async function renderFeeSetup(container) {
    container.innerHTML = `
      <div class="dash-header">
        <div class="dash-header-left">
          <img src="/assets/school-logo.jpg" alt="Logo" class="dash-logo" />
          <div>
            <h2>Annual Tuition Fee Setup (Nursery to 10th Class)</h2>
            <p>Updating a class tuition fee automatically updates active students in that class &amp; the Excel backup.</p>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Order</th>
                <th>Class</th>
                <th class="center">Active Students</th>
                <th>Annual Tuition Fee (₹)</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              ${state.classes.map((c) => `
                <tr>
                  <td>${c.sort_order}</td>
                  <td><strong>${esc(c.name)}</strong></td>
                  <td class="center"><span class="badge badge-blue">${c.student_count}</span></td>
                  <td>
                    <input type="number" min="0" step="100" class="form-control" style="max-width:190px;height:36px;" id="cls-fee-${c.id}" value="${c.tuition_fee}" />
                  </td>
                  <td>
                    <button class="btn btn-sm btn-primary btn-save-cls" data-id="${c.id}" data-name="${esc(c.name)}">Save Fee</button>
                  </td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;

    container.querySelectorAll(".btn-save-cls").forEach((btn) => {
      btn.onclick = async () => {
        const cid = btn.dataset.id;
        const cname = btn.dataset.name;
        const fee = Number(container.querySelector(`#cls-fee-${cid}`).value);
        if (isNaN(fee) || fee < 0) {
          toast("Fee must be a non-negative number.", "warning");
          return;
        }
        btn.disabled = true;
        try {
          await API.put(`/api/classes/${cid}`, { tuition_fee: fee });
          toast(`${cname} annual tuition fee updated to ${fmtINR(fee)}!`, "success");
          App.refreshBackupChip();
        } catch (err) {
          toast(err.message, "error");
        } finally {
          btn.disabled = false;
        }
      };
    });
  }

  // -----------------------------------------------------------------------
  // BUS ROUTES SETUP
  // -----------------------------------------------------------------------
  async function renderRoutesSetup(container) {
    container.innerHTML = `
      <div class="dash-header">
        <div class="dash-header-left">
          <img src="/assets/school-logo.jpg" alt="Logo" class="dash-logo" />
          <div>
            <h2>Transport / Bus Route Fee Setup</h2>
            <p>Add, edit, or delete bus routes using only Route Name and Annual Route Fee.</p>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h3>Add New Bus Route</h3></div>
        <div class="card-body">
          <form id="form-add-route" class="form-grid" style="align-items:end;">
            <div class="form-group">
              <label>Route Name <span class="req">*</span></label>
              <input type="text" id="new-route-name" class="form-control" placeholder="e.g. Route 5 - Kurnool Highway" required />
            </div>
            <div class="form-group">
              <label>Annual Route Fee (₹) <span class="req">*</span></label>
              <input type="number" id="new-route-fee" class="form-control" min="0" step="100" placeholder="e.g. 8500" required />
            </div>
            <div>
              <button type="submit" class="btn btn-primary btn-lg" style="width:100%;">+ Add Bus Route</button>
            </div>
          </form>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h3>Active Bus Routes (${state.routes.length})</h3></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Route Name</th><th class="num">Annual Fee</th><th class="center">Students Assigned</th><th>Actions</th></tr>
            </thead>
            <tbody>
              ${state.routes.map((r) => `
                <tr>
                  <td><strong>${esc(r.route_name)}</strong></td>
                  <td class="num"><strong>${esc(fmtINR(r.annual_fee))}</strong></td>
                  <td class="center"><span class="badge badge-blue">${r.student_count}</span></td>
                  <td class="no-wrap">
                    <button class="btn btn-sm btn-outline btn-edit-route" data-id="${r.id}">Edit</button>
                    <button class="btn btn-sm btn-soft-danger btn-del-route" data-id="${r.id}" data-name="${esc(r.route_name)}" data-count="${r.student_count}">Delete</button>
                  </td>
                </tr>
              `).join("") || `<tr><td colspan="4" class="center text-muted" style="padding:24px;">No bus routes added yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;

    container.querySelector("#form-add-route").onsubmit = async (e) => {
      e.preventDefault();
      const name = container.querySelector("#new-route-name").value.trim();
      const fee = Number(container.querySelector("#new-route-fee").value);
      try {
        await API.post("/api/routes", { route_name: name, annual_fee: fee });
        toast(`Added bus route '${name}'!`, "success");
        App.refreshBackupChip();
        render(container, "routes");
      } catch (err) {
        toast(err.message, "error");
      }
    };

    container.querySelectorAll(".btn-edit-route").forEach((btn) => {
      btn.onclick = () => {
        const route = state.routes.find((r) => String(r.id) === btn.dataset.id);
        showModal({
          title: "Edit Bus Route",
          bodyHtml: `
            <div class="form-group mb-3">
              <label>Route Name</label>
              <input id="edit-rname" class="form-control" value="${esc(route.route_name)}" />
            </div>
            <div class="form-group">
              <label>Annual Route Fee (₹)</label>
              <input id="edit-rfee" type="number" min="0" class="form-control" value="${route.annual_fee}" />
            </div>
          `,
          footerHtml: `
            <button class="btn btn-outline" id="er-cancel">Cancel</button>
            <button class="btn btn-primary" id="er-save">Save Changes</button>
          `,
          onOpen: (root, close) => {
            root.querySelector("#er-cancel").onclick = close;
            root.querySelector("#er-save").onclick = async () => {
              try {
                await API.put(`/api/routes/${route.id}`, {
                  route_name: root.querySelector("#edit-rname").value.trim(),
                  annual_fee: Number(root.querySelector("#edit-rfee").value),
                });
                toast("Bus route updated!", "success");
                close();
                render(container, "routes");
              } catch (err) {
                toast(err.message, "error");
              }
            };
          },
        });
      };
    });

    container.querySelectorAll(".btn-del-route").forEach((btn) => {
      btn.onclick = () => {
        const rid = btn.dataset.id;
        const rname = btn.dataset.name;
        const cnt = Number(btn.dataset.count);
        confirmDialog({
          title: "Delete Bus Route?",
          messageHtml: `Are you sure you want to delete <strong>${esc(rname)}</strong>?${cnt > 0 ? `<br/><span class="text-red">${cnt} active student(s) currently assigned to this route will be changed to "None" (₹0 transport fee).</span>` : ""}`,
          confirmText: "Delete Route",
          onConfirm: async () => {
            await API.del(`/api/routes/${rid}`);
            toast("Bus route deleted.", "success");
            render(container, "routes");
          },
        });
      };
    });
  }

  // -----------------------------------------------------------------------
  // RECEIPT RECOVERY / MISTAKE CORRECTION
  // -----------------------------------------------------------------------
  async function renderRecovery(container) {
    const recent = await API.get("/api/payments?limit=20");

    container.innerHTML = `
      <div class="dash-header">
        <div class="dash-header-left">
          <img src="/assets/school-logo.jpg" alt="Logo" class="dash-logo" />
          <div>
            <h2>Receipt Recovery / Mistake Correction</h2>
            <p>Enter any Receipt Number to view, correct/edit amounts, or void/cancel. All changes are audit-logged &amp; synced to Excel.</p>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-body">
          <form id="form-lookup-rcpt" class="lookup-bar">
            <input type="text" id="rcpt-search-input" class="lookup-input" placeholder="Enter Receipt No. (e.g. RCT-0001)" value="${esc(state.recoveryQuery)}" />
            <button type="submit" class="btn btn-primary btn-lg">${icons.search} Load Receipt</button>
          </form>
        </div>
      </div>

      <div id="recovery-detail"></div>

      <div class="card">
        <div class="card-header"><h3>Recent Receipts (Click to Load)</h3></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Receipt No.</th><th>Date</th><th>Student</th><th>Class</th><th class="num">Amount</th><th class="num">Discount</th><th>Mode</th><th>Collected By</th><th class="center">Status</th><th></th></tr>
            </thead>
            <tbody>
              ${recent.map((p) => `
                <tr>
                  <td><span class="code-chip">${esc(p.receipt_no)}</span></td>
                  <td class="no-wrap">${esc(fmtDate(p.payment_date))}</td>
                  <td><strong>${esc(p.student_name)}</strong> <span class="form-hint">(${esc(p.student_code)})</span></td>
                  <td class="no-wrap">${esc(p.class_name)}</td>
                  <td class="num"><strong>${esc(fmtINR(p.amount_paid))}</strong></td>
                  <td class="num text-amber">${esc(fmtINR(p.discount_amount))}</td>
                  <td>${esc(p.payment_mode)}</td>
                  <td>${esc(p.collected_by_name)}</td>
                  <td class="center">${statusBadge(p.status)}</td>
                  <td><button class="btn btn-sm btn-soft-primary btn-pick-rcpt" data-no="${esc(p.receipt_no)}">Open</button></td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;

    async function loadReceipt(rno) {
      const clean = rno.trim().toUpperCase();
      if (!clean) return;
      state.recoveryQuery = clean;
      const box = container.querySelector("#recovery-detail");
      try {
        const data = await API.get(`/api/payments/receipt/${encodeURIComponent(clean)}`);
        state.recoveryData = data;
        const p = data.payment;
        const l = data.ledger || {};

        box.innerHTML = `
          <div class="card">
            <div class="card-header">
              <h3>Receipt ${esc(p.receipt_no)} &mdash; ${statusBadge(p.status)}</h3>
              <div class="flex-gap">
                <a class="btn btn-sm btn-outline" href="/api/payments/receipt/${encodeURIComponent(p.receipt_no)}/pdf?download=1" target="_blank">${icons.download} Download PDF</a>
                <button class="btn btn-sm btn-outline" id="btn-rec-print">${icons.printer} Print Dual Copy</button>
                ${p.status !== "Voided" ? `<button class="btn btn-sm btn-danger" id="btn-rec-void">Void / Cancel Receipt</button>` : ""}
              </div>
            </div>
            <div class="card-body">
              <div class="student-banner">
                <div class="student-banner-item"><div class="lbl">Student</div><div class="val">${esc(p.student_name)} (${esc(p.student_code)})</div></div>
                <div class="student-banner-item"><div class="lbl">Class</div><div class="val">${esc(p.class_name)}</div></div>
                <div class="student-banner-item"><div class="lbl">Collected By</div><div class="val">${esc(p.collected_by_name)}</div></div>
                <div class="student-banner-item"><div class="lbl">Date &amp; Time</div><div class="val">${esc(fmtDate(p.payment_date))}, ${esc((p.payment_time || "").slice(0, 5))}</div></div>
                <div class="student-banner-item"><div class="lbl">Student Balance Now</div><div class="val ${Number(l.remaining_balance) > 0 ? "text-red" : "text-green"}">${esc(fmtINR(l.remaining_balance || 0))}</div></div>
              </div>

              <form id="form-edit-rcpt">
                <div class="form-grid">
                  <div class="form-group">
                    <label>Fee Type</label>
                    <select id="ed-ftype" class="form-control">
                      <option value="Tuition Fee" ${p.fee_type === "Tuition Fee" ? "selected" : ""}>Tuition Fee</option>
                      <option value="Transport Fee" ${p.fee_type === "Transport Fee" ? "selected" : ""}>Transport Fee</option>
                      <option value="Both" ${p.fee_type === "Both" ? "selected" : ""}>Both</option>
                    </select>
                  </div>
                  <div class="form-group">
                    <label>Tuition Paid (₹)</label>
                    <input id="ed-tpaid" type="number" min="0" step="0.01" class="form-control" value="${p.tuition_paid}" />
                  </div>
                  <div class="form-group">
                    <label>Transport Paid (₹)</label>
                    <input id="ed-trpaid" type="number" min="0" step="0.01" class="form-control" value="${p.transport_paid}" />
                  </div>
                  <div class="form-group">
                    <label>Discount (₹)</label>
                    <input id="ed-disc" type="number" min="0" step="0.01" class="form-control" value="${p.discount_amount}" />
                  </div>
                  <div class="form-group">
                    <label>Payment Mode</label>
                    <select id="ed-mode" class="form-control">
                      ${["Cash", "UPI", "Bank Transfer", "Cheque", "Card"].map((m) => `<option value="${m}" ${p.payment_mode === m ? "selected" : ""}>${m}</option>`).join("")}
                    </select>
                  </div>
                  <div class="form-group">
                    <label>Reference / UPI / Cheque No.</label>
                    <input id="ed-ref" class="form-control" value="${esc(p.payment_reference)}" />
                  </div>
                  <div class="form-group">
                    <label>Discount Reason</label>
                    <input id="ed-dreason" class="form-control" value="${esc(p.discount_reason)}" />
                  </div>
                  <div class="form-group">
                    <label>Correction / Recovery Reason <span class="req">*</span></label>
                    <input id="ed-note" class="form-control" placeholder="e.g. Wrong amount entered" required />
                  </div>
                </div>
                <div class="mt-3 flex-gap">
                  <button type="submit" class="btn btn-primary">Save Correction &amp; Mark Recovered</button>
                  <span class="form-hint">Saving updates student balance, regenerates PDF, logs old vs new values &amp; updates Excel backup.</span>
                </div>
              </form>

              ${data.audit_logs.length ? `
                <div class="mt-3">
                  <h4 style="margin:14px 0 8px;font-size:13.5px;">Receipt Modification Audit History</h4>
                  <table class="data-table">
                    <thead><tr><th>When</th><th>Action</th><th>By</th><th>Old Value</th><th>New Value</th><th>Reason</th></tr></thead>
                    <tbody>
                      ${data.audit_logs.map((a) => `
                        <tr>
                          <td class="no-wrap">${esc(fmtDateTime(a.performed_at))}</td>
                          <td><strong>${esc(a.action)}</strong></td>
                          <td>${esc(a.performed_by)}</td>
                          <td style="font-size:11.5px;"><code>${esc(a.old_value || "-")}</code></td>
                          <td style="font-size:11.5px;"><code>${esc(a.new_value || "-")}</code></td>
                          <td>${esc(a.reason || "")}</td>
                        </tr>
                      `).join("")}
                    </tbody>
                  </table>
                </div>
              ` : ""}
            </div>
          </div>
        `;

        box.querySelector("#btn-rec-print").onclick = () => PrintTemplates.printDualReceipt(p, l, data.settings);

        const voidBtn = box.querySelector("#btn-rec-void");
        if (voidBtn) {
          voidBtn.onclick = () => {
            showModal({
              title: `Void / Cancel Receipt ${p.receipt_no}?`,
              bodyHtml: `
                <div class="alert alert-danger">Voiding this receipt reverses <strong>${esc(fmtINR(p.amount_paid))}</strong> from ${esc(p.student_name)}'s paid total and stamps the PDF as <strong>VOIDED</strong>.</div>
                <div class="form-group">
                  <label>Reason for cancellation <span class="req">*</span></label>
                  <input id="void-reason" class="form-control" placeholder="e.g. Duplicate entry / cheque bounced" />
                </div>
              `,
              footerHtml: `
                <button class="btn btn-outline" id="vd-cancel">Cancel</button>
                <button class="btn btn-danger" id="vd-ok">Confirm Void Receipt</button>
              `,
              onOpen: (root, close) => {
                root.querySelector("#vd-cancel").onclick = close;
                root.querySelector("#vd-ok").onclick = async () => {
                  const reason = root.querySelector("#void-reason").value.trim() || "Voided by Admin";
                  await API.post(`/api/payments/receipt/${encodeURIComponent(p.receipt_no)}/void`, { reason });
                  toast(`Receipt ${p.receipt_no} voided & Excel backup updated.`, "success");
                  close();
                  App.refreshBackupChip();
                  loadReceipt(p.receipt_no);
                };
              },
            });
          };
        }

        box.querySelector("#form-edit-rcpt").onsubmit = async (e) => {
          e.preventDefault();
          try {
            await API.put(`/api/payments/receipt/${encodeURIComponent(p.receipt_no)}`, {
              fee_type: box.querySelector("#ed-ftype").value,
              tuition_paid: Number(box.querySelector("#ed-tpaid").value),
              transport_paid: Number(box.querySelector("#ed-trpaid").value),
              discount_amount: Number(box.querySelector("#ed-disc").value),
              discount_reason: box.querySelector("#ed-dreason").value.trim(),
              payment_mode: box.querySelector("#ed-mode").value,
              payment_reference: box.querySelector("#ed-ref").value.trim(),
              modify_note: box.querySelector("#ed-note").value.trim(),
            });
            toast(`Receipt ${p.receipt_no} corrected & balances recalculated!`, "success");
            App.refreshBackupChip();
            loadReceipt(p.receipt_no);
          } catch (err) {
            toast(err.message, "error");
          }
        };
      } catch (err) {
        box.innerHTML = `<div class="alert alert-danger">${esc(err.message)}</div>`;
      }
    }

    container.querySelector("#form-lookup-rcpt").onsubmit = (e) => {
      e.preventDefault();
      loadReceipt(container.querySelector("#rcpt-search-input").value);
    };
    container.querySelectorAll(".btn-pick-rcpt").forEach((btn) => {
      btn.onclick = () => {
        container.querySelector("#rcpt-search-input").value = btn.dataset.no;
        loadReceipt(btn.dataset.no);
      };
    });
    if (state.recoveryQuery) loadReceipt(state.recoveryQuery);
  }

  // -----------------------------------------------------------------------
  // DAILY COLLECTION SUMMARY (By Accountant 1 / Accountant 2 / Combined)
  // -----------------------------------------------------------------------
  async function renderDailySummary(container) {
    const report = await API.get(`/api/payments/daily?date=${encodeURIComponent(state.dailyDate)}&accountant=${encodeURIComponent(state.dailyAcc)}`);

    container.innerHTML = `
      <div class="dash-header">
        <div class="dash-header-left">
          <img src="/assets/school-logo.jpg" alt="Logo" class="dash-logo" />
          <div>
            <h2>Daily Collection Summary</h2>
            <p>View collections by Accountant 1, Accountant 2, and combined total for ${esc(fmtDate(report.date))}</p>
          </div>
        </div>
        <div class="dash-actions">
          <input type="date" id="adm-daily-date" class="form-control" value="${esc(state.dailyDate)}" style="height:38px;" />
          <select id="adm-daily-acc" class="form-control" style="height:38px;">
            <option value="">All Accountants (Combined)</option>
            <option value="accountant1" ${state.dailyAcc === "accountant1" ? "selected" : ""}>Accountant 1</option>
            <option value="accountant2" ${state.dailyAcc === "accountant2" ? "selected" : ""}>Accountant 2</option>
            <option value="admin" ${state.dailyAcc === "admin" ? "selected" : ""}>Principal (Admin)</option>
          </select>
          <button class="btn btn-primary" id="btn-adm-daily-print">${icons.printer} Print Report (A4)</button>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">Tuition Collected</div><div class="kpi-value">${esc(fmtINR(report.tuition_total))}</div></div>
        <div class="kpi-card navy"><div class="kpi-label">Transport Collected</div><div class="kpi-value">${esc(fmtINR(report.transport_total))}</div></div>
        <div class="kpi-card amber"><div class="kpi-label">Discounts Applied</div><div class="kpi-value">${esc(fmtINR(report.discount_total))}</div></div>
        <div class="kpi-card green"><div class="kpi-label">Grand Total (${report.receipt_count} Receipts)</div><div class="kpi-value" style="color:var(--green-text);">${esc(fmtINR(report.grand_total))}</div></div>
      </div>

      <div class="card">
        <div class="card-header"><h3>Accountant-Wise Breakdown</h3></div>
        <div class="card-body">
          <div class="fee-summary-strip">
            ${report.by_accountant.map((a) => `
              <div class="fee-box">
                <div class="lbl">${esc(a.display_name)} (${esc(a.username)})</div>
                <div class="val" style="color:var(--green-text);">${esc(fmtINR(a.grand_total))}</div>
                <div class="form-hint">Tuition: ${esc(fmtINR(a.tuition_total))} &bull; Bus: ${esc(fmtINR(a.transport_total))} &bull; ${a.receipt_count} receipts</div>
              </div>
            `).join("") || `<div class="text-muted">No collections recorded on ${esc(fmtDate(report.date))}.</div>`}
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h3>Transactions on ${esc(fmtDate(report.date))}</h3></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Time</th><th>Receipt No.</th><th>Code</th><th>Student Name</th><th>Class</th><th>Fee Type</th><th class="num">Amount</th><th class="num">Discount</th><th>Mode</th><th>Collected By</th><th class="center">Status</th></tr>
            </thead>
            <tbody>
              ${report.payments.map((p) => `
                <tr>
                  <td>${esc((p.payment_time || "").slice(0, 5))}</td>
                  <td><span class="code-chip">${esc(p.receipt_no)}</span></td>
                  <td>${esc(p.student_code)}</td>
                  <td><strong>${esc(p.student_name)}</strong></td>
                  <td>${esc(p.class_name)}</td>
                  <td>${esc(p.fee_type)}</td>
                  <td class="num"><strong>${esc(fmtINR(p.amount_paid))}</strong></td>
                  <td class="num text-amber">${esc(fmtINR(p.discount_amount))}</td>
                  <td>${esc(p.payment_mode)}</td>
                  <td>${esc(p.collected_by_name)}</td>
                  <td class="center">${statusBadge(p.status)}</td>
                </tr>
              `).join("") || `<tr><td colspan="11" class="center text-muted" style="padding:26px;">No payments recorded for this filter.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;

    container.querySelector("#adm-daily-date").onchange = (e) => { state.dailyDate = e.target.value; renderDailySummary(container); };
    container.querySelector("#adm-daily-acc").onchange = (e) => { state.dailyAcc = e.target.value; renderDailySummary(container); };
    container.querySelector("#btn-adm-daily-print").onclick = () => PrintTemplates.printDailyReport(report, App.getSettings());
  }

  // -----------------------------------------------------------------------
  // SETTINGS, USER ACCOUNTS & AUDIT LOG
  // -----------------------------------------------------------------------
  async function renderSettingsAudit(container) {
    const [users, logs] = await Promise.all([
      API.get("/api/admin/users"),
      API.get("/api/admin/audit-logs"),
    ]);
    const s = App.getSettings();

    container.innerHTML = `
      <div class="dash-header">
        <div class="dash-header-left">
          <img src="/assets/school-logo.jpg" alt="Logo" class="dash-logo" />
          <div>
            <h2>School Settings, Staff Logins &amp; Audit Log</h2>
            <p>Update receipt header details, reset staff passwords, and inspect all system changes.</p>
          </div>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-header"><h3>School Details (Shown on Receipts &amp; Reports)</h3></div>
          <div class="card-body">
            <form id="form-school-settings">
              <div class="form-group mb-2"><label>School Name</label><input id="set-name" class="form-control" value="${esc(s.school_name || "")}" /></div>
              <div class="form-group mb-2"><label>Subtitle / Tagline</label><input id="set-sub" class="form-control" value="${esc(s.school_subtitle || "")}" /></div>
              <div class="form-group mb-2"><label>Address</label><input id="set-addr" class="form-control" value="${esc(s.school_address || "")}" /></div>
              <div class="form-group mb-2"><label>Phone Numbers</label><input id="set-phone" class="form-control" value="${esc(s.school_phone || "")}" /></div>
              <div class="form-group mb-3"><label>Current Academic Year</label><input id="set-year" class="form-control" value="${esc(s.academic_year || "")}" /></div>
              <button type="submit" class="btn btn-primary">Save School Details</button>
            </form>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><h3>4 Staff Login Accounts</h3></div>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Username</th><th>Display Name</th><th>Role</th><th>Action</th></tr></thead>
              <tbody>
                ${users.map((u) => `
                  <tr>
                    <td><span class="code-chip">${esc(u.username)}</span></td>
                    <td><strong>${esc(u.display_name)}</strong></td>
                    <td>${statusBadge(u.role.toUpperCase())}</td>
                    <td><button class="btn btn-sm btn-outline btn-edit-user" data-id="${u.id}" data-uname="${esc(u.username)}" data-dname="${esc(u.display_name)}">Reset Password</button></td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h3>System Audit Trail (Latest 200 Actions)</h3></div>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Time</th><th>Action</th><th>Ref</th><th>By</th><th>Old Value</th><th>New Value</th><th>Reason</th></tr></thead>
            <tbody>
              ${logs.map((l) => `
                <tr>
                  <td class="no-wrap">${esc(fmtDateTime(l.performed_at))}</td>
                  <td><strong>${esc(l.action)}</strong></td>
                  <td>${esc(l.entity_ref || "-")}</td>
                  <td>${esc(l.performed_by)}</td>
                  <td style="font-size:11px;max-width:220px;word-break:break-word;"><code>${esc(l.old_value || "-")}</code></td>
                  <td style="font-size:11px;max-width:220px;word-break:break-word;"><code>${esc(l.new_value || "-")}</code></td>
                  <td>${esc(l.reason || "")}</td>
                </tr>
              `).join("") || `<tr><td colspan="7" class="center text-muted" style="padding:20px;">No audit logs yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;

    container.querySelector("#form-school-settings").onsubmit = async (e) => {
      e.preventDefault();
      try {
        const res = await API.put("/api/admin/settings", {
          school_name: container.querySelector("#set-name").value.trim(),
          school_subtitle: container.querySelector("#set-sub").value.trim(),
          school_address: container.querySelector("#set-addr").value.trim(),
          school_phone: container.querySelector("#set-phone").value.trim(),
          academic_year: container.querySelector("#set-year").value.trim(),
        });
        App.setSettings(res.settings);
        toast("School details saved!", "success");
      } catch (err) {
        toast(err.message, "error");
      }
    };

    container.querySelectorAll(".btn-edit-user").forEach((btn) => {
      btn.onclick = () => {
        showModal({
          title: `Update Account: ${btn.dataset.uname}`,
          bodyHtml: `
            <div class="form-group mb-3">
              <label>Display Name</label>
              <input id="eu-name" class="form-control" value="${esc(btn.dataset.dname)}" />
            </div>
            <div class="form-group">
              <label>New Password (leave blank to keep current)</label>
              <input id="eu-pw" type="password" class="form-control" placeholder="Enter new password" />
            </div>
          `,
          footerHtml: `
            <button class="btn btn-outline" id="eu-cancel">Cancel</button>
            <button class="btn btn-primary" id="eu-save">Update Account</button>
          `,
          onOpen: (root, close) => {
            root.querySelector("#eu-cancel").onclick = close;
            root.querySelector("#eu-save").onclick = async () => {
              try {
                await API.put(`/api/admin/users/${btn.dataset.id}`, {
                  display_name: root.querySelector("#eu-name").value.trim(),
                  password: root.querySelector("#eu-pw").value,
                });
                toast("Account updated!", "success");
                close();
                renderSettingsAudit(container);
              } catch (err) {
                toast(err.message, "error");
              }
            };
          },
        });
      };
    });
  }

  return { getTabs, render };
})();
