"""So sánh cấu hình sysctl với giá trị hiệu lực, không sửa hệ thống."""
from ubuntu_runner import run
from ubuntu_settings import groups

KNOBS = """vm Bộ nhớ ảo
swappiness dirty_ratio dirty_background_ratio dirty_bytes dirty_background_bytes dirty_expire_centisecs dirty_writeback_centisecs vfs_cache_pressure min_free_kbytes watermark_scale_factor watermark_boost_factor page-cluster max_map_count overcommit_memory overcommit_ratio overcommit_kbytes admin_reserve_kbytes user_reserve_kbytes compaction_proactiveness compact_unevictable_allowed extfrag_threshold min_slab_ratio min_unmapped_ratio nr_hugepages nr_overcommit_hugepages hugetlb_optimize_vmemmap zone_reclaim_mode laptop_mode percpu_pagelist_high_fraction stat_interval numa_stat page_lock_unfairness
fs Hệ tệp
file-max nr_open aio-max-nr pipe-max-size pipe-user-pages-hard pipe-user-pages-soft leases-enable lease-break-time overflowuid overflowgid
fs.inotify Theo dõi thay đổi
max_user_instances max_user_watches max_queued_events
fs.epoll Chờ sự kiện
max_user_watches
fs.mqueue Hàng đợi POSIX
msg_default msg_max msgsize_default msgsize_max queues_max
kernel Lập lịch và IPC
pid_max threads-max sched_autogroup_enabled sched_rr_timeslice_ms sched_rt_runtime_us sched_rt_period_us sched_cfs_bandwidth_slice_us sched_schedstats sched_util_clamp_min sched_util_clamp_max numa_balancing numa_balancing_promote_rate_limit_mb shmall shmmax shmmni msgmax msgmnb msgmni sem printk_delay printk_ratelimit printk_ratelimit_burst hung_task_timeout_secs hung_task_check_interval_secs hung_task_warnings
net.core Dung lượng mạng
rmem_default rmem_max wmem_default wmem_max optmem_max netdev_max_backlog netdev_budget netdev_budget_usecs somaxconn default_qdisc dev_weight dev_weight_rx_bias dev_weight_tx_bias message_cost message_burst busy_read busy_poll rps_sock_flow_entries
net.ipv4 Vận chuyển TCP
tcp_congestion_control tcp_rmem tcp_wmem tcp_mtu_probing tcp_limit_output_bytes tcp_notsent_lowat"""


def declarations(config: str, key: str) -> list[dict]:
    found = []
    if len(config) > 1_000_000:
        raise ValueError("Tệp sysctl quá lớn")
    for number, raw in enumerate(config.splitlines(), 1):
        line = raw.partition("#")[0].partition(";")[0].strip()
        lhs, sep, rhs = line.partition("=")
        if sep and lhs.strip().lstrip("-").replace("/", ".") == key:
            found.append({"line": number, "value": " ".join(rhs.split())})
    return found


def register_ubuntu_sysctl(mcp):
    def bind(group: str, label: str, field: str):
        key = group + "." + field
        name = "ubu_conf_" + key.replace(".", "_").replace("-", "_")

        @mcp.tool(name=name, description=f"Ubuntu · {label} · tìm dòng ghi đè và độ lệch của {key}.")
        def audit_sysctl(config: str, current: str = "", target: str = "local") -> dict:
            rows = declarations(config, key)
            result = {"key": key, "entries": rows, "overrides": max(0, len(rows) - 1),
                      "conflict": len({r["value"] for r in rows}) > 1}
            if not current:
                response = run(["sysctl", "-n", key], target)
                if response.get("returncode") != 0:
                    return dict(result, probe=response)
                current = response["output"]
            result["current"] = " ".join(current.split())
            if rows:
                result["drift"] = result["current"] != rows[-1]["value"]
            return result

    for spec in groups(KNOBS):
        bind(*spec)

