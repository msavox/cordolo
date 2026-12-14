#!/bin/sh
# Homebrew init.d hook (overlay): put the black stand-in in LG Home's place
# (rawin-launcher-home/takeover.sh) and start the rawin-launcher helper, so the
# panel has its HTTP bridge on 127.0.0.1:8899 before the first HOME. Any Luna
# call starts the service; it then stays resident. Then the panel itself is
# started hidden ({"preload": true}), so the first HOME after a boot only has
# to show it instead of starting qml-runner. Runs in the background and
# retries while the Luna hub and services come up.
#
# The Homebrew Channel runs these hooks (run-parts, in name order) some 40 s
# into a boot; this one is named to run among the first. The HOME button
# reaches the launcher once Input Hook's library is in the input processes,
# which its service does as it loads, once per boot (/tmp/inputhook marks
# it; its start method itself does nothing, so a later call, its own hook's
# among them, changes nothing): any call to the service starts it, and this
# hook makes that call first. A HOME before the hooks run opens LG's Home
# once. Each step is noted in /tmp/rawin-launcher-boot.log with the seconds
# since boot (diagnose.sh shows it; on webOS 10 logger lines do not reach
# /var/log/messages).
# Roll back an interrupted settings change before deciding which host to
# preload. A journal that cannot be undone is set aside for diagnosis (not
# kept as a lock that would stop the helper at every boot).
if [ -d /var/lib/webosbrew/rawin-launcher-home/mode-switch-lock ]; then
  sh /var/lib/webosbrew/rawin-launcher-home/mode-switch.sh settle || exit 1
fi
LOG=/tmp/rawin-launcher-boot.log
# Early Home (early-home.sh): bring its copy up to date, or remove one that
# was turned off; it notes in the boot log whether Home was Cordolo's from
# the start.
if [ -f /var/lib/webosbrew/rawin-launcher-home/early-home.sh ]; then
  sh /var/lib/webosbrew/rawin-launcher-home/early-home.sh boot
fi
INPUTHOOK=/media/developer/apps/usr/palm/services/org.webosbrew.inputhook.service
log() { logger -t rawin-launcher "$1"; echo "$(cut -d' ' -f1 /proc/uptime)s $1" >>"$LOG"; }
launch() { luna-send -n 1 luna://com.webos.applicationManager/launch "$1" 2>/dev/null | grep -q '"returnValue": *true'; }
log 'boot hook started'
if [ -f /var/lib/webosbrew/rawin-launcher-home/native-home ]; then
  log 'native Home: system HOME, Input Hook not needed'
elif [ -f /var/lib/webosbrew/rawin-launcher-home/additional-overlay ]; then
  log 'additional overlay: button mapping is managed by the user'
  /bin/sh /var/lib/webosbrew/rawin-launcher-home/mode-switch.sh tile >/dev/null 2>&1 &
elif [ -f /var/lib/webosbrew/rawin-launcher-home/manual-home-mapping ]; then
  log 'compatibility overlay: existing Magic Mapper shortcut'
elif [ -d "$INPUTHOOK" ]; then
  (
    reply=$(luna-send -n 1 luna://org.webosbrew.inputhook.service/start '{}' 2>&1 | tr -d '\n' | cut -c1-80)
    log "Input Hook: ${reply:-no answer}"
  ) >/dev/null 2>&1 &
else
  log 'Input Hook is not installed: HOME stays with LG'
fi
# System HOME: the mount starts at once and waits only for the app manager,
# not for the helper too, so LG's Home is replaced some seconds sooner. Its
# result is left in $MOUNTED for the preload below, which must wait for the
# mount; otherwise it can launch the original firmware Home during a cold
# boot instead of Homebar. takeover.sh refuses later takeovers or mapper
# conflicts itself instead of fighting them.
MOUNTED=/tmp/rawin-launcher-native-mount
rm -f "$MOUNTED" /tmp/rawin-launcher-home-front
(
  if /bin/sh /var/lib/webosbrew/rawin-launcher-home/takeover.sh apply; then echo ok >"$MOUNTED"; else echo failed >"$MOUNTED"; fi
) >/dev/null 2>&1 &
(
  n=0
  while [ $n -lt 40 ]; do
    if luna-send -n 1 luna://org.rawin.launcher.service/ping '{}' 2>/dev/null | grep -q '"http"'; then
      log 'helper started'
      # Without the app manager's loading spinner and splash, where the
      # launch call takes those flags; else the plain launch (the app then
      # maps its window for a moment, which takes the spinner down).
      if [ -f /var/lib/webosbrew/rawin-launcher-home/native-home ]; then
        w=0
        while [ ! -s "$MOUNTED" ] && [ $w -lt 150 ]; do w=$((w + 1)); sleep 1; done
        if [ "$(cat "$MOUNTED" 2>/dev/null)" != ok ]; then
          log 'native Home mount failed; preload skipped'
          exit 1
        fi
        # LG's Home was on screen when it was replaced (HOME pressed before
        # this hook ran): the panel opens in its place. Otherwise it starts
        # hidden.
        if [ -f /tmp/rawin-launcher-home-front ] && launch '{"id":"com.webos.app.home"}'; then
          log 'native Home opened in place of LG Home'
        else
          launch '{"id":"com.webos.app.home","params":{"preload":true},"keepAlive":true}' && log 'native Home preloaded'
        fi
      elif launch '{"id":"org.rawin.launcher","params":{"preload":true},"keepAlive":true,"noSplash":true,"spinner":false}'; then
        log 'panel preloaded'
      elif launch '{"id":"org.rawin.launcher","params":{"preload":true}}'; then
        log 'panel preloaded (plain launch)'
      else
        log 'panel not preloaded (the launch failed); the first HOME starts it'
      fi
      exit 0
    fi
    n=$((n + 1))
    sleep 3
  done
  log 'helper did not start'
) >/dev/null 2>&1 &
