import QtQuick 2.6
import QtMultimedia 5.0

// The race's sounds while somebody is at the wheel: the techno loop, the engine
// and the effects, written by the helper (sounds.js). In a file of its own, made
// by Saver.qml only then: the screensaver is silent, and a TV without this
// module just plays the race without sound.
Item {
    id: sound
    property string folder: ""          // where the files are, as a URL
    property string track: "volt"       // which music, or "off"
    property bool driving: false        // the engine runs; else only the music, lower
    property real room: driving ? 1 : 0.55
    Behavior on room { NumberAnimation { duration: 600 } }
    property bool on: false             // off fades out
    property real speed: 0              // 0 to 1
    property real push: 0               // turbo or an arrow on the road, 0 to 1
    property real level: 0
    readonly property bool silent: level <= 0.001
    Behavior on level { NumberAnimation { duration: sound.on ? 500 : 700 } }
    onOnChanged: level = on ? 1 : 0
    Component.onCompleted: level = on ? 1 : 0
    function play(name) {
        var one = {turbo: turbo, pad: pad, hit: hit, pass: pass, lap: lap, record: record, ngul: ngul, start: start,
                   count: count, rocket: rocket, boom: boom, alarm: alarm, grab: grab, wave: wave, shield: shield}[name];
        if (one && one.status === SoundEffect.Ready) one.play();
    }
    function file(name) { return folder === "" ? "" : folder + "/race-" + name + ".wav"; }
    // Played as soon as they are read, and not again by a later change of state.
    SoundEffect { id: music; source: sound.track === "off" ? "" : sound.file(sound.track === "volt" ? "music" : "music-" + sound.track); loops: SoundEffect.Infinite; volume: 0.62*sound.level*sound.room; onStatusChanged: if (status === SoundEffect.Ready && !playing) play() }
    SoundEffect { id: engine; source: sound.file("engine"); loops: SoundEffect.Infinite; volume: sound.driving ? (0.10 + 0.22*sound.speed + 0.16*sound.push)*sound.level : 0; onStatusChanged: if (status === SoundEffect.Ready && !playing) play() }
    SoundEffect { id: start; source: sound.file("start"); volume: 0.7; onStatusChanged: if (status === SoundEffect.Ready && sound.driving && !playing) play() }
    SoundEffect { id: turbo; source: sound.file("turbo"); volume: 0.75*sound.level }
    SoundEffect { id: pad; source: sound.file("pad"); volume: 0.5*sound.level }
    SoundEffect { id: hit; source: sound.file("hit"); volume: 0.85*sound.level }
    SoundEffect { id: ngul; source: sound.file("ngul"); volume: 0.5*sound.level }
    SoundEffect { id: count; source: sound.file("count"); volume: 0.7*sound.level }
    SoundEffect { id: rocket; source: sound.file("rocket"); volume: 0.75*sound.level }
    SoundEffect { id: boom; source: sound.file("boom"); volume: 0.9*sound.level }
    SoundEffect { id: alarm; source: sound.file("alarm"); volume: 0.45*sound.level }
    SoundEffect { id: grab; source: sound.file("grab"); volume: 0.6*sound.level }
    SoundEffect { id: wave; source: sound.file("wave"); volume: 0.85*sound.level }
    SoundEffect { id: shield; source: sound.file("shield"); volume: 0.65*sound.level }
    SoundEffect { id: pass; source: sound.file("pass"); volume: 0.6*sound.level }
    SoundEffect { id: lap; source: sound.file("lap"); volume: 0.7*sound.level }
    SoundEffect { id: record; source: sound.file("record"); volume: 0.8*sound.level }
}
