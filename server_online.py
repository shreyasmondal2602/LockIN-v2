"""LockIN local college prototype. Python 3.10+, standard library only.

Run: python server.py
This server supports local development and public hosting when LOCKIN_PUBLIC=1 is set.
"""
from __future__ import annotations

import csv
import hashlib
import hmac
import json
import math
import mimetypes
import os
from pathlib import Path
import re
import secrets
import threading
import time
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit
import webbrowser

ROOT = Path(__file__).resolve().parent
DATA = Path(os.environ.get('LOCKIN_DATA_DIR', ROOT / 'data'))
LOCK = threading.RLock()
AUTH = {}
ATTEMPTS = defaultdict(list)
SCHEMAS = {
    'users': ['id', 'name', 'email', 'password_hash', 'created_at', 'leaderboard', 'timezone_offset'],
    'sites': ['id', 'user_id', 'domain', 'category'],
    'sessions': ['id', 'user_id', 'title', 'mode', 'minutes', 'start_at', 'end_at', 'status', 'finished_at', 'blocked_json', 'essential_json', 'goal_id'],
    'events': ['id', 'user_id', 'session_id', 'kind', 'site', 'trigger', 'note', 'at', 'recovery_seconds'],
    'schedules': ['id', 'user_id', 'title', 'time', 'days'],
    'goals': ['id', 'user_id', 'date', 'title', 'target_minutes', 'completed', 'created_at'],
}


class Invalid(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def identifier():
    return secrets.token_hex(12)


def read_table(name):
    path = DATA / (name + '.csv')
    if not path.exists():
        return []
    with path.open(newline='', encoding='utf-8') as f:
        return list(csv.DictReader(f))


def write_table(name, rows):
    DATA.mkdir(parents=True, exist_ok=True)
    path = DATA / (name + '.csv')
    temp = path.with_suffix('.csv.tmp')
    with temp.open('w', newline='', encoding='utf-8') as f:
        writer = csv.DictWriter(f, fieldnames=SCHEMAS[name], extrasaction='ignore')
        writer.writeheader()
        writer.writerows(rows)
        f.flush()
        os.fsync(f.fileno())
    os.replace(temp, path)


def text_field(data, key, maximum=120, required=True):
    value = data.get(key, '')
    if not isinstance(value, str):
        raise Invalid(f'{key.replace("_", " ").capitalize()} must be text.')
    value = value.strip()
    if len(value) > maximum or (required and not value):
        raise Invalid(f'Enter {key.replace("_", " ")} using {"1" if required else "0"}–{maximum} characters.')
    return value


def number(data, key, minimum, maximum, default=None):
    try:
        value = float(data.get(key, default))
    except (TypeError, ValueError):
        raise Invalid(f'Enter a valid {key.replace("_", " ")}.')
    if not math.isfinite(value) or not minimum <= value <= maximum:
        raise Invalid(f'{key.replace("_", " ").capitalize()} must be between {minimum} and {maximum}.')
    return value


def normalize_domain(value):
    if not isinstance(value, str) or len(value) > 300:
        raise Invalid('Enter a website domain such as instagram.com.')
    try:
        raw = value.strip().lower()
        parsed = urlsplit(raw if '://' in raw else 'https://' + raw)
        domain = (parsed.hostname or '').encode('idna').decode('ascii').rstrip('.')
        if parsed.username or parsed.password or parsed.scheme not in ('http', 'https'):
            raise ValueError()
    except (ValueError, UnicodeError):
        raise Invalid('Enter a website domain such as instagram.com.')
    # Never let an ordinary site rule cut off the local portal or local network.
    labels = domain.split('.')
    if (len(labels) < 2 or len(domain) > 253 or domain.endswith(('.local', '.localhost'))
            or all(c.isdigit() or c == '.' for c in domain)
            or any(not re.fullmatch(r'[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?', s) for s in labels)):
        raise Invalid('Use a public website domain, not a local address or IP address.')
    return domain


def hash_password(password):
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac('sha256', password.encode(), bytes.fromhex(salt), 600000).hex()
    return f'pbkdf2_sha256$600000${salt}${digest}'


def verify_password(password, stored):
    try:
        _, rounds, salt, expected = stored.split('$')
        actual = hashlib.pbkdf2_hmac('sha256', password.encode(), bytes.fromhex(salt), int(rounds)).hex()
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError):
        return False


def expire_sessions():
    rows = read_table('sessions')
    changed = False
    now = time.time()
    for row in rows:
        if row['status'] == 'pending' and now - float(row['start_at']) > 30:
            row.update(status='cancelled', finished_at=str(now))
            changed = True
        elif row['status'] == 'active' and now >= float(row['end_at']):
            row.update(status='completed', finished_at=row['end_at'])
            changed = True
    if changed:
        write_table('sessions', rows)
    return rows


def public_session(row):
    return {
        'id': row['id'], 'userId': row['user_id'], 'title': row['title'], 'mode': row['mode'],
        'minutes': int(row['minutes']), 'startAt': float(row['start_at']) * 1000,
        'endAt': float(row['end_at']) * 1000, 'status': row['status'],
        'finishedAt': float(row['finished_at'] or 0) * 1000,
        'blocked': json.loads(row['blocked_json']), 'essential': json.loads(row['essential_json']),
        'goalId': row.get('goal_id', ''),
    }


def user_points(user, rows):
    days = defaultdict(int)
    zone = timezone(timedelta(minutes=int(user['timezone_offset'])))
    for row in rows:
        if row['user_id'] == user['id'] and row['status'] == 'completed':
            day = datetime.fromtimestamp(float(row['end_at']), zone).date().isoformat()
            days[day] += int(row['minutes'])
    return sum(min(120, minutes) for minutes in days.values())


def state_for(user, csrf):
    sessions = expire_sessions()
    own = [public_session(s) for s in sessions if s['user_id'] == user['id']]
    leaders = [{'name': u['name'], 'points': user_points(u, sessions), 'you': u['id'] == user['id']}
               for u in read_table('users') if u['leaderboard'] == 'yes']
    leaders.sort(key=lambda r: (-r['points'], r['name'].casefold()))
    return {
        'user': {k: user[k] for k in ('id', 'name', 'email', 'leaderboard', 'timezone_offset')}, 'csrf': csrf,
        'now': time.time() * 1000, 'points': user_points(user, sessions),
        'sessions': list(reversed(own)),
        'active': next((s for s in own if s['status'] in ('active', 'pending')), None),
        'sites': [r for r in read_table('sites') if r['user_id'] == user['id']],
        'events': [r for r in read_table('events') if r['user_id'] == user['id']],
        'schedules': [r for r in read_table('schedules') if r['user_id'] == user['id']],
        'goals': [r for r in read_table('goals') if r['user_id'] == user['id']],
        'leaderboard': leaders[:100],
    }


def mutate(user, route, data):
    uid = user['id']
    sessions = expire_sessions()
    active = next((s for s in sessions if s['user_id'] == uid and s['status'] in ('active', 'pending')), None)
    if route in ('sites/add', 'sites/delete'):
        if active and active['mode'] == 'strict':
            raise Invalid('Strict mode keeps your website choices fixed until the session ends.', 409)
        rows = read_table('sites')
        if route == 'sites/add':
            domain = normalize_domain(data.get('domain'))
            category = data.get('category')
            if category not in ('distracting', 'essential'):
                raise Invalid('Choose distracting or essential.')
            if sum(s['user_id'] == uid for s in rows) >= 100:
                raise Invalid('This prototype supports 100 saved websites per account.')
            rows = [r for r in rows if not (r['user_id'] == uid and r['domain'] == domain)]
            rows.append(dict(id=identifier(), user_id=uid, domain=domain, category=category))
        else:
            rows = [r for r in rows if not (r['user_id'] == uid and r['id'] == data.get('id'))]
        write_table('sites', rows)
        if active:
            active['blocked_json'] = json.dumps([r['domain'] for r in rows if r['user_id'] == uid and r['category'] == 'distracting'])
            active['essential_json'] = json.dumps([r['domain'] for r in rows if r['user_id'] == uid and r['category'] == 'essential'])
            write_table('sessions', sessions)
    elif route == 'sessions/start':
        if active:
            raise Invalid('Finish your current session before starting another.', 409)
        mode = data.get('mode')
        if mode not in ('flexible', 'strict'):
            raise Invalid('Choose Flexible or Strict mode.')
        minutes = number(data, 'minutes', 1, 120)
        if minutes != int(minutes):
            raise Invalid('Use a whole number of minutes.')
        sites = [r for r in read_table('sites') if r['user_id'] == uid]
        blocked = [r['domain'] for r in sites if r['category'] == 'distracting']
        if not blocked:
            raise Invalid('Add at least one distracting website in Website lists first.')
        now = time.time()
        goal_id = text_field(data, 'goal_id', 50, False)
        if goal_id and not any(g['id'] == goal_id and g['user_id'] == uid for g in read_table('goals')):
            raise Invalid('Choose one of your saved goals.', 404)
        row = dict(id=identifier(), user_id=uid, title=text_field(data, 'title', 90), mode=mode,
                   minutes=str(int(minutes)), start_at=str(now), end_at=str(now + minutes * 60),
                   status='pending', finished_at='', blocked_json=json.dumps(blocked),
                   essential_json=json.dumps([r['domain'] for r in sites if r['category'] == 'essential']), goal_id=goal_id)
        sessions.append(row)
        write_table('sessions', sessions)
        return {'session': public_session(row)}
    elif route in ('sessions/activate', 'sessions/end'):
        row = next((r for r in sessions if r['id'] == data.get('id') and r['user_id'] == uid), None)
        if not row:
            raise Invalid('Session not found.', 404)
        if route.endswith('activate'):
            if row['status'] not in ('pending', 'active'):
                raise Invalid('This session has already ended.', 409)
            row['status'] = 'active'
        elif row['status'] in ('active', 'pending'):
            row.update(status='cancelled', finished_at=str(time.time()))
        write_table('sessions', sessions)
    elif route == 'extension/events':
        incoming = data.get('events', [])
        if not isinstance(incoming, list) or len(incoming) > 200:
            raise Invalid('Invalid extension event batch.')
        events = read_table('events')
        known = {r['id'] for r in events}
        owned = {r['id']: r for r in sessions if r['user_id'] == uid}
        ack = []
        for item in incoming:
            if not isinstance(item, dict):
                continue
            row = owned.get(item.get('sessionId'))
            event_id = item.get('id', '')
            if not row or not isinstance(event_id, str) or not re.fullmatch(r'[a-zA-Z0-9-]{10,80}', event_id):
                continue
            ack.append(event_id)
            if event_id in known:
                continue
            kind = item.get('kind')
            if kind not in ('attempt', 'override', 'cancel'):
                continue
            at = number(item, 'at', float(row['start_at']) * 1000 - 5000, time.time() * 1000 + 10000) / 1000
            domain = str(item.get('site', ''))[:253]
            events.append(dict(id=event_id, user_id=uid, session_id=row['id'], kind=kind, site=domain,
                               trigger='', note='', at=str(at), recovery_seconds=''))
            known.add(event_id)
            if kind == 'cancel' and at < float(row['end_at']):
                row.update(status='cancelled', finished_at=str(max(at, float(row['start_at']))))
        write_table('events', events)
        write_table('sessions', sessions)
        return {'ack': ack}
    elif route == 'diary/add':
        trigger = data.get('trigger')
        if trigger not in ('Difficult task', 'Notification', 'Boredom', 'Habit', 'Tiredness', 'Other'):
            raise Invalid('Choose a distraction trigger.')
        events = read_table('events')
        recovery = data.get('recovery_minutes', '')
        recovery = '' if recovery in ('', None) else str(number(data, 'recovery_minutes', 0, 1440) * 60)
        events.append(dict(id=identifier(), user_id=uid, session_id=active['id'] if active else '', kind='diary',
                           site=text_field(data, 'site', 100, False), trigger=trigger,
                           note=text_field(data, 'note', 500, False), at=str(time.time()), recovery_seconds=recovery))
        write_table('events', events)
    elif route == 'schedules/add':
        hour = text_field(data, 'time', 5)
        days = data.get('days', [])
        if not re.fullmatch(r'(?:[01]\d|2[0-3]):[0-5]\d', hour):
            raise Invalid('Choose a valid time.')
        if not isinstance(days, list) or not days or any(type(n) is not int or n not in range(7) for n in days):
            raise Invalid('Choose at least one day.')
        rows = read_table('schedules')
        if sum(r['user_id'] == uid for r in rows) >= 20:
            raise Invalid('You can save up to 20 study reminders.')
        rows.append(dict(id=identifier(), user_id=uid, title=text_field(data, 'title', 90), time=hour,
                         days=','.join(str(n) for n in sorted(set(days)))))
        write_table('schedules', rows)
    elif route == 'schedules/delete':
        write_table('schedules', [r for r in read_table('schedules') if not (r['user_id'] == uid and r['id'] == data.get('id'))])
    elif route in ('goals/save', 'goals/toggle', 'goals/delete'):
        rows = read_table('goals')
        goal_id = text_field(data, 'id', 50, False)
        row = next((r for r in rows if r['id'] == goal_id and r['user_id'] == uid), None)
        if goal_id and not row:
            raise Invalid('Goal not found.', 404)
        if route == 'goals/save':
            date = text_field(data, 'date', 10)
            try:
                parsed = datetime.strptime(date, '%Y-%m-%d')
                if parsed.strftime('%Y-%m-%d') != date or not 2000 <= parsed.year <= 2100:
                    raise ValueError()
            except ValueError:
                raise Invalid('Choose a valid calendar date between 2000 and 2100.')
            title = text_field(data, 'title', 90)
            minutes = number(data, 'target_minutes', 1, 480)
            if minutes != int(minutes):
                raise Invalid('Use a whole number of minutes.')
            if not row:
                if sum(r['user_id'] == uid for r in rows) >= 3000:
                    raise Invalid('This local prototype supports up to 3,000 goals per account.')
                row = dict(id=identifier(), user_id=uid, completed='no', created_at=str(time.time()))
                rows.append(row)
            row.update(date=date, title=title, target_minutes=str(int(minutes)))
        elif not row:
            raise Invalid('Goal not found.', 404)
        elif route == 'goals/toggle':
            if type(data.get('completed')) is not bool:
                raise Invalid('Choose whether this goal is complete.')
            row['completed'] = 'yes' if data['completed'] else 'no'
        else:
            rows.remove(row)
        write_table('goals', rows)
        return {'ok': True, 'id': row['id']}
    elif route == 'settings':
        rows = read_table('users')
        for row in rows:
            if row['id'] == uid:
                row['name'] = text_field(data, 'name', 40)
                row['leaderboard'] = 'yes' if data.get('leaderboard') is True else 'no'
        write_table('users', rows)
    else:
        raise Invalid('Action not found.', 404)
    return {'ok': True}


class Handler(BaseHTTPRequestHandler):
    server_version = 'LockIN/2.1'

    def log_message(self, fmt, *args):
        # Avoid recording names, emails, passwords, or request bodies in logs.
        if args and str(args[0]).startswith('code '):
            return

    def reply(self, status, content, mime='application/json; charset=utf-8', cookie=None):
        body = json.dumps(content).encode() if isinstance(content, (dict, list)) else content
        self.send_response(status)
        self.send_header('Content-Type', mime)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('X-Frame-Options', 'DENY')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.send_header('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'")
        if cookie:
            self.send_header('Set-Cookie', cookie)
        self.end_headers()
        self.wfile.write(body)

    def check_host(self):
        host = self.headers.get('Host', '')
        if os.environ.get('LOCKIN_PUBLIC') == '1' or os.environ.get('RENDER') == 'true':
            proto = self.headers.get('X-Forwarded-Proto', 'https').split(',')[0].strip()
            return f'{proto}://{host}'
        port = self.server.server_address[1]
        if host not in (f'127.0.0.1:{port}', f'localhost:{port}'):
            raise Invalid('Open LockIN using its local address.', 403)
        return 'http://' + host

    def current_user(self):
        cookies = SimpleCookie()
        try:
            cookies.load(self.headers.get('Cookie', ''))
        except Exception:
            raise Invalid('Please sign in.', 401)
        token = cookies.get('lockin_session')
        auth = AUTH.get(token.value if token else '')
        if not auth or auth['expires'] < time.time():
            raise Invalid('Please sign in.', 401)
        user = next((r for r in read_table('users') if r['id'] == auth['user_id']), None)
        if not user:
            raise Invalid('Please sign in.', 401)
        return user, auth, token.value

    def do_GET(self):
        try:
            self.check_host()
            path = urlsplit(self.path).path
            with LOCK:
                if path == '/api/health':
                    return self.reply(200, {'ok': True})
                if path == '/api/state':
                    user, auth, _ = self.current_user()
                    return self.reply(200, state_for(user, auth['csrf']))
            files = {'/': 'index.html', '/app.js': 'app.js', '/styles.css': 'styles.css', '/cyberpunk.css': 'cyberpunk.css', '/favicon.svg': 'favicon.svg', '/assets/rain.jpg': 'assets/rain.jpg', '/assets/inter-latin.woff2': 'assets/inter-latin.woff2'}
            if path not in files:
                raise Invalid('Page not found.', 404)
            file = ROOT / 'web' / files[path]
            self.reply(200, file.read_bytes(), mimetypes.guess_type(file.name)[0] or 'application/octet-stream')
        except Invalid as e:
            self.reply(e.status, {'error': str(e)})
        except (OSError, ValueError):
            self.reply(500, {'error': 'Could not read the local project data.'})

    def do_POST(self):
        try:
            origin = self.check_host()
            if self.headers.get('Origin') != origin:
                raise Invalid('Open this action from the LockIN portal.', 403)
            if self.headers.get('Content-Type', '').split(';')[0] != 'application/json':
                raise Invalid('This action requires JSON.', 415)
            try:
                length = int(self.headers.get('Content-Length', '0'))
            except ValueError:
                raise Invalid('Invalid request size.')
            if not 0 < length <= 150000:
                raise Invalid('The request is too large.', 413)
            try:
                data = json.loads(self.rfile.read(length))
            except (ValueError, UnicodeError):
                raise Invalid('Invalid request data.')
            if not isinstance(data, dict):
                raise Invalid('Invalid request data.')
            route = urlsplit(self.path).path.removeprefix('/api/')
            with LOCK:
                if route in ('auth/signup', 'auth/login'):
                    return self.authenticate(route, data)
                user, auth, token = self.current_user()
                if not hmac.compare_digest(self.headers.get('X-CSRF-Token', ''), auth['csrf']):
                    raise Invalid('Refresh the page and try again.', 403)
                if route == 'auth/logout':
                    AUTH.pop(token, None)
                    return self.reply(200, {'ok': True}, cookie='lockin_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0')
                self.reply(200, mutate(user, route, data))
        except Invalid as e:
            self.reply(e.status, {'error': str(e)})
        except (OSError, ValueError, KeyError, TypeError):
            self.reply(500, {'error': 'Could not save. Keep the project folder writable and try again.'})

    def authenticate(self, route, data):
        email = text_field(data, 'email', 120).lower()
        password = data.get('password', '')
        if not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', email):
            raise Invalid('Enter a valid email address.')
        if not isinstance(password, str) or not 8 <= len(password) <= 128:
            raise Invalid('Use a password between 8 and 128 characters.')
        key = (self.client_address[0], email)
        ATTEMPTS[key] = [t for t in ATTEMPTS[key] if time.time() - t < 300]
        if len(ATTEMPTS[key]) >= 10:
            raise Invalid('Too many attempts. Try again in five minutes.', 429)
        users = read_table('users')
        user = next((r for r in users if r['email'] == email), None)
        if route == 'auth/signup':
            if user:
                raise Invalid('An account with this email already exists. Sign in instead.', 409)
            offset = int(number(data, 'timezone_offset', -840, 840, 0))
            user = dict(id=identifier(), name=text_field(data, 'name', 40), email=email,
                        password_hash=hash_password(password), created_at=str(time.time()),
                        leaderboard='no', timezone_offset=str(offset))
            users.append(user)
            write_table('users', users)
        elif not user or not verify_password(password, user['password_hash']):
            ATTEMPTS[key].append(time.time())
            raise Invalid('Email or password is incorrect.', 401)
        ATTEMPTS.pop(key, None)
        # Bounded in-memory sign-ins. Restarting the server signs users out.
        for old in [k for k, v in AUTH.items() if v['expires'] < time.time()]:
            AUTH.pop(old, None)
        token, csrf = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
        AUTH[token] = {'user_id': user['id'], 'csrf': csrf, 'expires': time.time() + 43200}
        self.reply(200, state_for(user, csrf), cookie=f'lockin_session={token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=43200')


def main():
    for name in SCHEMAS:
        if not (DATA / (name + '.csv')).exists():
            write_table(name, [])
    try:
        public = os.environ.get('LOCKIN_PUBLIC') == '1' or os.environ.get('RENDER') == 'true'
        host = '0.0.0.0' if public else '127.0.0.1'
        port = int(os.environ.get('PORT', '5000'))
        server = ThreadingHTTPServer((host, port), Handler)
    except OSError:
        print('Port 5000 is already in use. Close the other LockIN window, then try again.')
        return
    public = os.environ.get('LOCKIN_PUBLIC') == '1' or os.environ.get('RENDER') == 'true'
    if public:
        print(f'\nLockIN backend is running publicly on port {server.server_address[1]}.\n')
    else:
        print(f'\nLockIN is running at http://127.0.0.1:{server.server_address[1]}\nKeep this window open. Press Ctrl+C to stop.\n')
        if '--no-browser' not in __import__('sys').argv:
            threading.Timer(0.7, lambda: webbrowser.open(f'http://127.0.0.1:{server.server_address[1]}')).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print('\nLockIN stopped. Saved CSV records are in the data folder.')
    finally:
        server.server_close()


if __name__ == '__main__':
    main()
