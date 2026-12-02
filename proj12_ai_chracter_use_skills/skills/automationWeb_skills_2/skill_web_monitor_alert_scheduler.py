import sqlite3
import time
from pathlib import Path
from typing import Any, Dict, List, Optional

TOOL_SCHEMA = {
    'name': 'skill_web_monitor_alert_scheduler',
    'description': 'Persist and schedule web monitoring jobs in a local SQLite database with anti-flap alert gating.',
    'risk_level': 'safe',
    'parameters': {
        'type': 'object',
        'properties': {
            'action': {
                'type': 'string',
                'enum': [
                    'upsert_monitor_job',
                    'record_run_and_check_alert',
                    'list_due_jobs',
                    'build_sla_digest'
                ]
            },
            'db_path': {'type': 'string'},
            'job_id': {'type': 'string'},
            'name': {'type': 'string'},
            'url': {'type': 'string'},
            'interval_sec': {'type': 'integer'},
            'fail_threshold': {'type': 'integer'},
            'cooldown_sec': {'type': 'integer'},
            'enabled': {'type': 'boolean'},
            'ok': {'type': 'boolean'},
            'latency_ms': {'type': 'number'},
            'status_code': {'type': 'integer'},
            'timestamp': {'type': 'number'},
            'error': {'type': 'string'},
            'now_ts': {'type': 'number'}
        },
        'required': ['action']
    }
}

def execute(action: str = '', **kwargs) -> Dict[str, Any]:
    if action == 'upsert_monitor_job':
        return upsert_monitor_job(**kwargs)
    elif action == 'record_run_and_check_alert':
        return record_run_and_check_alert(**kwargs)
    elif action == 'list_due_jobs':
        return list_due_jobs(**kwargs)
    elif action == 'build_sla_digest':
        return build_sla_digest(**kwargs)
    else:
        return {'ok': False, 'error': 'Unknown action'}

def upsert_monitor_job(db_path: str, job_id: str, name: Optional[str] = None, url: Optional[str] = None, interval_sec: Optional[int] = None, fail_threshold: Optional[int] = None, cooldown_sec: Optional[int] = None, enabled: Optional[bool] = None) -> Dict[str, Any]:
    if not all([db_path, job_id, name, url, interval_sec, fail_threshold, cooldown_sec]) and enabled is None:
        return {'ok': False, 'error': 'Missing required arguments'}
    if name is None or url is None or interval_sec is None or fail_threshold is None or cooldown_sec is None or enabled is None:
        return {'ok': False, 'error': 'Missing required arguments'}
    
    conn = sqlite3.connect(db_path)
    try:
        conn.execute('''
            CREATE TABLE IF NOT EXISTS monitor_jobs (
                job_id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                url TEXT NOT NULL,
                interval_sec INTEGER NOT NULL,
                fail_threshold INTEGER NOT NULL,
                cooldown_sec INTEGER NOT NULL,
                enabled BOOLEAN NOT NULL,
                last_run_ts REAL DEFAULT 0,
                consecutive_failures INTEGER DEFAULT 0,
                last_alert_ts REAL DEFAULT 0
            )
        ''')
        conn.execute('''
            INSERT INTO monitor_jobs (job_id, name, url, interval_sec, fail_threshold, cooldown_sec, enabled)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(job_id) DO UPDATE SET
                name = excluded.name,
                url = excluded.url,
                interval_sec = excluded.interval_sec,
                fail_threshold = excluded.fail_threshold,
                cooldown_sec = excluded.cooldown_sec,
                enabled = excluded.enabled
        ''', (job_id, name, url, interval_sec, fail_threshold, cooldown_sec, enabled))
        conn.commit()
        return {'ok': True, 'job_id': job_id}
    except Exception as e:
        return {'ok': False, 'error': str(e)}
    finally:
        conn.close()

def record_run_and_check_alert(db_path: str, job_id: str, ok: bool, latency_ms: float, status_code: int, timestamp: float, error: str) -> Dict[str, Any]:
    conn = sqlite3.connect(db_path)
    try:
        conn.execute('''
            CREATE TABLE IF NOT EXISTS monitor_runs (
                run_id INTEGER PRIMARY KEY AUTOINCREMENT,
                job_id TEXT NOT NULL,
                ok BOOLEAN NOT NULL,
                latency_ms REAL NOT NULL,
                status_code INTEGER NOT NULL,
                timestamp REAL NOT NULL,
                error TEXT
            )
        ''')
        conn.execute('INSERT INTO monitor_runs (job_id, ok, latency_ms, status_code, timestamp, error) VALUES (?, ?, ?, ?, ?, ?)', 
                     (job_id, ok, latency_ms, status_code, timestamp, error))
        
        job = conn.execute('SELECT * FROM monitor_jobs WHERE job_id = ?', (job_id,)).fetchone()
        if not job:
            return {'ok': False, 'error': 'Job not found'}
        
        job_id_val, name, url, interval_sec, fail_threshold, cooldown_sec, enabled, last_run_ts, consecutive_failures, last_alert_ts = job
        
        if ok:
            consecutive_failures = 0
        else:
            consecutive_failures += 1
        
        should_alert = False
        if consecutive_failures >= fail_threshold and (timestamp - last_alert_ts) >= cooldown_sec:
            should_alert = True
            last_alert_ts = timestamp
        
        conn.execute('''
            UPDATE monitor_jobs
            SET last_run_ts = ?, consecutive_failures = ?, last_alert_ts = ?
            WHERE job_id = ?
        ''', (timestamp, consecutive_failures, last_alert_ts, job_id))
        
        conn.commit()
        return {'ok': True, 'should_alert': should_alert}
    except Exception as e:
        return {'ok': False, 'error': str(e)}
    finally:
        conn.close()

def list_due_jobs(db_path: str, now_ts: float) -> Dict[str, Any]:
    conn = sqlite3.connect(db_path)
    try:
        conn.execute('''
            CREATE TABLE IF NOT EXISTS monitor_jobs (
                job_id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                url TEXT NOT NULL,
                interval_sec INTEGER NOT NULL,
                fail_threshold INTEGER NOT NULL,
                cooldown_sec INTEGER NOT NULL,
                enabled BOOLEAN NOT NULL,
                last_run_ts REAL DEFAULT 0,
                consecutive_failures INTEGER DEFAULT 0,
                last_alert_ts REAL DEFAULT 0
            )
        ''')
        due_jobs = conn.execute('''
            SELECT * FROM monitor_jobs
            WHERE enabled = 1 AND (last_run_ts + interval_sec) <= ?
        ''', (now_ts,)).fetchall()
        
        due_jobs_list = [
            {
                'job_id': job_id,
                'name': name,
                'url': url,
                'interval_sec': interval_sec,
                'fail_threshold': fail_threshold,
                'cooldown_sec': cooldown_sec,
                'enabled': enabled,
                'last_run_ts': last_run_ts,
                'consecutive_failures': consecutive_failures,
                'last_alert_ts': last_alert_ts
            }
            for job_id, name, url, interval_sec, fail_threshold, cooldown_sec, enabled, last_run_ts, consecutive_failures, last_alert_ts in due_jobs
        ]
        return {'ok': True, 'due_jobs': due_jobs_list}
    except Exception as e:
        return {'ok': False, 'error': str(e)}
    finally:
        conn.close()

def build_sla_digest(db_path: str, job_id: str) -> Dict[str, Any]:
    conn = sqlite3.connect(db_path)
    try:
        conn.execute('''
            CREATE TABLE IF NOT EXISTS monitor_runs (
                run_id INTEGER PRIMARY KEY AUTOINCREMENT,
                job_id TEXT NOT NULL,
                ok BOOLEAN NOT NULL,
                latency_ms REAL NOT NULL,
                status_code INTEGER NOT NULL,
                timestamp REAL NOT NULL,
                error TEXT
            )
        ''')
        runs = conn.execute('SELECT run_id, job_id, ok, latency_ms, status_code, timestamp, error FROM monitor_runs WHERE job_id = ?', (job_id,)).fetchall()
        
        if not runs:
            return {'ok': True, 'total_runs': 0, 'failed_runs': 0, 'uptime_pct': 0.0, 'avg_latency_ms': 0.0}
        
        total_runs = len(runs)
        failed_runs = sum(1 for r in runs if not r[2])
        uptime_pct = (1 - failed_runs / total_runs) * 100 if total_runs > 0 else 0.0
        avg_latency_ms = sum(r[3] for r in runs) / total_runs if total_runs > 0 else 0.0
        
        return {'ok': True, 'total_runs': total_runs, 'failed_runs': failed_runs, 'uptime_pct': uptime_pct, 'avg_latency_ms': avg_latency_ms}
    except Exception as e:
        return {'ok': False, 'error': str(e)}
    finally:
        conn.close()
