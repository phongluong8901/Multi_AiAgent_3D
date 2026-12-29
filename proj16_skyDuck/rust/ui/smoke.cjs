// Run with node ui/smoke.cjs. No DOM dependency or network access.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
function script(name) {
  const html = fs.readFileSync(__dirname + "/" + name + ".html", "utf8");
  const code = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  return new vm.Script(code, { filename: name + ".html" });
}

const events = [];
const elements = {};
function element(id) {
  const classes = new Set();
  return elements[id] ??= {
    style: {setProperty(name,value){this[name]=value;}}, dataset: {mode:"act"}, value:"",
    classList: {
      add: key => classes.add(key),
      remove: key => classes.delete(key),
      contains: key => classes.has(key),
      toggle(key, active = !classes.has(key)) {
        if (active) classes.add(key);
        else classes.delete(key);
        return active;
      }
    },
    addEventListener(name, cb) { this[name] = cb; },
    setAttribute(name, value) { this[name] = value; },
    append(...nodes){ this.children=(this.children||[]).concat(nodes); },
    appendChild(child){this.append(child);},
    replaceChildren(...nodes){this.children=nodes;},
    focus() {}
  };
}
const window = { ipc: { postMessage: msg => events.push(JSON.parse(msg)) } };
script("index").runInNewContext({window, document:{getElementById:element, querySelectorAll:()=>[]}});
const {cmdInput, mode, btnPrimary, more} = elements;
const enter = text => {
  cmdInput.value = text;
  cmdInput.keydown({key:"Enter",preventDefault(){}});
};
enter("first");
assert.equal(events.pop().mode,"act");
mode.onclick();
enter("read");
assert.equal(events.pop().mode,"ask");
mode.onclick();
enter("guide");
assert.equal(events.pop().mode,"guide");
window.skyduckPill.setBusy(true);
assert.equal(mode.disabled,true);
window.skyduckPill.plan({steps:["Xem","Chọn tệp"],current:2});
assert.match(elements.telemetry.textContent,/2\/2.*Chọn tệp/);
window.skyduckPill.setPaused(true);
assert.match(elements.telemetry.textContent,/Bạn đang điều khiển/);
assert.equal(elements.iconPlay.style.display,"block");
enter("change");
assert.deepEqual(events.pop(),{type:"submit",text:"change",mode:"guide"});
elements.btnPause.click();
assert.deepEqual(events.pop(),{type:"toggle_pause",paused:false});
window.skyduckPill.setPaused(false);
assert.equal(elements.iconPlay.style.display,"none");
btnPrimary.click();
assert.equal(events.pop().type,"cancel");
window.skyduckPill.setBusy(false);
more.onclick();
assert.equal(more["aria-expanded"],"true");
window.skyduckPill.setBrain("live");
assert.equal(mode.disabled,true);
assert.equal(mode.dataset.mode,"act");
window.skyduckPill.setBusy(true);
enter("blocked");
assert.equal(events.length,0);
console.log("[PASS] WebView mode, steering, cancel, settings, Live");

window.skyduckPill.setBusy(false);
window.skyduckPill.setBrain("auto");
window.skyduckPill.draft("Kiểm tra", "ask");
assert.equal(mode.dataset.mode,"ask");
assert.equal(cmdInput.value,"Kiểm tra");
assert.equal(events.length,0);
const plan = element("plan");
plan.querySelector = element;
element("ol").replaceChildren = (...rows) => { element("ol").rows = rows; };
let count = 0;
script("dialog").runInNewContext({
  window,
  document:{getElementById:element,createElement:tag=>element(tag + (++count))},
  requestAnimationFrame:()=>1
});
assert.equal(events.pop().type,"history_load");
window.skyduckDialog.loadHistory(null);
window.skyduckDialog.plan({steps:["Read","Verify"], current:2});
assert.equal(plan.hidden,false);
assert.equal(element("ol").rows[1]["aria-current"],"step");
assert.equal(element("progress").value,1);
window.skyduckDialog.plan({});
assert.equal(plan.hidden,true);
assert.equal(element("ol").rows.length,0);
console.log("[PASS] Task plan and reset");

window.skyduckDialog.showPrompt(true,"Kiểm tra ô nhập Zalo");
assert.match(elements.promptText.textContent,/Zalo/);
assert.equal(events.length,0);
elements.promptNo.click();
assert.deepEqual(events.pop(),{type:"prompt_decision",approved:false});
window.skyduckDialog.showPrompt(true,"Xác nhận ô nhập");
elements.promptYes.click();
assert.deepEqual(events.pop(),{type:"prompt_decision",approved:true});
console.log("[PASS] Manual focus confirmation and cancellation");

const dialog=window.skyduckDialog;
dialog.addUser("Đọc báo cáo","ask");
dialog.setBusy(true);
dialog.addUser("chỉ trang 2","ask");
dialog.setBusy(false);
assert.equal(events.length,0);
elements.recent.onclick();
assert.equal(elements.total.textContent,"1");
const card=elements.historyRows.children[0];
assert.equal(card.dataset.status,"ended");
card.children[2].children[1].onclick();
assert.deepEqual(events.pop(),{type:"draft",text:"Đọc báo cáo · chỉ trang 2",mode:"ask"});
elements.remember.checked=true;
elements.remember.onchange();
assert.equal(events.pop().rows.length,1);
elements.btnClear.click();
assert.equal(events.pop().type,"clear_history");
assert.equal(events.pop().rows.length,0);
assert.equal(elements.total.textContent,"0");
console.log("[PASS] History, draft, storage opt-in and clearing");
