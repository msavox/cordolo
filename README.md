<h1 align="center">Cordolo</h1>

<p align="center">
  <b>A home screen bar for rooted LG webOS TVs, with cut corners.</b><br>
  A fork of <a href="https://github.com/rawinek/webos-homebar">Homebar</a> by rawin.
</p>

![Cordolo's Home row in the Volt theme over a film scene: the focus moves along the apps, the inputs and the shortcuts, and at each move the ring snaps on, the chevrons light up and a line shoots over the name](docs/screenshots/cordolo-home.gif)

Cordolo is a home screen for rooted LG webOS TVs. Press HOME and a bar comes
up at the bottom of the screen, over whatever is playing: your favourite apps,
the TV's inputs, all your apps and a System page. The picture stays where it
is. Press HOME again, or BACK, and it is gone.

It is [Homebar](https://github.com/rawinek/webos-homebar) 0.20.3 with a look
of its own and a few additions. Everything Homebar does, Cordolo does the same
way; its documentation, in [docs](docs/README.md), applies here.

## What Cordolo adds

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/cordolo-ice.jpg" alt="The Home row in the Ice theme, cyan on deep blue"></td>
    <td width="50%"><img src="docs/screenshots/cordolo-flare.jpg" alt="The Home row in the Flare theme, orange on a light base"></td>
  </tr>
  <tr>
    <td><b>Cut themes.</b> Volt, Ice and Flare: tiles, inputs, shortcuts, the clock, the weather and the key hints have two corners cut at 45°, and the focus ring and the app icons follow the shape. Volt is the theme a new install starts with; Homebar's nine themes are still there.</td>
    <td><b>Motion.</b> In a cut theme, each move of the focus snaps the ring onto the tile, lights a row of chevrons and shoots a line over the name, next to a counter such as 02 / 11. Three short lines run round the edge of the screen while the bar is open. <i>Animations</i> off stops all of it.</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/cordolo-place-results.jpg" alt="The weather place typed on the TV: a grid of letters and the places found"></td>
    <td><img src="docs/screenshots/cordolo-settings-title.jpg" alt="Launcher settings: the Title font setting with Michroma, Chakra Petch and Inter"></td>
  </tr>
  <tr>
    <td><b>The weather place, typed on the TV.</b> OK on <i>Weather place</i> opens a grid of letters, for the arrows or the pointer; <i>Search</i> lists the places found. The phone and its code still work.</td>
    <td><b>A title font to choose.</b> Michroma (the default), Chakra Petch or Inter, in <i>Look → Title font</i>, in the cut themes.</td>
  </tr>
</table>

- **Screensaver** (overlay and System HOME): a race of wireframe ships, drawn live
  at up to 60 frames a second, after 1, 5, 10 or 20 minutes without a button and
  with no video playing. *OLED Care* (*Look*) takes its colours slowly round the
  whole wheel, so every colour of pixel gets its turn. OK takes the wheel: the
  Magic Remote steers by being tilted, OK held is the turbo, with
  four pieces of music and effects. *Cordolo Race* in *Apps* is the
  whole game: championship, single race, time trial, six circuits, five teams,
  weapons, players and records.
- **ScummVM games as apps** (overlay and System HOME): each game in ScummVM's
  list is a tile of its own, with its icon, and opens straight into the game.
- **Quick panel**: ▲ on the Home row for the screensaver, the sleep timer, the sound output, the
  picture mode, the panel light and *Dark screen*, without leaving what is on.
- **Live inputs** (*Inputs → Light on inputs that are on*): a small light on
  each input whose device is on, as far as the TV can tell. Behind a receiver,
  the input is named after the device in use rather than the receiver.
- **Dark screen**: the whole screen black over any app, with the sound still on.
  On the *System* page, and on the Home row if switched on in *Shortcuts*.
- **Same height on the Home row** (*Look*): apps, TV, inputs and shortcuts as
  tall as *Tile size* says; an input can be wider than a tile, never taller.
- **Weather on the left** (*Top bar*): the weather in its own box in the top
  left corner, with the place's name.

The animation and the screenshots are drawn on a computer from the panel's own
code, with placeholder app icons; the scene behind the bar is a drawing too.

## State of this fork

- Developed and used on one TV: an LG B4 with webOS 11.2, in the System HOME
  method. The other methods and webOS versions are Homebar's code, unchanged,
  and are not tested again here.
- The package, the app id (`org.rawin.launcher`) and the folders on the TV keep
  Homebar's names, so Cordolo installs over Homebar and keeps its favourites
  and settings. For the same reason the two cannot be installed side by side.
- The settings menu and the place picker still have Homebar's straight or
  rounded corners.

## Install

You need a rooted TV with the
[Homebrew Channel](https://github.com/webosbrew/webos-homebrew-channel) and a
root shell (SSH or telnet). Log in to the TV as root, then:

```sh
cd /tmp
curl -fL -o rawin-launcher.tar.gz https://github.com/msavox/cordolo/releases/latest/download/rawin-launcher.tar.gz
rm -rf rawin-launcher && tar xzf rawin-launcher.tar.gz
sh rawin-launcher/install.sh
```

`sh rawin-launcher/install.sh --probe` shows the webOS found and the method
that fits, and changes nothing. Updating, uninstalling and the launch methods
are in [Install, update, uninstall](docs/install.md); which TVs work, in
[Compatibility](docs/compatibility.md). *Launcher settings → Updates* reads
this repository's releases.

## Build and test

```sh
python3 tools/build.py            # dist/rawin-launcher.tar.gz
python3 tools/render-panel.py --theme cut_volt --out /tmp/shots   # needs PySide6
for t in tests/*.py; do QT_QPA_PLATFORM=offscreen python3 "$t"; done
for t in tests/*.js; do node "$t"; done
```

Two tests fail in Homebar 0.20.3 as well and are not this fork's:
`input-icons-quality.py` and `mode-bridge.py`. More in
[Development](docs/development.md).

## Credits and licence

Cordolo is built on Homebar by [rawin](https://github.com/rawinek/webos-homebar);
the About page in the panel says so and keeps rawin's support link.

Cordolo is under the GNU Affero General Public License, version 3: see
[LICENSE](LICENSE). Homebar's own code is MIT, and its notice is kept in
[LICENSE-MIT](LICENSE-MIT); what Cordolo changed and added is AGPL-3.0. The
details are in [NOTICE](NOTICE).

The fonts are under the SIL Open Font License, with their texts in
[ui/fonts](ui/fonts): Inter, Michroma and Chakra Petch. Weather and place
names come from [Open-Meteo](https://open-meteo.com).
