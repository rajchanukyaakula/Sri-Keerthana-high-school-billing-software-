"""
Sri Keerthana High School — Automatic Microsoft Excel (.xlsx) Backup Generator
Creates a crash-safe 4-sheet workbook after every payment or record change.
"""

import os
import threading
from datetime import datetime

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

import db

import sys
if getattr(sys, "frozen", False):
    BASE_DIR = os.path.dirname(os.path.abspath(sys.executable))
    if BASE_DIR.endswith(".app/Contents/MacOS"):
        BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(BASE_DIR)))
else:
    BASE_DIR = os.path.dirname(os.path.abspath(__file__))
BACKUP_DIR = os.path.join(BASE_DIR, "backups")
DAILY_DIR = os.path.join(BACKUP_DIR, "daily")
LATEST_BACKUP_PATH = os.path.join(BACKUP_DIR, "Sri_Keerthana_Fee_Backup_Latest.xlsx")

_backup_lock = threading.RLock()

# Palette
NAVY = "1E3A8A"
BLUE = "2563EB"
LIGHT_GRAY = "F1F5F9"
BORDER_COLOR = "CBD5E1"
GREEN_BG = "DCFCE7"
GREEN_FG = "166534"
RED_BG = "FEE2E2"
RED_FG = "991B1B"
AMBER_BG = "FEF3C7"
AMBER_FG = "92400E"
SLATE_BG = "E2E8F0"
SLATE_FG = "334155"

thin_side = Side(style="thin", color=BORDER_COLOR)
med_navy = Side(style="medium", color=NAVY)
CELL_BORDER = Border(left=thin_side, right=thin_side, top=thin_side, bottom=thin_side)
TOTAL_BORDER = Border(top=med_navy, bottom=med_navy, left=thin_side, right=thin_side)


def _style_title_banner(ws, title: str, subtitle: str, col_count: int):
    ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=col_count)
    c1 = ws.cell(row=1, column=1, value=title)
    c1.font = Font(name="Calibri", size=14, bold=True, color="FFFFFF")
    c1.fill = PatternFill("solid", fgColor=NAVY)
    c1.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws.row_dimensions[1].height = 28

    ws.merge_cells(start_row=2, start_column=1, end_row=2, end_column=col_count)
    c2 = ws.cell(row=2, column=1, value=subtitle)
    c2.font = Font(name="Calibri", size=9.5, italic=True, color="1E293B")
    c2.fill = PatternFill("solid", fgColor=LIGHT_GRAY)
    c2.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws.row_dimensions[2].height = 18


def _style_header_row(ws, row_idx: int, headers: list[str]):
    ws.row_dimensions[row_idx].height = 24
    for i, text in enumerate(headers, start=1):
        cell = ws.cell(row=row_idx, column=i, value=text)
        cell.font = Font(name="Calibri", size=10.5, bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor=BLUE)
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = CELL_BORDER


def _apply_status_badge(cell, status: str):
    s = (status or "").strip().lower()
    if s in ("paid", "active"):
        cell.fill = PatternFill("solid", fgColor=GREEN_BG)
        cell.font = Font(name="Calibri", size=10, bold=True, color=GREEN_FG)
    elif s in ("pending", "voided", "removed"):
        cell.fill = PatternFill("solid", fgColor=RED_BG)
        cell.font = Font(name="Calibri", size=10, bold=True, color=RED_FG)
    elif s in ("partial", "recovered"):
        cell.fill = PatternFill("solid", fgColor=AMBER_BG)
        cell.font = Font(name="Calibri", size=10, bold=True, color=AMBER_FG)
    else:
        cell.fill = PatternFill("solid", fgColor=SLATE_BG)
        cell.font = Font(name="Calibri", size=10, bold=True, color=SLATE_FG)
    cell.alignment = Alignment(horizontal="center", vertical="center")


def _auto_fit_columns(ws, min_widths: dict[int, int] | None = None, max_width: int = 44):
    min_widths = min_widths or {}
    for col in ws.columns:
        col_idx = col[0].column
        letter = get_column_letter(col_idx)
        max_len = min_widths.get(col_idx, 10)
        for cell in col[2:]:  # skip merged title rows
            val = cell.value
            if val is not None:
                text = str(val)
                if len(text) > max_len:
                    max_len = len(text)
        ws.column_dimensions[letter].width = min(max_len + 4, max_width)


def generate_excel_backup(save_daily: bool = True) -> dict:
    """Builds the 4-sheet crash-protection Excel workbook atomically."""
    with _backup_lock:
        os.makedirs(BACKUP_DIR, exist_ok=True)
        os.makedirs(DAILY_DIR, exist_ok=True)

        conn = db.get_conn()
        try:
            settings = db.get_all_settings(conn)
            school_name = settings.get("school_name", "Sri Keerthana High School")
            year = settings.get("academic_year", "2026-27")
            timestamp = datetime.now().strftime("%d-%b-%Y %I:%M %p")
            iso_ts = db.now_iso()

            all_students = db.fetch_students_with_ledger(conn, "All")
            active_students = [s for s in all_students if s["status"] == "Active"]
            pending_students = [s for s in active_students if s["remaining_balance"] > 0.009]
            payments = conn.execute(
                "SELECT * FROM payments ORDER BY id DESC"
            ).fetchall()

            wb = Workbook()

            # ----------------------------------------------------------
            # Sheet 1 — Student Master (Editor Data)
            # ----------------------------------------------------------
            ws1 = wb.active
            ws1.title = "Student Master"
            headers1 = [
                "Unique Code", "Student Name", "Parent Name", "Class",
                "Phone Number", "Bus Route", "Status"
            ]
            _style_title_banner(
                ws1,
                f"{school_name} — Student Master (Editor Data)",
                f"Academic Year: {year}   |   Backup Generated: {timestamp}   |   Total Records: {len(all_students)}",
                len(headers1),
            )
            _style_header_row(ws1, 4, headers1)

            for idx, s in enumerate(all_students, start=5):
                row_vals = [
                    s["unique_code"], s["student_name"], s["parent_name"],
                    s["class_name"], s["phone"], s["bus_route_name"], s["status"]
                ]
                ws1.row_dimensions[idx].height = 20
                for c_idx, val in enumerate(row_vals, start=1):
                    cell = ws1.cell(row=idx, column=c_idx, value=val)
                    cell.border = CELL_BORDER
                    cell.font = Font(name="Calibri", size=10)
                    if c_idx in (1, 4, 5):
                        cell.alignment = Alignment(horizontal="center", vertical="center")
                    else:
                        cell.alignment = Alignment(horizontal="left", vertical="center")
                    if idx % 2 == 0 and c_idx != 7:
                        cell.fill = PatternFill("solid", fgColor="F8FAFC")
                _apply_status_badge(ws1.cell(row=idx, column=7), s["status"])

            ws1.freeze_panes = "A5"
            ws1.auto_filter.ref = f"A4:G{max(4, 4 + len(all_students))}"
            _auto_fit_columns(ws1, {1: 14, 2: 22, 3: 22, 4: 13, 5: 15, 6: 26, 7: 12})

            # ----------------------------------------------------------
            # Sheet 2 — Fee Summary Ledger
            # ----------------------------------------------------------
            ws2 = wb.create_sheet("Fee Summary Ledger")
            headers2 = [
                "Unique Code", "Student Name", "Class",
                "Class Tuition Fee", "Transport Route Fee", "Discount Given",
                "Total Fee", "Total Paid", "Remaining Balance", "Status"
            ]
            _style_title_banner(
                ws2,
                f"{school_name} — Fee Summary Ledger",
                f"Academic Year: {year}   |   Backup Generated: {timestamp}   |   Active Students: {len(active_students)}",
                len(headers2),
            )
            _style_header_row(ws2, 4, headers2)

            sum_tuition = sum_transport = sum_disc = sum_total = sum_paid = sum_rem = 0.0
            for idx, s in enumerate(active_students, start=5):
                gross = float(s["gross_total_fee"])
                row_vals = [
                    s["unique_code"], s["student_name"], s["class_name"],
                    float(s["tuition_fee_annual"]), float(s["transport_fee_annual"]),
                    float(s["discount_given"]), gross, float(s["total_paid"]),
                    float(s["remaining_balance"]), s["fee_status"]
                ]
                sum_tuition += row_vals[3]
                sum_transport += row_vals[4]
                sum_disc += row_vals[5]
                sum_total += row_vals[6]
                sum_paid += row_vals[7]
                sum_rem += row_vals[8]

                ws2.row_dimensions[idx].height = 20
                for c_idx, val in enumerate(row_vals, start=1):
                    cell = ws2.cell(row=idx, column=c_idx, value=val)
                    cell.border = CELL_BORDER
                    cell.font = Font(name="Calibri", size=10)
                    if c_idx in (1, 3):
                        cell.alignment = Alignment(horizontal="center", vertical="center")
                    elif c_idx in (4, 5, 6, 7, 8, 9):
                        cell.number_format = '₹#,##0.00'
                        cell.alignment = Alignment(horizontal="right", vertical="center")
                        if c_idx == 8:
                            cell.font = Font(name="Calibri", size=10, bold=True, color=GREEN_FG)
                        elif c_idx == 9 and val > 0.009:
                            cell.font = Font(name="Calibri", size=10, bold=True, color=RED_FG)
                    else:
                        cell.alignment = Alignment(horizontal="left", vertical="center")
                    if idx % 2 == 0 and c_idx != 10:
                        cell.fill = PatternFill("solid", fgColor="F8FAFC")
                _apply_status_badge(ws2.cell(row=idx, column=10), s["fee_status"])

            # Totals row
            tot_row = 5 + len(active_students)
            ws2.row_dimensions[tot_row].height = 23
            totals2 = ["", "TOTAL (Active Students)", f"{len(active_students)} Students",
                       sum_tuition, sum_transport, sum_disc, sum_total, sum_paid, sum_rem, ""]
            for c_idx, val in enumerate(totals2, start=1):
                cell = ws2.cell(row=tot_row, column=c_idx, value=val)
                cell.border = TOTAL_BORDER
                cell.fill = PatternFill("solid", fgColor=LIGHT_GRAY)
                cell.font = Font(name="Calibri", size=10.5, bold=True, color=NAVY)
                if c_idx in (4, 5, 6, 7, 8, 9):
                    cell.number_format = '₹#,##0.00'
                    cell.alignment = Alignment(horizontal="right", vertical="center")
                else:
                    cell.alignment = Alignment(horizontal="center" if c_idx == 3 else "left", vertical="center")

            ws2.freeze_panes = "A5"
            ws2.auto_filter.ref = f"A4:J{max(4, tot_row - 1)}"
            _auto_fit_columns(ws2, {1: 14, 2: 22, 3: 13, 4: 17, 5: 19, 6: 15, 7: 15, 8: 15, 9: 18, 10: 12})

            # ----------------------------------------------------------
            # Sheet 3 — Payment Transactions Log
            # ----------------------------------------------------------
            ws3 = wb.create_sheet("Payment Transactions Log")
            headers3 = [
                "Receipt No.", "Date", "Time", "Student Code", "Student Name",
                "Class", "Fee Type", "Amount Paid", "Discount", "Payment Mode",
                "Collected By", "Status"
            ]
            _style_title_banner(
                ws3,
                f"{school_name} — Payment Transactions Log",
                f"Academic Year: {year}   |   Backup Generated: {timestamp}   |   Total Receipts: {len(payments)}",
                len(headers3),
            )
            _style_header_row(ws3, 4, headers3)

            sum_p_amt = sum_p_disc = 0.0
            for idx, p in enumerate(payments, start=5):
                row_vals = [
                    p["receipt_no"], p["payment_date"], p["payment_time"],
                    p["student_code"], p["student_name"], p["class_name"],
                    p["fee_type"], float(p["amount_paid"]), float(p["discount_amount"]),
                    p["payment_mode"], p["collected_by_name"], p["status"]
                ]
                if p["status"] in ("Active", "Recovered"):
                    sum_p_amt += float(p["amount_paid"])
                    sum_p_disc += float(p["discount_amount"])

                ws3.row_dimensions[idx].height = 20
                for c_idx, val in enumerate(row_vals, start=1):
                    cell = ws3.cell(row=idx, column=c_idx, value=val)
                    cell.border = CELL_BORDER
                    cell.font = Font(name="Calibri", size=10)
                    if c_idx in (1, 2, 3, 4, 6, 7, 10, 11):
                        cell.alignment = Alignment(horizontal="center", vertical="center")
                    elif c_idx in (8, 9):
                        cell.number_format = '₹#,##0.00'
                        cell.alignment = Alignment(horizontal="right", vertical="center")
                    else:
                        cell.alignment = Alignment(horizontal="left", vertical="center")
                    if idx % 2 == 0 and c_idx != 12:
                        cell.fill = PatternFill("solid", fgColor="F8FAFC")
                _apply_status_badge(ws3.cell(row=idx, column=12), p["status"])

            tot_row3 = 5 + len(payments)
            ws3.row_dimensions[tot_row3].height = 23
            totals3 = ["", "", "", "", "TOTAL (Active & Recovered)", "", "", sum_p_amt, sum_p_disc, "", "", ""]
            for c_idx, val in enumerate(totals3, start=1):
                cell = ws3.cell(row=tot_row3, column=c_idx, value=val)
                cell.border = TOTAL_BORDER
                cell.fill = PatternFill("solid", fgColor=LIGHT_GRAY)
                cell.font = Font(name="Calibri", size=10.5, bold=True, color=NAVY)
                if c_idx in (8, 9):
                    cell.number_format = '₹#,##0.00'
                    cell.alignment = Alignment(horizontal="right", vertical="center")

            ws3.freeze_panes = "A5"
            ws3.auto_filter.ref = f"A4:L{max(4, tot_row3 - 1)}"
            _auto_fit_columns(ws3, {1: 13, 2: 12, 3: 10, 4: 13, 5: 22, 6: 12, 7: 15, 8: 15, 9: 13, 10: 15, 11: 16, 12: 12})

            # ----------------------------------------------------------
            # Sheet 4 — Follow-Up Remarks
            # ----------------------------------------------------------
            ws4 = wb.create_sheet("Follow-Up Remarks")
            headers4 = [
                "Student Code", "Student Name", "Class", "Parent Name",
                "Phone Number", "Remaining Balance", "Staff Remarks"
            ]
            _style_title_banner(
                ws4,
                f"{school_name} — Parent Fee Follow-Up Remarks",
                f"Academic Year: {year}   |   Backup Generated: {timestamp}   |   Students with Pending Fees: {len(pending_students)}",
                len(headers4),
            )
            _style_header_row(ws4, 4, headers4)

            for idx, s in enumerate(pending_students, start=5):
                row_vals = [
                    s["unique_code"], s["student_name"], s["class_name"],
                    s["parent_name"], s["phone"], float(s["remaining_balance"]),
                    s.get("follow_up_remarks") or ""
                ]
                ws4.row_dimensions[idx].height = 24
                for c_idx, val in enumerate(row_vals, start=1):
                    cell = ws4.cell(row=idx, column=c_idx, value=val)
                    cell.border = CELL_BORDER
                    cell.font = Font(name="Calibri", size=10)
                    if c_idx in (1, 3, 5):
                        cell.alignment = Alignment(horizontal="center", vertical="center")
                    elif c_idx == 6:
                        cell.number_format = '₹#,##0.00'
                        cell.alignment = Alignment(horizontal="right", vertical="center")
                        cell.font = Font(name="Calibri", size=10, bold=True, color=RED_FG)
                    else:
                        cell.alignment = Alignment(horizontal="left", vertical="center", wrap_text=(c_idx == 7))
                    if idx % 2 == 0:
                        cell.fill = PatternFill("solid", fgColor="F8FAFC")

            ws4.freeze_panes = "A5"
            ws4.auto_filter.ref = f"A4:G{max(4, 4 + len(pending_students))}"
            _auto_fit_columns(ws4, {1: 14, 2: 22, 3: 13, 4: 22, 5: 15, 6: 18, 7: 44}, max_width=52)

            # Save atomically
            tmp_path = LATEST_BACKUP_PATH + ".tmp"
            wb.save(tmp_path)
            os.replace(tmp_path, LATEST_BACKUP_PATH)

            daily_path = os.path.join(
                DAILY_DIR, f"Sri_Keerthana_Backup_{datetime.now().strftime('%Y-%m-%d')}.xlsx"
            )
            if save_daily:
                tmp_daily = daily_path + ".tmp"
                wb.save(tmp_daily)
                os.replace(tmp_daily, daily_path)

            with db._db_lock:
                db.set_setting(conn, "last_backup_at", iso_ts)
                conn.commit()

            return {
                "path": LATEST_BACKUP_PATH,
                "daily_path": daily_path,
                "updated_at": iso_ts,
                "size_bytes": os.path.getsize(LATEST_BACKUP_PATH),
            }
        finally:
            conn.close()
