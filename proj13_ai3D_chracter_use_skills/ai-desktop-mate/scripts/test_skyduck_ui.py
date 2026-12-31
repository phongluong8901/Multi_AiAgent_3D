"""Exercise both staged SkyDuck WebViews offline with a mock IPC channel."""
from pathlib import Path

from playwright.sync_api import sync_playwright


UI = Path(__file__).resolve().parents[1] / "src-tauri/resources/skyduck/ui"


def check():
    errors = []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=["--enable-unsafe-swiftshader"])

        def load(name, width, height):
            page = browser.new_page(viewport={"width": width, "height": height})
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.set_default_timeout(10000)
            page.evaluate("""() => {
              window.sent = [];
              window.ipc = {postMessage: data => sent.push(JSON.parse(data))};
            }""")
            page.set_content((UI / name).read_text(encoding="utf-8"))
            assert page.locator("canvas").count() == 0
            return page

        pill = load("index.html", 644, 78)
        dialog = load("dialog.html", 420, 200)
        assert pill.locator("#duckSupport").is_hidden()
        assert dialog.locator(".duck-face").count() == 0
        assert dialog.locator("[data-draft=guide]").evaluate(
            "el => el.getBoundingClientRect().bottom <= document.querySelector('#chatList').getBoundingClientRect().bottom"
        )
        pill.click("#btnDialogToggle")
        assert pill.evaluate("sent.map(m=>m.type)") == ["dialog_toggle"]
        for mode in ["ask", "guide"]:
            dialog.click(f"[data-draft={mode}]")
            message = dialog.evaluate("sent.filter(m=>m.type==='draft').pop()")
            assert message["mode"] == mode and message["text"]
            pill.evaluate("m=>skyduckPill.draft(m.text,m.mode)", message)
            assert pill.locator("#cmdInput").input_value() == message["text"]
        assert not pill.evaluate("sent.some(m=>m.type==='submit')")
        assert pill.locator("#duckSupport").is_hidden()
        pill.evaluate("skyduckPill.setBusy(true)")
        pill.wait_for_function("sent.at(-1)?.type==='companion_visible' && sent.at(-1).visible")
        pill.set_viewport_size({"width": 644, "height": 158})
        pill.wait_for_selector(".live-portrait canvas", timeout=25000)
        box = pill.locator(".duck-face").bounding_box()
        assert box == {"x": 290, "y": 86, "width": 64, "height": 64}
        for offset in [-500, 900]:
            pill.evaluate("n => skyduckGaze(n, n)", offset)
            gaze = pill.evaluate("skyduckPortrait.gaze")
            assert gaze["x"] * offset > 0 and gaze["y"] * offset > 0
        pill.click("#duckSupport")
        assert pill.evaluate("sent.at(-1).type") == "dialog_toggle"
        pill.evaluate("skyduckPill.setPaused(true)")
        assert pill.locator("#duckSupport").is_hidden()
        pill.evaluate("skyduckPill.setPaused(false)")
        assert pill.locator("#duckSupport").is_visible()
        pill.click("#btnPrimary")
        assert pill.evaluate("sent.at(-1).type") == "cancel"
        dialog.evaluate("skyduckDialog.addUser('Test'); skyduckDialog.setBusy(true)")
        dialog.evaluate("skyduckDialog.appendReply('Test')")
        assert pill.evaluate("""() => {
            skyduckReact('talk');
            return skyduckPortrait.face.dataset.state;
        }""") == "talk"
        dialog.evaluate("skyduckDialog.showPrompt(false, 'Test')")
        pill.evaluate("skyduckReact('waiting')")
        assert pill.locator(".duck-face").get_attribute("data-state") == "waiting"
        assert not dialog.evaluate("sent.some(m=>m.type==='prompt_decision')")
        dialog.evaluate("skyduckDialog.hidePrompt(); skyduckDialog.setBusy(false)")
        pill.evaluate("skyduckPill.setBusy(false)")
        assert pill.locator("#duckSupport").is_hidden()
        assert pill.evaluate("sent.filter(m=>m.type==='companion_visible').map(m=>m.visible)") == [True, False, True, False]
        dialog.click("#btnClear")
        assert dialog.locator("[data-draft=ask]").is_visible()
        assert not errors, errors
        browser.close()
    print("[PASS] SkyDuck portraits, desktop gaze, drafts, cancel, prompt and clear")


if __name__ == "__main__":
    check()
