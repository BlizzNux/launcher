// BlizzNux launcher window: a home view above a control bar, with panels (settings, addons,
// reports, setup) on top. The website and the source code open in the user's browser; nothing
// from the web is shown inside the launcher, and there are no accounts.
const { invoke } = window.__TAURI__.core;
const $ = (s) => document.querySelector(s);

const WEBSITE = "https://blizznux.com";
const SOURCE = "https://linkrobins.com/BlizzNux/launcher";
const RELEASES = "https://api.github.com/repos/BlizzNux/launcher/releases/latest";

let statusTimer;
function status(msg, err = false) {
  const el = $("#status"); el.textContent = msg; el.title = msg; el.classList.toggle("err", err);
  clearTimeout(statusTimer);
  if (msg) statusTimer = setTimeout(() => { el.textContent = ""; el.title = ""; }, 8000);
}

let state = { installed: true, prefix: "", umu: true };
let logTimer;

function esc(s) { return String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch])); }

async function loadChecks() {
  let checks = [];
  try { checks = await invoke("readiness"); } catch (e) { console.error(e); return true; }
  const plans = {};
  for (const c of checks) { if (!c.ok) { try { plans[c.name] = await invoke("fix_plan", { check: c.name }); } catch { plans[c.name] = null; } } }
  $("#checks").innerHTML = checks.map((c) => {
    const cls = c.ok ? "ok" : (c.blocking ? "bad" : "warn");
    const mark = c.ok ? "✓" : (c.blocking ? "✗" : "!");
    const fix = !c.ok && plans[c.name] ? ` <button class="fix" data-check="${esc(c.name)}">Fix this for me</button>` : "";
    return `<li class="${cls}"><span class="mark">${mark}</span><span><strong>${esc(c.name)}</strong>: ${esc(c.detail)}${c.ok ? "" : ` <span class="hint">— <code>${esc(c.hint)}</code></span>`}${fix}</span></li>`;
  }).join("");
  $("#checks").querySelectorAll(".fix").forEach((b) => { b.onclick = () => offerFix(b.dataset.check, plans[b.dataset.check]); });
  const blocked = checks.some((c) => !c.ok && c.blocking);
  $("#do-install").disabled = blocked;
  $("#do-install").title = blocked ? "Fix the items marked ✗ first" : "";
  return !blocked;
}

function offerFix(name, steps) {
  const el = $("#setup-log");
  el.classList.remove("hidden");
  el.innerHTML = `<div>This will run as administrator (you'll be asked for your password):</div>` +
    steps.map((s) => `<div><code>${esc(s)}</code></div>`).join("") +
    `<div style="margin-top:10px"><button id="fix-run" class="launch">Run</button> <button id="fix-cancel" class="flat">Cancel</button></div>`;
  $("#fix-cancel").onclick = () => { el.classList.add("hidden"); };
  $("#fix-run").onclick = async () => {
    el.textContent = "Running… answer the password prompt if it appears.";
    try {
      const out = await invoke("fix_apply", { check: name });
      el.textContent = (out.trim() || "Done.") + "\n\nRe-checking…";
    } catch (e) {
      el.textContent = "Failed:\n" + String(e).trim();
    }
    await loadChecks();
    await refreshState();
  };
}

// One inline question in the bar the first time the launcher starts; no dialog, no account.
// Settings holds the switch after that.
function askSharing() {
  $("#bar-notice-text").textContent = "Share anonymous compatibility reports (launches and game sessions, with your setup)?";
  $("#bar-notice").classList.remove("hidden");
  const done = async (yes) => {
    $("#bar-notice").classList.add("hidden");
    try { await invoke("write_config", { values: { REPORTS_SHARE: yes ? "1" : "0" } }); $("#cfg-share").checked = yes; } catch (e) { status(String(e), true); }
    status(yes ? "Sharing compatibility reports without a name or account. You can change this in Settings." : "Not sharing. You can change this in Settings.");
  };
  $("#notice-yes").onclick = () => done(true);
  $("#notice-no").onclick = () => done(false);
}

// ---- reports ----
// "run" answers go to the reports service anonymously. "bug" (Report a problem) is an issue the
// user files themselves in their browser; nothing is sent from here.
let report = { kind: "run", game: null, outcome: null, body: null, draft: null };

// Problem answers carry the launcher log, and it is shown publicly with the report.
function showReportPublic() {
  $("#report-public").classList.toggle("hidden", !(report.kind === "run" && ["issues", "broken"].includes(report.outcome)));
}

// Reports saved when the service could not be reached go out at the next start.
async function sendHeld() {
  try {
    const r = (await invoke("flush_reports")) || {};
    const n = r.sent || 0;
    const tooLarge = r.too_large || 0;
    if (tooLarge) status(tooLarge === 1 ? "A report saved earlier is too large for the report service; it stays saved here." : `${tooLarge} reports saved earlier are too large for the report service; they stay saved here.`);
    else if (n) status(n === 1 ? "Sent the report saved earlier." : `Sent the ${n} reports saved earlier.`);
  } catch (e) { console.error(e); }
}

// Copy text for the user to paste. Clipboard API first; the old way as a fallback.
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* fall through */ }
  try {
    const ta = document.createElement("textarea");
    ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch { return false; }
}

async function openReport(kind, game, intro) {
  report = { kind, game, outcome: null, body: null, draft: null };
  $("#report-title").textContent = kind === "run" ? `How did ${game?.name || "the game"} run?` : "Report a problem";
  $("#report-intro").textContent = intro || "";
  $("#outcomes").classList.toggle("hidden", kind !== "run");
  document.querySelectorAll(".outcome").forEach((b) => b.classList.remove("active"));
  $("#report-comment").value = "";
  $("#report-preview").textContent = "";
  $("#report-status").textContent = "";
  $("#report-send").disabled = kind === "run";
  $("#report-send").textContent = kind === "run" ? "Send report" : "Open issue in browser";
  showReportPublic();
  $("#report-comment").placeholder = kind === "run" ? "Anything worth noting? Optional." : "What went wrong? Your setup and the launcher log are added below.";
  $("#report-preview-wrap").open = kind === "bug";
  $("#report-preview-label").textContent = kind === "run" ? "What will be sent" : "What the issue will contain";
  showPanel("report");
  if (kind === "bug") await previewReport();
}

async function previewReport() {
  if (report.kind === "bug") return previewProblem();
  try {
    report.body = await invoke("build_report", { kind: report.kind, game: report.game?.code || null, outcome: report.outcome, comment: $("#report-comment").value });
    $("#report-preview").textContent = JSON.stringify(report.body, null, 2);
    $("#report-send").disabled = false;
  } catch (e) { report.body = null; $("#report-preview").textContent = ""; $("#report-status").textContent = String(e); }
}

// What the issue will say, shown before anything opens.
async function previewProblem() {
  try {
    report.draft = await invoke("problem_draft", { comment: $("#report-comment").value });
    $("#report-preview").textContent = `${report.draft.title}\n\n${report.draft.text}`;
    $("#report-send").disabled = false;
  } catch (e) { report.draft = null; $("#report-preview").textContent = ""; $("#report-status").textContent = String(e); }
}

// Opens the prefilled issue in the browser. What does not fit in the address is copied to the
// clipboard, and the user is told to paste it.
async function openProblem() {
  if (!report.draft) await previewProblem();
  const d = report.draft;
  if (!d) return;
  let note = "Opened in your browser. Sign in to post it.";
  if (d.clipboard) {
    const copied = await copyText(d.clipboard);
    note = copied
      ? `Opened in your browser. ${d.clipboard_what[0].toUpperCase() + d.clipboard_what.slice(1)} was too long for the address, so it was copied to your clipboard: paste it into the issue.`
      : `Opened in your browser. ${d.clipboard_what[0].toUpperCase() + d.clipboard_what.slice(1)} was too long for the address and could not be copied; select it in the box above, copy it and paste it into the issue.`;
  }
  try { await invoke("open_external", { url: d.url }); $("#report-status").textContent = note; }
  catch (e) { $("#report-status").textContent = String(e); }
}

async function sendReport() {
  if (report.kind === "bug") return openProblem();
  $("#report-send").disabled = true; $("#report-status").textContent = "Sending…";
  try {
    const r = await invoke("submit_report", { kind: report.kind, game: report.game?.code || null, outcome: report.outcome, comment: $("#report-comment").value });
    if (r.sent) {
      $("#report-status").textContent = r.url ? "Sent. Thank you." : "Sent.";
      setTimeout(hidePanel, 1500);
    } else if (r.retry) {
      $("#report-status").textContent = `${r.reason} Saved: the launcher tries again each time it starts, for up to a week.`;
    } else {
      $("#report-status").textContent = `${r.reason} It is kept and sent again by the next launcher version.`;
    }
  } catch (e) { $("#report-status").textContent = String(e); $("#report-send").disabled = false; }
}

// A session of under a minute is never reported by itself: a lost connection, a login queue and
// quitting look the same as a crash. Ask, and send only what the user picks.
async function onGameClosedEarly(ev) {
  const g = ev.payload || {};
  await openReport("run", { code: g.code, name: g.name }, `${g.name} closed after ${g.seconds} seconds. If it crashed or would not start, choose Broken. If you closed it yourself or lost the connection to Blizzard, close this and nothing is sent.`);
}

async function onGameEnded(ev) {
  const g = ev.payload || {};
  const mins = Math.round((g.seconds || 0) / 60);
  const auto = (await invoke("read_config")).REPORTS_AUTO === "1";
  const now = auto;
  await openReport("run", { code: g.code, name: g.name }, `${g.name} ran for about ${mins} minute${mins === 1 ? "" : "s"}. Your setup and the game build are attached${now ? " and will be sent as soon as you pick an answer" : ""}.`);
  report.auto = now;
}

// ---- WoW addons ----
let wow = { installs: [], current: null };

function addonsStatus(msg, err = false) { const el = $("#addons-status"); el.textContent = msg; el.style.color = err ? "var(--accent-2)" : ""; }

async function loadAddons() {
  try { wow.installs = await invoke("wow_installs"); } catch (e) { addonsStatus(String(e), true); return; }
  const none = wow.installs.length === 0;
  $("#addons-none").classList.toggle("hidden", !none);
  $("#addons-ui").classList.toggle("hidden", none);
  if (none) return;
  refreshWowUp();
  if (!wow.current || !wow.installs.some((w) => w.flavor === wow.current.flavor)) wow.current = wow.installs[0];
  $("#flavors").innerHTML = wow.installs.map((w) => `<button class="flavor${w.flavor === wow.current.flavor ? " active" : ""}" data-flavor="${w.flavor}">${esc(w.label)}</button>`).join("");
  $("#flavors").querySelectorAll(".flavor").forEach((b) => { b.onclick = () => { wow.current = wow.installs.find((w) => w.flavor === b.dataset.flavor); loadAddons(); }; });
  await refreshAddonList();
}

let wowupTimer;
async function refreshWowUp() {
  let s;
  try { s = await invoke("wowup_status"); } catch (e) { $("#wowup-status").textContent = String(e); return; }
  const btn = $("#wowup-action"), rm = $("#wowup-remove"), st = $("#wowup-status");
  clearInterval(wowupTimer);
  if (s.downloading) {
    const pct = s.total ? Math.round(s.downloaded * 100 / s.total) : 0;
    st.textContent = `Downloading WowUp… ${pct}% (${Math.round(s.downloaded / 1048576)} MB)`;
    btn.disabled = true; btn.textContent = "Downloading…";
    wowupTimer = setInterval(refreshWowUp, 1500);
    return;
  }
  btn.disabled = false;
  if (s.installed) {
    st.textContent = `WowUp ${s.version} is installed.`;
    btn.textContent = "Open WowUp";
    btn.onclick = async () => { try { addonsStatus(await invoke("wowup_launch")); } catch (e) { addonsStatus(String(e), true); } };
    rm.classList.remove("hidden");
    rm.onclick = async () => { if (!confirm("Remove WowUp? Your addons stay in place.")) return; try { await invoke("wowup_remove"); } catch (e) { addonsStatus(String(e), true); } refreshWowUp(); };
  } else {
    st.textContent = "Not installed. About 120 MB, downloaded from WowUp's GitHub releases.";
    btn.textContent = "Install WowUp";
    rm.classList.add("hidden");
    btn.onclick = async () => {
      btn.disabled = true; btn.textContent = "Downloading…"; st.textContent = "Starting download…";
      wowupTimer = setInterval(refreshWowUp, 1500);
      try { const v = await invoke("wowup_install"); addonsStatus(`WowUp ${v} installed.`); }
      catch (e) { addonsStatus(String(e), true); }
      clearInterval(wowupTimer);
      refreshWowUp();
    };
  }
}

async function refreshAddonList() {
  try {
    const list = await invoke("list_addons", { addonsDir: wow.current.addons_dir });
    $("#addon-list").innerHTML = list.length
      ? list.map((ad) => `<li><span class="t">${esc(ad.title)}<div class="v">${esc(ad.folder)}${ad.version ? " · " + esc(ad.version) : ""}</div></span><button class="rm" data-folder="${esc(ad.folder)}">Remove</button></li>`).join("")
      : `<li class="muted" style="background:none;border:0">No addons installed for ${esc(wow.current.label)}.</li>`;
    $("#addon-list").querySelectorAll(".rm").forEach((b) => { b.onclick = async () => {
      if (!confirm(`Remove ${b.dataset.folder}?`)) return;
      try { await invoke("remove_addon", { addonsDir: wow.current.addons_dir, folder: b.dataset.folder }); addonsStatus(`Removed ${b.dataset.folder}.`); }
      catch (e) { addonsStatus(String(e), true); }
      refreshAddonList();
    }; });
  } catch (e) { addonsStatus(String(e), true); }
}

async function installZipFile(file) {
  addonsStatus(`Installing ${file.name}…`);
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const folders = await invoke("install_addon_bytes", bytes, { headers: { "x-addons-dir": wow.current.addons_dir } });
    addonsStatus(`Installed: ${folders.join(", ")}`);
  } catch (e) { addonsStatus(String(e), true); }
  refreshAddonList();
}

async function installFromUrl() {
  const url = $("#addon-url").value.trim();
  if (!url) return;
  addonsStatus("Downloading…");
  try {
    const folders = await invoke("install_addon_url", { addonsDir: wow.current.addons_dir, flavor: wow.current.flavor, family: wow.current.family, url });
    addonsStatus(`Installed: ${folders.join(", ")}`);
    $("#addon-url").value = "";
  } catch (e) { addonsStatus(String(e), true); }
  refreshAddonList();
}

function showLog(on) {
  const el = $("#setup-log");
  clearInterval(logTimer);
  if (!on) { el.classList.add("hidden"); return; }
  el.classList.remove("hidden");
  const tick = async () => {
    try {
      const text = await invoke("read_log");
      const lines = text.split("\n").filter((l) => l.trim()).slice(-10);
      el.textContent = lines.join("\n") || "Waiting for output…";
      el.scrollTop = el.scrollHeight;
    } catch { /* ignore */ }
  };
  tick();
  logTimer = setInterval(tick, 2000);
}

// The Addons button only exists when World of Warcraft is actually installed in the prefix.
async function refreshAddonsButton() {
  try {
    const installs = await invoke("wow_installs");
    $("#open-addons").classList.toggle("hidden", installs.length === 0);
  } catch { $("#open-addons").classList.add("hidden"); }
}

// What the launcher sees running in its prefix; kept current by the watcher on the Rust side,
// whoever started Battle.net and whenever. The button says so instead of starting a second copy.
let session = { battlenet: false, game: null };

// The home view: what the launcher sees, and the way to the website and the source code.
function renderHome() {
  const bnet = !state.installed ? "Not installed yet" : session.game ? `Running, with ${session.game}` : session.battlenet ? "Running" : "Installed, not running";
  $("#home-bnet").textContent = bnet;
  $("#home-prefix").textContent = state.prefix || "(none yet)";
  $("#home-hint").textContent = state.installed
    ? "Press Launch Battle.net to play. Everything else is in Settings."
    : "Press Set up Battle.net to install it. The launcher downloads the official installer from Blizzard.";
}

function showSession(s) {
  if (s) session = s;
  renderHome();
  $("#launch").textContent = !state.installed ? "Set up Battle.net" : session.battlenet ? "Battle.net is running" : "Launch Battle.net";
  // Battle.net can keep running with no window (closed to the tray); this is the way to quit it.
  // Not while a game runs: closing Battle.net then could take the game down.
  const running = state.installed && session.battlenet;
  $("#launch").classList.toggle("is-running", running);
  const close = $("#close-bnet");
  close.classList.toggle("hidden", !running);
  close.disabled = !!session.game;
  close.title = session.game ? `Close ${session.game} first.` : "Quit Battle.net and everything it left running.";
}

async function closeBattlenet() {
  if (session.game) { status(`Close ${session.game} first, then close Battle.net.`, true); return; }
  const close = $("#close-bnet");
  close.disabled = true;
  status("Closing Battle.net…");
  try { status(await invoke("close_battlenet")); } catch (e) { status(String(e), true); }
  try { showSession(await invoke("session_state")); } catch { close.disabled = false; }
}

// Battle.net did not start and something from an earlier session still runs in the prefix:
// offer to end it and start again. The status line clears itself, the button stays until used.
function offerRetry(on) { $("#retry-launch").classList.toggle("hidden", !on); }

async function closeLeftoversAndRetry() {
  const btn = $("#retry-launch");
  btn.disabled = true;
  status("Closing what was stuck…");
  try {
    status(await invoke("reset_prefix_processes"));
    offerRetry(false);
    btn.disabled = false;
    await launch();
    return;
  } catch (e) { status(String(e), true); }
  btn.disabled = false;
}

// `throwOnError` is for the one caller that must tell "not there yet" from "the question failed":
// the install poll. Everywhere else the last state known is the best answer there is.
async function refreshState(openSetupIfMissing = false, throwOnError = false) {
  try { state = await invoke("install_state"); } catch (e) { console.error(e); if (throwOnError) throw e; return state; }
  refreshAddonsButton();
  showSession();
  if (openSetupIfMissing && !state.installed) { showPanel("setup"); loadChecks(); }
  return state;
}

async function launch(game) {
  const btn = $("#launch");
  if (!state.installed) { showPanel("setup"); loadChecks(); return; }
  if (session.battlenet) { btn.disabled = false; status(session.game ? `${session.game} is running.` : "Battle.net is already running."); return; }
  offerRetry(false);
  // The button state only: the Rust side refuses a second launch itself (begin_launch), so a click
  // that still gets through cannot start a second Battle.net. Disabling it keeps the bar honest
  // while the launch is in flight and is undone by launch-result, or right here if Rust says no.
  btn.disabled = true;
  status(game ? `Starting Battle.net and launching ${game}…` : "Starting Battle.net…");
  try {
    await invoke("launch", { game: game || null });
    status(game ? `Battle.net is starting ${game}.` : "Battle.net is starting.");
  } catch (e) { status(String(e), true); btn.disabled = false; }
}

async function showPanel(name) {
  document.querySelectorAll(".panel-page").forEach((p) => p.classList.toggle("active", p.id === `panel-${name}`));
  $("#panel-title").textContent = { settings: "Settings", disclaimer: "Disclaimer", setup: "Set up Battle.net", addons: "Addons", report: "Report" }[name] || "";
  if (name === "addons") loadAddons();
  $("#panel").classList.remove("hidden");
}

async function hidePanel() {
  $("#panel").classList.add("hidden");
}

function newerVersion(latest, current) {
  const a = latest.replace(/^v/, "").split(".").map(Number), b = current.split(".").map(Number);
  for (let i = 0; i < 3; i++) { if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0); }
  return false;
}

async function checkUpdate(current) {
  const b = $("#update");
  // 1. Signed in-app update (AppImage builds): downloads, verifies and restarts.
  try {
    const u = await invoke("update_check");
    if (u.available) {
      b.textContent = u.can_install ? `Update to v${u.version}` : `Update v${u.version}`;
      b.title = u.can_install ? `You have v${current}. Click to download, verify and restart.` : `You have v${current}. Opens the release page in your browser.`;
      b.onclick = u.can_install ? installUpdate : () => invoke("open_external", { url: u.url });
      b.classList.remove("hidden");
      return;
    }
    return; // reachable and up to date
  } catch { /* no update manifest yet, or offline: fall back to the release list */ }
  // 2. Fallback: compare with the latest GitHub release and open its page.
  try {
    const rel = await invoke("fetch_json", { url: RELEASES });
    if (rel.tag_name && newerVersion(rel.tag_name, current)) {
      b.textContent = `Update ${rel.tag_name}`;
      b.title = `You have v${current}. Opens the release page in your browser.`;
      b.onclick = () => invoke("open_external", { url: rel.html_url });
      b.classList.remove("hidden");
    }
  } catch { /* offline or rate-limited: stay quiet */ }
}

async function installUpdate() {
  const b = $("#update");
  b.disabled = true; b.textContent = "Downloading…";
  const un = await window.__TAURI__.event.listen("update-progress", (e) => {
    const p = e.payload || {}; if (p.total) b.textContent = `Downloading ${Math.round(p.downloaded * 100 / p.total)}%`;
  });
  try { await invoke("update_install"); }
  catch (e) { status(`Update failed: ${e}`, true); b.disabled = false; b.textContent = "Update"; }
  un();
}

async function checkBattlenet() {
  try {
    const r = await invoke("battlenet_update_check");
    if (r.available) status(`Battle.net ${r.latest} is out (you have ${r.installed}). Launch Battle.net and it updates itself.`);
  } catch { /* offline: stay quiet */ }
}

// Sharing is saved only once it has been answered (the question in the bar, or the switch), so
// saving another setting never answers it with a "no".
let shareAnswered = false;

async function loadConfig() {
  const c = await invoke("read_config");
  $("#cfg-reports-auto").checked = c.REPORTS_AUTO === "1";
  $("#cfg-lab-wow64").checked = c.LAB_WOW64 === "1";
  $("#cfg-lab-direct").checked = c.LAB_DIRECT_PROTON === "1";
  $("#cfg-lab-fps").checked = c.LAB_BNET_FPS === "1";
  $("#cfg-lab-proton").value = c.LAB_PROTON_DIR || "";
  const envProton = !!c.BLIZZNUX_PROTON_SET;
  $("#cfg-lab-proton").disabled = envProton;
  $("#cfg-lab-proton-env").textContent = envProton ? "Set by BLIZZNUX_PROTON." : "";
  shareAnswered = c.REPORTS_SHARE === "1" || c.REPORTS_SHARE === "0";
  $("#cfg-share").checked = c.REPORTS_SHARE === "1";
  if (!shareAnswered) askSharing();
  const off = document.querySelector(`input[name=offload][value="${c.OFFLOAD || "auto"}"]`) || document.querySelector('input[name=offload][value="auto"]');
  off.checked = true;
}

// The installed Proton is checked on the Rust side when it is saved; a bad folder is shown under the field.
async function saveProtonDir() {
  const out = $("#cfg-lab-proton-status");
  try {
    await invoke("write_config", { values: { LAB_PROTON_DIR: $("#cfg-lab-proton").value } });
    out.textContent = $("#cfg-lab-proton").value.trim() ? "Saved. Used the next time Battle.net starts." : "Saved. BlizzNux's own Proton is used.";
    setTimeout(() => { out.textContent = ""; }, 3000);
  } catch (e) { out.textContent = String(e); }
}

async function saveConfig() {
  try {
    await invoke("write_config", { values: { OFFLOAD: document.querySelector("input[name=offload]:checked").value, REPORTS_AUTO: $("#cfg-reports-auto").checked ? "1" : "0", ...(shareAnswered ? { REPORTS_SHARE: $("#cfg-share").checked ? "1" : "0" } : {}), LAB_WOW64: $("#cfg-lab-wow64").checked ? "1" : "0", LAB_DIRECT_PROTON: $("#cfg-lab-direct").checked ? "1" : "0", LAB_BNET_FPS: $("#cfg-lab-fps").checked ? "1" : "0" } });
    $("#cfg-status").textContent = "Saved.";
  } catch (e) { $("#cfg-status").textContent = String(e); }
  setTimeout(() => { $("#cfg-status").textContent = ""; }, 3000);
}

function initTitlebar() {
  const win = window.__TAURI__.window.getCurrentWindow();
  $("#win-min").onclick = () => win.minimize();
  $("#win-max").onclick = () => win.toggleMaximize();
  $("#win-close").onclick = () => win.close();
  $("#titlebar").addEventListener("dblclick", (e) => { if (!e.target.closest("button")) win.toggleMaximize(); });
}

async function init() {
  // Everything the user can press is wired before the first await: an invoke that fails or never
  // answers must leave a window that still works, not a bar whose buttons do nothing.
  initTitlebar();
  $("#launch").onclick = () => launch();
  $("#panel").addEventListener("click", (e) => { if (e.target === $("#panel")) hidePanel(); });
  $("#open-settings").onclick = () => showPanel("settings");
  $("#open-addons").onclick = () => showPanel("addons");
  $("#addons-open").onclick = () => invoke("open_addons_folder", { addonsDir: wow.current.addons_dir }).catch((e) => addonsStatus(String(e), true));
  $("#addon-zip").addEventListener("change", (e) => { const f = e.target.files[0]; if (f) installZipFile(f); e.target.value = ""; });
  $("#addon-url-go").onclick = installFromUrl;
  $("#addon-url").addEventListener("keydown", (e) => { if (e.key === "Enter") installFromUrl(); });
  $("#open-disclaimer").onclick = () => showPanel("disclaimer");
  $("#close").onclick = hidePanel;
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#panel").classList.contains("hidden")) hidePanel(); });
  $("#open-website").onclick = () => invoke("open_external", { url: WEBSITE }).catch((e) => status(String(e), true));
  $("#open-source").onclick = () => invoke("open_external", { url: SOURCE }).catch((e) => status(String(e), true));
  document.querySelectorAll("a[data-url]").forEach((a) => { a.onclick = (e) => { e.preventDefault(); invoke("open_external", { url: a.dataset.url }); }; });
  $("#cfg-save").onclick = saveConfig;
  $("#dpi-apply").onclick = async () => {
    $("#diag").textContent = "Applying DPI…";
    try { $("#diag").textContent = await invoke("set_dpi", { dpi: Number($("#dpi").value) }); }
    catch (e) { $("#diag").textContent = String(e); }
  };
  $("#doctor").onclick = async () => {
    $("#diag").textContent = "Running doctor…";
    try { $("#diag").textContent = await invoke("doctor"); } catch (e) { $("#diag").textContent = String(e); }
  };
  $("#log").onclick = async () => { $("#diag").textContent = (await invoke("read_log")) || "(log is empty)"; };
  $("#report-bug").onclick = () => openReport("bug", null, "Describe what went wrong. This opens a new issue on the BlizzNux source code site in your browser, with the text below filled in; you sign in there to post it, and you can edit it first. Nothing is sent from the launcher. Home paths are replaced with ~.");
  document.querySelectorAll(".outcome").forEach((b) => { b.onclick = async () => {
    document.querySelectorAll(".outcome").forEach((o) => o.classList.toggle("active", o === b));
    report.outcome = b.dataset.outcome;
    showReportPublic();
    $("#report-send").disabled = false;   // an answer that cannot be previewed can still be saved
    await previewReport();
    if (report.auto) sendReport();
  }; });
  $("#report-send").onclick = sendReport;
  $("#report-skip").onclick = hidePanel;
  $("#report-comment").addEventListener("change", () => { if (report.body) previewReport(); });
  window.__TAURI__.event.listen("game-ended", onGameEnded);
  window.__TAURI__.event.listen("session-state", (e) => showSession(e.payload));
  $("#close-bnet").onclick = closeBattlenet;
  window.__TAURI__.event.listen("game-closed-early", onGameClosedEarly);
  window.__TAURI__.event.listen("launch-progress", (e) => status(String(e.payload)));
  $("#retry-launch").onclick = closeLeftoversAndRetry;
  window.__TAURI__.event.listen("launch-result", (e) => {
    $("#launch").disabled = false;   // the launch is over either way; the session state says what runs
    const p = e.payload || {};
    offerRetry(!p.ok && p.leftovers > 0);
    if (p.ok) return;
    if (p.leftovers > 0) status("Battle.net did not start. Something in its Wine prefix is stuck.", true);
    else status("Battle.net did not start within two minutes. Check the log in Settings.", true);
  });
  window.__TAURI__.event.listen("report-sent", (e) => { const p = e.payload || {}; status(`Shared ${p.kind === "launch" ? "launch" : "game"} report (${p.outcome})${p.lab ? " (Modified)" : ""}.`); });
  $("#cfg-share").addEventListener("change", () => { shareAnswered = true; $("#bar-notice").classList.add("hidden"); saveConfig(); });
  $("#cfg-lab-wow64").addEventListener("change", saveConfig);
  $("#cfg-lab-direct").addEventListener("change", saveConfig);
  $("#cfg-lab-fps").addEventListener("change", saveConfig);
  $("#cfg-lab-proton").addEventListener("change", saveProtonDir);
  $("#do-install").onclick = async () => {
    $("#setup-status").textContent = "Downloading the installer from Blizzard. First runs also fetch Proton and its runtime (about 1 GB); the installer window opens when that's done.";
    showLog(true);
    try { await invoke("install"); } catch (e) { $("#setup-status").textContent = String(e); showLog(false); return; }
    const started = Date.now();
    const poll = setInterval(async () => {
      let s;
      // A poll that fails (the launcher side went away) is not "not installed yet": stop asking
      // and say so, instead of ticking at nothing for twenty minutes.
      try { s = await refreshState(false, true); } catch (e) {
        clearInterval(poll);
        $("#setup-status").textContent = `Install check failed: ${e}`;
        showLog(false);
        return;
      }
      if (s.installed) { clearInterval(poll); showLog(false); $("#setup-status").textContent = "Battle.net is installed."; setTimeout(hidePanel, 1200); }
      else if (Date.now() - started > 20 * 60 * 1000) { clearInterval(poll); $("#setup-status").textContent = "Still not installed. The log above shows what happened."; }
    }, 4000);
  };

  // Reading the version and the config comes after the wiring and each in its own try/catch: a
  // failure costs a line in the bar, not the whole window.
  let version = "";
  try {
    version = await invoke("app_version");
    $("#version").textContent = version;
    $("#title-version").textContent = `v${version}`;
  } catch (e) {
    console.error(e);
    status("The launcher version could not be read; updates are not checked this time.", true);
  }
  // The comments and checkboxes keep their defaults; saving them still works.
  try { await loadConfig(); } catch (e) {
    console.error(e);
    status(`Settings could not be loaded: ${e}`, true);
  }

  try { showSession(await invoke("session_state")); } catch (e) { console.error(e); }
  await refreshState(true);
  if (version) checkUpdate(version);
  checkBattlenet();
  sendHeld();
  setInterval(refreshAddonsButton, 60000);   // picks up a WoW install made after launch
}

init();
