#!/bin/sh
# Capture 8 comparable 2-second CPU intervals, frame stats, PSS and MediaSession state.
set -eu
output=${1:?Provide an output directory}
package=com.tonsudrive
mkdir -p "$output"
pid=$(adb shell pidof "$package" | tr -d '\r')
test -n "$pid"
adb shell dumpsys gfxinfo "$package" reset > /dev/null
adb shell top -b -n 9 -d 2 -p "$pid" > "$output/top.txt"
adb shell dumpsys gfxinfo "$package" > "$output/gfx.txt"
adb shell dumpsys meminfo "$package" > "$output/mem.txt"
adb shell dumpsys media_session > "$output/media.txt"
