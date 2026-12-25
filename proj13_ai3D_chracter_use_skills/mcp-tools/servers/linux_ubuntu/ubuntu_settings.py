"""Đối chiếu trạng thái systemd và GNOME với cấu hình mong muốn hoặc bản ghi trước đó."""
from ubuntu_runner import run, token

SYSTEMD = """identity Danh tính và tài liệu
Id Names Description Documentation LoadState ActiveState FreezerState SubState UnitFileState UnitFilePreset FragmentPath SourcePath DropInPaths LoadError NeedDaemonReload Transient Perpetual CollectMode
relations Liên kết và phụ thuộc
Requires Requisite Wants BindsTo PartOf Upholds RequiredBy RequisiteOf WantedBy BoundBy ConsistsOf UpheldBy Conflicts ConflictedBy Before After OnSuccess OnFailure Triggers TriggeredBy PropagatesReloadTo ReloadPropagatedFrom PropagatesStopTo StopPropagatedFrom JoinsNamespaceOf RequiresMountsFor
lifecycle Vòng đời dịch vụ
CanStart CanStop CanReload CanIsolate StopWhenUnneeded RefuseManualStart RefuseManualStop AllowIsolate DefaultDependencies SurviveFinalKill OnSuccessJobMode OnFailureJobMode IgnoreOnIsolate Job JobTimeoutUSec JobRunningTimeoutUSec JobTimeoutAction ConditionResult AssertResult Conditions Asserts ConditionTimestamp AssertTimestamp StartLimitIntervalUSec StartLimitBurst StartLimitAction FailureAction SuccessAction
time Mốc thời gian hoạt động
ActiveEnterTimestamp ActiveExitTimestamp InactiveEnterTimestamp InactiveExitTimestamp StateChangeTimestamp ExecMainStartTimestamp ExecMainExitTimestamp
runtime Trạng thái chạy
Type ExitType Restart RestartMode PIDFile NotifyAccess RestartUSec RestartSteps RestartMaxDelayUSec TimeoutStartUSec TimeoutStopUSec TimeoutAbortUSec TimeoutStartFailureMode TimeoutStopFailureMode RuntimeMaxUSec RuntimeRandomizedExtraUSec WatchdogUSec WatchdogTimestamp RootDirectoryStartOnly RemainAfterExit GuessMainPID MainPID ControlPID StatusErrno Result ReloadResult CleanResult UID GID NRestarts OOMPolicy ExecMainPID ExecMainCode ExecMainStatus BusName FileDescriptorStoreMax NFileDescriptorStore FileDescriptorStorePreserve
cpu Lập lịch bộ xử lý
CPUAccounting CPUUsageNSec CPUWeight StartupCPUWeight CPUShares StartupCPUShares CPUQuotaPerSecUSec CPUQuotaPeriodUSec AllowedCPUs StartupAllowedCPUs EffectiveCPUs Nice CPUSchedulingPolicy CPUSchedulingPriority CPUSchedulingResetOnFork CPUAffinity NUMAPolicy NUMAMask
memory Quản lý bộ nhớ
MemoryAccounting MemoryCurrent MemoryPeak MemorySwapCurrent MemorySwapPeak MemoryZSwapCurrent MemoryAvailable MemoryMin MemoryLow StartupMemoryLow MemoryHigh StartupMemoryHigh MemoryMax StartupMemoryMax MemorySwapMax StartupMemorySwapMax MemoryZSwapMax StartupMemoryZSwapMax AllowedMemoryNodes StartupAllowedMemoryNodes EffectiveMemoryNodes ManagedOOMSwap ManagedOOMMemoryPressure ManagedOOMMemoryPressureLimit ManagedOOMPreference OOMScoreAdjust
io Tài nguyên lưu trữ
IOAccounting IOWeight StartupIOWeight IODeviceWeight IOReadBandwidthMax IOWriteBandwidthMax IOReadIOPSMax IOWriteIOPSMax IODeviceLatencyTargetUSec IOReadBytes IOReadOperations IOWriteBytes IOWriteOperations IOSchedulingClass IOSchedulingPriority
tasks Tiến trình và nhóm
Slice ControlGroup TasksAccounting TasksCurrent TasksMax Delegate DelegateControllers KillMode KillSignal RestartKillSignal FinalKillSignal SendSIGKILL SendSIGHUP WatchdogSignal
logs Nhật ký dịch vụ
StandardInput StandardOutput StandardError LogLevelMax LogRateLimitIntervalUSec LogRateLimitBurst LogNamespace SyslogPriority SyslogIdentifier SyslogLevelPrefix"""
GNOME = """desktop.interface Giao diện
color-scheme gtk-theme icon-theme cursor-theme cursor-size font-name document-font-name monospace-font-name text-scaling-factor scaling-factor enable-animations enable-hot-corners clock-format clock-show-date clock-show-weekday clock-show-seconds show-battery-percentage gtk-enable-primary-paste toolkit-accessibility overlay-scrolling font-antialiasing font-hinting font-rgba-order
desktop.background Hình nền
picture-uri picture-uri-dark picture-options primary-color secondary-color color-shading-type
desktop.screensaver Màn hình khóa
lock-enabled lock-delay picture-uri picture-options primary-color secondary-color color-shading-type
desktop.wm.preferences Cửa sổ
button-layout focus-mode focus-new-windows auto-raise auto-raise-delay raise-on-click mouse-button-modifier resize-with-right-button action-double-click-titlebar action-middle-click-titlebar action-right-click-titlebar num-workspaces workspace-names titlebar-font titlebar-uses-system-font audible-bell visual-bell visual-bell-type
desktop.peripherals.mouse Chuột
speed accel-profile natural-scroll left-handed middle-click-emulation
desktop.peripherals.touchpad Bàn di chuột
speed natural-scroll tap-to-click tap-and-drag tap-and-drag-lock disable-while-typing two-finger-scrolling-enabled edge-scrolling-enabled click-method send-events left-handed middle-click-emulation
desktop.peripherals.keyboard Bàn phím
repeat repeat-interval delay numlock-state remember-numlock-state
desktop.input-sources Bộ gõ
sources xkb-options per-window
desktop.notifications Thông báo
show-banners show-in-lock-screen
desktop.session Phiên làm việc
idle-delay
mutter Bố cục desktop
dynamic-workspaces workspaces-only-on-primary edge-tiling center-new-windows attach-modal-dialogs overlay-key experimental-features
shell GNOME Shell
favorite-apps disable-user-extensions enabled-extensions
settings-daemon.plugins.power Tiết kiệm điện
sleep-inactive-ac-timeout sleep-inactive-ac-type sleep-inactive-battery-timeout sleep-inactive-battery-type power-button-action idle-dim ambient-enabled power-saver-profile-on-low-battery"""


def groups(spec: str):
    lines = iter(spec.splitlines())
    for line in lines:
        group, label = line.split(" ", 1)
        for key in next(lines).split():
            yield group, label, key


def compare(key: str, actual: str, expected: str) -> dict:
    result = {"key": key, "actual": actual}
    if expected:
        result.update(expected=expected, matches=actual == expected)
        if actual.isdecimal() and expected.isdecimal():
            result["delta"] = int(actual) - int(expected)
        elif " " in actual or " " in expected:
            a, b = set(actual.split()), set(expected.split())
            result.update(extra=sorted(a - b), missing=sorted(b - a))
    return result


def register_ubuntu_settings(mcp):
    def unit_tool(group: str, label: str, key: str):
        @mcp.tool(name="ubu_unit_" + key.lower(), description=f"systemd · {label} · so sánh {key} của một unit.")
        def inspect_unit(unit: str, expected: str = "", snapshot: str = "", target: str = "local") -> dict:
            command = ["systemctl", "show", "--property=" + key, "--", token(unit)]
            if not snapshot:
                response = run(command, target)
                if response.get("returncode") != 0:
                    return response
                snapshot = response["output"]
            values = dict(s.split("=", 1) for s in snapshot.splitlines() if "=" in s)
            if key not in values:
                raise ValueError(f"Không có {key} cho {unit} hoặc phiên bản systemd hiện tại")
            result = compare(key, values[key], expected)
            result.update(unit=unit, category=group)
            if key.endswith("USec") and values[key].isdecimal():
                result["seconds"] = int(values[key]) / 1_000_000
            if key.endswith("NSec") and values[key].isdecimal():
                result["seconds"] = int(values[key]) / 1_000_000_000
            return result

    def desktop_tool(group: str, label: str, key: str):
        schema = "org.gnome." + group
        name = ("ubu_gnome_" + group.split(".")[-1] + "_" + key).replace("-", "_")

        @mcp.tool(name=name, description=f"Ubuntu GNOME · {label} · đối chiếu {key} trong phiên hiện tại.")
        def desktop_setting(expected: str = "", snapshot: str = "", target: str = "local") -> dict:
            if not snapshot:
                response = run(["gsettings", "get", schema, key], target)
                if response.get("returncode") != 0:
                    return response
                actual = response["output"]
            else:
                # Dùng được với đầu ra gsettings list-recursively của phiên GNOME khác.
                prefix = f"{schema} {key} "
                actual = next((s[len(prefix):] for s in snapshot.splitlines() if s.startswith(prefix)), None)
                if actual is None:
                    raise ValueError(f"Không có {schema} {key} trong bản chụp")
            return dict(compare(key, actual, expected), schema=schema)

    for spec in groups(SYSTEMD):
        unit_tool(*spec)
    for spec in groups(GNOME):
        desktop_tool(*spec)

