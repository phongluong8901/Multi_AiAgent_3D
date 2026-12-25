"""Chạy từ thư mục dự án bằng Python có mcp và Playwright. Không thay đổi máy Linux."""
import asyncio
from collections import Counter
import importlib.util
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parent
EXPECTED = {"linux_ubuntu": 1000, "pc": 100, "browser": 100, "web_dev": 100}


def getserver(server, config):
    p = ROOT / config["args"][0]
    sys.path.insert(0, str(p.parent))
    try:
        spec = importlib.util.spec_from_file_location(f"duck_mcp_scan_{server}", p)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        return mod.mcp
    finally:
        sys.path.pop(0)


async def call(srv, name, /, **params):
    result = await srv.call_tool(name, params)
    assert not result.is_error, (name, result)
    text = result.content[0].text
    return text if name.startswith("web_css_") else json.loads(text)


async def linux_test(srv):
    from ubuntu_commands import COMMANDS
    from ubuntu_filters import FILTERS
    from ubuntu_lookup import LOOKUPS
    from ubuntu_metrics import metrics, CPU
    from ubuntu_settings import SYSTEMD, GNOME, groups
    from ubuntu_sysctl import KNOBS

    tested = set()
    commands = set()
    for prefix, source in [("", COMMANDS), ("find_", LOOKUPS), ("text_", FILTERS)]:
        for row in source.splitlines():
            key, _, cmd = row.split("|", 2)
            name = "ubu_" + prefix + key
            kwargs = {}
            if prefix == "find_":
                kwargs["name"] = "text/plain" if key == "mime" else "bash"
                assert "@" in cmd
            if prefix == "text_":
                kwargs["text"] = "a\nb\na\n"
            result = await call(srv, name, target="preview", **kwargs)
            assert not result["executed"] and result["command"] not in commands, name
            commands.add(result["command"])
            tested.add(name)
    for path, unit, field in metrics():
        key = field.replace("(", "_").replace(")", "").lower()
        name = "ubu_" + path.replace("/", "_") + "_" + key

        def sample(n):
            if path.startswith("pressure/"):
                return f"{field} avg10=0.11 avg60=0.22 avg300=0.33 total={n}"
            if path == "stat" and field in CPU:
                return "cpu " + " ".join(str(n if k == field else 0) for k in CPU)
            return f"{field}: {n} kB" if path == "meminfo" else f"{field} {n}"
        result = await call(srv, name, snapshot=sample(75), previous=sample(32), threshold="60")
        assert result["value"] == 75 and result["delta"] == 43 and result["at_or_above"], name
        tested.add(name)
    for group, _, field in groups(SYSTEMD):
        name = "ubu_unit_" + field.lower()
        result = await call(srv, name, unit="example.service", snapshot=field + "=active", expected="active")
        assert result["matches"]
        tested.add(name)
    for group, _, field in groups(GNOME):
        name = ("ubu_gnome_" + group.split(".")[-1] + "_" + field).replace("-", "_")
        result = await call(srv, name, snapshot=f"org.gnome.{group} {field} false", expected="true")
        assert not result["matches"]
        tested.add(name)
    for group, _, field in groups(KNOBS):
        key = group + "." + field
        name = "ubu_conf_" + key.replace(".", "_").replace("-", "_")
        result = await call(srv, name, current="7", config=f"# {key}=4\n{key}=7\n{key}=9")
        assert result["conflict"] and result["overrides"] == 1 and result["drift"]
        tested.add(name)
    from mcp.server.mcpserver.exceptions import UnexpectedToolError
    try:
        result = await srv.call_tool("ubu_find_depends", {"name": "--help", "target": "preview"})
    except UnexpectedToolError as exc:
        assert isinstance(exc.__cause__, ValueError)
    else:
        assert result.is_error
    return tested


async def pc_test(srv):
    from office_parts_tools import SPEC, ROOTS
    tested = set()
    with TemporaryDirectory() as tmp:
        for line in SPEC.splitlines():
            if line in ROOTS:
                kind = line
                continue
            tag = line.split()[0]
            path = Path(tmp, "sample." + kind)
            with ZipFile(path, "w") as z:
                z.writestr(ROOTS[kind] + "sample.xml", f'<root xmlns:m="urn:example"><m:{tag}/><m:{tag}/></root>')
            name = f"pc_{kind}_inspect_{tag.lower()}"
            result = await call(srv, name, path=str(path), limit=1)
            assert result["count"] == 2 and result["truncated"] and len(result["matches"]) == 1
            tested.add(name)
    return tested


async def browser_test(srv):
    from browser_tools import STATE
    from dom_contract_tools import rules
    tested = set()
    selectors = set()
    try:
        page = await STATE.ensure_page()
        await page.set_content('<form><input type=file></form><details></details><img loading=lazy fetchpriority=high>')
        for key, selector, _ in rules():
            name = "br_contract_" + key
            result = await call(srv, name)
            assert result["selector"] == selector and selector not in selectors
            if key in ("upload_encoding", "upload_method", "summary_missing", "image_priority"):
                assert result["count"] == 1
            selectors.add(selector)
            tested.add(name)
    finally:
        await STATE.close()
    return tested


async def web_test(srv):
    from responsive_css_tools import RECIPES
    from playwright.async_api import async_playwright
    tested = set()
    codes = set()
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        page = await browser.new_page()
        for line in RECIPES.splitlines():
            name = "web_css_" + line.split("|", 1)[0]
            css = await call(srv, name, class_name="sample")
            assert css not in codes and css.startswith(".sample{")
            assert await page.evaluate("""code => {
                const sheet = new CSSStyleSheet();
                sheet.replaceSync(code);
                const valid = rules => rules.length > 0 && Array.from(rules).every(
                    r => r.style ? r.style.length > 0 : valid(r.cssRules));
                return valid(sheet.cssRules);
            }""", css), name
            tested.add(name)
            codes.add(css)
        await browser.close()
    return tested


async def main():
    tests = dict(linux_ubuntu=linux_test, pc=pc_test, browser=browser_test, web_dev=web_test)
    inventory = Counter()
    new = set()
    descriptions = set()
    for name, config in json.loads((ROOT / "mcp_servers.json").read_text(encoding="utf8"))["servers"].items():
        if not config.get("enabled", True):
            continue
        srv = getserver(name, config)
        tools = await srv.list_tools()
        inventory.update(t.name for t in tools)
        if name in tests:
            tested = await tests[name](srv)
            assert len(tested) == EXPECTED[name] and tested.isdisjoint(new)
            descriptions.update(t.description for t in tools if t.name in tested)
            new.update(tested)
        print(f"[PASS] {name} {len(tools)}", flush=True)
    assert len(new) == len(descriptions) == sum(EXPECTED.values())
    assert all(inventory[n] == 1 for n in new)
    print(f"[PASS] {len(new)} new tools, {sum(inventory.values())} registered, {len(inventory)} distinct names")


if __name__ == "__main__":
    asyncio.run(main())

