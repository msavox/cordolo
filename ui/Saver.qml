// The screensaver: a race of wireframe ships, drawn by the GPU. Everything is a
// grid of points (GridMesh) that a vertex shader bends into the road, its gates,
// the ground, the city and the ships; a fragment shader draws only the grid's
// lines. The meshes are drawn far to near, black between their lines, so what is
// near covers what is far without a depth buffer. The whole world repeats after
// 14400 units, so no position grows until it loses precision.
// The shaders are plain GLSL ES 2 for Qt 5 and draw straight in clip space.
import QtQuick 2.6
import "Race.js" as Race

Item {
    id: saver
    property bool running: true
    property color accent: "#FFD600"
    // What is written over the race: the theme's colour in the game, whose circuits
    // have their own; on the screensaver it goes round with the rest.
    readonly property color ink: mode !== "" || menuOn ? accent : Qt.rgba(acc.x, acc.y, acc.z, 1)
    property color second: "#7C8798"
    property bool care: true            // OLED care: the colours go round the wheel
    property real detail: 1             // the scene's size against the screen's
    property real u: Math.min(width/1920, height/1080)
    property string fontName: ""
    property bool wideFace: false       // Michroma: one weight, and wide, so smaller
    property bool capitals: false
    readonly property int caps: capitals ? Font.AllUppercase : Font.MixedCase
    readonly property real fu: u*(wideFace ? 0.76 : 1)
    property string clock: ""
    property string day: ""
    property color chip: "#232324"
    property color chipEdge: "#3d3d3e"
    property color text: "#d3d3d3"
    property color divider: "#33ffffff"
    property int frames: 0              // drawn, and those that came late
    property int late: 0

    // --- At the wheel --------------------------------------------------------
    // OK takes over the first ship where it is: turning the remote about its
    // length steers, OK held is the turbo, and so are the arrows on the road.
    // Nothing done for a while, and the ship drives itself again.
    property bool playing: false
    property bool turbo: false
    property int arrows: 0              // steering by key, for a remote without sensors
    property string source: ""          // the helper's /tilt
    property real best: 0               // the fastest lap, kept by the panel
    property string playHint: ""
    // The controls, each a key and what it does: there while a team is chosen, for
    // the first seconds of a race, and again when nothing has been done for a while.
    property var controls: []
    property real helpUntil: 0
    readonly property bool helping: controls.length > 0 && (choosing || playing && !paused && (now < helpUntil || now - busyAt > 7))
    signal lapped(real seconds)
    property string sounds: ""          // the folder of the race's sounds; none: silent
    property string track: "volt"       // its music, or "off"
    property bool padOn: false
    property real hitAt: -1
    function tell(line) { hint.said = line; hinting.restart(); }
    function say(name) { if (voice.item) voice.item.play(name); }
    property real hurtAt: -10
    function hurt() { if (now - hurtAt > 1.6) { say("ngul"); hurtAt = now; } }    // somebody ran into us
    function knock() { if (now - hitAt > 0.35) say("hit"); hitAt = now; }
    onTurboChanged: if (playing && turbo && energy > 0.05) say("turbo")
    // Only at the wheel, and a moment longer to fade out.
    Loader {
        id: voice
        active: saver.sounds !== "" && (saver.engaged || fading.running)
        source: active ? "RaceSound.qml" : ""
        onLoaded: {
            item.folder = saver.sounds;
            item.track = Qt.binding(function() { return saver.track; });
            item.on = Qt.binding(function() { return saver.engaged; });
            item.driving = Qt.binding(function() { return saver.playing && !saver.paused; });
            item.speed = Qt.binding(function() { return Math.min(1, saver.shownSpeed/1400); });
            item.push = Qt.binding(function() { return Math.round(saver.boost*8)/8; });
        }
    }
    Timer { id: fading; interval: 900 }
    onEngagedChanged: if (!engaged) fading.restart()
    // The teams: each a hull of its own, by its number in the shader, and a way
    // to drive. The bars show out of five what the numbers do: top speed, how
    // hard it turns (and how little a bend moves it), the turbo, and what a
    // knock costs.
    readonly property var teams: [
        {name: "Pucchiar",  bars: [3, 3, 3, 3], top: 1,     turn: 1,    slide: 1,    burn: 1,    frail: 1},
        {name: "Mpress",    bars: [5, 2, 3, 2], top: 1.05,  turn: 0.88, slide: 1.1,  burn: 1,    frail: 1.25},
        {name: "Barracuda", bars: [2, 5, 2, 3], top: 0.975, turn: 1.2,  slide: 0.8,  burn: 0.88, frail: 1},
        {name: "Ampliphon", bars: [3, 4, 4, 1], top: 1,     turn: 1.1,  slide: 0.92, burn: 1.12, frail: 1.6},
        {name: "Chiattex",  bars: [3, 1, 5, 5], top: 1,     turn: 0.82, slide: 1.1,  burn: 1.25, frail: 0.45}
    ]
    property int ship: 0
    readonly property var craft: teams[ship] || teams[0]
    property bool choosing: false       // the teams one after the other, before the race
    property real choseAt: 0

    // --- The game: what the menu (RaceMenu.qml) starts -----------------------
    // mode "race" has a start, laps, rivals with a pace of their own and weapons;
    // "trial" the same road alone; "" is the screensaver's endless race.
    property string mode: ""
    property bool paused: false
    property bool menuOn: false
    readonly property bool engaged: playing || menuOn
    property int laps: 1
    property int lapNo: 0
    property var level: Race.levels[0]
    property real prog: 0               // driven since the line; the grid is before it
    property real goAt: 0               // when the lights go out
    property int lights: 0              // 3, 2, 1, then 0
    property var lapTimes: []
    property var pace: [0, 0, 0, 0, 0]
    property var rs: [0, 0, 0, 0, 0]    // the rivals' speed
    property var ends: [0, 0, 0, 0, 0]  // when each came in, 0: not yet
    signal raceOver(var order, real time, var lapTimes, var all)
    signal pausing()
    function startRace(circuit, kind, hard) {
        var i, p = [0, 1, 2, 3];
        for (i=3; i>0; i--) { var j = Math.floor(Math.random()*(i + 1)), k = p[i]; p[i] = p[j]; p[j] = k; }
        course = circuit; laps = kind === "trial" ? 3 : circuit.laps; level = hard; mode = kind;
        choosing = false; menuOn = false; paused = false; playing = true; pressed = false; turbo = false; arrows = 0;
        energy = 1; kick = 0; hit = 0; boost = 0; speed = 0; ownV = 0; yaw = 0; lean = 0; spin = 0; wide = 1.5; offX = 0; offSpeed = 0;
        prog = kind === "trial" ? -12 : -60; lapNo = 0; lapTimes = []; driven = 0; lastLap = 0;
        pos = world + prog; goAt = now + 3.6; lapStart = goAt; lights = 4; helpUntil = goAt + 5; busyAt = goAt + 4;
        ownX = kind === "trial" ? 0 : 4; camX = ownX;
        gaps = kind === "trial" ? [0, 9000, 9000, 9000, 9000] : [0, 12, 24, 36, 48];
        pace = [0].concat(p.map(function(v) { return hard.pace - v*hard.spread + Math.random()*4; }));
        rs = [0, 0, 0, 0, 0]; ends = [0, 0, 0, 0, 0]; place1 = kind === "trial" ? 1 : 5;
        bolts = []; held = 0; shieldTill = 0; stunned = [0, 0, 0, 0, 0]; cool = [0, 1, 2, 3, 4].map(function() { return 9 + Math.random()*hard.arms; });
        zero = null; settling = 0; lapText = minutes(0); shotKey = ""; listen();
    }
    function pause() { if (playing && mode !== "" && !paused) { paused = true; pressed = false; turbo = false; arrows = 0; pausing(); } }
    function resume() { if (paused) { paused = false; menuOn = false; zero = null; settling = 0; busyAt = now; } }
    function leaveRace() { if (playing) rest(); paused = false; mode = ""; bolts = []; course = home; }
    function finish() {
        var time = now - goAt, total = laps*course.lap, at = [], order = [0, 1, 2, 3, 4], times = lapTimes;
        ends[0] = now;
        for (var i=0; i<5; i++) at.push(ends[i] > 0 ? ends[i] : now + 1 + Math.max(0, total - prog - gaps[i])/Math.max(150, pace[i]));
        order.sort(function(a, b) { return at[a] - at[b]; });
        var alone = mode === "trial";
        menuOn = true; bolts = []; gaps = [0, 15, -13, 30, 48]; rest(); mode = "";
        raceOver(alone ? [0] : order, time, times, at.map(function(t) { return t - goAt; }));
    }

    // --- Weapons ------------------------------------------------------------
    // A plate on the road gives one, by place; a short OK uses it. bolts is what
    // is under way: at is where along the race, as prog.
    property int held: 0                // Race.weapons, from 1; 0: none
    property var bolts: []
    property var cool: [0, 0, 0, 0, 0]  // seconds until a rival uses one
    property var stunned: [0, 0, 0, 0, 0]
    property real shieldTill: 0
    property real spin: 0
    property bool aimed: false          // something is after us
    property real alarmAt: 0
    property bool pressed: false
    property real pressAt: 0
    function where(i) { return i === 0 ? prog : prog + gaps[i]; }
    function across(i) { return i === 0 ? ownX : rival(i, now); }
    function nextAhead(i, reach) {
        var best = -1, at = where(i), far = reach;
        for (var k=0; k<5; k++) { var d = where(k) - at; if (k !== i && d > 4 && d < far) { far = d; best = k; } }
        return best;
    }
    function launch(kind, by) {
        var at = where(by), x = across(by), v = by === 0 ? speed : rs[by];
        if (bolts.length > 7) bolts.shift();
        if (kind === "missile") { bolts.push({kind: kind, at: at + 5, x: x, v: Math.max(380, v + 160), by: by, to: nextAhead(by, 340), born: now}); near(by, "rocket"); }
        else if (kind === "mine") { bolts.push({kind: kind, at: at - 7, x: x, v: 0, by: by, to: -1, born: now}); near(by, "grab"); }
        else if (kind === "wave") { bolts.push({kind: kind, at: at, x: x, v: v, by: by, to: -1, born: now, done: [by]}); near(by, "wave"); }
    }
    function near(i, name) { if (i === 0 || Math.abs(gaps[i]) < 130) say(name); }
    function fire() {
        var kind = Race.weapons[held - 1];
        if (!kind || now < goAt) return;
        held = 0;
        if (kind === "shield") { shieldTill = now + 6; say("shield"); }
        else if (kind === "boost") { energy = 1; kick = 2.2; say("turbo"); }
        else launch(kind, 0);
    }
    function strike(i, hard) {
        if (i === 0 && now < shieldTill) { shieldTill = now + 0.35; say("shield"); return; }
        bolts.push({kind: "boom", at: where(i), x: across(i), v: i === 0 ? speed*0.4 : rs[i]*0.4, by: i, to: -1, born: now});
        near(i, "boom");
        if (i === 0) { var f = Math.sqrt(craft.frail); speed *= Math.max(0.2, 1 - 0.62*hard*f); spin = hard*f; hit = 1.6; kick = 0; hurtAt = -10; hurt(); }
        else { rs[i] *= 1 - 0.65*hard; stunned[i] = now + 1.2*hard; }
    }
    function fight(dt) {
        var i, k, b, keep = [], after = false;
        for (i=0; i<bolts.length; i++) {
            b = bolts[i]; var age = now - b.born, live = true, was = b.at;
            b.at += b.v*dt;
            if (b.kind === "missile") {
                if (b.to >= 0) {
                    var x = across(b.to), gone = b.at - where(b.to);
                    b.x += Math.max(-14*dt, Math.min(14*dt, x - b.x));
                    if (b.to === 0) after = true;
                    if (gone > -1.5) { if (Math.abs(b.x - x) < 2.5) { strike(b.to, 1); live = false; } else { b.to = -1; b.born = now - 5; } }
                }
                if (age > 6.5 || Math.abs(b.x) > side + 3) live = false;
            } else if (b.kind === "mine") {
                for (k=0; k<5 && live; k++) if (!(k === b.by && age < 1.5) && Math.abs(b.at - where(k)) < 3.5 && Math.abs(b.x - across(k)) < 2.6) { strike(k, 0.85); live = false; }
                if (age > 45) live = false;
            } else if (b.kind === "wave") {
                for (k=0; k<5; k++) if (b.done.indexOf(k) < 0 && Math.abs(where(k) - b.at) < age*170) { b.done.push(k); strike(k, 0.6); }
                if (age > 0.8) live = false;
            } else if (age > 0.7) live = false;
            if (live) keep.push(b);
        }
        // What strike() and the rivals added meanwhile is at the end of the list.
        for (; i<bolts.length; i++) keep.push(bolts[i]);
        bolts = keep.slice(-8); aimed = after;
        if (after && now - alarmAt > 0.55) { alarmAt = now; say("alarm"); }
        for (i=1; i<5; i++) {
            cool[i] -= dt;
            if (cool[i] > 0 || ends[i] > 0 || now < stunned[i]) continue;
            cool[i] = level.arms*(0.7 + 0.6*Math.random());
            var target = nextAhead(i, 300);
            if (target >= 0 && Math.random() < 0.6) launch("missile", i);
            else if (gaps[i] > 8 && gaps[i] < 160) launch("mine", i);
            else if (Math.abs(gaps[i]) < 60 && Math.random() < 0.4) launch("wave", i);
        }
        spin = Math.max(0, spin - dt*1.1);
        // The plates: every third run, across from the arrows (as the road's shader).
        var row = pos/4, run = Math.floor(row/36) % 100, z = row % 36;
        if (held === 0 && run % 3 === 1 && z > 19.5 && z < 26.5 && Math.abs(ownX/(9.5*wide) - ((run*3) % 5 - 2)*0.25) < 0.21) { held = Race.draw(place1, Math.random()); say("grab"); }
    }
    // What the shader draws of them: eight balls of wire, each [across, ahead,
    // half width, half height] and [half length, height, colour, strength].
    property var orbs: []
    function orbsNow() {
        var out = [], i;
        if (mode === "race") for (i=0; i<bolts.length; i++) {
            var b = bolts[i], d = b.at - prog, age = now - b.born;
            if (d > 500 || d < -40) continue;
            if (b.kind === "missile") out.push([b.x, d, 0.5, 0.5, 2.6, 1.6, 1, 1.2]);
            else if (b.kind === "mine") out.push([b.x, d, 1.2 + 0.2*Math.sin(now*9), 1.2 + 0.2*Math.sin(now*9), 1.2, 1.5, 2, 1.1]);
            else if (b.kind === "wave") out.push([b.x*0.4, d, Math.min(13, 4 + age*60), 1.2, 4 + age*170, 1.2, 0, 1.3*(1 - age/0.8)]);
            else out.push([b.x, d, 1.5 + age*12, 1 + age*8, 1.5 + age*12, 1.8, 2, 1.5*(1 - age/0.7)]);
        }
        if (now < shieldTill) out.push([ownX, 0.5, 3.8, 2.1, 6.3, 1.7, 1, (shieldTill - now < 1 ? 0.2 + 0.3*Math.abs(Math.sin(now*14)) : 0.45)]);
        return out.slice(-8);
    }
    function orb(i, half) { var o = orbs[i]; return !o ? Qt.vector4d(0, 0, 0, 0) : half ? Qt.vector4d(o[4], o[5], o[6], o[7]) : Qt.vector4d(o[0], o[1], o[2], o[3]); }
    property var barNames: ["", "", "", ""]
    property string chooseHint: ""
    signal chosen(int ship)
    function choose() { if (!playing) { choosing = true; choseAt = now; } }
    function turnShip(step) { ship = (ship + step + teams.length) % teams.length; choseAt = now; }
    // The player's hull is the team's; the rival that had it takes the first.
    function hullOf(i) { return i === 0 ? ship : i === ship ? 0 : i; }
    property real tilt: 0
    property real tiltAt: -10
    property var zero: null
    property int settling: 0
    property var wire: null
    property real ownX: 0
    property real ownV: 0
    property real yaw: 0                // where the nose points, against the road
    property real lean: 0
    property real wide: 1               // the road, half as wide again for a race that is driven
    readonly property real side: 8.3*wide - 1
    property real camX: 0
    property real offX: 0               // what is left, driving itself again, of where the player was
    property real offSpeed: 0
    property var gaps: [0, 0, 0, 0, 0]  // how far ahead of the first ship each is
    property var offGaps: [0, 0, 0, 0, 0]
    property real energy: 1
    property real kick: 0
    property real hit: 0
    property real driven: 0
    property real lapStart: 0
    property real lastLap: 0
    property real busyAt: 0
    property real busyTilt: 0
    property int place1: 1
    property string lapText: ""
    onRunningChanged: if (!running) { choosing = false; menuOn = false; if (playing) rest(); paused = false; }
    function press(down) {
        if (playing) {
            busyAt = now;
            // A short press uses the weapon, a held one is the turbo.
            if (!down && pressed && held > 0 && now - pressAt < 0.28) fire();
            if (down && !pressed) pressAt = now;
            pressed = down;
            if (!down || held === 0) turbo = down;
        }
        else if (down) { if (choosing) chosen(ship); play(); }
    }
    function play() {
        mode = ""; course = home; menuOn = false; paused = false; pressed = false; spin = 0;
        choosing = false; playing = true; turbo = false; arrows = 0; energy = 1; kick = 0; hit = 0; zero = null; settling = 0;
        helpUntil = now + 10; ownV = 0; lean = 0; camX = ownX; driven = 0; lapStart = now; busyAt = now; busyTilt = tilt;
        listen();
    }
    function rest() {
        playing = false; turbo = false; pressed = false; spin = 0;
        offX = ownX - lane(0, now); offSpeed = speed - cruise();
        var off = [0];
        for (var i=1; i<5; i++) off.push(gaps[i] - ahead(i, now));
        offGaps = off;
        hush();
    }
    // The tilt comes as one long answer, read as it grows, and asked for anew
    // before it gets long.
    function listen() {
        hush();
        if (source === "") return;
        var x = new XMLHttpRequest(), seen = 0;
        x.onreadystatechange = function() {
            if (wire !== x) return;
            if (x.readyState === XMLHttpRequest.LOADING) {
                var text = x.responseText, end = text.lastIndexOf("\n");
                if (end > seen) {
                    var from = text.lastIndexOf("\n", end - 1) + 1, v = parseInt(text.slice(from, end), 10)/10;
                    seen = end;
                    if (!isNaN(v)) felt(v);
                }
                if (end > 24000) listen();
            } else if (x.readyState === XMLHttpRequest.DONE) { wire = null; if (playing) again.restart(); }
        };
        x.open("GET", source); x.setRequestHeader("X-Homebar", "1");
        wire = x; x.send();
    }
    function hush() { var x = wire; wire = null; if (x) x.abort(); }
    Timer { id: again; interval: 1000; onTriggered: if (saver.playing && !saver.wire) saver.listen() }
    Component.onDestruction: hush()
    // However the remote is held at the start is straight ahead.
    function felt(v) {
        tilt = v; tiltAt = now;
        if (settling < 12) { zero = zero === null ? v : zero + (v - zero)/(settling + 1); settling++; busyTilt = v; }
        if (Math.abs(v - busyTilt) > 4) { busyTilt = v; busyAt = now; }
    }
    function wheel() {
        if (arrows !== 0) return arrows*0.8;
        if (zero === null || now - tiltAt > 0.6) return 0;
        var d = tilt - zero, a = Math.min(1, Math.max(0, Math.abs(d) - 1)/19);
        return (d < 0 ? -1 : 1)*a*(0.55 + 0.45*a);
    }
    // The arrows on the road lie to one side or the other once it is wide: the
    // same sum as the road's shader.
    function padAt(run) { return ((run*7) % 5 - 2)*0.25*(wide - 1)*2; }
    function rival(i, t) {
        var x = lane(i, t)*wide, m = mode === "" ? 1 : Math.max(0, Math.min(1, (t - goAt)/4));
        return m >= 1 ? x : x*m + (i % 2 ? -4 : 4)*(1 - m);       // from its place on the grid
    }
    function drive(dt) {
        var i, l, racing = mode !== "", w = wheel(), fast = speed/200;
        if (pressed && !turbo && now - pressAt > 0.22) turbo = true;
        if (racing) {
            var left = Math.ceil(goAt - now);
            if (lights !== Math.max(0, left) && left < 4) { lights = Math.max(0, left); say(left > 0 ? "count" : "start"); }
            if (now < goAt) { speed = 0; ownV = 0; lean += (w - lean)*Math.min(1, dt*9); yaw += (lean*0.3 - yaw)*Math.min(1, dt*10); return; }
            fight(dt);
        }
        // The ship has weight: the wheel pushes it, it slides on when let go, and
        // has to be caught. A bend throws it outward, the more the faster.
        ownV += (w*155*craft.turn*(1 - Math.min(0.7, spin))*Math.min(1, speed/60) - wave(cx, pos, 2)*6400*fast*fast*craft.slide - ownV*4)*dt;
        ownX += ownV*dt;
        hit = Math.max(0, hit - dt*3);
        if (Math.abs(ownX) > side) {
            ownX = ownX < 0 ? -side : side;
            if (ownX*ownV > 0) { if (Math.abs(ownV) > 7) { hit = 1; knock(); speed -= Math.min(40, Math.abs(ownV)*1.1)*craft.frail; } ownV *= -0.35; }
            speed -= 70*craft.frail*dt; hit = Math.max(hit, 0.35);
        }
        lean += (w - lean)*Math.min(1, dt*9);
        yaw += (Math.max(-0.5, Math.min(0.5, lean*0.3 + ownV*0.0075)) + spin*0.9*Math.sin(now*17) - yaw)*Math.min(1, dt*10);
        var row = pos/4, over = row % 36 < 10 && Math.abs(ownX/(9.5*wide) - padAt(Math.floor(row/36))) < 0.34 - 0.08*(wide - 1)*2;
        if (over) { kick = 1; if (!padOn) say("pad"); }
        padOn = over;
        kick = Math.max(0, kick - dt*1.8);
        var burning = turbo && energy > 0;
        energy = Math.max(0, Math.min(1, energy + (burning ? -0.4/craft.burn : 0.11)*dt));
        boost += (Math.max(burning ? 1 : 0, Math.min(1, kick*1.4)) - boost)*Math.min(1, dt*5);
        speed = Math.max(racing ? 12 : 70, speed + (196*craft.top + 90*craft.burn*boost - 24*w*w - speed)*dt*1.3);   // a hard turn costs speed
        var g = gaps.slice(0), ahead1 = 1, total = laps*course.lap;
        if (racing) prog += speed*dt;
        for (i=1; i<5; i++) {
            // Each has its own pace; far away ones wait, or catch up.
            if (mode === "trial") continue;
            if (racing) {
                // Its own race: a pace, good and bad moments, and only a little
                // more for those behind.
                var goal = pace[i] + 9*Math.sin(now*0.31 + i*2) + (g[i] > 0 ? 24 : 0)*Math.max(0, Math.sin(now*0.23 + i*1.9) - 0.8)*3 - Math.max(-7, Math.min(9, g[i]*0.02));
                if (now > stunned[i]) rs[i] += (goal - rs[i])*dt*1.1;
                g[i] += (rs[i] - speed)*dt;
                if (ends[i] === 0 && prog + g[i] >= total) ends[i] = now;
            } else g[i] += (224 + 4*i + 12*Math.sin(now*0.31 + i*2) - Math.max(-48, Math.min(40, g[i]*0.3)) - speed)*dt;
            l = rival(i, now) - ownX;
            if (Math.abs(g[i]) < 6.5 && Math.abs(l) < 3.1 && now > goAt + 1.5) {
                ownV += (l > 0 ? -1 : 1)*70*dt; g[i] += (g[i] < 0 ? -8 : 8)*dt; speed -= 45*craft.frail*dt; hit = Math.max(hit, 0.5); knock(); hurt();
            }
            if (g[i] > 0) ahead1++;
        }
        gaps = g; if (place1 !== ahead1) { if (ahead1 < place1) say("pass"); place1 = ahead1; }
        if (racing) {
            if (prog >= (lapNo + 1)*course.lap) {
                lastLap = now - lapStart; lapStart = now; lapNo++; lapTimes = lapTimes.concat([lastLap]);
                var quickest = best > 0 && lastLap < best;
                if (quickest) best = lastLap;
                say(lapNo >= laps || quickest ? "record" : "lap");
                if (lapNo >= laps) { finish(); return; }
                tell(minutes(lastLap) + (quickest ? "  \u2605" : ""));
            }
        } else {
            driven += speed*dt;
            if (driven >= world) { driven -= world; lastLap = now - lapStart; lapStart = now; say(best > 0 && lastLap < best ? "record" : "lap"); lapped(lastLap); }
        }
        if (now - busyAt > 20) { if (racing) pause(); else rest(); }
    }
    function minutes(s) { var m = Math.floor(s/60), r = s - m*60; return m + ":" + (r < 10 ? "0" : "") + r.toFixed(1); }

    // --- The race, one step each 60th of a second ---------------------------
    readonly property int world: 14400
    readonly property real lap: 180     // seconds for a whole turn of the colours
    property real now: 0
    property real pos: 0
    property real speed: 0
    property real boost: 0
    property real hueAt: 0
    property real drift: 0
    property vector4d packA
    property vector4d packB
    property vector4d s0
    property vector4d s1
    property vector4d s2
    property vector4d s3
    property vector4d s4
    property int shownSpeed: 0
    property var vp: Qt.matrix4x4()
    property vector3d acc: Qt.vector3d(1, 0.84, 0)
    property vector3d sec: Qt.vector3d(0.49, 0.53, 0.6)
    property string shotKey: ""
    property real sideAt: 0
    property real sideX: 1
    property int corner: Math.floor(now/20) % 4
    // The course: the screensaver's own, or a circuit of Race.js.
    readonly property var home: ({id: "", x: [40, 29, 9, 63], y: [13, 34, 4.5, 76], lap: world, laps: 1, tunnel: 200, gate: 18, ground: 1, city: 1, hue: -1})
    property var course: home
    onCourseChanged: { hueAt = 0; colours(); }
    readonly property var cx: [[course.x[0], course.x[1]], [course.x[2], course.x[3]]]
    readonly property var cy: [[course.y[0], course.y[1]], [course.y[2], course.y[3]]]
    readonly property vector4d tx: Qt.vector4d(cx[0][0], cx[0][1]*fp, cx[1][0], cx[1][1]*fp)
    readonly property vector4d ty: Qt.vector4d(cy[0][0], cy[0][1]*fp, cy[1][0], cy[1][1]*fp)
    readonly property vector4d sty: Qt.vector4d(course.tunnel, course.gate, course.ground, course.city)
    readonly property vector4d rul: Qt.vector4d(mode !== "" ? course.lap/4 : 0, mode === "race" ? 1 : 0, 0, 0)
    readonly property var shots: [["chase", 8], ["side", 2.4], ["nose", 6], ["side", 2.2], ["back", 4.5], ["chase", 7], ["side", 2.4], ["side", 2.2]]
    readonly property real fp: 2*Math.PI/world

    function wave(list, w, kind) {
        var s = 0;
        for (var i=0; i<list.length; i++) {
            var f = list[i][1]*fp;
            s += kind === 2 ? -list[i][0]*f*f*Math.sin(f*w) : list[i][0]*Math.sin(f*w);
        }
        return s;
    }
    function bankAt(w) { return Math.max(-0.75, Math.min(0.75, 75*wave(cx, w, 2))); }
    function onTrack(d, x, y) {
        var w = pos + d, b = bankAt(w), c = Math.cos(b), s = Math.sin(b);
        return Qt.vector3d(wave(cx, w, 0) + x*c + y*s, wave(cy, w, 0) - x*s + y*c, d);
    }
    function lane(i, t) {
        return i === 0 ? 4.2*Math.sin(t*0.9) + 1.8*Math.sin(t*2.1) : 5.4*Math.sin(t*(0.7 + 0.13*i) + i*2.1) + 1.4*Math.sin(t*2.3 + i);
    }
    function ahead(i, t) { return i === 0 ? 0 : [0, 15, -13, 30, 48][i] + (8 + i)*Math.sin(t*(0.43 + 0.07*i) + i*1.7); }
    function view(eye, look, roll, fov) {
        var f = look.minus(eye).normalized(), r = Qt.vector3d(0, 1, 0).crossProduct(f).normalized(), up = f.crossProduct(r);
        var c = Math.cos(roll), s = Math.sin(roll), r2 = r.times(c).minus(up.times(s)), u2 = up.times(c).plus(r.times(s));
        // Upside down on purpose: the scene is a layer, whose rows run the other way.
        var fy = 1/Math.tan(fov/2), n = 0.4, z = 2000, a = (z + n)/(z - n), b = -2*z*n/(z - n);
        r2 = r2.times(fy*height/Math.max(1, width)); u2 = u2.times(-fy);
        return Qt.matrix4x4(r2.x, r2.y, r2.z, -r2.dotProduct(eye), u2.x, u2.y, u2.z, -u2.dotProduct(eye),
                            f.x*a, f.y*a, f.z*a, -f.dotProduct(eye)*a + b, f.x, f.y, f.z, -f.dotProduct(eye));
    }
    function advance(dt) {
        if (paused) return;
        now += dt;
        if (choosing && !menuOn && now - choseAt > 60) choosing = false;
        if (playing) drive(dt);
        else {
            var i, g = [0], fade = Math.exp(-dt*0.8), off = offGaps;
            boost = Math.pow(Math.max(0, Math.sin(now*0.55)), 6);
            yaw *= 1 - Math.min(1, dt*3); lean = 0; offX *= fade; offSpeed *= fade;
            speed = cruise() + offSpeed;
            for (i=1; i<5; i++) { off[i] *= fade; g.push(ahead(i, now) + off[i]); }
            gaps = g;
            ownV = (lane(0, now + 0.05) - lane(0, now))/0.05 - offX*0.8;
            ownX = Math.max(-side, Math.min(side, lane(0, now) + offX));
        }
        pos = playing && mode !== "" ? (world*4 + prog) % world : (pos + speed*dt) % world;
        wide = Math.max(1, Math.min(1.5, wide + (playing ? 0.5 : -0.2)*dt));
        drift = Math.max(0, Math.min(1, drift + (care ? dt : -dt)/3));
        if (care) hueAt += dt;
    }
    function cruise() { return (165 + 75*boost + 12*Math.sin(now*1.3))*1.15; }
    function hueColor(h, s, v) { var c = Qt.hsva(h - Math.floor(h), s, v, 1); return Qt.vector3d(c.r, c.g, c.b); }
    function colours() {
        var tone = course.hue >= 0 ? Qt.hsva(course.hue, 1, 1, 1) : accent;
        var a = Qt.vector3d(tone.r, tone.g, tone.b), b = Qt.vector3d(second.r, second.g, second.b);
        if (drift > 0) {
            var h = (Math.max(0, tone.hsvHue) + hueAt/lap) % 1, m = drift*drift*(3 - 2*drift);
            // Pure blue is hard to see: a little lighter there.
            var blue = Math.max(0, 1 - Math.abs(h - 2/3)*7)*0.2;
            a = a.times(1 - m).plus(hueColor(h, 1 - blue, 1).times(m));
            b = b.times(1 - m).plus(hueColor(h + 150/360, 0.75, 0.72).times(m));
        }
        acc = a; sec = b;
    }
    function aim() {
        var loop = 0, i, x, name, len;
        for (i=0; i<shots.length; i++) loop += shots[i][1];
        x = now % loop;
        for (i=0; x > shots[i][1]; i++) x -= shots[i][1];
        name = shots[i][0]; len = shots[i][1];
        var key = Math.floor(now/loop) + "-" + i, L = ownX, turn = bankAt(pos), fov = 1.12 + 0.32*boost, roll = 0, cam, across, eye, look, way = 1, own = true;
        if (key !== shotKey) { shotKey = key; sideAt = pos + speed*len*0.52; sideX = Math.floor(now*7) % 2 ? 1 : -1; }
        if (playing) name = "chase"; else if (choosing) name = "show";
        if (name === "side") {
            cam = sideAt - pos;
            if (cam > world/2) cam -= world; else if (cam < -world/2) cam += world;
            across = sideX*14.5; eye = onTrack(cam, across, 3.4 + 1.5*Math.sin(now));
            look = onTrack(Math.max(-70, Math.min(70, cam*0.06)), L*0.6, 1.6);
            way = cam < 0 ? 1 : -1; roll = sideX*0.12*way; fov = 0.62 + 0.55*Math.exp(-Math.abs(cam)/45);
        } else if (name === "show") {
            // Around its front, near, with nobody else in the picture.
            cam = 10.5; across = L + 6.5*Math.sin(now*0.5); eye = onTrack(10.5, across, 4.2); look = onTrack(0, L, 0.6); way = -1; roll = -turn*0.8; fov = 0.95;
        } else if (name === "nose") {
            cam = 5; across = L; eye = onTrack(5, L, 2); look = onTrack(45, L*0.5, 1.6); roll = turn*0.95 + 0.05*Math.cos(now*0.9); fov += 0.22; own = false;
        } else if (name === "back") {
            cam = 17; across = L*0.5 + 2*Math.sin(now*0.7); eye = onTrack(17, across, 3.2); look = onTrack(-12, L*0.7, 1.4); way = -1; roll = -turn*0.8;
        } else {
            cam = -11.5; across = camX*0.86; eye = onTrack(-11.5, across, 5.1 - 0.9*boost); look = onTrack(24, L*0.55 + yaw*17, 1.5); roll = turn*0.75 + lean*0.11;
        }
        camX += (ownX - camX)*Math.min(1, period*5);
        var shake = (0.05 + 0.12*boost)*1.15 + 0.22*hit;
        eye = Qt.vector3d(eye.x + shake*Math.sin(now*47), eye.y + shake*Math.sin(now*59 + 1), eye.z);
        vp = view(eye, look, roll, fov);
        packA = Qt.vector4d(pos, cam, way, now % 1000);
        packB = Qt.vector4d(0.6 + boost, scene.height/1080, across, wide);
        orbs = orbsNow();
        var list = [];
        for (i=0; i<5; i++) list.push([way*seen(i), i]);
        list.sort(function(a, b) { return b[0] - a[0]; });
        s0 = place(list[0][1], eye, own); s1 = place(list[1][1], eye, own); s2 = place(list[2][1], eye, own); s3 = place(list[3][1], eye, own); s4 = place(list[4][1], eye, own);
    }
    // A ship as the shader takes it: lane, distance, roll, and its height with
    // its number times ten; number 9 is not drawn.
    function seen(i) { var d = gaps[i]; if (mode === "" || i === 0) return d; var lap = course.lap; return ((d + lap*8.5) % lap + lap) % lap - lap/2; }
    function place(i, eye, own) {
        var d = seen(i), l = i === 0 ? ownX : rival(i, now), v = i === 0 ? ownV : (rival(i, now + 0.05) - l)/0.05;
        var shown = (i > 0 ? !choosing && d < 520 && d > -60 : own) && (d < 18 || clear(eye, onTrack(d, l, 2.6)));
        return Qt.vector4d(l, d, Math.max(-0.8, Math.min(0.8, v*0.075)), 0.14*Math.sin(now*5 + i) + 10*(shown ? hullOf(i) : 9));
    }
    // Whether the road's own crest is not in between.
    function clear(eye, p) {
        for (var i=2; i<8; i++) {
            var q = eye.plus(p.minus(eye).times(i/8)), w = pos + q.z, b = bankAt(w), c = Math.cos(b), s = Math.sin(b);
            var x = q.x - wave(cx, w, 0), y = q.y - wave(cy, w, 0);
            if (Math.abs(x*c - y*s) < 9.5*wide && x*s + y*c < -0.2) return false;
        }
        return true;
    }
    function frame(steps) { for (var i=0; i<steps; i++) advance(period); if (care || drift > 0 || frames === 0) colours(); aim(); if (frames++ % 15 === 0) { shownSpeed = Math.round(speed*0.46)*10; if (playing) lapText = minutes(Math.max(0, now - lapStart)); } }
    // Driven by the screen's own refresh: each frame moves on by a whole number
    // of the screen's periods (a 60th of a second, or a 50th where the TV shows
    // a 50 Hz channel), so the clock's jitter never shows.
    property real beat: 0
    property real lastAt: 0
    property real owed: 0
    property real period: 1/60
    property int steady: 0
    NumberAnimation on beat { from: 0; to: 1; duration: 1000; loops: Animation.Infinite; running: saver.running }
    onBeatChanged: {
        var t = Date.now(), dt = (t - lastAt)/1000;
        lastAt = t;
        if (!(dt >= 0 && dt < 0.25)) { owed = 0; dt = period; }
        // Forty frames in a row nearer to the other period: the screen changed.
        var other = period > 0.018 ? 1/60 : 1/50;
        average += (dt - average)*0.05;
        steady = Math.abs(average - other) < 0.0012 ? steady + 1 : 0;
        if (steady > 40) { period = other; steady = 0; }
        owed += dt;
        var n = Math.round(owed/period);
        if (n < 1) return;
        owed -= n*period;
        if (n > 1) late++;
        frame(n);
    }
    property real average: 1/60
    Component.onCompleted: { now = Math.random()*600; pos = Math.random()*world; hueAt = 0; frame(1); }

    // --- The scene ------------------------------------------------------------
    Rectangle { anchors.fill: parent; color: "#000000" }
    readonly property string common: "
#ifdef GL_ES
precision highp float;
#endif
attribute vec4 qt_Vertex; attribute vec2 qt_MultiTexCoord0;
uniform mat4 vp; uniform vec4 a_; uniform vec4 b_; uniform vec4 tx; uniform vec4 ty; uniform vec4 sty;
#define pos a_.x
#define camD a_.y
#define dir a_.z
#define time a_.w
#define pulse b_.x
#define wide b_.w
#define far 580.
varying vec2 q;varying float vf;varying vec4 e;
vec2 c(float d){float w=pos+d;return vec2(tx.x*sin(tx.y*w)+tx.z*sin(tx.w*w),ty.x*sin(ty.y*w)+ty.z*sin(ty.w*w));}
vec2 c1(float d){float w=pos+d;return vec2(tx.x*tx.y*cos(tx.y*w)+tx.z*tx.w*cos(tx.w*w),ty.x*ty.y*cos(ty.y*w)+ty.z*ty.w*cos(ty.w*w));}
float bank(float d){float w=pos+d;return clamp(-75.*(tx.x*tx.y*tx.y*sin(tx.y*w)+tx.z*tx.w*tx.w*sin(tx.w*w)),-.75,.75);}
float hash(vec2 p){p=mod(p,vec2(289.,3600.));vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
// Row r of a mesh, drawn far to near, on the world's own grid of step S.
float row(float r,float rows,float back,float S){return floor((pos+camD)/S)+dir*(rows-r-back);}
void put(vec3 p){gl_Position=vp*vec4(p,1.);float w=gl_Position.w;vf=exp(-max(w,0.)/far*2.6)*smoothstep(far,far*.8,w);}
vec3 on(float d,float x,float y){float b=bank(d);vec2 p=c(d);return vec3(p.x+x*cos(b)+y*sin(b),p.y-x*sin(b)+y*cos(b),d);}
"
    readonly property string lines: "#ifdef GL_ES
#extension GL_OES_standard_derivatives : enable
precision highp float;
#endif
varying vec2 q;varying float vf;varying vec4 e;uniform vec3 acc;uniform vec3 sec;uniform vec4 a_; uniform vec4 b_;uniform vec4 sty;uniform vec4 rul;
#define time a_.w
#define px b_.y
#define wide b_.w

float gw(float a,float r){a=max(0.,1.-a*r);return a*a;}
float ln(float x,float w){float f=max(fwidth(x),1e-5);float a=abs(fract(x-.5)-.5)/f/px;return ((1.-smoothstep(w-.6,w+.6,a))+.2*gw(a,.12))*clamp(.42/f,0.,1.);}
float at(float x,float p,float w){float f=max(fwidth(x),1e-5);float a=abs(x-p)/f/px;return (1.-smoothstep(w-.6,w+.6,a))+.25*gw(a,.09);}
float eg(float x,float w){float f=max(fwidth(x),1e-5);float a=abs(fract(x-.5)-.5)/f/px;return (1.-smoothstep(w-.6,w+.6,a))+.25*gw(a,.09);}
float af(float x,float p,float w,float f){float a=abs(x-p)/f/px;return (1.-smoothstep(w-.6,w+.6,a))+.25*gw(a,.09);}
void o(vec3 k,float a){gl_FragColor=vec4(k*vf,a);}"

    Item {
        id: scene
        width: Math.round(saver.width*saver.detail); height: Math.round(saver.height*saver.detail)
        visible: false; layer.enabled: true; layer.smooth: true
        // The ground: facets of random height that grow away from the road.
        ShaderEffect {
            anchors.fill: parent; mesh: GridMesh { resolution: Qt.size(40, 52) }
            cullMode: ShaderEffect.NoCulling
            property var vp: saver.vp; property vector4d tx: saver.tx; property vector4d ty: saver.ty; property vector4d sty: saver.sty; property vector4d rul: saver.rul; property vector4d a_: saver.packA; property vector4d b_: saver.packB
            property vector3d acc: saver.acc; property vector3d sec: saver.sec
            vertexShader: saver.common + "
void main(){vec2 uv=floor(qt_MultiTexCoord0*vec2(40.,52.)+.5);float S=12.;float k=row(uv.y,52.,6.,S);float d=k*S-pos;float x=uv.x-20.;
 float out_=smoothstep(2.,13.,abs(x));float h=hash(vec2(x+40.,mod(k,1200.)));
 float y=c(d).y-13.+h*h*46.*out_*sty.z;q=vec2(uv.x,k);e=vec4(h*out_);put(vec3(c(d).x+x*(S+abs(x)*.45),y,d));}"
            fragmentShader: saver.lines + "
void main(){float l=max(ln(q.x,.7),ln(q.y,.7));o(sec*l*(.4+.8*e.x),1.);}"
        }
        // The city: boxes of four rows of points (foot, top, roof, jump to the next).
        ShaderEffect {
            anchors.fill: parent; mesh: GridMesh { resolution: Qt.size(4, 348) }
            cullMode: ShaderEffect.BackFaceCulling
            property var vp: saver.vp; property vector4d tx: saver.tx; property vector4d ty: saver.ty; property vector4d sty: saver.sty; property vector4d rul: saver.rul; property vector4d a_: saver.packA; property vector4d b_: saver.packB
            property vector3d acc: saver.acc; property vector3d sec: saver.sec
            vertexShader: saver.common + "
void main(){vec2 uv=floor(qt_MultiTexCoord0*vec2(4.,348.)+.5);float i=floor(uv.y/4.+.001);float r=uv.y-i*4.;float S=18.;
 float sd=mod(i,2.)*2.-1.;float k=row(floor(i/2.),44.,3.,S);float d=k*S-pos;float kk=mod(k,800.);
 float h=hash(vec2(sd+7.,kk)),h2=hash(vec2(sd+21.,kk)),h3=hash(vec2(sd+43.,kk));
 float live=step(.34,h3)*step(.01,sty.w);float a=(uv.x+.5)*1.5707963;vec2 f=vec2(cos(a),sin(a))*1.41421;
 vec2 half_=vec2(4.+h2*6.,3.+h*4.5);float x=sd*(30.+h*h*95.);float H=(14.+pow(h2,2.5)*95.)*live*sty.w;
 vec2 b=c(d);float y=b.y-13.+(r<.5||r>2.5?0.:H);if(r>1.5)f*=0.;if(r>.5&&r<1.5)f*=.78;
 q=vec2(uv.x,r);e=vec4(H/7.,h2,r>2.01?0.:1.,h3);if(live<.5||r>2.5){f*=0.;}
 put(vec3(b.x+x+f.x*half_.x,y,d+f.y*half_.y));}"
            fragmentShader: saver.lines + "
void main(){float w=step(q.y,1.);float l=max(eg(q.x,.9),at(q.y,1.,.9));l=max(l,w*.55*ln(q.y*e.x,.6));
 float lit=w*step(.8,fract(sin(floor(q.y*e.x)*17.3+floor(q.x)*5.1+e.w*91.)*43.7))*.16;
 vec3 k=mix(sec,acc,step(.82,e.y));o(k*(l*.95+lit)*e.z,e.z>.99?1.:0.);}"
        }
        // Columns 0-16 the road, 17-24 a tube with cut corners over it (gates and
        // tunnels): one mesh, so a near crest of the road covers the gates beyond it.
        ShaderEffect {
            anchors.fill: parent; mesh: GridMesh { resolution: Qt.size(24, 150) }
            cullMode: ShaderEffect.NoCulling
            property var vp: saver.vp; property vector4d tx: saver.tx; property vector4d ty: saver.ty; property vector4d sty: saver.sty; property vector4d rul: saver.rul; property vector4d a_: saver.packA; property vector4d b_: saver.packB
            property vector3d acc: saver.acc; property vector3d sec: saver.sec
            vertexShader: saver.common + "
void main(){vec2 uv=floor(qt_MultiTexCoord0*vec2(24.,150.)+.5);float S=4.;float k=row(uv.y,150.,12.,S);float d=k*S-pos;float i=uv.x-17.;
 float s=min(uv.x,16.)/8.-1.;float lip=max(0.,abs(s)-.87)*9.;
 vec2 p=i<.5?vec2(9.6,1.2):i<1.5?vec2(13.5,3.):i<2.5?vec2(13.5,8.):i<3.5?vec2(8.,13.):i<4.5?vec2(-8.,13.):i<5.5?vec2(-13.5,8.):i<6.5?vec2(-13.5,3.):vec2(-9.6,1.2);
 if(i<-.5)p=vec2(s*9.5,lip);p.x*=wide;q=vec2(i<-.5?s:i,k);e=vec4(uv.x,0.,0.,0.);put(on(d,p.x,p.y));}"
            fragmentShader: saver.lines + "
void road(){float s=abs(q.x);float ed=at(s,.985,1.6)+at(s,.875,1.);float gr=ln(q.y*.5,.8)*.5*step(s,.875)+ln(q.x*4.,.6)*.22*step(s,.875);
 float tri=ln(q.y,1.2)*step(.875,s)*.8;
 // boost chevrons, a run of them every 36 rows, lit one after the other
 float z=mod(q.y,36.);float m_=(wide-1.)*2.;s=abs(q.x-(mod(mod(floor(q.y/36.),100.)*7.,5.)-2.)*.25*m_);float on_=step(z,10.)*step(s,.34-.08*m_);float v=fract((z+s*5.)*.5);float ch=on_*smoothstep(.0,.08,v)*(1.-smoothstep(.42,.5,v));
 ch*=.45+.75*step(.5,fract((z+s*5.)*.1-time*2.4));
 // the line, in squares, where a lap of rul.x rows ends; and the plates that give a weapon
 vec3 more=vec3(0.);if(rul.x>.5){float lz=mod(q.y+.01,rul.x);more+=vec3(.55)*step(lz,4.)*step(abs(q.x),.875)*mod(floor(q.x*8.+8.)+floor(lz),2.);}
 if(rul.y>.5){float run=mod(floor(q.y/36.),100.);float side_=abs(q.x-(mod(run*3.,5.)-2.)*.25);float on2=step(20.,z)*step(z,26.)*step(side_,.17)*step(.5,mod(run,3.))*step(mod(run,3.),1.5);
  more+=vec3(1.,.28,.2)*on2*(.3+.9*max(step(.14,side_),max(step(z,20.8),step(25.2,z)))+.6*step(abs(side_-.07+abs(z-23.)*.02),.018));}
 o(acc*(ed*1.05+tri+ch*.8)+sec*gr+more,.94);}
 void tube(){float fk=max(fwidth(q.y),1e-5);float m=mod(q.y,300.);float t=step(sty.x,m)*step(m,272.);float g=mod(q.y,sty.y);float gt=(1.-t)*step(g,1.);
 float ring=ln(q.y*.5,1.)*.75;float ed=ln(q.x,1.2);float run=step(.86,fract(q.y*.0833-time*1.7))*step(abs(fract(q.x)-.5),.16)*step(2.,q.x)*step(q.x,5.);
 vec3 a=sec*ring*.9+acc*(ed*.6+run*.95);vec3 b=acc*(af(g,.05,1.2,fk)+af(g,.95,1.2,fk)+eg(q.x,1.)*.8);
 if(t+gt<.5)discard;o(mix(b,a,t),t>.5?.96:.6);}
 void main(){if(e.x<=16.)road();else if(e.x>=17.)tube();else discard;}"
        }
        // Streaks of speed.
        ShaderEffect {
            anchors.fill: parent; mesh: GridMesh { resolution: Qt.size(1, 360) }
            cullMode: ShaderEffect.NoCulling
            property var vp: saver.vp; property vector4d tx: saver.tx; property vector4d ty: saver.ty; property vector4d sty: saver.sty; property vector4d rul: saver.rul; property vector4d a_: saver.packA; property vector4d b_: saver.packB
            property vector3d acc: saver.acc; property vector3d sec: saver.sec
            vertexShader: saver.common + "
void main(){vec2 uv=floor(qt_MultiTexCoord0*vec2(1.,360.)+.5);float i=floor(uv.y/3.+.001);float r=uv.y-i*3.;float h=hash(vec2(i,3.)),h2=hash(vec2(i,9.)),h3=hash(vec2(i,27.));
 float d=mod(h*260.-pos*1.25,260.)-30.+camD;float a=h2*6.2831853;float R=13.+h3*26.;float y=sin(a)*R+6.;
 vec3 p=on(d+(r>.5?9.*pulse:0.),cos(a)*R,max(y,-3.));q=uv;e=vec4(r>1.5?0.:1.);p.y+=(uv.x-.5)*.09;p.x+=(uv.x-.5)*.09;put(p);}"
            fragmentShader: saver.lines + "
void main(){o(mix(acc,vec3(1.),.45)*step(.99,e.x)*.75,0.);}"
        }
        // The light behind the ships, then the ships, five to a mesh,
        // the farthest first. Each is one of five builds (by its number) of five hulls:
        // a body, a pair outside it and a pair on it, as lofts between two ends with a
        // waist: r and n the rear and nose centres, r.w where the waist is, n.w the
        // lean outward, w the half sizes at the rear and waist, t at the nose, t.z its light.
        ShaderEffect {
            anchors.fill: parent; mesh: GridMesh { resolution: Qt.size(2, 134) }
            cullMode: ShaderEffect.NoCulling
            property var vp: saver.vp; property vector4d tx: saver.tx; property vector4d ty: saver.ty; property vector4d sty: saver.sty; property vector4d rul: saver.rul; property vector4d a_: saver.packA; property vector4d b_: saver.packB
            property vector3d acc: saver.acc; property vector3d sec: saver.sec
            property vector4d s0: saver.s0; property vector4d s1: saver.s1; property vector4d s2: saver.s2; property vector4d s3: saver.s3; property vector4d s4: saver.s4; property real yaw: saver.yaw; property real mine: saver.ship
            vertexShader: saver.common + "
uniform vec4 s0; uniform vec4 s1; uniform vec4 s2; uniform vec4 s3; uniform vec4 s4; uniform float yaw; uniform float mine; uniform vec3 acc; uniform vec3 sec; varying vec3 hull; varying float sl;
vec4 slot(float k){return k<.5?s0:k<1.5?s1:k<2.5?s2:k<3.5?s3:s4;}
vec3 tint(float i){i=abs(i-mine)<.5?0.:i<.5?mine:i;return i<.5?acc:i<1.5?vec3(.92,.94,.97):i<2.5?min(sec*1.5,vec3(1.)):i<3.5?mix(acc,vec3(1.),.55):min(sec*1.1+.25,vec3(1.));}
void main(){vec2 uv=floor(qt_MultiTexCoord0*vec2(2.,134.)+.5);float k_=floor((uv.y+.001)/27.);uv.y-=k_*27.;vec4 sh=slot(k_);float id=floor(sh.w*.1+.5);sh.w-=id*10.;hull=tint(id);sl=k_;float v=uv.y/26.;float x=uv.x-1.;float d=sh.y-3.-v*(26.+20.*pulse);q=vec2(x,v);e=vec4(0.);put(on(d,sh.x+x*(1.5-v*.5)+(abs(id-mine)<.5?(d-sh.y)*yaw:0.),1.45+sh.w-v*.5));if(id>8.5)gl_Position=vec4(0.,0.,-2.,1.);}"
            fragmentShader: saver.lines + "
varying vec3 hull; varying float sl;void main(){if(abs(fract(sl+.5)-.5)>.0005)discard;float a=at(abs(q.x),.96,1.3)+at(q.x,0.,1.)*.5+.07;a*=pow(1.-q.y,1.6);o(hull*a,0.);}"
        }
        ShaderEffect {
            anchors.fill: parent; mesh: GridMesh { resolution: Qt.size(8, 249) }
            cullMode: ShaderEffect.FrontFaceCulling
            property var vp: saver.vp; property vector4d tx: saver.tx; property vector4d ty: saver.ty; property vector4d sty: saver.sty; property vector4d rul: saver.rul; property vector4d a_: saver.packA; property vector4d b_: saver.packB
            property vector3d acc: saver.acc; property vector3d sec: saver.sec
            property vector4d s0: saver.s0; property vector4d s1: saver.s1; property vector4d s2: saver.s2; property vector4d s3: saver.s3; property vector4d s4: saver.s4; property real yaw: saver.yaw; property real mine: saver.ship
            vertexShader: saver.common + "
uniform vec4 s0; uniform vec4 s1; uniform vec4 s2; uniform vec4 s3; uniform vec4 s4; uniform float yaw; uniform float mine; uniform vec3 acc; uniform vec3 sec; varying vec3 hull;
vec4 slot(float k){return k<.5?s0:k<1.5?s1:k<2.5?s2:k<3.5?s3:s4;}
vec3 tint(float i){i=abs(i-mine)<.5?0.:i<.5?mine:i;return i<.5?acc:i<1.5?vec3(.92,.94,.97):i<2.5?min(sec*1.5,vec3(1.)):i<3.5?mix(acc,vec3(1.),.55):min(sec*1.1+.25,vec3(1.));}
void build(float id,float part,out vec4 r,out vec4 n,out vec4 w,out vec3 t){
 if(id<0.5){if(part<.5){r=vec4(0.,.05,-2.6,.35);n=vec4(0.,0.,2.4,0.);w=vec4(.7,.35,1.05,.55);t=vec3(.25,.12,.9);}
  else if(part<1.5){r=vec4(1.75,-.1,-3.1,.4);n=vec4(1.4,-.15,4.7,0.);w=vec4(.42,.36,.42,.34);t=vec3(.1,.08,1.);}
  else{r=vec4(1.,.8,-3.,.4);n=vec4(.9,.5,-.9,.35);w=vec4(.06,.6,.07,.42);t=vec3(.03,.1,0.);}}
 else if(id<1.5){if(part<.5){r=vec4(0.,.1,-2.8,.35);n=vec4(0.,-.15,5.2,0.);w=vec4(.62,.5,.6,.52);t=vec3(.07,.05,1.);}
  else if(part<1.5){r=vec4(1.95,-.1,-3.,.5);n=vec4(1.8,-.25,2.1,0.);w=vec4(.5,.42,.56,.4);t=vec3(.12,.07,1.);}
  else{r=vec4(1.,0.,-1.9,.4);n=vec4(.9,-.05,1.2,0.);w=vec4(.85,.07,.9,.11);t=vec3(.3,.05,0.);}}
 else if(id<2.5){if(part<.5){r=vec4(0.,.1,-2.4,.35);n=vec4(0.,.05,1.6,0.);w=vec4(1.35,.24,1.85,.45);t=vec3(.6,.12,1.);}
  else if(part<1.5){r=vec4(1.6,-.05,-1.5,.4);n=vec4(.75,-.15,4.1,0.);w=vec4(.55,.2,.6,.24);t=vec3(.06,.05,0.);}
  else{r=vec4(1.75,.5,-3.3,.4);n=vec4(1.35,.15,-.5,.8);w=vec4(.05,.6,.09,.4);t=vec3(.04,.05,0.);}}
 else if(id<3.5){if(part<.5){r=vec4(0.,.15,-3.,.4);n=vec4(0.,-.15,4.3,0.);w=vec4(.5,.42,.85,.62);t=vec3(.1,.05,1.);}
  else if(part<1.5){r=vec4(2.6,.25,-3.7,.4);n=vec4(2.5,.1,-.9,0.);w=vec4(.26,.3,.3,.32);t=vec3(.05,.05,1.);}
  else{r=vec4(1.45,.1,-3.2,.35);n=vec4(.7,-.05,1.3,0.);w=vec4(1.15,.06,.95,.1);t=vec3(.1,.05,0.);}}
 else{if(part<.5){r=vec4(0.,-.05,-2.5,.5);n=vec4(0.,-.15,3.,0.);w=vec4(1.05,.45,1.1,.55);t=vec3(.75,.22,.7);}
  else if(part<1.5){r=vec4(1.65,.15,-3.1,.5);n=vec4(1.65,-.1,2.5,0.);w=vec4(.58,.6,.55,.52);t=vec3(.4,.18,1.);}
  else{r=vec4(.55,.85,-2.9,.5);n=vec4(.5,.6,-.1,0.);w=vec4(.34,.3,.37,.32);t=vec3(.14,.08,1.);}}
}
void main(){vec2 uv=floor(qt_MultiTexCoord0*vec2(8.,249.)+.5);float k=floor((uv.y+.001)*.02);uv.y-=k*50.;vec4 sh=slot(k);float id=floor(sh.w*.1+.5);sh.w-=id*10.;hull=tint(id);
 // Ten rows a hull: the middle of the rear, seven rings, the middle of the nose, the way to
 // the next. Far outer hull, body, the pair on it, near outer hull: no depth is kept.
 float i=floor(uv.y*.1+.001);float j=uv.y-i*10.;float near=b_.z>sh.x?1.:-1.;float part=i<.5||i>3.5?1.:i<1.5?0.:2.;float sd=i<.5||(i>1.5&&i<2.5)?-near:near;if(part<.5)sd=0.;
 vec4 r,n,w;vec3 t;build(id>8.5?0.:id,part,r,n,w,t);
 float v=clamp((j-1.)/6.,0.,1.);vec2 size=v<r.w?mix(w.xy,w.zw,smoothstep(0.,1.,v/r.w)):mix(w.zw,t.xy,pow((v-r.w)/(1.-r.w),1.5));
 if(j<.5||j>7.5)size=vec2(0.);
 float a=uv.x*.78539816+.3926991;vec2 o_=vec2(cos(a),sin(a))*size*1.08;vec3 l=mix(r.xyz,n.xyz,v);l.x=l.x*sd+o_.x+o_.y*n.w*sd;l.y+=o_.y;
 float cr=cos(sh.z),sr=sin(sh.z);l.xy=vec2(l.x*cr+l.y*sr,-l.x*sr+l.y*cr);if(abs(id-mine)<.5)l.xz=vec2(l.x*cos(yaw)+l.z*sin(yaw),l.z*cos(yaw)-l.x*sin(yaw));l*=1.12;
 vec2 s=c1(sh.y);q=vec2(uv.x,j);e=vec4(j>8.5?0.:1.,t.z,part<.5?1.:0.,0.);vec3 p=on(sh.y,sh.x+l.x,1.5+sh.w+l.y);p.xy+=s*l.z;p.z+=l.z;put(p);if(id>8.5)gl_Position=vec4(0.,0.,-2.,1.);}"
            fragmentShader: saver.lines + "
varying vec3 hull;void main(){if(e.x<.999)discard;float l=max(ln(q.x,1.),ln(q.y,1.));
 // The engine's light at the rear, and a lit canopy on the body.
 float jet=e.y*(q.y<1.?.12+.85*q.y*q.y*q.y:.75*(1.-smoothstep(1.,2.2,q.y)));float glass=e.z*step(1.,q.x)*step(q.x,2.)*step(4.,q.y)*step(q.y,6.)*.4;
 o(hull*(l*1.15+jet+glass+.07),1.);}"
        }
        // Weapons under way: balls of wire, seven rings each (the poles have no
        // size, so nothing shows between one and the next). Light only.
        ShaderEffect {
            anchors.fill: parent; mesh: GridMesh { resolution: Qt.size(8, 55) }
            // Not visible: inside a layer that is never shown, coming back would go unnoticed.
            opacity: saver.orbs.length > 0 ? 1 : 0
            cullMode: ShaderEffect.NoCulling
            property var vp: saver.vp; property vector4d tx: saver.tx; property vector4d ty: saver.ty; property vector4d sty: saver.sty; property vector4d rul: saver.rul; property vector4d a_: saver.packA; property vector4d b_: saver.packB
            property vector3d acc: saver.acc; property vector3d sec: saver.sec
            property vector4d o0: saver.orb(0, false); property vector4d k0: saver.orb(0, true); property vector4d o1: saver.orb(1, false); property vector4d k1: saver.orb(1, true); property vector4d o2: saver.orb(2, false); property vector4d k2: saver.orb(2, true); property vector4d o3: saver.orb(3, false); property vector4d k3: saver.orb(3, true); property vector4d o4: saver.orb(4, false); property vector4d k4: saver.orb(4, true); property vector4d o5: saver.orb(5, false); property vector4d k5: saver.orb(5, true); property vector4d o6: saver.orb(6, false); property vector4d k6: saver.orb(6, true); property vector4d o7: saver.orb(7, false); property vector4d k7: saver.orb(7, true);
            vertexShader: saver.common + "
uniform vec4 o0; uniform vec4 k0; uniform vec4 o1; uniform vec4 k1; uniform vec4 o2; uniform vec4 k2; uniform vec4 o3; uniform vec4 k3; uniform vec4 o4; uniform vec4 k4; uniform vec4 o5; uniform vec4 k5; uniform vec4 o6; uniform vec4 k6; uniform vec4 o7; uniform vec4 k7;
void main(){vec2 uv=floor(qt_MultiTexCoord0*vec2(8.,55.)+.5);float i=floor((uv.y+.001)/7.);float j=uv.y-i*7.;
 vec4 o_=i<.5?o0:i<1.5?o1:i<2.5?o2:i<3.5?o3:i<4.5?o4:i<5.5?o5:i<6.5?o6:o7;vec4 k=i<.5?k0:i<1.5?k1:i<2.5?k2:i<3.5?k3:i<4.5?k4:i<5.5?k5:i<6.5?k6:k7;
 float th=j*.5235988;float a=uv.x*.7853982;float s=sin(th);if(j<.5||j>5.5)s=0.;
 q=vec2(uv.x,j);e=vec4(k.z,k.w,0.,0.);put(on(o_.y-cos(th)*k.x,o_.x+cos(a)*s*o_.z,k.y+sin(a)*s*o_.w));}"
            fragmentShader: saver.lines + "
void main(){float l=max(ln(q.x,1.1),ln(q.y,1.1));vec3 k=e.x<.5?acc:e.x<1.5?vec3(1.):vec3(1.,.3,.18);o(k*(l+.14)*e.y,0.);}"
        }
    }
    ShaderEffectSource { anchors.fill: parent; sourceItem: scene; smooth: true }

    // --- The clock and the speed, as the menu's own chips. Each goes to another
    // corner every 20 seconds, so neither marks the screen.
    Item {
        id: clockChip
        readonly property bool atLeft: saver.mode === "" && (saver.corner === 1 || saver.corner === 2)
        readonly property bool atTop: saver.mode !== "" || saver.corner < 2
        visible: !saver.choosing && !saver.menuOn
        width: Math.round(clockRow.width + 72*saver.u); height: Math.round(84*saver.u)
        x: atLeft ? Math.round(80*saver.u) : saver.width - width - Math.round(80*saver.u)
        y: atTop ? Math.round(64*saver.u) : saver.height - height - Math.round(64*saver.u)
        CutBox { anchors.fill: parent; color: saver.chip; edge: Math.max(1, Math.round(2*saver.u)); edgeColor: saver.chipEdge }
        Row {
            id: clockRow
            anchors.centerIn: parent; spacing: Math.round(27*saver.u)
            // Driving: the place, the lap's time, and the best lap.
            Text { visible: saver.playing && saver.mode !== "trial"; text: saver.place1 + "/5"; font.family: saver.fontName; font.capitalization: saver.caps; font.bold: !saver.wideFace; font.pixelSize: Math.round(39*saver.fu); color: saver.ink; anchors.verticalCenter: parent.verticalCenter }
            Text { visible: !saver.playing && saver.day !== ""; text: saver.day; font.family: saver.fontName; font.capitalization: saver.caps; font.pixelSize: Math.round(28*saver.fu); color: saver.text; anchors.verticalCenter: parent.verticalCenter }
            Rectangle { visible: saver.playing ? saver.mode !== "trial" : saver.day !== ""; width: 1; height: Math.round(30*saver.u); color: saver.divider; anchors.verticalCenter: parent.verticalCenter }
            Text { text: saver.playing ? saver.lapText : saver.clock; font.family: saver.fontName; font.capitalization: saver.caps; font.bold: !saver.wideFace; font.pixelSize: Math.round(39*saver.fu); color: "#ffffff"; anchors.verticalCenter: parent.verticalCenter }
            Rectangle { visible: saver.playing && saver.best > 0; width: 1; height: Math.round(30*saver.u); color: saver.divider; anchors.verticalCenter: parent.verticalCenter }
            Text { visible: saver.playing && saver.best > 0; text: "\u2605 " + saver.minutes(saver.best); font.family: saver.fontName; font.capitalization: saver.caps; font.pixelSize: Math.round(28*saver.fu); color: saver.text; anchors.verticalCenter: parent.verticalCenter }
        }
    }
    Item {
        visible: !saver.choosing && !saver.menuOn
        width: Math.round(speedRow.width + 72*saver.u); height: clockChip.height
        x: clockChip.atLeft ? saver.width - width - Math.round(80*saver.u) : Math.round(80*saver.u)
        y: clockChip.atTop ? saver.height - height - Math.round(64*saver.u) : Math.round(64*saver.u)
        CutBox { anchors.fill: parent; color: saver.chip; edge: Math.max(1, Math.round(2*saver.u)); edgeColor: saver.chipEdge }
        Row {
            id: speedRow
            anchors.centerIn: parent; spacing: Math.round(15*saver.u)
            Rectangle { width: Math.round(10*saver.u); height: width; radius: width/2; color: saver.ink; anchors.verticalCenter: parent.verticalCenter }
            // As wide as its widest, so the chip does not shake.
            Text { id: speedText; text: saver.shownSpeed; width: speedTwin.implicitWidth; horizontalAlignment: Text.AlignRight; font.family: saver.fontName; font.capitalization: saver.caps; font.bold: !saver.wideFace; font.pixelSize: Math.round(39*saver.fu); color: "#ffffff"; anchors.verticalCenter: parent.verticalCenter }
            Text { text: "km/h"; font.family: saver.fontName; font.pixelSize: Math.round(28*saver.fu); color: saver.text; anchors.verticalCenter: parent.verticalCenter }
            // The turbo left.
            Rectangle {
                visible: saver.playing; width: Math.round(120*saver.u); height: Math.round(10*saver.u); color: saver.divider; anchors.verticalCenter: parent.verticalCenter
                Rectangle { width: Math.round(parent.width*saver.energy); height: parent.height; color: saver.ink }
            }
        }
        Text { id: speedTwin; visible: false; text: "0000"; font: speedText.font }
    }

    Item {
        id: helpCard
        objectName: "helpCard"
        visible: opacity > 0; opacity: saver.helping ? 1 : 0
        Behavior on opacity { NumberAnimation { duration: 350 } }
        width: Math.round(helpRow.width + 96*saver.u); height: Math.round(124*saver.u)
        scale: Math.min(1, (saver.width - 80*saver.u)/Math.max(1, width))
        anchors.horizontalCenter: parent.horizontalCenter; y: Math.round((saver.mode !== "" ? 310 : saver.playing ? 176 : 64)*saver.u)
        CutBox { anchors.fill: parent; color: saver.chip; edge: Math.max(1, Math.round(2*saver.u)); edgeColor: saver.chipEdge }
        Row {
            id: helpRow
            anchors.centerIn: parent; spacing: Math.round(64*saver.u)
            Repeater {
                model: saver.controls
                Column {
                    spacing: Math.round(8*saver.u)
                    Text { anchors.horizontalCenter: parent.horizontalCenter; text: modelData[0]; font.family: saver.fontName; font.capitalization: saver.caps; font.bold: !saver.wideFace; font.pixelSize: Math.round(32*saver.fu); color: saver.ink }
                    Text { anchors.horizontalCenter: parent.horizontalCenter; text: modelData[1]; font.family: saver.fontName; font.capitalization: saver.caps; font.pixelSize: Math.round(26*saver.fu); color: saver.text }
                }
            }
        }
    }
    // The team on show, with what its ship is good at.
    Item {
        id: teamCard
        objectName: "teamCard"
        visible: opacity > 0; opacity: saver.choosing ? 1 : 0
        Behavior on opacity { NumberAnimation { duration: 250 } }
        width: Math.round(1120*saver.u); height: Math.round(250*saver.u)
        anchors.horizontalCenter: parent.horizontalCenter; y: saver.height - height - Math.round(64*saver.u)
        CutBox { anchors.fill: parent; color: saver.chip; edge: Math.max(1, Math.round(2*saver.u)); edgeColor: saver.chipEdge }
        Text { anchors.verticalCenter: parent.verticalCenter; x: Math.round(36*saver.u); text: "\u25c0"; font.family: saver.fontName; font.capitalization: saver.caps; font.pixelSize: Math.round(34*saver.fu); color: saver.text }
        Text { anchors.verticalCenter: parent.verticalCenter; x: parent.width - width - Math.round(36*saver.u); text: "\u25b6"; font.family: saver.fontName; font.capitalization: saver.caps; font.pixelSize: Math.round(34*saver.fu); color: saver.text }
        Text { id: teamName; objectName: "teamName"; anchors.horizontalCenter: parent.horizontalCenter; y: Math.round(26*saver.u); text: saver.craft.name; font.family: saver.fontName; font.capitalization: saver.caps; font.bold: !saver.wideFace; font.pixelSize: Math.round(44*saver.fu); color: "#ffffff" }
        Grid {
            anchors.horizontalCenter: parent.horizontalCenter; y: Math.round(110*saver.u); columns: 2; columnSpacing: Math.round(52*saver.u); rowSpacing: Math.round(22*saver.u)
            Repeater {
                model: 4
                Row {
                    readonly property int full: saver.craft.bars[index]
                    readonly property int bar: index
                    spacing: Math.round(16*saver.u)
                    Text { objectName: "barName" + bar; width: Math.round(235*saver.u); text: saver.barNames[bar]; fontSizeMode: Text.HorizontalFit; minimumPixelSize: 8; font.family: saver.fontName; font.capitalization: saver.caps; font.pixelSize: Math.round(26*saver.fu); color: saver.text; anchors.verticalCenter: parent.verticalCenter }
                    Row {
                        spacing: Math.round(6*saver.u); anchors.verticalCenter: parent.verticalCenter
                        Repeater { model: 5; Rectangle { width: Math.round(32*saver.u); height: Math.round(12*saver.u); color: index < full ? saver.ink : saver.divider } }
                    }
                }
            }
        }
    }
    // How to take the wheel, and how it steers: each a few seconds, then gone.
    Text {
        id: hint
        anchors.horizontalCenter: parent.horizontalCenter; y: helpCard.visible ? helpCard.y + helpCard.height + Math.round(28*saver.u) : Math.round(parent.height*0.2)
        property string said: ""            // a line of its own for a while: the music's name
        text: said !== "" ? said : saver.choosing ? saver.chooseHint : saver.playing ? "" : saver.playHint
        font.family: saver.fontName; font.capitalization: saver.caps; font.pixelSize: Math.round(30*saver.fu); color: "#ffffff"; style: Text.Outline; styleColor: "#000000"
        opacity: 0
        property bool back: false
        onTextChanged: if (!back) hinting.restart()
        SequentialAnimation {
            id: hinting
            NumberAnimation { target: hint; property: "opacity"; to: 0.9; duration: 300 }
            PauseAnimation { duration: 4500 }
            NumberAnimation { target: hint; property: "opacity"; to: 0; duration: 700 }
            ScriptAction { script: { hint.back = true; hint.said = ""; hint.back = false; } }
        }
    }
    // Who made it: small, in the game's corner.
    Text {
        objectName: "maker"
        visible: saver.playing || saver.menuOn || saver.choosing
        anchors.right: parent.right; anchors.rightMargin: Math.round(40*saver.u); anchors.bottom: parent.bottom; anchors.bottomMargin: Math.round(24*saver.u)
        text: "msavox"; font.family: saver.fontName; font.pixelSize: Math.round(24*saver.fu); color: "#a8a8a8"
    }
}
