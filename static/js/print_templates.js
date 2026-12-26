/* Printable HTML templates matching uploaded sample receipt + A4 reports */

window.PrintTemplates = (function () {
  const { esc, fmtRs, fmtINR, fmtDate, amountInWords } = window.Utils;

  function renderSingleReceiptHtml(payment, ledger, settings, copyLabel) {
    const isDup = copyLabel.includes("DUPLICATE");
    const schoolName = settings.school_name || "Sri Keerthana High School";
    const schoolAddr = settings.school_address || "Allagadda, Andhra Pradesh";
    const schoolPhone = settings.school_phone || "";

    const tPaid = Number(payment.tuition_paid || 0);
    const trPaid = Number(payment.transport_paid || 0);
    const amtPaid = Number(payment.amount_paid || 0);
    const disc = Number(payment.discount_amount || 0);
    const modeText = payment.payment_reference
      ? `${payment.payment_mode} (${payment.payment_reference})`
      : payment.payment_mode;

    const rows = [];
    if (tPaid > 0) rows.push({ desc: "Tuition fee", amt: fmtRs(tPaid), cls: "" });
    if (trPaid > 0) {
      const rname = payment.bus_route_name && payment.bus_route_name !== "None" ? ` (${payment.bus_route_name})` : "";
      rows.push({ desc: `Transport${rname}`, amt: fmtRs(trPaid), cls: "" });
    }
    if (rows.length === 0) {
      rows.push({ desc: payment.fee_type || "Fee payment", amt: fmtRs(amtPaid), cls: "" });
    }
    if (disc > 0) {
      const reason = payment.discount_reason ? ` (${payment.discount_reason})` : "";
      rows.push({ desc: `Discount applied${reason}`, amt: fmtRs(-disc), cls: "text-amber" });
    }

    const remBal = Number((ledger && ledger.remaining_balance) ?? 0);
    const totalPaidToDate = Number((ledger && ledger.total_paid) ?? amtPaid);

    return `
      <div class="receipt-sheet">
        ${payment.status === "Voided" ? `<div class="void-stamp">VOIDED</div>` : ""}
        <div class="rcpt-top">
          <div class="rcpt-school">
            <img src="/assets/school-logo.jpg" alt="School Logo" class="rcpt-logo" />
            <div>
              <div class="rcpt-school-name">${esc(schoolName)}</div>
              <div class="rcpt-school-addr">
                ${esc(schoolAddr)}${schoolPhone ? `<br>${esc(schoolPhone)}` : ""}
              </div>
            </div>
          </div>
          <div class="rcpt-right-head">
            <div class="rcpt-title">FEE RECEIPT</div>
            <div class="rcpt-copy-tag ${isDup ? "duplicate" : ""}">${esc(copyLabel)}</div>
            ${payment.status === "Recovered" ? `<div style="font-size:9.5px;font-weight:800;color:#b45309;margin-top:2px;">CORRECTED / RECOVERED</div>` : ""}
          </div>
        </div>

        <div class="rcpt-blue-bar"></div>

        <div class="rcpt-meta-grid">
          <div>
            <div class="rcpt-meta-title">Received From</div>
            <div class="rcpt-meta-row"><span class="k">Student</span><span class="v bold">${esc(payment.student_name)}</span></div>
            <div class="rcpt-meta-row"><span class="k">Parent / guardian</span><span class="v">${esc(payment.parent_name)}</span></div>
            <div class="rcpt-meta-row"><span class="k">Class</span><span class="v">${esc(payment.class_name)}</span></div>
            <div class="rcpt-meta-row"><span class="k">Student ID</span><span class="v bold">${esc(payment.student_code)}</span></div>
          </div>
          <div>
            <div class="rcpt-meta-title">Receipt Details</div>
            <div class="rcpt-meta-row"><span class="k">Receipt no.</span><span class="v bold">${esc(payment.receipt_no)}</span></div>
            <div class="rcpt-meta-row"><span class="k">Date &amp; Time</span><span class="v">${esc(fmtDate(payment.payment_date))}, ${esc((payment.payment_time || "").slice(0, 5))}</span></div>
            <div class="rcpt-meta-row"><span class="k">Period</span><span class="v">${esc(payment.period_label || `Academic Year ${payment.academic_year}`)}</span></div>
            <div class="rcpt-meta-row"><span class="k">Paid by</span><span class="v">${esc(modeText)}</span></div>
            <div class="rcpt-meta-row"><span class="k">Collected by</span><span class="v bold">${esc(payment.collected_by_name)}</span></div>
          </div>
        </div>

        <table class="rcpt-table">
          <thead>
            <tr><th>Description</th><th class="amt">Amount</th></tr>
          </thead>
          <tbody>
            ${rows.map((r) => `<tr><td class="${r.cls}">${esc(r.desc)}</td><td class="amt ${r.cls}">${esc(r.amt)}</td></tr>`).join("")}
          </tbody>
        </table>

        <div class="rcpt-totals-wrap">
          <div class="rcpt-ledger-mini">
            <div>Annual Tuition: <strong>${esc(fmtRs(ledger ? ledger.tuition_fee_annual : 0))}</strong></div>
            <div>Annual Transport: <strong>${esc(fmtRs(ledger ? ledger.transport_fee_annual : 0))}</strong></div>
            <div>Total Paid to Date: <strong>${esc(fmtRs(totalPaidToDate))}</strong></div>
            <div class="rem ${remBal <= 0.009 ? "zero" : ""}">Remaining Balance: ${esc(fmtRs(remBal))}</div>
          </div>
          <div class="rcpt-totals">
            <div class="rcpt-tot-row total"><span>Total</span><span>${esc(fmtRs(amtPaid + disc))}</span></div>
            <div class="rcpt-tot-row received"><span>Amount received</span><span>${esc(fmtRs(amtPaid))}</span></div>
            ${disc > 0 ? `<div class="rcpt-tot-row disc"><span>Discount</span><span>${esc(fmtRs(disc))}</span></div>` : ""}
          </div>
        </div>

        <div class="rcpt-words-box">Amount in words: ${esc(amountInWords(amtPaid))}</div>

        <div class="rcpt-footer">
          <span>Computer-generated receipt. Please retain for your records.</span>
          <span class="sig">Authorized Signatory / Accountant</span>
        </div>
      </div>
    `;
  }

  function renderDualReceiptHtml(payment, ledger, settings) {
    return `
      <div class="receipt-dual-print">
        ${renderSingleReceiptHtml(payment, ledger, settings, "PARENT COPY")}
        <div class="rcpt-cut-line">Cut Here</div>
        ${renderSingleReceiptHtml(payment, ledger, settings, "DUPLICATE - OFFICE COPY")}
      </div>
    `;
  }

  function printHtml(htmlContent) {
    const root = document.getElementById("print-root");
    root.innerHTML = htmlContent;
    setTimeout(() => {
      window.print();
    }, 150);
  }

  function printDualReceipt(payment, ledger, settings) {
    printHtml(renderDualReceiptHtml(payment, ledger, settings));
  }

  function printDailyReport(report, settings) {
    const schoolName = settings.school_name || "Sri Keerthana High School";
    const schoolAddr = settings.school_address || "";
    const accLabel = report.accountant_filter ? `Filtered: ${report.accountant_filter}` : "All Accountants (Combined)";

    const rowsHtml = report.payments.map((p) => `
      <tr>
        <td>${esc((p.payment_time || "").slice(0, 5))}</td>
        <td><strong>${esc(p.receipt_no)}</strong></td>
        <td>${esc(p.student_code)}</td>
        <td>${esc(p.student_name)}</td>
        <td>${esc(p.class_name)}</td>
        <td>${esc(p.fee_type)}</td>
        <td class="num">${esc(fmtINR(p.amount_paid))}</td>
        <td class="num">${esc(fmtINR(p.discount_amount))}</td>
        <td>${esc(p.payment_mode)}</td>
        <td>${esc(p.collected_by_name)}</td>
        <td>${esc(p.status)}</td>
      </tr>
    `).join("") || `<tr><td colspan="11" style="text-align:center;padding:18px;">No collections recorded on this date.</td></tr>`;

    const html = `
      <div class="print-report">
        <div class="print-report-header">
          <div class="print-report-brand">
            <img src="/assets/school-logo.jpg" alt="Logo" />
            <div>
              <div class="print-report-title">${esc(schoolName)}</div>
              <div class="print-report-sub">${esc(schoolAddr)} | Academic Year: ${esc(settings.academic_year || "")}</div>
            </div>
          </div>
          <div style="text-align:right;">
            <div style="font-size:14px;font-weight:800;color:#1e40af;">DAILY COLLECTION REPORT</div>
            <div style="font-size:10.5px;color:#334155;">Date: <strong>${esc(fmtDate(report.date))}</strong> | ${esc(accLabel)}</div>
          </div>
        </div>

        <div class="print-kpi-strip">
          <div class="print-kpi-box"><div class="k">Tuition Collected</div><div class="v">${esc(fmtINR(report.tuition_total))}</div></div>
          <div class="print-kpi-box"><div class="k">Transport Collected</div><div class="v">${esc(fmtINR(report.transport_total))}</div></div>
          <div class="print-kpi-box"><div class="k">Total Discounts</div><div class="v">${esc(fmtINR(report.discount_total))}</div></div>
          <div class="print-kpi-box"><div class="k">Grand Total Collected</div><div class="v" style="color:#059669;">${esc(fmtINR(report.grand_total))}</div></div>
        </div>

        <table class="print-table">
          <thead>
            <tr>
              <th>Time</th><th>Receipt No.</th><th>Code</th><th>Student Name</th><th>Class</th>
              <th>Fee Type</th><th class="num">Amount</th><th class="num">Discount</th>
              <th>Mode</th><th>Collected By</th><th>Status</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>

        <div class="print-sig-row">
          <div class="print-sig-box">Prepared By (Accountant)</div>
          <div class="print-sig-box">Verified By (Principal)</div>
        </div>
      </div>
    `;
    printHtml(html);
  }

  function printCallFollowUpSheet(students, settings, filterLabel = "All Pending Students") {
    const schoolName = settings.school_name || "Sri Keerthana High School";
    const totalPending = students.reduce((a, s) => a + Number(s.remaining_balance || 0), 0);

    const rowsHtml = students.map((s, idx) => `
      <tr>
        <td style="text-align:center;">${idx + 1}</td>
        <td><strong>${esc(s.unique_code)}</strong></td>
        <td>${esc(s.student_name)}</td>
        <td>${esc(s.class_name)}</td>
        <td>${esc(s.parent_name)}<br><span style="color:#334155;">${esc(s.phone)}</span></td>
        <td class="num">${esc(fmtINR(s.gross_total_fee))}</td>
        <td class="num">${esc(fmtINR(s.total_paid))}</td>
        <td class="num" style="font-weight:800;color:#991b1b;">${esc(fmtINR(s.remaining_balance))}</td>
        <td class="remarks-cell">${esc(s.follow_up_remarks || "")}</td>
      </tr>
    `).join("") || `<tr><td colspan="9" style="text-align:center;padding:18px;">No pending students found.</td></tr>`;

    const html = `
      <div class="print-report">
        <div class="print-report-header">
          <div class="print-report-brand">
            <img src="/assets/school-logo.jpg" alt="Logo" />
            <div>
              <div class="print-report-title">${esc(schoolName)}</div>
              <div class="print-report-sub">Parent Follow-Up Call Sheet | ${esc(filterLabel)} | Year: ${esc(settings.academic_year || "")}</div>
            </div>
          </div>
          <div style="text-align:right;">
            <div style="font-size:13.5px;font-weight:800;color:#991b1b;">PENDING: ${esc(fmtINR(totalPending))}</div>
            <div style="font-size:10px;color:#475569;">${students.length} Students | Printed: ${esc(fmtDate(window.Utils.todayISO()))}</div>
          </div>
        </div>

        <table class="print-table">
          <thead>
            <tr>
              <th>#</th><th>Code</th><th>Student Name</th><th>Class</th><th>Parent &amp; Phone</th>
              <th class="num">Total Fee</th><th class="num">Paid</th><th class="num">Remaining</th>
              <th style="width:30%;">Remarks / Promise Date / Call Notes</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;
    printHtml(html);
  }

  return { renderSingleReceiptHtml, renderDualReceiptHtml, printDualReceipt, printDailyReport, printCallFollowUpSheet };
})();
