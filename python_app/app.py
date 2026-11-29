"""
স্টুডেন্ট রেজাল্ট (Student Result) — Python Offline & Online Server
Run offline on any Windows/Mac/Linux school computer or deploy online with Gunicorn/Waitress.
"""
import hashlib
import hmac
import json
import os
import secrets
import sqlite3
from datetime import datetime, timedelta, timezone
from flask import Flask, jsonify, request, send_from_directory

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DIST_DIR = os.path.abspath(os.path.join(BASE_DIR, '..', 'dist'))
DB_PATH = os.path.join(BASE_DIR, 'student_results.db')
SEED_JSON_PATH = os.path.abspath(os.path.join(BASE_DIR, '..', 'data', 'results_db.json'))

app = Flask(__name__, static_folder=DIST_DIR, static_url_path='')
SESSIONS = {}


def init_sqlite():
    conn = sqlite3.connect(DB_PATH)
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS kv_store (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL,
            updated_at TEXT NOT NULL
        )
        """
    )
    conn.commit()
    conn.close()


def get_store():
    init_sqlite()
    conn = sqlite3.connect(DB_PATH)
    cur = conn.execute("SELECT value FROM kv_store WHERE key = 'primary_db'")
    row = cur.fetchone()
    conn.close()
    if row:
        return json.loads(row[0])
    if os.path.exists(SEED_JSON_PATH):
        with open(SEED_JSON_PATH, 'r', encoding='utf-8') as f:
            data = json.load(f)
            save_store(data)
            return data
    return None


def save_store(payload):
    init_sqlite()
    now = datetime.now(timezone.utc).isoformat()
    conn = sqlite3.connect(DB_PATH)
    conn.execute(
        """
        INSERT INTO kv_store (key, value, updated_at)
        VALUES ('primary_db', ?, ?)
        ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at
        """,
        (json.dumps(payload, ensure_ascii=False), now),
    )
    conn.commit()
    conn.close()


def get_auth_store():
    init_sqlite()
    conn = sqlite3.connect(DB_PATH)
    cur = conn.execute("SELECT value FROM kv_store WHERE key = 'auth_store'")
    row = cur.fetchone()
    conn.close()
    if row:
        return json.loads(row[0])
    return {'mainAdminHash': None, 'schoolAdminHash': None, 'teacherHashes': {}, 'siteGateHash': None, 'siteGateEnabled': True, 'siteGateHint': ''}


def save_auth_store(auth):
    init_sqlite()
    now = datetime.now(timezone.utc).isoformat()
    conn = sqlite3.connect(DB_PATH)
    conn.execute(
        """
        INSERT INTO kv_store (key, value, updated_at)
        VALUES ('auth_store', ?, ?)
        ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at
        """,
        (json.dumps(auth), now),
    )
    conn.commit()
    conn.close()


def hash_password(password):
    salt = secrets.token_hex(16)
    dk = hashlib.scrypt(password.encode('utf-8'), salt=salt.encode('utf-8'), n=16384, r=8, p=1, dklen=64)
    return f"{salt}:{dk.hex()}"


def verify_password(password, stored):
    try:
        salt, key_hex = stored.split(':')
        dk = hashlib.scrypt(password.encode('utf-8'), salt=salt.encode('utf-8'), n=16384, r=8, p=1, dklen=64)
        return hmac.compare_digest(dk.hex(), key_hex)
    except Exception:
        return False


def get_auth_user():
    header = request.headers.get('Authorization', '')
    if not header.startswith('Bearer '):
        return None
    token = header[7:].strip()
    sess = SESSIONS.get(token)
    if not sess:
        return None
    if datetime.now(timezone.utc) > sess['expiresAt']:
        del SESSIONS[token]
        return None
    return sess['user']


def issue_token(user):
    token = secrets.token_hex(32)
    SESSIONS[token] = {'user': user, 'expiresAt': datetime.now(timezone.utc) + timedelta(hours=12)}
    return token


@app.get('/api/health')
def health():
    return jsonify({'ok': True, 'engine': 'python-flask-sqlite', 'timestamp': datetime.now(timezone.utc).isoformat()})


@app.get('/api/gate/status')
def gate_status():
    auth = get_auth_store()
    env_code = os.environ.get('SITE_ACCESS_CODE', '').strip()
    gate_claimed = len(env_code) > 0 or bool(auth.get('siteGateHash'))
    gate_enabled = True if len(env_code) > 0 else auth.get('siteGateEnabled', True) is not False
    return jsonify({
        'gateEnabled': gate_enabled,
        'gateClaimed': gate_claimed,
        'hint': auth.get('siteGateHint', ''),
        'envConfigured': len(env_code) > 0,
    })


@app.post('/api/gate/setup')
def gate_setup():
    body = request.get_json(silent=True) or {}
    auth = get_auth_store()
    env_code = os.environ.get('SITE_ACCESS_CODE', '').strip()
    if env_code or auth.get('siteGateHash'):
        return jsonify({'error': 'Entry code already configured'}), 409
    if body.get('skip') is True:
        auth['siteGateEnabled'] = False
        auth['siteGateHash'] = None
        save_auth_store(auth)
        return jsonify({'ok': True, 'gateToken': secrets.token_hex(24), 'gateEnabled': False})
    code = str(body.get('code', '')).strip()
    if len(code) < 3:
        return jsonify({'error': 'Entry code must be at least 3 characters'}), 400
    auth['siteGateHash'] = hash_password(code)
    auth['siteGateEnabled'] = True
    auth['siteGateHint'] = str(body.get('hint', '')).strip()[:120]
    save_auth_store(auth)
    return jsonify({'ok': True, 'gateToken': secrets.token_hex(24), 'gateEnabled': True})


@app.post('/api/gate/verify')
def gate_verify():
    body = request.get_json(silent=True) or {}
    code = str(body.get('code', '')).strip()
    if not code:
        return jsonify({'error': 'Please enter the access code'}), 400
    auth = get_auth_store()
    env_code = os.environ.get('SITE_ACCESS_CODE', '').strip()
    if not env_code and auth.get('siteGateEnabled') is False:
        return jsonify({'ok': True, 'gateToken': secrets.token_hex(24)})
    ok = hmac.compare_digest(code, env_code) if env_code else bool(auth.get('siteGateHash') and verify_password(code, auth['siteGateHash']))
    if not ok:
        return jsonify({'error': 'Invalid entry code'}), 401
    return jsonify({'ok': True, 'gateToken': secrets.token_hex(24)})


@app.post('/api/gate/config')
def gate_config():
    user = get_auth_user()
    if not user or user.get('role') not in ('school_admin', 'main_admin'):
        return jsonify({'error': 'Admin access required'}), 403
    body = request.get_json(silent=True) or {}
    auth = get_auth_store()
    if isinstance(body.get('enabled'), bool):
        auth['siteGateEnabled'] = body['enabled']
    new_code = str(body.get('newCode', '')).strip()
    if new_code:
        if len(new_code) < 3:
            return jsonify({'error': 'Entry code must be at least 3 characters'}), 400
        auth['siteGateHash'] = hash_password(new_code)
    if isinstance(body.get('hint'), str):
        auth['siteGateHint'] = body['hint'].strip()[:120]
    save_auth_store(auth)
    return jsonify({
        'ok': True,
        'gateEnabled': auth.get('siteGateEnabled', True) is not False,
        'gateClaimed': bool(auth.get('siteGateHash')),
        'hint': auth.get('siteGateHint', ''),
    })


@app.get('/api/store')
def read_store():
    data = get_store()
    if data is None:
        return jsonify({'error': 'Database not initialized yet'}), 404
    return jsonify(data)


@app.post('/api/store')
def write_store():
    payload = request.get_json(silent=True)
    if not payload or not isinstance(payload.get('students'), list) or not isinstance(payload.get('exams'), list):
        return jsonify({'error': 'Invalid database payload'}), 400
    existing = get_store()
    user = get_auth_user()
    if existing and (not user or user.get('role') != 'main_admin'):
        payload['platform'] = existing.get('platform', payload.get('platform'))
    save_store(payload)
    return jsonify({'ok': True, 'savedAt': datetime.now(timezone.utc).isoformat()})


@app.get('/api/auth/status')
def auth_status():
    auth = get_auth_store()
    db = get_store() or {}
    env_main = os.environ.get('MAIN_ADMIN_PASSCODE', '').strip()
    teachers = db.get('teachers', [])
    return jsonify({
        'mainAdminClaimed': bool(auth.get('mainAdminHash')) or len(env_main) > 0,
        'schoolAdminClaimed': bool(auth.get('schoolAdminHash')),
        'envMainAdminConfigured': len(env_main) > 0,
        'teachersStatus': [
            {'id': t['id'], 'username': t['username'], 'hasPassword': bool(auth.get('teacherHashes', {}).get(t['id']))}
            for t in teachers
        ],
    })


@app.post('/api/auth/claim')
def auth_claim():
    body = request.get_json(silent=True) or {}
    role = body.get('role')
    password = str(body.get('password', '')).strip()
    display_name = str(body.get('displayName', '')).strip()
    if role not in ('main_admin', 'school_admin') or len(password) < 4:
        return jsonify({'error': 'Valid role and password (min 4 chars) required'}), 400

    auth = get_auth_store()
    env_main = os.environ.get('MAIN_ADMIN_PASSCODE', '').strip()

    if role == 'main_admin':
        if env_main or auth.get('mainAdminHash'):
            return jsonify({'error': 'Main Admin passcode already claimed'}), 409
        auth['mainAdminHash'] = hash_password(password)
        auth['mainAdminName'] = display_name or 'Main Admin'
        save_auth_store(auth)
        user = {'role': 'main_admin', 'name': auth['mainAdminName']}
        return jsonify({'ok': True, 'token': issue_token(user), 'user': user})

    if auth.get('schoolAdminHash'):
        return jsonify({'error': 'School Head passcode already claimed'}), 409
    auth['schoolAdminHash'] = hash_password(password)
    auth['schoolAdminName'] = display_name or 'School Head / Admin'
    save_auth_store(auth)
    user = {'role': 'school_admin', 'name': auth['schoolAdminName']}
    return jsonify({'ok': True, 'token': issue_token(user), 'user': user})


@app.post('/api/auth/login')
def auth_login():
    body = request.get_json(silent=True) or {}
    role = body.get('role')
    username = str(body.get('username', '')).strip().lower()
    password = str(body.get('password', ''))
    auth = get_auth_store()
    env_main = os.environ.get('MAIN_ADMIN_PASSCODE', '').strip()

    if role == 'main_admin':
        ok = hmac.compare_digest(password, env_main) if env_main else bool(auth.get('mainAdminHash') and verify_password(password, auth['mainAdminHash']))
        if not ok:
            return jsonify({'error': 'Invalid Main Admin password'}), 401
        user = {'role': 'main_admin', 'name': auth.get('mainAdminName') or 'Main Admin'}
        return jsonify({'ok': True, 'token': issue_token(user), 'user': user})

    if role == 'school_admin':
        if username:
            db = get_store() or {}
            head = next((t for t in db.get('teachers', []) if t.get('username', '').lower() == username and t.get('role') == 'school_admin' and t.get('active', True)), None)
            h = auth.get('teacherHashes', {}).get(head['id']) if head else None
            if not head or not h or not verify_password(password, h):
                return jsonify({'error': 'Invalid School Head credentials'}), 401
            user = {'role': 'school_admin', 'name': head['nameBn'], 'teacherId': head['id']}
            return jsonify({'ok': True, 'token': issue_token(user), 'user': user})
        if not auth.get('schoolAdminHash') or not verify_password(password, auth['schoolAdminHash']):
            return jsonify({'error': 'Invalid School Head password'}), 401
        user = {'role': 'school_admin', 'name': auth.get('schoolAdminName') or 'School Head / Admin'}
        return jsonify({'ok': True, 'token': issue_token(user), 'user': user})

    if role == 'teacher':
        db = get_store() or {}
        teacher = next((t for t in db.get('teachers', []) if t.get('username', '').lower() == username and t.get('active', True)), None)
        if not teacher:
            return jsonify({'error': 'Teacher not found'}), 401
        h = auth.get('teacherHashes', {}).get(teacher['id'])
        if not h or not verify_password(password, h):
            return jsonify({'error': 'Invalid teacher password'}), 401
        eff_role = 'school_admin' if teacher.get('role') == 'school_admin' else 'teacher'
        user = {
            'role': eff_role,
            'name': teacher['nameBn'],
            'teacherId': teacher['id'],
            'assignedSubjectCodes': None if eff_role == 'school_admin' else teacher.get('assignedSubjectCodes', []),
        }
        return jsonify({'ok': True, 'token': issue_token(user), 'user': user})

    return jsonify({'error': 'Invalid role'}), 400


@app.post('/api/teachers')
def manage_teachers():
    user = get_auth_user()
    if not user or user.get('role') not in ('school_admin', 'main_admin'):
        return jsonify({'error': 'School Admin access required'}), 403
    body = request.get_json(silent=True) or {}
    db = get_store()
    auth = get_auth_store()
    if body.get('action') == 'delete' and body.get('teacher', {}).get('id'):
        tid = body['teacher']['id']
        db['teachers'] = [t for t in db.get('teachers', []) if t['id'] != tid]
        auth['teacherHashes'].pop(tid, None)
        save_store(db)
        save_auth_store(auth)
        return jsonify({'ok': True, 'teachers': db['teachers']})
    t = body.get('teacher') or {}
    tid = str(t.get('id') or f"tch_{int(datetime.now(timezone.utc).timestamp() * 1000)}")
    clean = {
        'id': tid,
        'role': 'school_admin' if t.get('role') == 'school_admin' else 'teacher',
        'nameBn': str(t.get('nameBn') or t.get('nameEn', '')).strip(),
        'nameEn': str(t.get('nameEn') or t.get('nameBn', '')).strip(),
        'username': str(t.get('username', '')).strip().lower(),
        'assignedSubjectCodes': [str(c) for c in t.get('assignedSubjectCodes', [])],
        'active': t.get('active', True),
        'createdAt': t.get('createdAt') or datetime.now(timezone.utc).isoformat(),
    }
    teachers = db.get('teachers', [])
    idx = next((i for i, x in enumerate(teachers) if x['id'] == tid), -1)
    if idx >= 0:
        teachers[idx] = clean
    else:
        teachers.append(clean)
    pw = str(body.get('password', '')).strip()
    if len(pw) >= 4:
        auth['teacherHashes'][tid] = hash_password(pw)
    db['teachers'] = teachers
    save_store(db)
    save_auth_store(auth)
    return jsonify({'ok': True, 'teachers': teachers})


@app.post('/api/marks/teacher-save')
def teacher_save_marks():
    user = get_auth_user()
    if not user or user.get('role') not in ('teacher', 'school_admin', 'main_admin'):
        return jsonify({'error': 'Authentication required'}), 401
    body = request.get_json(silent=True) or {}
    exam_id = body.get('examId')
    entries = body.get('entries', [])
    db = get_store()
    allowed = None
    actor = user.get('name', 'Teacher')
    if user['role'] == 'teacher':
        t = next((x for x in db.get('teachers', []) if x['id'] == user.get('teacherId')), None)
        if not t or not t.get('active', True):
            return jsonify({'error': 'Teacher inactive'}), 403
        allowed = t.get('assignedSubjectCodes', [])
        actor = t['nameBn']
    now = datetime.now(timezone.utc).isoformat()
    for item in entries:
        sid = str(item.get('studentId', ''))
        marks = item.get('marks', {})
        if allowed is not None:
            for code in marks.keys():
                if code not in allowed:
                    return jsonify({'error': f'Subject {code} not assigned to your account'}), 403
        rec = next((m for m in db.get('examMarks', []) if m['studentId'] == sid and m['examId'] == exam_id), None)
        if not rec:
            rec = {'studentId': sid, 'examId': exam_id, 'marks': {}, 'attendancePercent': 90, 'updatedAt': now}
            db.setdefault('examMarks', []).append(rec)
        for code, raw in marks.items():
            rec['marks'][code] = {
                'written': int(raw.get('written', 0)),
                'mcq': int(raw.get('mcq', 0)),
                'practical': int(raw.get('practical', 0)),
                'updatedByName': actor,
                'updatedByRole': 'teacher' if user['role'] == 'teacher' else 'school_admin',
                'updatedAt': now,
            }
        rec['updatedAt'] = now
    save_store(db)
    return jsonify({'ok': True, 'examMarks': db['examMarks']})


@app.post('/api/platform/config')
def update_platform():
    user = get_auth_user()
    if not user or user.get('role') != 'main_admin':
        return jsonify({'error': 'Main Admin access required'}), 403
    body = request.get_json(silent=True) or {}
    db = get_store()
    db['platform'] = body
    save_store(db)
    return jsonify({'ok': True, 'db': db})


@app.post('/api/orders')
def submit_order():
    body = request.get_json(silent=True) or {}
    db = get_store()
    plan = next((p for p in db.get('platform', {}).get('plans', []) if p['id'] == body.get('planId')), None)
    if not plan:
        return jsonify({'error': 'Plan not found'}), 404
    order = {
        'id': f"ord_{int(datetime.now(timezone.utc).timestamp() * 1000)}",
        'schoolNameBn': str(body.get('schoolNameBn') or body.get('schoolNameEn', '')).strip(),
        'schoolNameEn': str(body.get('schoolNameEn') or body.get('schoolNameBn', '')).strip(),
        'eiin': str(body.get('eiin', '000000')).strip(),
        'contactPhone': str(body.get('contactPhone', '')).strip(),
        'planId': plan['id'],
        'planName': plan['nameBn'],
        'amountBdt': plan['priceBdt'],
        'paymentMethod': body.get('paymentMethod', 'bkash'),
        'senderNumber': str(body.get('senderNumber', '')).strip(),
        'transactionId': str(body.get('transactionId', '')).strip().upper(),
        'status': 'pending',
        'createdAt': datetime.now(timezone.utc).isoformat(),
    }
    db['platform'].setdefault('orders', []).insert(0, order)
    db['institution']['isCustomized'] = True
    db['institution']['nameBn'] = order['schoolNameBn']
    db['institution']['nameEn'] = order['schoolNameEn']
    db['institution']['eiin'] = order['eiin']
    db['institution']['activePlanId'] = plan['id']
    db['institution']['activePlanName'] = plan['nameBn']
    db['institution']['licenseStatus'] = 'pending_verification'
    save_store(db)
    return jsonify({'ok': True, 'order': order, 'db': db})


@app.get('/api/sms/config')
def sms_config():
    raw_url = os.environ.get('SMS_GATEWAY_URL', 'https://api.example-sms-gateway.com/v1/send')
    api_key = os.environ.get('SMS_API_KEY', '')
    sender_id = os.environ.get('SMS_SENDER_ID', 'StudentResult')
    is_placeholder = not api_key or api_key == 'MY_SMS_GATEWAY_API_KEY' or 'example-sms-gateway.com' in raw_url
    return jsonify({
        'mode': 'placeholder' if is_placeholder else 'live_gateway',
        'senderId': sender_id,
        'endpointHost': raw_url.split('/')[2] if '//' in raw_url else 'api.example-sms-gateway.com',
    })


@app.post('/api/sms/dispatch')
def sms_dispatch():
    payload = request.get_json(silent=True) or {}
    exam_id = payload.get('examId')
    recipients = payload.get('recipients')
    if not isinstance(exam_id, str) or not isinstance(recipients, list) or len(recipients) == 0:
        return jsonify({'error': 'examId and non-empty recipients list are required'}), 400
    if len(recipients) > 200:
        return jsonify({'error': 'Maximum 200 recipients per batch'}), 400

    now = datetime.now(timezone.utc).isoformat()
    logs = []
    for idx, item in enumerate(recipients):
        phone = str((item or {}).get('phone', '')).strip()
        message = str((item or {}).get('message', '')).strip()[:480]
        logs.append({
            'id': f'sms_{int(datetime.now(timezone.utc).timestamp() * 1000)}_{idx}',
            'examId': exam_id,
            'studentId': str((item or {}).get('studentId', '')).strip(),
            'studentName': str((item or {}).get('studentName', '')).strip(),
            'roll': str((item or {}).get('roll', '')).strip(),
            'phone': phone,
            'message': message,
            'status': 'simulated_placeholder' if len(phone) >= 6 and message else 'failed',
            'providerMode': 'placeholder',
            'providerMessageId': f'PLH-PY-{idx + 1}',
            'sentAt': now,
        })
    return jsonify({'ok': True, 'logs': logs})


@app.route('/', defaults={'path': ''})
@app.route('/<path:path>')
def serve_spa(path):
    if path and os.path.exists(os.path.join(DIST_DIR, path)):
        return send_from_directory(DIST_DIR, path)
    index_path = os.path.join(DIST_DIR, 'index.html')
    if os.path.exists(index_path):
        return send_from_directory(DIST_DIR, 'index.html')
    return (
        "<h2>Student Result Python Server Running</h2>"
        "<p>Run <code>npm run build</code> first to generate the <code>dist/</code> frontend bundle.</p>",
        200,
    )


if __name__ == '__main__':
    init_sqlite()
    port = int(os.environ.get('PORT', 3000))
    print(f"Student Result Python Server active at http://127.0.0.1:{port}")
    app.run(host='0.0.0.0', port=port, debug=False)
