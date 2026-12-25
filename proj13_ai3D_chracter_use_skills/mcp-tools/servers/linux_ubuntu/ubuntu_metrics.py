"""Đo từng chỉ số kernel từ máy Linux hoặc bản chụp /proc đã cung cấp."""
from ubuntu_runner import run

# Định dạng: nguồn và đơn vị ở dòng lẻ, danh sách khóa kernel ở dòng chẵn.
METRICS = """meminfo KiB
MemTotal MemFree MemAvailable Buffers Cached SwapCached Active Inactive Active(anon) Inactive(anon) Active(file) Inactive(file) Unevictable Mlocked SwapTotal SwapFree Dirty Writeback AnonPages Mapped Shmem KReclaimable Slab SReclaimable SUnreclaim KernelStack PageTables SecPageTables NFS_Unstable Bounce WritebackTmp CommitLimit Committed_AS VmallocTotal VmallocUsed VmallocChunk Percpu HardwareCorrupted AnonHugePages ShmemHugePages ShmemPmdMapped FileHugePages FilePmdMapped Hugepagesize Hugetlb DirectMap4k DirectMap2M DirectMap1G
meminfo pages
HugePages_Total HugePages_Free HugePages_Rsvd HugePages_Surp
vmstat pages
nr_free_pages nr_zone_inactive_anon nr_zone_active_anon nr_zone_inactive_file nr_zone_active_file nr_zone_unevictable nr_zone_write_pending nr_foll_pin_acquired nr_foll_pin_released nr_zspages nr_free_cma nr_dirty_threshold nr_dirty_background_threshold nr_isolated_anon nr_isolated_file nr_kernel_misc_reclaimable nr_vmscan_write nr_dirtied nr_written nr_shmem_hugepages nr_shmem_pmdmapped nr_file_hugepages nr_file_pmdmapped nr_anon_transparent_hugepages
vmstat events
numa_hit numa_miss numa_foreign numa_interleave numa_local numa_other workingset_nodes workingset_refault_anon workingset_refault_file workingset_activate_anon workingset_activate_file workingset_restore_anon workingset_restore_file workingset_nodereclaim pswpin pswpout pgalloc_dma pgalloc_dma32 pgalloc_normal pgalloc_movable pgfree pgactivate pgdeactivate pglazyfree pgfault pgmajfault pglazyfreed pgrefill pgreuse pgscan_kswapd pgscan_direct pgscan_direct_throttle pgscan_khugepaged pgsteal_kswapd pgsteal_direct pgsteal_khugepaged pgscan_anon pgscan_file pgsteal_anon pgsteal_file allocstall_dma allocstall_dma32 allocstall_normal allocstall_movable pgrotated drop_pagecache drop_slab oom_kill numa_pte_updates numa_huge_pte_updates numa_hint_faults numa_hint_faults_local numa_pages_migrated pgmigrate_success pgmigrate_fail thp_migration_success thp_migration_fail thp_migration_split compact_migrate_scanned compact_free_scanned compact_isolated compact_stall compact_fail compact_success compact_daemon_wake compact_daemon_migrate_scanned compact_daemon_free_scanned htlb_buddy_alloc_success htlb_buddy_alloc_fail unevictable_pgs_culled unevictable_pgs_scanned unevictable_pgs_rescued unevictable_pgs_mlocked unevictable_pgs_munlocked unevictable_pgs_cleared unevictable_pgs_stranded thp_fault_alloc thp_fault_fallback thp_fault_fallback_charge thp_collapse_alloc thp_collapse_alloc_failed thp_file_alloc thp_file_fallback thp_file_fallback_charge thp_file_mapped thp_split_page thp_split_page_failed thp_deferred_split_page thp_split_pmd thp_scan_exceed_none_pte thp_scan_exceed_swap_pte thp_scan_exceed_share_pte thp_zero_page_alloc thp_zero_page_alloc_failed balloon_inflate balloon_deflate balloon_migrate swap_ra swap_ra_hit ksm_swpin_copy cow_ksm zswpin zswpout zswpwb
vmstat KiB
pgpgin pgpgout
stat count
ctxt processes procs_running procs_blocked
pressure/cpu us
some full
pressure/io us
some full
pressure/memory us
some full
stat ticks
user nice system idle iowait irq softirq steal"""
CPU = "user nice system idle iowait irq softirq steal".split()


def metrics():
    rows = iter(METRICS.splitlines())
    for line in rows:
        path, unit = line.split()
        for field in next(rows).split():
            yield path, unit, field


def parse_metric(path: str, key: str, raw: str) -> dict:
    if len(raw) > 2_000_000:
        raise ValueError("Bản chụp quá lớn")
    for line in raw.splitlines():
        parts = line.split()
        if not parts:
            continue
        if path == "stat" and key in CPU:
            if parts[0] == "cpu":
                return {"value": int(parts[1 + CPU.index(key)])}
        elif parts[0].rstrip(":") == key:
            if path.startswith("pressure/"):
                data = dict(p.split("=", 1) for p in parts[1:])
                return {"value": int(data["total"]),
                        "percent": {k: float(data[k]) for k in ("avg10", "avg60", "avg300")}}
            return {"value": int(parts[1])}
    raise ValueError(f"Không có {key} trong /proc/{path} trên kernel này")


def register_ubuntu_metrics(mcp):
    def bind(path: str, unit: str, key: str):
        field = key.replace("(", "_").replace(")", "").lower()
        name = "ubu_" + path.replace("/", "_") + "_" + field
        source = "/proc/" + path

        @mcp.tool(name=name, description=f"Linux · {key} ({unit}) từ {source}, chênh lệch và ngưỡng cảnh báo.")
        def measure(snapshot: str = "", previous: str = "", threshold: str = "", target: str = "local") -> dict:
            if not snapshot:
                response = run(["cat", source], target)
                if response.get("returncode") != 0:
                    return response
                snapshot = response["output"]
            result = parse_metric(path, key, snapshot)
            result.update(source=source, metric=key, unit=unit)
            if previous:
                result["delta"] = result["value"] - parse_metric(path, key, previous)["value"]
            if threshold.strip():
                result["at_or_above"] = result["value"] >= int(threshold)
            return result

    for spec in metrics():
        bind(*spec)

