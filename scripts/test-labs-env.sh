#!/usr/bin/env bash
# Runs the real gpu_env, labs_env and bnet_fps_config from bin/blizznux-run and checks the
# DXVK_CONFIG, PROTON_USE_XALIA and BLIZZNUX_LAB they leave behind. gpu_env looks for the NVIDIA
# driver in /proc/driver/nvidia; here it looks in a folder of the test instead, so every case gives
# the same result on every computer, with the driver or without.
# shellcheck disable=SC2016
set -euo pipefail
cd "$(dirname "$0")/.."

WORK=$(mktemp -d); trap 'rm -rf "$WORK"' EXIT
mkdir "$WORK/nvidia"
export WORK
# The swap below must find the path, or the cases would depend on this computer again.
sed -n '/^gpu_env()/,/^}/p' bin/blizznux-run | grep -q '\[\[ -d /proc/driver/nvidia \]\]' ||
	{ echo "FAIL gpu_env no longer checks /proc/driver/nvidia: update this test"; exit 1; }

fails=0
# run NAME EXPECTED [VAR=value ...]: the 15 FPS Labs setting on. EXPECTED is DXVK_CONFIG|PROTON_USE_XALIA|BLIZZNUX_LAB.
# T_NVIDIA=1: the NVIDIA driver is there. T_CFG=1: a leftover BNET_CONTROLLER=1 in the config.
run() {
	local name=$1 want=$2; shift 2
	local got
	got=$(env -u DXVK_CONFIG -u PROTON_USE_XALIA -u HYPRLAND_INSTANCE_SIGNATURE -u T_NVIDIA -u T_CFG "$@" bash -c '
		set -euo pipefail
		eval "$(sed -n "/^gpu_env()/,/^}/p;/^bnet_fps_config()/,/^}/p;/^xalia_env()/,/^}/p;/^labs_env()/,/^}/p" bin/blizznux-run |
			sed "s#/proc/driver/nvidia#$WORK/$([[ ${T_NVIDIA:-0} == 1 ]] && echo nvidia || echo none)#")"
		log() { :; }
		hybrid_nvidia() { return 0; }
		hybrid_display_gpu() { echo AMD; }
		custom_proton() { :; }
		custom_proton_source() { :; }
		CACHE_DIR=$WORK/cache; OFFLOAD=on
		LAB_DIRECT_PROTON=0; LAB_WOW64=0; LAB_BNET_FPS=1; BNET_CONTROLLER=${T_CFG:-0}
		gpu_env; xalia_env; labs_env
		printf "%s|%s|%s\n" "${DXVK_CONFIG:-}" "${PROTON_USE_XALIA:-}" "${BLIZZNUX_LAB:-}"')
	if [[ $got == "$want" ]]; then echo "ok   $name"; else echo "FAIL $name"; echo "  want: $want"; echo "  got:  $got"; fails=1; fi
}

# No user config on a machine without the NVIDIA driver (gpu_env sets nothing).
run "no user config" "[Battle.net.exe]; dxgi.maxFrameRate = 15|0|bnetfps"
# The user's own config stays, the cap goes last in its own section.
run "user config" "dxgi.syncInterval = 0; [Battle.net.exe]; dxgi.maxFrameRate = 15|0|bnetfps" DXVK_CONFIG="dxgi.syncInterval = 0;"
# A user section for another program is not extended: the cap gets its own section.
run "user config ending in another section" "[Game.exe]; dxgi.syncInterval = 0; [Battle.net.exe]; dxgi.maxFrameRate = 15|0|bnetfps" DXVK_CONFIG="[Game.exe]; dxgi.syncInterval = 0"
# A user's Battle.net.exe section last: the cap joins it, no second section.
run "user Battle.net.exe section" "[Battle.net.exe]; dxgi.syncInterval = 0; dxgi.maxFrameRate = 15|0|bnetfps" DXVK_CONFIG="[Battle.net.exe]; dxgi.syncInterval = 0"
# Xalia is always off; a hand-set value always wins; a leftover BNET_CONTROLLER=1 changes nothing.
# Xalia is never a Labs key.
run "default: Xalia off" "[Battle.net.exe]; dxgi.maxFrameRate = 15|0|bnetfps"
run "leftover BNET_CONTROLLER=1: Xalia still off" "[Battle.net.exe]; dxgi.maxFrameRate = 15|0|bnetfps" T_CFG=1
run "hand-set Xalia on" "[Battle.net.exe]; dxgi.maxFrameRate = 15|1|bnetfps" PROTON_USE_XALIA=1
run "hand-set Xalia off" "[Battle.net.exe]; dxgi.maxFrameRate = 15|0|bnetfps" PROTON_USE_XALIA=0

# With the NVIDIA driver, gpu_env sets the launcher's own DXVK default; a user's config replaces it.
run "NVIDIA driver, no user config" "dxvk.trackPipelineLifetime = True; [Battle.net.exe]; dxgi.maxFrameRate = 15|0|bnetfps" T_NVIDIA=1
run "NVIDIA driver, user config" "dxgi.syncInterval = 0; [Battle.net.exe]; dxgi.maxFrameRate = 15|0|bnetfps" T_NVIDIA=1 DXVK_CONFIG="dxgi.syncInterval = 0"

# Hybrid NVIDIA under Hyprland: gpu_env's Hyprland section is detected first (the cap is added
# afterwards), and the cap joins that Battle.net.exe section.
run "hybrid Hyprland" "dxvk.trackPipelineLifetime = True; dxvk.deviceFilter = NVIDIA; [Battle.net.exe]; dxvk.deviceFilter = AMD; dxgi.maxFrameRate = 15|0|bnetfps" T_NVIDIA=1 HYPRLAND_INSTANCE_SIGNATURE=x

exit $fails
