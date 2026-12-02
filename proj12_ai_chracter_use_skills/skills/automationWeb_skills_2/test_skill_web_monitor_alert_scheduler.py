import sqlite3
import time
import pytest

import skill_web_monitor_alert_scheduler as mod

def test_tool_schema_contract():
    assert mod.TOOL_SCHEMA['name'] == 'skill_web_monitor_alert_scheduler'
    params = mod.TOOL_SCHEMA['parameters']
    assert params['type'] == 'object'
    assert 'action' in params['required']
    
    action_prop = params['properties']['action']
    assert action_prop['type'] == 'string'
    
    expected_actions = [
        'upsert_monitor_job',
        'record_run_and_check_alert',
        'list_due_jobs',
        'build_sla_digest'
    ]
    for act in expected_actions:
        assert act in action_prop['enum']

def test_unknown_action():
    res = mod.execute(action='invalid_xyz')
    assert isinstance(res, dict)
    assert res.get('ok') is False

def test_upsert_monitor_job(tmp_path):
    db_path = str(tmp_path / "monitor.db")
    
    # Happy path upsert
    res = mod.execute(
        action='upsert_monitor_job',
        db_path=db_path,
        job_id='job_1',
        name='Example API',
        url='https://example.com/health',
        interval_sec=60,
        fail_threshold=3,
        cooldown_sec=300,
        enabled=True
    )
    assert res['ok'] is True
    assert res['job_id'] == 'job_1'

    # Edge case: update existing job
    res_update = mod.execute(
        action='upsert_monitor_job',
        db_path=db_path,
        job_id='job_1',
        name='Example API Updated',
        url='https://example.com/health-v2',
        interval_sec=120,
        fail_threshold=2,
        cooldown_sec=600,
        enabled=False
    )
    assert res_update['ok'] is True

    # Error case: missing required arguments
    res_err = mod.execute(
        action='upsert_monitor_job',
        db_path=db_path,
        job_id='job_2'
        # missing url, interval_sec, etc.
    )
    assert res_err['ok'] is False

def test_list_due_jobs(tmp_path):
    db_path = str(tmp_path / "monitor.db")
    now = 1000000.0

    # Create jobs with different intervals and last_run_ts
    mod.execute(
        action='upsert_monitor_job',
        db_path=db_path,
        job_id='j_due',
        name='Due Job',
        url='https://a.com',
        interval_sec=50,
        fail_threshold=3,
        cooldown_sec=100,
        enabled=True
    )
    
    mod.execute(
        action='upsert_monitor_job',
        db_path=db_path,
        job_id='j_not_due',
        name='Not Due Job',
        url='https://b.com',
        interval_sec=500,
        fail_threshold=3,
        cooldown_sec=100,
        enabled=True
    )

    mod.execute(
        action='upsert_monitor_job',
        db_path=db_path,
        job_id='j_disabled',
        name='Disabled Job',
        url='https://c.com',
        interval_sec=10,
        fail_threshold=3,
        cooldown_sec=100,
        enabled=False
    )

    # Manually seed last_run_ts in db for test control
    with sqlite3.connect(db_path) as conn:
        conn.execute("UPDATE monitor_jobs SET last_run_ts = ? WHERE job_id = ?", (now - 60, 'j_due'))
        conn.execute("UPDATE monitor_jobs SET last_run_ts = ? WHERE job_id = ?", (now - 10, 'j_not_due'))
        conn.commit()

    res = mod.execute(
        action='list_due_jobs',
        db_path=db_path,
        now_ts=now
    )
    assert res['ok'] is True
    due_job_ids = [j['job_id'] for j in res['due_jobs']]
    assert 'j_due' in due_job_ids
    assert 'j_not_due' not in due_job_ids
    assert 'j_disabled' not in due_job_ids

def test_record_run_and_check_alert(tmp_path):
    db_path = str(tmp_path / "monitor.db")
    
    # Setup job: fail_threshold=2, cooldown_sec=100
    mod.execute(
        action='upsert_monitor_job',
        db_path=db_path,
        job_id='job_alert',
        name='Alert Job',
        url='https://alert.com',
        interval_sec=60,
        fail_threshold=2,
        cooldown_sec=100,
        enabled=True
    )

    # Run 1: Failure (consecutive=1). Should not alert (threshold not met)
    res1 = mod.execute(
        action='record_run_and_check_alert',
        db_path=db_path,
        job_id='job_alert',
        ok=False,
        latency_ms=150.5,
        status_code=500,
        timestamp=1000.0,
        error='Internal Server Error'
    )
    assert res1['ok'] is True
    assert res1['should_alert'] is False

    # Run 2: Failure (consecutive=2). Should alert (threshold met)
    res2 = mod.execute(
        action='record_run_and_check_alert',
        db_path=db_path,
        job_id='job_alert',
        ok=False,
        latency_ms=200.0,
        status_code=503,
        timestamp=1010.0,
        error='Service Unavailable'
    )
    assert res2['ok'] is True
    assert res2['should_alert'] is True

    # Run 3: Failure again, but within cooldown_sec (1010 + 50 = 1060). Should NOT alert.
    res3 = mod.execute(
        action='record_run_and_check_alert',
        db_path=db_path,
        job_id='job_alert',
        ok=False,
        latency_ms=180.0,
        status_code=503,
        timestamp=1060.0,
        error='Service Unavailable'
    )
    assert res3['ok'] is True
    assert res3['should_alert'] is False

    # Run 4: Failure after cooldown has elapsed (1010 + 120 = 1130). Should alert again.
    res4 = mod.execute(
        action='record_run_and_check_alert',
        db_path=db_path,
        job_id='job_alert',
        ok=False,
        latency_ms=190.0,
        status_code=503,
        timestamp=1130.0,
        error='Service Unavailable'
    )
    assert res4['ok'] is True
    assert res4['should_alert'] is True

    # Run 5: Success. Should reset consecutive failures.
    res5 = mod.execute(
        action='record_run_and_check_alert',
        db_path=db_path,
        job_id='job_alert',
        ok=True,
        latency_ms=50.0,
        status_code=200,
        timestamp=1200.0,
        error=''
    )
    assert res5['ok'] is True
    assert res5['should_alert'] is False

def test_build_sla_digest(tmp_path):
    db_path = str(tmp_path / "monitor.db")
    
    mod.execute(
        action='upsert_monitor_job',
        db_path=db_path,
        job_id='job_sla',
        name='SLA Job',
        url='https://sla.com',
        interval_sec=60,
        fail_threshold=3,
        cooldown_sec=100,
        enabled=True
    )

    # Record 3 runs: 2 success, 1 failure
    mod.execute(
        action='record_run_and_check_alert',
        db_path=db_path, job_id='job_sla', ok=True, latency_ms=100.0, status_code=200, timestamp=100.0, error=''
    )
    mod.execute(
        action='record_run_and_check_alert',
        db_path=db_path, job_id='job_sla', ok=True, latency_ms=200.0, status_code=200, timestamp=160.0, error=''
    )
    mod.execute(
        action='record_run_and_check_alert',
        db_path=db_path, job_id='job_sla', ok=False, latency_ms=300.0, status_code=500, timestamp=220.0, error='Err'
    )

    res = mod.execute(
        action='build_sla_digest',
        db_path=db_path,
        job_id='job_sla'
    )
    assert res['ok'] is True
    assert res['total_runs'] == 3
    assert res['failed_runs'] == 1
    assert res['uptime_pct'] == pytest.approx(66.67, rel=1e-2)
    assert res['avg_latency_ms'] == pytest.approx(200.0, rel=1e-2)

    # Edge case: job with no runs
    res_empty = mod.execute(
        action='build_sla_digest',
        db_path=db_path,
        job_id='non_existent_job'
    )
    # Depending on implementation style, it might return ok=False or 0 runs. 
    # Let's ensure standard behavior handles it gracefully.
    assert isinstance(res_empty, dict)
