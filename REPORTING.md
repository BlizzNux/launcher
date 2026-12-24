# Launcher reports: client ↔ Worker contract

The launcher sends two kinds of reports to the reports Worker (the BlizzNux/reports repository),
with **no account**: `run` (how a game session went) and `launch` (did Battle.net start). A third
type, `bug`, is no longer sent anywhere: "Report a problem" fills in an issue on the launcher's
issue tracker instead (see *Report a problem* below). The body format keeps the three types, and
`bug` is the shape the issue is built from.

## Principles

- **No account, no login, no pairing.** Nothing in the launcher holds a credential. A report
  carries only a random `install_id` (UUID v4, generated once, stored in the launcher config).
- **The Worker protects itself**: limits per install and per IP, size limits, only known values
  for every field, and a published result that counts **distinct installs that agree**, so one
  install sending many reports moves nothing.
- **Nothing leaves the machine without the user seeing it first**, unless the user has turned on
  automatic sending in Settings. Home paths are replaced with `~` before anything is sent.
- **Sharing is opt-in.** The launcher asks once, in the bar, the first time it starts
  (`REPORTS_SHARE` in the config), and Settings keeps the switch. Automatic `launch` and `ok`
  `run` reports go out only when it is on. A prompt answer for a game session is always the
  user's own choice.

## Endpoint

`POST https://reports.blizznux.com/v1/reports` (the BlizzNux/reports Worker)
`Content-Type: application/json`

The launcher reads the URL from `BLIZZNUX_REPORT_URL` when set (used for testing against a
local stub); the default is the URL above.

### Request body

```json
{
  "schema": 1,
  "type": "bug" | "run" | "launch",
  "install_id": "4b9e…",
  "launcher_version": "0.2.0",
  "created_at": "2026-10-02T18:40:00Z",
  "system": {
    "distro": "CachyOS Linux",
    "kernel": "7.2.8-1-cachyos",
    "desktop": "KDE",
    "session": "wayland",
    "cpu": "AMD Ryzen 7 7840HS",
    "ram_gb": 14,
    "gpus": [ { "vendor": "nvidia", "name": "…", "driver": "615.71.09" }, { "vendor": "amd", "name": "…", "driver": "mesa 26.2.4" } ],
    "proton": "cachyos-11.0-20260703-slr",
    "umu": "1.4.4",
    "runtime": "steamrt4 4.0.20260928.262390",
    "prefix_kind": "steam" | "lutris" | "blizznux" | "other"
  },
  "battlenet": { "build": "17896", "version": "2.53.4.17896" },
  "game": { "code": "WoW", "name": "World of Warcraft", "flavor": "_retail_", "version": "12.0.1.65432" },
  "target": "battlenet",        // launch reports only
  "outcome": "perfect" | "issues" | "broken" | "ok" | "failed",
  "comment": "free text from the user, may be empty",
  "lab": ["wow64"],             // optional: the Labs settings that were on, absent when none was
  "log": "last lines of the launcher log (repeats folded as \"(×N) …\"), problem reports only, paths scrubbed",
  "crash": "WoW's crash file, problem runs about WoW only, at most 12 KB, scrubbed like log"
}
```

`lab` is an optional array of Labs keys (Settings > Labs, experimental opt-in settings). Current keys (sorted when several are on, e.g. `["bnetfps","direct","proton","wow64"]`):
- `"wow64"` = Wine WoW64 mode (`PROTON_USE_WOW64=1`).  A hand-set `PROTON_USE_WOW64=1` in the environment counts as this setting too.
- `"proton"` = a Proton build already on the computer is used instead of the launcher's own (Labs
  folder, or the packager's `BLIZZNUX_PROTON`). `system.proton` then names the build actually used
  (its `version` file's build name, else its folder name).
- `"direct"` = Proton is started directly, without umu-launcher's Steam Runtime container.
- `"bnetfps"` = Battle.net's own window is capped at 15 frames per second (a `dxgi.maxFrameRate = 15`
  entry for `Battle.net.exe` only, in `DXVK_CONFIG`). Games are not affected.

On `run` and `launch` reports `lab` is the setting
in effect for that session, captured when the Battle.net launch or game session started, so a report
sent later from the outbox still carries it. The launcher omits the field entirely when no Labs
setting was on, so ordinary reports are unchanged. A Worker that does not know a key should keep
treating the report as modified.

`comment` is accepted on `bug`, `run` and failed `launch` reports. The launcher cuts it to 2000 characters and sends it with `bug` and `run` reports (today
it sends none with a `launch`); the Worker keeps up to its own cap (4000 characters). It cuts
over-long strings to its field caps rather than refusing the report. `system.gpus` keeps at most
four entries. `log` is capped at 128 KB.

A `run` report needs `game.version` and `game.name` or `game.code`; a `launch` needs `outcome`
`ok` or `failed`. Any other body gets `400`. `battlenet` is sent with every type.

`proton` and `umu` are the launcher's own, the same on every install of a launcher version.
`runtime` is the Steam Linux Runtime umu runs Proton in; umu fetches the newest one by itself, so
it can differ between machines (empty until the first start has set one up). `prefix_kind` is
`blizznux` for a prefix the launcher made; the other values are prefixes an earlier version was
pointed at.

`game` is absent for a bug report that is not tied to a game and for launch reports.
World of Warcraft keeps all its versions in one install folder, so the launcher reports the one
that actually ran: `flavor` is the folder the game ran from (`_retail_`, `_classic_`,
`_classic_era_`, `_anniversary_`, …), `version` is that version's own build, and `name` is
"World of Warcraft" for Retail and otherwise follows the folder ("WoW Classic", "WoW Classic
Era", "WoW Anniversary"); `code` stays `WoW`. When the build of the version that ran cannot be
read, no run report is sent. When the launcher does not know which version ran (an answer saved
by a launcher older than 0.2.19), it reports only if a single version is installed and never
guesses among several. `flavor` is empty for other games.

The launcher sends every version except test and beta clients (a folder with `ptr` or `beta` in
its name sends nothing and asks nothing). Which versions the public table follows is the
Worker's decision: a run report for a version it does not follow is answered `202 {"status":
"not tracked"}`, and the launcher treats any `2xx` as delivered.
`outcome` is absent for bug reports. `log` is attached to problem reports only: `bug` and `run`
with `issues` or `broken` (the last 200 lines), and a `failed` launch (the last 120 lines). It
is absent for `perfect` and `ok` runs and `ok` launches. Logs on `issues` and `broken` runs are
published with the report; for World of Warcraft the crash file, when there is one, goes with
the log. The launcher's preview says so before the user sends.

`crash` rides along with `log` on a `run` report with `issues` or `broken` for World of
Warcraft. It is the newest `.txt` file in that version's `Errors` folder when one was written in
the last six hours, as its last 150 lines cut to at most 12 KB. It is scrubbed like `log` (home
paths become `~`), and its Windows user and computer names are removed. It is absent when there
is no fresh crash file, for other games, and on `launch` reports (they have no game). A
"Report a problem" body has no game, so it has no crash file either.

Report types and when the launcher sends them:

| type | when | outcome | sent |
|------|------|---------|------|
| `launch` | the user pressed Launch; Battle.net appeared within 2 min (`ok`) or did not (`failed`, with log) | `ok` / `failed` | automatically, only when the user opted into sharing; `ok` at most once per day per Battle.net build per install, `failed` always |
| `run` | a game session in the launcher's prefix ended after ≥ 60 s (`ok`). The launcher watches its prefix for as long as it is open, so every session counts: also later games in a Battle.net that stayed open, and games in a Battle.net that was running before the launcher started. A session of under 60 s sends nothing by itself, because a lost connection to Blizzard, a login queue and quitting look the same as a crash; the launcher shows the prompt instead | `ok` automatically; `perfect` / `issues` / `broken` when the user answers the prompt | the automatic `ok` only when sharing, at most once per day per game build per install; prompt answers always, after a preview unless the user turned previews off |
| `bug` | the user chose "Report a problem" | — | never sent: it becomes an issue the user files in their browser (see *Report a problem*). There is no automatic bug report any more; a failed launch is a `launch` report |

### Response

`201 Created` with `{ "status": "accepted" }`; `202` with `{ "status": "duplicate" }` or
`{ "status": "not tracked" }`. The launcher treats any `2xx` as delivered. `429` when
rate-limited, `413` when the body is over 256 KB, `400` with `{ "error": "…" }` for a malformed
body. The launcher reads the `error` text from the answer and shows it; it treats `429` and `5xx`
as "try later" (three tries in one flush, with a `Retry-After` of up to two seconds waited out; a
longer ask ends the tries for that flush and the report stays saved for the next start), `413` as
"too large" (see below), and any other `4xx` (a `401` included) as a refusal. It does not follow
a redirect: one is a refusal, not a delivery.

### Reports that could not be delivered

A `run` report without `game.version` is never sent and is not saved either: the launcher tells
the user the game build could not be read, that the report was not saved, and to try again after
the game has started once. A report the user chose to send (a prompt answer) that does not get
through is kept on disk for up to a week:

- no answer, `429` or `5xx`: the same body is sent again on later starts, so `created_at` can
  be days older than the arrival and a body whose first answer got lost can arrive twice;
- `413`: the report is not thrown away. It loses its crash file, then all but its last 60 log
  lines, and is sent once more; one the Worker still finds too large stays on disk, as the
  version that was cut down, and the start that tried it says so;
- any other `4xx` on a prompt answer: the Worker did not accept the report. The answer is kept
  and built afresh by the next launcher version, unless the game was patched in between;
- a report that has to be built again goes out only for the game build it was written for; one
  saved by an older launcher that names no build is dropped, with a log line, rather than sent
  against whatever is installed later.

Automatic reports are not kept. Outbox files written by launchers that still had accounts carry
`needs_login` and `account` fields; they are ignored, and those reports are sent like any other.

## Report a problem

"Settings > Report a problem" sends nothing from the launcher. It builds the `bug` report body
locally (setup, versions, comment and the end of the launcher log, home paths replaced with `~`),
shows the issue it makes, and, when the user presses **Open issue in browser**, opens
`https://linkrobins.com/BlizzNux/launcher/issues/new?title=…&body=…` in the system browser. The
user signs in to the Forge there (an account on that Forge, not on BlizzNux) and posts it.

- The issue body is Markdown: what went wrong (the user's comment), the setup as a list, and the
  launcher log in a collapsible `<details>` block. The `install_id` is not included.
- The address is kept under about 6.5 KB. When the log does not fit, the address carries
  everything else with a place to paste the log, and the launcher copies the log to the
  clipboard and says so; when even the rest does not fit (a very long comment), the whole text
  is copied instead.
- People who would rather not sign up can still send a compatibility report, which needs no
  account.

## What the Worker does with reports

See the BlizzNux/reports repository. In short: it validates and stores each report, applies the
limits below, and publishes a JSON summary per game version that blizznux.com reads. `lab`
reports (Labs settings on) are stored and shown as modified, and never count toward the public
result.

## Rate limits (Worker side)

Per `install_id`: 10 `run` reports per hour; `launch` reports are counted and limited separately
(30 per hour) so the automatic stream can never crowd out a report a person chose to send. Per
IP: 60 per hour (the address is stored only as a salted hash). Body limit 256 KB. Over a limit
the Worker answers `429`.
