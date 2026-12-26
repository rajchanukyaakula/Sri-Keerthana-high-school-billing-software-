"""
Sri Keerthana High School — Fee Billing & Management System
Database layer (SQLite with WAL mode for crash safety & persistence).
"""

import hashlib
import json
import os
import secrets
import sqlite3
import threading
from datetime import datetime, timedelta

import sys
if getattr(sys, "frozen", False):
    BASE_DIR = os.path.dirname(os.path.abspath(sys.executable))
    # Inside macOS .app bundle Contents/MacOS -> place data beside the .app bundle
    if BASE_DIR.endswith(".app/Contents/MacOS"):
        BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(BASE_DIR)))
else:
    BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(BASE_DIR, "data")
DB_PATH = os.path.join(DATA_DIR, "school_fees.db")

_db_lock = threading.RLock()

CLASSES_SEED = [
    (1, "Nursery", 12000),
    (2, "LKG", 13500),
    (3, "UKG", 14500),
    (4, "1st Class", 16000),
    (5, "2nd Class", 17000),
    (6, "3rd Class", 18000),
    (7, "4th Class", 19000),
    (8, "5th Class", 20500),
    (9, "6th Class", 22000),
    (10, "7th Class", 24000),
    (11, "8th Class", 26000),
    (12, "9th Class", 28000),
    (13, "10th Class", 32000),
]

BUS_ROUTES_SEED = [
    ("Route 1 - Allagadda Town", 5000),
    ("Route 2 - Rudravaram Road", 7500),
    ("Route 3 - Chagalamarri", 9000),
    ("Route 4 - Sirvel / Ahobilam Rd", 10500),
]


def now_local():
    return datetime.now()


def now_iso():
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def today_str():
    return datetime.now().strftime("%Y-%m-%d")


def hash_password(password: str, salt: str | None = None) -> str:
    if salt is None:
        salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), salt.encode("utf-8"), 120000
    ).hex()
    return f"{salt}${digest}"


def verify_password(password: str, stored_hash: str) -> bool:
    if not stored_hash or "$" not in stored_hash:
        return False
    salt, expected = stored_hash.split("$", 1)
    actual = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), salt.encode("utf-8"), 120000
    ).hex()
    return secrets.compare_digest(actual, expected)


def get_conn():
    os.makedirs(DATA_DIR, exist_ok=True)
    conn = sqlite3.connect(DB_PATH, timeout=30, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    conn.execute("PRAGMA busy_timeout=10000;")
    return conn


def init_db():
    with _db_lock:
        conn = get_conn()
        try:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS settings (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS users (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
                    display_name TEXT NOT NULL,
                    role TEXT NOT NULL CHECK(role IN ('admin','editor','accountant')),
                    password_hash TEXT NOT NULL,
                    active INTEGER NOT NULL DEFAULT 1,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS sessions (
                    token TEXT PRIMARY KEY,
                    user_id INTEGER NOT NULL,
                    created_at TEXT NOT NULL,
                    expires_at TEXT NOT NULL,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS classes (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    sort_order INTEGER NOT NULL UNIQUE,
                    name TEXT NOT NULL UNIQUE,
                    tuition_fee REAL NOT NULL DEFAULT 0
                );

                CREATE TABLE IF NOT EXISTS bus_routes (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    route_name TEXT NOT NULL UNIQUE COLLATE NOCASE,
                    annual_fee REAL NOT NULL DEFAULT 0,
                    active INTEGER NOT NULL DEFAULT 1,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS students (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    unique_code TEXT NOT NULL UNIQUE COLLATE NOCASE,
                    student_name TEXT NOT NULL,
                    parent_name TEXT NOT NULL,
                    class_id INTEGER NOT NULL,
                    phone TEXT NOT NULL,
                    bus_route_id INTEGER,
                    status TEXT NOT NULL DEFAULT 'Active' CHECK(status IN ('Active','Removed','Graduated')),
                    academic_year TEXT NOT NULL,
                    tuition_fee_annual REAL NOT NULL DEFAULT 0,
                    transport_fee_annual REAL NOT NULL DEFAULT 0,
                    follow_up_remarks TEXT NOT NULL DEFAULT '',
                    follow_up_updated_at TEXT,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    removed_at TEXT,
                    FOREIGN KEY (class_id) REFERENCES classes(id),
                    FOREIGN KEY (bus_route_id) REFERENCES bus_routes(id) ON DELETE SET NULL
                );

                CREATE TABLE IF NOT EXISTS payments (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    receipt_no TEXT NOT NULL UNIQUE COLLATE NOCASE,
                    student_id INTEGER NOT NULL,
                    student_code TEXT NOT NULL,
                    student_name TEXT NOT NULL,
                    parent_name TEXT NOT NULL,
                    class_name TEXT NOT NULL,
                    bus_route_name TEXT NOT NULL DEFAULT 'None',
                    academic_year TEXT NOT NULL,
                    payment_date TEXT NOT NULL,
                    payment_time TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    fee_type TEXT NOT NULL CHECK(fee_type IN ('Tuition Fee','Transport Fee','Both')),
                    tuition_paid REAL NOT NULL DEFAULT 0,
                    transport_paid REAL NOT NULL DEFAULT 0,
                    amount_paid REAL NOT NULL DEFAULT 0,
                    discount_amount REAL NOT NULL DEFAULT 0,
                    discount_reason TEXT NOT NULL DEFAULT '',
                    payment_mode TEXT NOT NULL,
                    payment_reference TEXT NOT NULL DEFAULT '',
                    period_label TEXT NOT NULL DEFAULT '',
                    collected_by_id INTEGER NOT NULL,
                    collected_by_username TEXT NOT NULL,
                    collected_by_name TEXT NOT NULL,
                    status TEXT NOT NULL DEFAULT 'Active' CHECK(status IN ('Active','Voided','Recovered')),
                    pdf_path TEXT NOT NULL DEFAULT '',
                    modified_by TEXT,
                    modified_at TEXT,
                    modify_note TEXT,
                    FOREIGN KEY (student_id) REFERENCES students(id)
                );

                CREATE TABLE IF NOT EXISTS audit_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    action TEXT NOT NULL,
                    entity_type TEXT NOT NULL,
                    entity_id INTEGER,
                    entity_ref TEXT,
                    old_value TEXT,
                    new_value TEXT,
                    reason TEXT,
                    performed_by TEXT NOT NULL,
                    performed_role TEXT NOT NULL,
                    performed_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS promotions (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    from_year TEXT NOT NULL,
                    to_year TEXT NOT NULL,
                    promoted_count INTEGER NOT NULL,
                    graduated_count INTEGER NOT NULL,
                    performed_by TEXT NOT NULL,
                    performed_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS student_history (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    student_id INTEGER NOT NULL,
                    unique_code TEXT NOT NULL,
                    academic_year TEXT NOT NULL,
                    class_name TEXT NOT NULL,
                    bus_route_name TEXT NOT NULL,
                    tuition_fee REAL NOT NULL,
                    transport_fee REAL NOT NULL,
                    total_discount REAL NOT NULL,
                    total_paid REAL NOT NULL,
                    closing_balance REAL NOT NULL,
                    archived_reason TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    FOREIGN KEY (student_id) REFERENCES students(id)
                );

                CREATE INDEX IF NOT EXISTS idx_students_code ON students(unique_code);
                CREATE INDEX IF NOT EXISTS idx_students_status ON students(status);
                CREATE INDEX IF NOT EXISTS idx_payments_student ON payments(student_id);
                CREATE INDEX IF NOT EXISTS idx_payments_date ON payments(payment_date);
                CREATE INDEX IF NOT EXISTS idx_payments_year ON payments(academic_year);
                CREATE INDEX IF NOT EXISTS idx_payments_receipt ON payments(receipt_no);
                """
            )
            conn.commit()
            _seed_if_empty(conn)
        finally:
            conn.close()


def _seed_if_empty(conn: sqlite3.Connection):
    # Settings defaults
    defaults = {
        "school_name": "Sri Keerthana High School",
        "school_subtitle": "English Medium • Knowledge Is Power",
        "school_address": "Allagadda, Nandyal District, Andhra Pradesh - 518543",
        "school_phone": "08519-220456 / +91 98480 12345",
        "academic_year": "2026-27",
        "next_receipt_seq": "1",
        "last_backup_at": "",
    }
    for k, v in defaults.items():
        conn.execute(
            "INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)", (k, v)
        )

    # Users (4 distinct accounts)
    if conn.execute("SELECT COUNT(*) FROM users").fetchone()[0] == 0:
        ts = now_iso()
        users = [
            ("admin", "Principal (Admin)", "admin", hash_password("admin123"), ts),
            ("editor", "Data Editor", "editor", hash_password("editor123"), ts),
            ("accountant1", "Accountant 1", "accountant", hash_password("acc123"), ts),
            ("accountant2", "Accountant 2", "accountant", hash_password("acc234"), ts),
        ]
        conn.executemany(
            "INSERT INTO users (username, display_name, role, password_hash, created_at) VALUES (?,?,?,?,?)",
            users,
        )

    # Classes
    if conn.execute("SELECT COUNT(*) FROM classes").fetchone()[0] == 0:
        conn.executemany(
            "INSERT INTO classes (sort_order, name, tuition_fee) VALUES (?,?,?)",
            CLASSES_SEED,
        )

    # Bus routes
    if conn.execute("SELECT COUNT(*) FROM bus_routes").fetchone()[0] == 0:
        ts = now_iso()
        conn.executemany(
            "INSERT INTO bus_routes (route_name, annual_fee, active, created_at) VALUES (?,?,1,?)",
            [(name, fee, ts) for name, fee in BUS_ROUTES_SEED],
        )

    # Sample Students & Payments (only when DB is brand new)
    if conn.execute("SELECT COUNT(*) FROM students").fetchone()[0] == 0:
        _seed_sample_data(conn)

    conn.commit()


def _seed_sample_data(conn: sqlite3.Connection):
    ts = now_iso()
    today = today_str()
    yesterday = (datetime.now() - timedelta(days=1)).strftime("%Y-%m-%d")
    last_week = (datetime.now() - timedelta(days=6)).strftime("%Y-%m-%d")
    year = conn.execute("SELECT value FROM settings WHERE key='academic_year'").fetchone()["value"]

    class_map = {
        r["name"]: (r["id"], r["tuition_fee"])
        for r in conn.execute("SELECT id, name, tuition_fee FROM classes").fetchall()
    }
    route_map = {
        r["route_name"]: (r["id"], r["annual_fee"])
        for r in conn.execute("SELECT id, route_name, annual_fee FROM bus_routes").fetchall()
    }

    r1 = "Route 1 - Allagadda Town"
    r2 = "Route 2 - Rudravaram Road"
    r3 = "Route 3 - Chagalamarri"
    r4 = "Route 4 - Sirvel / Ahobilam Rd"

    sample_students = [
        ("SK-101", "K. Sai Charan", "K. Venkateswarlu", "Nursery", "9848011101", r1, ""),
        ("SK-102", "M. Harshitha", "M. Srinivasulu", "LKG", "9848011102", r2, "Parent promised to pay balance next Friday."),
        ("SK-103", "P. Karthik Reddy", "P. Rami Reddy", "UKG", "9848011103", None, ""),
        ("SK-104", "S. Lakshmi Priya", "S. Narayana", "1st Class", "9848011104", r1, ""),
        ("SK-105", "B. Varun Tej", "B. Subbaiah", "2nd Class", "9848011105", r3, "Called on Monday - requested 10 days time."),
        ("SK-106", "T. Ananya", "T. Ramesh Babu", "3rd Class", "9848011106", None, ""),
        ("SK-107", "R. Mahesh", "R. Prasad", "4th Class", "9848011107", r2, ""),
        ("SK-108", "G. Sneha Latha", "G. Krishna Murthy", "5th Class", "9848011108", r4, "Not reachable. Try evening after 6 PM."),
        ("SK-109", "N. Rohith", "N. Sudhakar", "6th Class", "9848011109", r1, ""),
        ("SK-110", "D. Kavya Sri", "D. Mallikarjuna", "7th Class", "9848011110", r3, ""),
        ("SK-111", "V. Pranav", "V. Nagaraju", "8th Class", "9848011111", None, "Will clear full fee on salary date (5th)."),
        ("SK-112", "Y. Bhavani", "Y. Chandrasekhar", "9th Class", "9848011112", r4, ""),
        ("SK-113", "C. Abhinav", "C. Ravi Kumar", "10th Class", "9848011113", r2, ""),
        ("SK-114", "J. Meghana", "J. Rajasekhar", "10th Class", "9848011114", None, "Board exam student - follow up with father."),
    ]

    student_ids = {}
    for code, sname, pname, cname, phone, rname, remark in sample_students:
        cid, tfee = class_map[cname]
        if rname:
            rid, rfee = route_map[rname]
        else:
            rid, rfee = None, 0.0
        cur = conn.execute(
            """
            INSERT INTO students
            (unique_code, student_name, parent_name, class_id, phone, bus_route_id, status,
             academic_year, tuition_fee_annual, transport_fee_annual, follow_up_remarks,
             follow_up_updated_at, created_at, updated_at)
            VALUES (?,?,?,?,?,?, 'Active', ?, ?, ?, ?, ?, ?, ?)
            """,
            (code, sname, pname, cid, phone, rid, year, tfee, rfee, remark, ts if remark else None, ts, ts),
        )
        student_ids[code] = (cur.lastrowid, sname, pname, cname, rname or "None", tfee, rfee)

    acc1 = conn.execute("SELECT id, username, display_name FROM users WHERE username='accountant1'").fetchone()
    acc2 = conn.execute("SELECT id, username, display_name FROM users WHERE username='accountant2'").fetchone()

    sample_payments = [
        # Fully paid
        ("SK-101", "Both", 12000, 5000, 0, "", "UPI", "UPI6123987612", today, "09:42:15", acc1, "Annual Fee 2026-27"),
        ("SK-104", "Both", 15500, 5000, 500, "Sibling concession", "Cash", "", today, "10:15:30", acc2, "Annual Fee 2026-27"),
        ("SK-107", "Both", 19000, 7500, 0, "", "Bank Transfer", "NEFT8823110", yesterday, "11:20:00", acc1, "Annual Fee 2026-27"),
        ("SK-110", "Both", 23000, 9000, 1000, "Merit scholarship", "UPI", "UPI5566778899", last_week, "14:05:10", acc2, "Annual Fee 2026-27"),
        # Partial
        ("SK-102", "Tuition Fee", 7000, 0, 0, "", "Cash", "", today, "10:48:22", acc1, "Term 1"),
        ("SK-105", "Both", 8000, 4000, 0, "", "UPI", "UPI4411223344", yesterday, "15:12:40", acc2, "Term 1"),
        ("SK-109", "Tuition Fee", 12000, 0, 0, "", "Cheque", "CHQ-204912", last_week, "12:30:00", acc1, "Term 1"),
        ("SK-113", "Both", 20000, 5000, 1000, "Staff reference discount", "Cash", "", today, "11:05:45", acc2, "Term 1"),
        ("SK-112", "Transport Fee", 0, 10500, 0, "", "UPI", "UPI9900112233", last_week, "16:20:00", acc1, "Transport Annual"),
    ]

    seq = 1
    for code, ftype, tpaid, trpaid, disc, dreason, mode, ref, pdate, ptime, acc, period in sample_payments:
        sid, sname, pname, cname, rname, _, _ = student_ids[code]
        rno = f"RCT-{seq:04d}"
        seq += 1
        conn.execute(
            """
            INSERT INTO payments
            (receipt_no, student_id, student_code, student_name, parent_name, class_name,
             bus_route_name, academic_year, payment_date, payment_time, created_at,
             fee_type, tuition_paid, transport_paid, amount_paid, discount_amount,
             discount_reason, payment_mode, payment_reference, period_label,
             collected_by_id, collected_by_username, collected_by_name, status)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'Active')
            """,
            (
                rno, sid, code, sname, pname, cname, rname, year,
                pdate, ptime, f"{pdate} {ptime}", ftype,
                tpaid, trpaid, tpaid + trpaid, disc, dreason,
                mode, ref, period, acc["id"], acc["username"], acc["display_name"],
            ),
        )

    conn.execute("UPDATE settings SET value=? WHERE key='next_receipt_seq'", (str(seq),))


def get_setting(conn: sqlite3.Connection, key: str, default: str = "") -> str:
    row = conn.execute("SELECT value FROM settings WHERE key=?", (key,)).fetchone()
    return row["value"] if row else default


def set_setting(conn: sqlite3.Connection, key: str, value: str):
    conn.execute(
        "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
        (key, value),
    )


def get_all_settings(conn: sqlite3.Connection) -> dict:
    rows = conn.execute("SELECT key, value FROM settings").fetchall()
    return {r["key"]: r["value"] for r in rows}


def log_audit(conn, action, entity_type, entity_id, entity_ref, old_value, new_value, reason, user):
    conn.execute(
        """
        INSERT INTO audit_logs
        (action, entity_type, entity_id, entity_ref, old_value, new_value, reason, performed_by, performed_role, performed_at)
        VALUES (?,?,?,?,?,?,?,?,?,?)
        """,
        (
            action,
            entity_type,
            entity_id,
            entity_ref,
            json.dumps(old_value, ensure_ascii=False) if old_value is not None else None,
            json.dumps(new_value, ensure_ascii=False) if new_value is not None else None,
            reason or "",
            user["username"],
            user["role"],
            now_iso(),
        ),
    )


def compute_student_ledger_row(conn: sqlite3.Connection, student_row: sqlite3.Row, academic_year: str) -> dict:
    d = dict(student_row)
    agg = conn.execute(
        """
        SELECT
            COALESCE(SUM(tuition_paid), 0) AS tuition_paid,
            COALESCE(SUM(transport_paid), 0) AS transport_paid,
            COALESCE(SUM(amount_paid), 0) AS total_paid,
            COALESCE(SUM(discount_amount), 0) AS total_discount,
            COUNT(*) AS payment_count
        FROM payments
        WHERE student_id = ? AND academic_year = ? AND status IN ('Active','Recovered')
        """,
        (d["id"], academic_year),
    ).fetchone()

    tuition_fee = float(d["tuition_fee_annual"] or 0)
    transport_fee = float(d["transport_fee_annual"] or 0)
    gross_total = tuition_fee + transport_fee
    discount_given = float(agg["total_discount"] or 0)
    total_paid = float(agg["total_paid"] or 0)
    tuition_paid = float(agg["tuition_paid"] or 0)
    transport_paid = float(agg["transport_paid"] or 0)
    net_fee = max(0.0, gross_total - discount_given)
    remaining = max(0.0, gross_total - discount_given - total_paid)

    if gross_total <= 0 and remaining <= 0.009:
        fee_status = "Paid"
    elif remaining <= 0.009:
        fee_status = "Paid"
    elif total_paid > 0 or discount_given > 0:
        fee_status = "Partial"
    else:
        fee_status = "Pending"

    d.update(
        {
            "tuition_fee_annual": tuition_fee,
            "transport_fee_annual": transport_fee,
            "gross_total_fee": gross_total,
            "discount_given": discount_given,
            "net_total_fee": net_fee,
            "tuition_paid": tuition_paid,
            "transport_paid": transport_paid,
            "total_paid": total_paid,
            "remaining_balance": remaining,
            "payment_count": int(agg["payment_count"] or 0),
            "fee_status": fee_status,
            "bus_route_name": d.get("bus_route_name") or "None",
        }
    )
    return d


def fetch_students_with_ledger(conn: sqlite3.Connection, status_filter: str = "Active") -> list[dict]:
    year = get_setting(conn, "academic_year", "2026-27")
    query = """
        SELECT s.*, c.name AS class_name, c.sort_order AS class_order,
               b.route_name AS bus_route_name
        FROM students s
        JOIN classes c ON c.id = s.class_id
        LEFT JOIN bus_routes b ON b.id = s.bus_route_id
    """
    params = []
    if status_filter and status_filter != "All":
        query += " WHERE s.status = ?"
        params.append(status_filter)
    query += " ORDER BY c.sort_order ASC, s.unique_code ASC"
    rows = conn.execute(query, params).fetchall()
    return [compute_student_ledger_row(conn, r, year) for r in rows]


def next_receipt_number(conn: sqlite3.Connection) -> str:
    seq = int(get_setting(conn, "next_receipt_seq", "1"))
    rno = f"RCT-{seq:04d}"
    while conn.execute("SELECT 1 FROM payments WHERE receipt_no = ?", (rno,)).fetchone():
        seq += 1
        rno = f"RCT-{seq:04d}"
    set_setting(conn, "next_receipt_seq", str(seq + 1))
    return rno
