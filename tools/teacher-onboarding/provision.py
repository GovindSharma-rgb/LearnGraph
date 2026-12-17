#!/usr/bin/env python3
"""Local, interactive administrator command. Never accepts passwords as arguments."""
import argparse
import getpass
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import urllib.parse
import xml.etree.ElementTree as ET
import zipfile
import warnings
import json
import re
import urllib.request
import urllib.error
import secrets
from contextlib import contextmanager

ROOT = Path(__file__).resolve().parents[2]

@contextmanager
def java_command(jar):
    with tempfile.TemporaryDirectory(prefix='college-teacher-provision-') as directory:
        directory = Path(directory)
        with zipfile.ZipFile(jar) as archive:
            for entry in archive.namelist():
                if entry.startswith('BOOT-INF/lib/') and entry.endswith('.jar'):
                    destination = directory / 'lib' / Path(entry).name
                elif entry.startswith('BOOT-INF/classes/') and entry.endswith('.class'):
                    relative = Path(entry.removeprefix('BOOT-INF/classes/'))
                    if '..' in relative.parts: raise SystemExit('Unsafe archive path.')
                    destination = directory / 'classes' / relative
                else:
                    continue
                destination.parent.mkdir(parents=True, exist_ok=True)
                destination.write_bytes(archive.read(entry))
        classpath = f'{directory}/lib/*{os.pathsep}{directory}/classes'
        source = str(Path(__file__).with_name('ProvisionTeacher.java'))
        compiled = subprocess.run(['javac', '-cp', classpath, '-d', str(directory / 'classes'), source],
                                  capture_output=True, cwd=ROOT)
        if compiled.returncode:
            raise SystemExit('Provisioner compilation failed. No database write or password prompt occurred.')
        # Both classes must share the application class loader for package-private access.
        yield ['java', '-cp', classpath, 'com.college.learning.config.ProvisionTeacher']

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--create', action='store_true', help='Require explicit terminal confirmation, then insert one approved teacher.')
    parser.add_argument('--self-test', action='store_true', help='Compile and test encoder offline; no database access or private input.')
    args = parser.parse_args()
    if args.self_test:
        with java_command(ROOT / 'backend/target/learning-platform-0.0.1-SNAPSHOT.jar') as command:
            return subprocess.run(command + ['--self-test'], cwd=ROOT).returncode
    warnings.simplefilter('error', getpass.GetPassWarning)
    if not sys.stdin.isatty():
        raise SystemExit('Run this command yourself in IntelliJ Terminal or macOS Terminal for private password entry.')
    jar = ROOT / 'backend/target/learning-platform-0.0.1-SNAPSHOT.jar'
    if not jar.is_file():
        raise SystemExit('Build the existing backend JAR first; this command does not run migrations or build tests.')
    config = next((c for c in ET.parse(ROOT / '.idea/workspace.xml').findall('.//configuration') if c.get('name') == 'College Learning Backend'), None)
    if config is None:
        raise SystemExit('College Learning Backend saved configuration was not found.')
    saved = {e.get('name'): e.get('value', '') for e in config.findall('.//env')}
    url = saved.get('DB_URL', '').replace('$PROJECT_DIR$', str(ROOT))
    parsed = urllib.parse.urlsplit(url.removeprefix('jdbc:'))
    query = urllib.parse.parse_qs(parsed.query)
    if parsed.username or parsed.password or any(k.lower() in ('user', 'username', 'password') for k in query):
        raise SystemExit('Credential-bearing JDBC URLs are not supported.')
    if query.get('sslmode') != ['verify-full']:
        raise SystemExit('Verified TLS is required for this administrator workflow.')
    migration_user = saved.get('DB_MIGRATION_USERNAME', '')
    if not re.fullmatch(r'learning_migrator(?:\.[a-z0-9]{20})?', migration_user):
        raise SystemExit('Unexpected migration identity; review the saved configuration before proceeding.')
    code = 'admin.teacher'
    print('Teacher ID: admin.teacher')
    name = 'College Administrator'
    print('Teacher name: College Administrator')
    email = getpass.getpass('Institutional email (hidden): ').strip()
    env = os.environ.copy()
    env.update(PROVISION_DB_URL=url, PROVISION_DB_USERNAME=saved['DB_MIGRATION_USERNAME'],
               PROVISION_DB_PASSWORD=saved['DB_MIGRATION_PASSWORD'], PROVISION_TEACHER_CODE=code,
               PROVISION_TEACHER_NAME=name, PROVISION_TEACHER_EMAIL=email)
    with java_command(jar) as command:
        offline = subprocess.run(command + ['--self-test'], cwd=ROOT)
        if offline.returncode:
            return offline.returncode
        check = subprocess.run(command + ['--check'], env=env, cwd=ROOT)
        if check.returncode or not args.create:
            return check.returncode
        print('Proposed write: INSERT one learning.teachers row (code, name, email, BCrypt hash).')
        print('No existing account is updated. No role, schema or migration is changed.')
        print('After commit there is no automatic deletion/rollback. Login failure will not delete the account.')
        if input('Type CREATE ONE TEACHER to authorize this database write: ') != 'CREATE ONE TEACHER':
            print('Cancelled. No database write.'); return 0
        password = getpass.getpass('Chosen initial teacher password (hidden): ')
        if password != getpass.getpass('Repeat password (hidden): '):
            print('Passwords differ. No database write.'); return 2
        env['PROVISION_TEACHER_PASSWORD'] = password
        result = subprocess.run(command + ['--create'], env=env, cwd=ROOT)
        if result.returncode:
            return result.returncode
        # Test the actual proxied authentication endpoint without printing responses/tokens.
        endpoint = 'http://localhost:5173/api/auth/teacher/login'
        def login_status(teacher_id, secret):
            request = urllib.request.Request(endpoint,
                data=json.dumps({'teacherId': teacher_id, 'password': secret}).encode(),
                headers={'Content-Type': 'application/json', 'Origin': 'http://localhost:5173'})
            try:
                with urllib.request.urlopen(request, timeout=20) as response:
                    return response.status, json.load(response)
            except urllib.error.HTTPError as error:
                return error.code, None
        try:
            status, body = login_status(code, password)
            if status != 200 or not body or body.get('tokenType') != 'Bearer' or not body.get('accessToken'):
                raise RuntimeError()
            request = urllib.request.Request('http://localhost:5173/api/auth/teacher/me',
                headers={'Authorization': 'Bearer ' + body['accessToken']})
            with urllib.request.urlopen(request, timeout=20) as response:
                if response.status != 200 or json.load(response).get('role') != 'TEACHER':
                    raise RuntimeError()
            if login_status(code, secrets.token_urlsafe(24))[0] != 401:
                raise RuntimeError()
            print('API PASSED: real login, protected teacher identity and incorrect password rejection.')
        except Exception:
            print('Account created, but real API verification failed. Check local servers; do not repeat creation.')
            return 2
        browser_env = os.environ.copy()
        browser_env.update(PROVISION_TEACHER_CODE=code, PROVISION_TEACHER_PASSWORD=password)
        print('Verifying real browser login; no screenshots, traces, passwords or tokens will be recorded.')
        return subprocess.run(['node', str(Path(__file__).with_name('verify-login.mjs'))], env=browser_env, cwd=ROOT / 'frontend').returncode

if __name__ == '__main__':
    try:
        raise SystemExit(main())
    except (KeyboardInterrupt, EOFError):
        raise SystemExit('Cancelled. If a CREATED message appeared, verify the existing account rather than retrying creation.')
    except Exception:
        raise SystemExit('Local provisioning could not complete. No exception details displayed; check configuration and connection privately.')
