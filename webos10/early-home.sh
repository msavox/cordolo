#!/bin/sh
# Cordolo (System HOME, webOS 11): Home from the first second of a boot.
#
# The Homebrew Channel runs the boot hooks some 55 s into a boot, and only
# then is the staged host mounted in LG Home's place; a HOME before that
# opens LG's own Home. The app manager reads the built-in apps LG has updated
# from /media/system/apps (its "system_updatable" folder) as it starts, and
# takes the copy with the higher version: a copy of the staged host there,
# as com.webos.app.home 99.0.0, is Home before anything of ours runs.
#
# The app manager reads that folder at its start only. A copy put there, or
# taken away, counts from the next start of the TV, and while the app manager
# has the copy it will not read Home again (blockSystemApp answers "not
# system app"): LG's Home cannot be given back, nor the launch method
# changed, before the copy is off and the TV restarted. takeover.sh,
# mode-switch.sh, native-home.sh and uninstall.sh ask "active" for that.
#
# Usage: early-home.sh enable|disable|boot|active|status
#   enable   put the copy there (System HOME only); from the next TV start
#   disable  take the copy out of the app manager's sight; from the next TV
#            start, when the boot hook removes what is left of it
#   boot     the boot hook's call: bring the copy up to date, or remove one
#            that was turned off
#   active   exit 0 while the app manager has Home from the copy
#   status   what is there and what the app manager reads
BASE=/var/lib/webosbrew/rawin-launcher-home
APP=/media/developer/apps/usr/palm/applications/org.rawin.launcher
AREA=${EARLY_HOME_AREA:-/media/system/apps/usr/palm/applications}
EARLY=$AREA/com.webos.app.home
STAGE=$BASE/native-app
FLAG=$BASE/early-home
MARK=$EARLY/cordolo-early-home
VERSION=99.0.0
SAM_CONF=${EARLY_HOME_SAM_CONF:-/etc/palm/sam-conf.json}

say() { echo "early-home: $*"; }
fail() { echo "early-home: $*" >&2; exit 1; }
log() { echo "$(cut -d' ' -f1 /proc/uptime 2>/dev/null)s $1" >>/tmp/rawin-launcher-boot.log 2>/dev/null; }
home_folder() {
    luna-send -n 1 luna://com.webos.applicationManager/getAppInfo '{"id":"com.webos.app.home"}' </dev/null 2>/dev/null |
        tr -d '\n' | sed -n 's/.*"folderPath": *"\([^"]*\)".*/\1/p'
}
active() { [ "$(home_folder)" = "$EARLY" ]; }
ours() { [ -f "$MARK" ]; }
# The app manager must list the folder as the one for updated built-in apps;
# a TV without it (webOS 10 keeps them elsewhere) is left alone.
supported() {
    [ -d "$AREA" ] && tr -d ' \n' <"$SAM_CONF" 2>/dev/null | grep -qF "\"typeByDir\":\"system_updatable\",\"path\":\"$AREA\""
}
# The copy: Home's manifest with the high version, everything else links to
# the installed files, so an update of the launcher needs no second copy.
# Config.js is the staged host's (it differs from the app's own).
place() {
    [ -f "$STAGE/appinfo.json" ] || fail "no staged System HOME host in $STAGE"
    mkdir -p "$EARLY" || fail "cannot write to $AREA"
    : >"$MARK"
    sed "s/\"version\": *\"[^\"]*\"/\"version\": \"$VERSION\"/" "$STAGE/appinfo.json" >"$EARLY/appinfo.json.new" &&
        mv "$EARLY/appinfo.json.new" "$EARLY/appinfo.json" || fail "cannot write the manifest"
    rm -f "$EARLY/appinfo.json.off"
    for path in "$STAGE"/*; do
        name=${path##*/}
        [ "$name" != appinfo.json ] || continue
        if [ "$name" = Config.js ]; then target=$STAGE/Config.js; else target=$APP/$name; fi
        [ "$(readlink "$EARLY/$name" 2>/dev/null)" = "$target" ] || { rm -rf "$EARLY/$name"; ln -s "$target" "$EARLY/$name"; }
    done
    chown -h root:jailer "$EARLY" "$EARLY"/* 2>/dev/null
    chmod 755 "$EARLY"; chmod 644 "$EARLY/appinfo.json" "$MARK"
}

case "${1:-status}" in
  enable)
    [ "$(id -u)" = 0 ] || fail "run this as root on the TV"
    [ -f "$BASE/native-home" ] || fail "System HOME is not the launch method; the copy is its host"
    supported || fail "this TV has no folder for updated built-in apps at $AREA"
    if [ -e "$EARLY" ] && ! ours; then fail "$EARLY is there and is not Cordolo's; left alone"; fi
    place
    : >"$FLAG"
    sync
    say "on. It counts from the next start of the TV."
    ;;
  disable)
    [ "$(id -u)" = 0 ] || fail "run this as root on the TV"
    rm -f "$FLAG"
    if [ -e "$EARLY" ]; then
        ours || fail "$EARLY is not Cordolo's; left alone"
        # The running app manager goes on starting Home from these files; with
        # the manifest gone it finds no app here at its next start.
        [ ! -f "$EARLY/appinfo.json" ] || mv "$EARLY/appinfo.json" "$EARLY/appinfo.json.off"
        sync
        if active; then say "off. Restart the TV: until then Home still runs from the copy."; else rm -rf "$EARLY"; say "off."; fi
    else
        say "off."
    fi
    ;;
  boot)
    if [ -f "$FLAG" ] && [ -f "$BASE/native-home" ]; then
        if [ ! -e "$EARLY" ] || ours; then place; fi
        if active; then log 'early Home: the app manager started with Cordolo as Home'; else log 'early Home: the copy is there, the app manager did not start with it'; fi
    elif [ -e "$EARLY" ] && ours; then
        # Turned off, or System HOME left: the manifest goes at once (so the
        # next start has LG's Home), the files once nothing runs from them.
        [ ! -f "$EARLY/appinfo.json" ] || mv "$EARLY/appinfo.json" "$EARLY/appinfo.json.off"
        rm -f "$FLAG"
        if active; then log 'early Home: off, the copy goes at the next start'; else rm -rf "$EARLY"; log 'early Home: copy removed'; fi
    fi
    ;;
  active) active ;;
  status)
    if [ -f "$FLAG" ]; then echo "early Home: on"; else echo "early Home: off"; fi
    if [ -f "$EARLY/appinfo.json" ]; then echo "copy: $EARLY ($(grep -o '"version": *"[^"]*"' "$EARLY/appinfo.json"))"
    elif [ -e "$EARLY" ]; then echo "copy: $EARLY (turned off, removed at the next start)"
    else echo "copy: none"; fi
    echo "the app manager reads Home from: $(home_folder)"
    ;;
  *) echo "usage: $0 enable|disable|boot|active|status" >&2; exit 2 ;;
esac
