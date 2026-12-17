// Cordolo Race's menus and its instruments, over the race that Saver.qml draws.
// Every page is a list on the left, moved through with the arrows and OK, and
// what the chosen line is about on the right. The rules are in Race.js.
import QtQuick 2.6
import "Race.js" as Race

Item {
    id: menu
    property var game: null
    property var book: Race.valid(null) // players and records, kept by the panel
    property string lang: "en"
    property string musicName: ""
    signal kept(var book)
    signal music(int step)
    signal quitted()
    signal raced(string piece)          // a race starts: its circuit's own music
    readonly property real u: game ? game.u : 1
    readonly property real fu: game ? game.fu : 1
    readonly property color accent: game ? game.accent : "#ffd60a"   // the theme's; the circuit's is the road's
    readonly property var me: book.players[book.at] || null
    function w(key) { return Race.word(key, lang); }

    property string page: ""
    property int at: 0
    property var plan: ({kind: "single", id: "lungomare", level: 0})    // what is about to be raced
    property bool back: false           // the circuit the other way round
    property string typed: ""
    property var result: null           // {rows, time, notes, season}
    readonly property bool open: game !== null && game.menuOn && page !== ""
    readonly property var lines: linesFor(page, book, plan, back, lang, result, musicName)
    property real freeBest: 0
    property real deafTill: 0           // keys meant for the race that has just ended
    function go(to, where) { page = to; at = where || 0; game.choosing = to === "team"; game.menuOn = to !== ""; if (to === "team") game.choseAt = game.now; }
    function start() { freeBest = game.best; go(me ? "main" : "name"); }
    function keep(next) { book = next; kept(next); }
    function cupLine(i) {
        var s = me && me.season, cup = Race.cups[i], shut = i > (me ? me.cup : 0);
        return {id: i, title: w(cup.id), off: shut, sub: shut ? "" : s && s.cup === i && !Race.over(s) ? w("race") + " " + (s.race + 1) + "/" + cup.races.length : me && me.cup > i ? "\u2605" : ""};
    }
    function linesFor(p, b, plan) {
        var out = [], i, names = b.players.map(function(x, i) { return {id: i, title: x.name, sub: i === b.at ? "\u2022" : ""}; });
        if (p === "main") return [{id: "cup", title: w("cup")}, {id: "single", title: w("single")}, {id: "trial", title: w("trial")}, {id: "records", title: w("records")},
                                  {id: "who", title: w("player"), sub: me ? me.name : ""}, {id: "music", title: w("music"), sub: musicName}];
        if (p === "who") return names.concat(names.length < 8 ? [{id: "new", title: w("new")}] : [], names.length ? [{id: "drop", title: w("drop")}] : []);
        if (p === "drop") return names;
        if (p === "cups") { for (i=0; i<Race.cups.length; i++) out.push(cupLine(i)); return out; }
        if (p === "circuits" || p === "records") return Race.circuits.map(function(c) { return {id: c.id + (back ? "-r" : ""), title: c.name + (back ? " R" : "")}; });
        if (p === "levels") return [0, 1, 2].map(function(i) { return {id: i, title: w("level" + i)}; });
        if (p === "pause") return [{id: "resume", title: w("resume")}, {id: "restart", title: w("restart")}, {id: "quit", title: w("quit")}];
        if (p === "result") return plan.kind === "cup" ? [{id: "standing", title: w("standing")}] : [{id: "again", title: w("again")}, {id: "menu", title: w("menu")}];
        if (p === "standing") return me && me.season && !Race.over(me.season) ? [{id: "next", title: w("next")}, {id: "menu", title: w("menu")}] : [{id: "menu", title: w("menu")}];
        return out;
    }
    readonly property var titles: ({main: "Cordolo Race", who: w("player"), drop: w("drop"), name: w("name"), cups: w("cup"), circuits: w(plan.kind === "trial" ? "trial" : "single"),
                                    records: w("records"), levels: w("level"), pause: w("pause"), result: result ? result.title : "", standing: result ? result.cup : ""})

    // The road behind the menu is the circuit being looked at.
    function show() {
        if (!game || !game.menuOn || game.playing || !(page === "circuits" || page === "records" || page === "levels")) return;
        var c = Race.circuit(page === "levels" ? plan.id : String(lines[at] ? lines[at].id : ""));
        if (c.id !== game.course.id) game.course = c;
    }
    onAtChanged: show()
    onLinesChanged: show()

    // --- Keys ---------------------------------------------------------------
    // True for a key that is ours. step: -1 and 1 up and down, side the same
    // left and right.
    function key(step, side, ok, isBack) {
        if (!open) return false;
        idle.restart();
        game.choseAt = game.now;
        if (Date.now() < deafTill) return true;
        if (page === "team") {
            if (side) game.turnShip(side);
            else if (step) music(step);
            else if (ok) { choseTeam(); }
            else if (isBack) go(plan.kind === "cup" ? "cups" : plan.kind === "trial" ? "circuits" : "levels", plan.kind === "single" ? plan.level : 0);
            return true;
        }
        if (page === "name") return typing(step, side, ok, isBack);
        if (isBack) return stepBack();
        if (step && lines.length) at = (at + step + lines.length) % lines.length;
        if (side && (page === "circuits" || page === "records")) back = !back;
        if (side && page === "main" && lines[at].id === "music") music(side);
        if (ok && lines[at] && !lines[at].off) choose(lines[at].id);
        return true;
    }
    // Left alone, the menu makes room for the screensaver: nothing stays lit.
    Timer { id: idle; interval: 180000; running: menu.open; onTriggered: menu.away() }
    function away() { game.leaveRace(); game.best = freeBest; go(""); }
    function stepBack() {
        if (page === "main" || (page === "who" && !me)) { quitted(); return true; }
        if (page === "pause") game.resume();
        else if (page === "drop") go("who");
        else if (page === "levels") go("circuits");
        else if (page === "result" && plan.kind === "cup") go("standing");
        else go(me ? "main" : "name");
        return true;
    }
    function choose(id) {
        var i, next;
        if (page === "main") {
            if (id === "music") music(1);
            else if (id === "who") go("who", book.at);
            else if (id === "cup") go("cups", me.season && !Race.over(me.season) ? me.season.cup : Math.min(me.cup, Race.cups.length - 1));
            else if (id === "records") go("records");
            else { plan = {kind: id, id: "lungomare", level: book.level}; go("circuits"); }
        } else if (page === "who") {
            if (id === "new") { typed = ""; go("name"); }
            else if (id === "drop") go("drop");
            else { next = Race.copy(book); next.at = id; keep(next); go("main"); }
        } else if (page === "drop") { keep(Race.dropPlayer(book, id)); go(book.players.length ? "who" : "name"); }
        else if (page === "circuits") { plan = {kind: plan.kind, id: id, level: plan.level}; if (plan.kind === "trial") pickTeam(); else go("levels", plan.level); }
        else if (page === "levels") { plan = {kind: plan.kind, id: plan.id, level: id}; next = Race.copy(book); next.level = id; keep(next); pickTeam(); }
        else if (page === "cups") {
            plan = {kind: "cup", cup: id, level: Race.cups[id].level};
            if (me.season && me.season.cup === id && !Race.over(me.season)) race(); else pickTeam();
        } else if (page === "pause") {
            if (id === "resume") game.resume();
            else if (id === "restart") race();
            else { game.leaveRace(); go("main"); }
        } else if (page === "result") { if (id === "standing") go("standing"); else if (id === "again") race(); else go("main"); }
        else if (page === "standing") { if (id === "next") race(); else go("main"); }
    }
    function pickTeam() { game.ship = me.ship; go("team"); }
    function choseTeam() {
        var next = Race.copy(book); next.players[next.at].ship = game.ship;
        if (plan.kind === "cup") next.players[next.at].season = Race.newSeason(plan.cup, game.ship);
        keep(next); race();
    }
    function race() {
        var id = plan.id;
        if (plan.kind === "cup") { id = Race.cups[me.season.cup].races[me.season.race]; game.ship = me.season.ship; }
        page = ""; plan.now = id;
        game.best = Race.bestLap(book, id);
        raced(Race.circuit(id).music);
        game.startRace(Race.circuit(id), plan.kind === "trial" ? "trial" : "race", Race.levels[plan.level]);
    }
    Connections {
        target: menu.game
        ignoreUnknownSignals: true
        onRaceOver: menu.arrived(order, time, lapTimes, all)
        onPausing: { menu.game.menuOn = true; menu.go("pause"); }
    }
    function arrived(order, time, lapTimes, all) {
        var next = Race.copy(book), id = plan.now, notes = [], i, fast = Math.min.apply(null, lapTimes), place = order.indexOf(0) + 1, rows;
        var lapRank = Race.record(next, id, "lap", me.name, fast), raceRank = plan.kind === "trial" ? 0 : Race.record(next, id, "race", me.name, time);
        notes.push(w("bestlap") + "  " + Race.clockText(fast) + (lapRank === 1 ? "  \u2605 " + w("record") : ""));
        if (raceRank === 1) notes.push(w("bestrace") + "  " + Race.clockText(time) + "  \u2605 " + w("record"));
        if (plan.kind === "trial") rows = lapTimes.map(function(t, i) { return {n: i + 1, name: w("lap") + " " + (i + 1), value: Race.clockText(t), mine: t === fast}; });
        else rows = order.map(function(k, i) { return {n: i + 1, name: nameOf(k), value: Race.clockText(all[k]) + (plan.kind === "cup" ? "   +" + Race.points[i] : ""), mine: k === 0}; });
        var cup = "", s = null;
        if (plan.kind === "cup") {
            s = Race.score(me.season, order); next.players[next.at].season = s;
            cup = w(Race.cups[s.cup].id);
            if (Race.over(s)) {
                var final_ = Race.standing(s).indexOf(0);
                if (final_ < 3) next.players[next.at].cup = Math.max(next.players[next.at].cup, s.cup + 1);
                cup = final_ === 0 ? w("won") : w("ended");
            }
        }
        keep(next);
        result = {title: plan.kind === "trial" ? Race.circuit(id).name : place + "\u00b0  " + Race.circuit(id).name, rows: rows, notes: notes, cup: cup,
                  table: s ? Race.standing(s).map(function(k, i) { return {n: i + 1, name: nameOf(k), value: String(s.points[k]), mine: k === 0}; }) : []};
        deafTill = Date.now() + 1200;
        go("result");
    }
    function nameOf(i) { return i === 0 && me ? me.name : game.teams[game.hullOf(i)].name; }

    // --- A name, letter by letter --------------------------------------------
    readonly property var letters: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789".split("").concat([" ", "\u232b", "OK"])
    readonly property int across: 10
    function typing(step, side, ok, isBack) {
        var n = letters.length;
        if (side) at = (at + side + n) % n;
        else if (step) { var to = at + step*across; at = to < 0 ? Math.min(n - 1, at + 3*across) : to >= n ? (at >= n - 1 || Math.floor(at/across) === Math.floor((n - 1)/across) ? at % across : n - 1) : to; }
        else if (isBack) { if (typed !== "") typed = typed.slice(0, -1); else if (me) go("who"); else quitted(); }
        else if (ok) {
            var c = letters[at];
            if (c === "\u232b") typed = typed.slice(0, -1);
            else if (c === "OK") { if (Race.clean(typed).replace(/ /g, "") !== "") { keep(Race.addPlayer(book, typed)); typed = ""; go("main"); } }
            else typed = Race.clean(typed + c);
        }
        return true;
    }

    // --- What is drawn --------------------------------------------------------
    Rectangle { anchors.fill: parent; color: "#000000"; opacity: menu.open && menu.page !== "team" ? 0.5 : 0; Behavior on opacity { NumberAnimation { duration: 250 } } }
    Item {
        visible: menu.open && menu.page !== "team"
        anchors.fill: parent
        Text { x: Math.round(110*menu.u); y: Math.round(86*menu.u); text: menu.titles[menu.page] || ""; font.family: menu.game ? menu.game.fontName : ""; font.bold: menu.game && !menu.game.wideFace; font.capitalization: menu.game ? menu.game.caps : Font.MixedCase; font.pixelSize: Math.round(64*menu.fu); color: "#ffffff" }
        Rectangle { x: Math.round(112*menu.u); y: Math.round(186*menu.u); width: Math.round(220*menu.u); height: Math.round(4*menu.u); color: menu.accent }
        Column {
            id: list
            objectName: "raceList"
            x: Math.round(110*menu.u); y: Math.round(226*menu.u); spacing: Math.round(14*menu.u)
            Repeater {
                model: menu.lines
                Item {
                    readonly property bool mine: menu.at === index
                    width: Math.round(780*menu.u); height: Math.round((menu.lines.length > 8 ? 66 : 84)*menu.u); opacity: modelData.off ? 0.45 : 1
                    CutBox { anchors.fill: parent; color: mine ? menu.accent : "#232324"; edge: mine ? 0 : Math.max(1, Math.round(2*menu.u)); edgeColor: "#3d3d3e" }
                    RaceSay { kit: menu; x: Math.round(34*menu.u); anchors.verticalCenter: parent.verticalCenter; text: modelData.title; size: 34; strong: true; color: mine ? "#101010" : "#ffffff"; room: parent.width - 2*x - (side.text !== "" ? side.width + 20*menu.u : 0) }
                    RaceSay { id: side; kit: menu; anchors.right: parent.right; anchors.rightMargin: Math.round(34*menu.u); anchors.verticalCenter: parent.verticalCenter; text: modelData.sub || ""; size: 26; room: 330*menu.u; color: mine ? "#101010" : "#d3d3d3" }
                }
            }
        }
        // The letters.
        Item {
            visible: menu.page === "name"
            x: Math.round(110*menu.u); y: Math.round(226*menu.u); width: Math.round(1000*menu.u); height: Math.round(640*menu.u)
            CutBox { width: Math.round(780*menu.u); height: Math.round(104*menu.u); color: "#232324"; edge: Math.max(1, Math.round(2*menu.u)); edgeColor: menu.accent }
            RaceSay { kit: menu; x: Math.round(34*menu.u); y: Math.round(26*menu.u); text: menu.typed + "_"; size: 46; strong: true; color: "#ffffff" }
            Grid {
                y: Math.round(140*menu.u); columns: menu.across; spacing: Math.round(10*menu.u)
                Repeater {
                    model: menu.page === "name" ? menu.letters : []
                    Item {
                        readonly property bool mine: menu.at === index
                        width: Math.round(84*menu.u); height: width
                        CutBox { anchors.fill: parent; color: mine ? menu.accent : "#232324"; edge: mine ? 0 : Math.max(1, Math.round(2*menu.u)); edgeColor: "#3d3d3e" }
                        RaceSay { kit: menu; anchors.centerIn: parent; text: modelData === " " ? "\u2423" : modelData; size: 34; strong: true; color: mine ? "#101010" : "#ffffff" }
                    }
                }
            }
        }
        // The circuit: its map, its colour, who was fastest.
        Item {
            id: about
            readonly property string chosen: menu.page === "circuits" || menu.page === "records" ? (menu.lines[menu.at] ? menu.lines[menu.at].id : "") : menu.page === "levels" || (menu.page === "pause" && menu.plan.now) ? (menu.plan.now && menu.page === "pause" ? menu.plan.now : menu.plan.id || "")
                : menu.page === "standing" && menu.me && menu.me.season && !Race.over(menu.me.season) ? Race.cups[menu.me.season.cup].races[menu.me.season.race] : ""
            readonly property var held: menu.book.records[chosen] || {lap: [], race: []}
            visible: chosen !== "" && menu.page !== "standing"
            x: Math.round(980*menu.u); y: Math.round(226*menu.u); width: Math.round(830*menu.u); height: Math.round(750*menu.u)
            CutBox { anchors.fill: parent; color: "#1b1b1c"; edge: Math.max(1, Math.round(2*menu.u)); edgeColor: "#3d3d3e"; cut: Math.round(40*menu.u) }
            RaceRoad { x: Math.round(95*menu.u); y: Math.round(30*menu.u); width: Math.round(640*menu.u); height: Math.round(370*menu.u); course: about.chosen; line: Math.max(2, 7*menu.u); ink: menu.accent }
            RaceSay { kit: menu; anchors.right: parent.right; anchors.rightMargin: Math.round(40*menu.u); y: Math.round(28*menu.u); text: menu.w("laps") + ": " + (menu.plan.kind === "trial" ? 3 : Race.circuit(about.chosen).laps); size: 22; color: "#d3d3d3"; visible: menu.page !== "records" }
            RaceSay { kit: menu; anchors.horizontalCenter: parent.horizontalCenter; y: Math.round(408*menu.u); text: menu.w("reverse"); size: 20; color: "#9a9a9a"; visible: menu.page === "circuits" || menu.page === "records" }
            RaceTable { kit: menu; x: Math.round(40*menu.u); y: Math.round(456*menu.u); width: Math.round(350*menu.u); head: menu.w("bestlap"); rows: menu.tableOf(about.held.lap); small: true }
            RaceTable { kit: menu; x: Math.round(440*menu.u); y: Math.round(456*menu.u); width: Math.round(350*menu.u); head: menu.w("bestrace"); rows: menu.tableOf(about.held.race); small: true }
        }
        // A cup: its four circuits, and how to open it.
        Item {
            id: cupBox
            readonly property var line: menu.page === "cups" && menu.lines[menu.at] && Race.cups[menu.lines[menu.at].id] ? menu.lines[menu.at] : null
            visible: line !== null
            x: Math.round(980*menu.u); y: Math.round(226*menu.u); width: Math.round(830*menu.u); height: Math.round(750*menu.u)
            CutBox { anchors.fill: parent; color: "#1b1b1c"; edge: Math.max(1, Math.round(2*menu.u)); edgeColor: "#3d3d3e"; cut: Math.round(40*menu.u) }
            Grid {
                x: Math.round(50*menu.u); y: Math.round(40*menu.u); columns: 2; columnSpacing: Math.round(50*menu.u); rowSpacing: Math.round(20*menu.u)
                opacity: cupBox.line && cupBox.line.off ? 0.45 : 1
                Repeater {
                    model: cupBox.line ? Race.cups[cupBox.line.id].races : []
                    Item {
                        width: Math.round(340*menu.u); height: Math.round(270*menu.u)
                        RaceRoad { x: Math.round(10*menu.u); width: Math.round(320*menu.u); height: Math.round(200*menu.u); course: modelData; line: Math.max(2, 5*menu.u); ink: menu.accent }
                        RaceSay { kit: menu; anchors.horizontalCenter: parent.horizontalCenter; y: Math.round(218*menu.u); text: (index + 1) + ". " + Race.circuit(modelData).name; size: 24; color: "#d3d3d3"; room: parent.width }
                    }
                }
            }
            RaceSay { kit: menu; anchors.horizontalCenter: parent.horizontalCenter; y: Math.round(650*menu.u); text: cupBox.line ? cupBox.line.off ? menu.w("locked") : menu.w("level") + ": " + menu.w("level" + Race.cups[cupBox.line.id].level) : ""; size: 24; color: menu.accent; room: parent.width - 80*menu.u }
        }
        // Arrivals and points.
        Item {
            visible: (menu.page === "result" || menu.page === "standing") && menu.result !== null
            x: Math.round(980*menu.u); y: Math.round(226*menu.u); width: Math.round(830*menu.u); height: Math.round(620*menu.u)
            CutBox { anchors.fill: parent; color: "#1b1b1c"; edge: Math.max(1, Math.round(2*menu.u)); edgeColor: "#3d3d3e"; cut: Math.round(40*menu.u) }
            RaceTable { kit: menu; x: Math.round(50*menu.u); y: Math.round(40*menu.u); width: parent.width - 2*x; rows: menu.result ? (menu.page === "standing" ? menu.result.table : menu.result.rows) : [] }
            Column {
                x: Math.round(50*menu.u); anchors.bottom: parent.bottom; anchors.bottomMargin: Math.round(36*menu.u); spacing: Math.round(12*menu.u)
                Repeater { model: menu.result && menu.page === "result" ? menu.result.notes : []; RaceSay { kit: menu; text: modelData; size: 24; color: menu.accent } }
                RaceSay { kit: menu; visible: menu.page === "standing" && about.chosen !== ""; text: menu.w("next") + ": " + Race.circuit(about.chosen).name; size: 24; color: menu.accent }
            }
        }
    }
    function tableOf(list) { return list.length ? list.map(function(t, i) { return {n: i + 1, name: t.name, value: Race.clockText(t.time), mine: menu.me !== null && t.name === menu.me.name}; }) : [{n: "", name: w("nobody"), value: "", mine: false}]; }

    // --- The instruments ------------------------------------------------------
    Item {
        anchors.fill: parent
        visible: menu.game !== null && menu.game.playing && menu.game.mode !== "" && !menu.game.paused
        // The laps, and where everybody is.
        Item {
            x: Math.round(80*menu.u); y: Math.round(64*menu.u); width: Math.round(300*menu.u); height: Math.round(236*menu.u)
            CutBox { anchors.fill: parent; color: "#cc232324"; edge: Math.max(1, Math.round(2*menu.u)); edgeColor: "#3d3d3e"; cut: Math.round(20*menu.u) }
            RaceSay { kit: menu; x: Math.round(24*menu.u); y: Math.round(16*menu.u); text: menu.w("lap") + " " + (menu.game ? Math.min(menu.game.laps, menu.game.lapNo + 1) + "/" + menu.game.laps : ""); size: 26; strong: true; color: "#ffffff" }
            RaceRoad {
                id: chart
                x: Math.round(30*menu.u); y: Math.round(66*menu.u); width: Math.round(240*menu.u); height: Math.round(150*menu.u); course: menu.game ? menu.game.course.id : ""; line: Math.max(1, 3*menu.u); ink: menu.accent
                Repeater {
                    model: menu.game && menu.game.mode === "race" ? 5 : 1
                    Rectangle {
                        readonly property int who: menu.game && menu.game.mode === "race" ? 4 - index : 0
                        readonly property var spot: menu.game ? chart.spot(menu.game.prog + (who === 0 ? 0 : menu.game.gaps[who])) : [0, 0]
                        width: Math.round((who === 0 ? 16 : 10)*menu.u); height: width; radius: width/2
                        color: who === 0 ? "#ffffff" : "#ff5a3c"; x: spot ? spot[0] - width/2 : 0; y: spot ? spot[1] - height/2 : 0
                    }
                }
            }
        }
        // What is on board.
        Item {
            visible: menu.game !== null && menu.game.held > 0
            anchors.horizontalCenter: parent.horizontalCenter; y: menu.height - height - Math.round(64*menu.u)
            width: Math.round(Math.max(330*menu.u, arm.width + 90*menu.u)); height: Math.round(104*menu.u)
            CutBox { anchors.fill: parent; color: menu.accent }
            Column {
                id: arm
                anchors.centerIn: parent; spacing: Math.round(4*menu.u)
                RaceSay { kit: menu; anchors.horizontalCenter: parent.horizontalCenter; text: menu.game && menu.game.held > 0 ? menu.w(Race.weapons[menu.game.held - 1]) : ""; size: 34; strong: true; color: "#101010" }
                RaceSay { kit: menu; anchors.horizontalCenter: parent.horizontalCenter; text: menu.w("press"); size: 19; color: "#303030" }
            }
        }
        Item {
            visible: menu.game !== null && menu.game.aimed && Math.floor(menu.game.now*5) % 2 === 0
            anchors.horizontalCenter: parent.horizontalCenter; y: Math.round(menu.height*0.36); width: Math.round(warn.width + 90*menu.u); height: Math.round(76*menu.u)
            CutBox { anchors.fill: parent; color: "#e0301c" }
            RaceSay { kit: menu; id: warn; anchors.centerIn: parent; text: menu.w("incoming"); size: 30; strong: true; color: "#ffffff" }
        }
        // A remote that has just used its arrows has its sensors off.
        RaceSay {
            kit: menu
            visible: menu.game !== null && menu.game.lights > 0 && menu.game.source !== "" && menu.game.now - menu.game.tiltAt > 1
            anchors.horizontalCenter: parent.horizontalCenter; y: Math.round(menu.height*0.66); text: menu.w("shake"); size: 28; style: Text.Outline; styleColor: "#000000"
        }
        // The lights.
        RaceSay {
            id: lamp; kit: menu
            readonly property real since: menu.game ? menu.game.now - menu.game.goAt : 9
            visible: since < 1 && menu.game !== null && menu.game.lights < 4
            anchors.horizontalCenter: parent.horizontalCenter; y: Math.round(menu.height*0.42)
            text: menu.game && menu.game.lights > 0 ? String(menu.game.lights) : menu.w("go"); size: 190; strong: true; color: since < 0 ? "#ffffff" : menu.accent; style: Text.Outline; styleColor: "#000000"
        }
    }
}
