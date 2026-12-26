import QtQuick 2.6
// The screensaver, as a Mac of the nineties might have had it: things from a
// desk, drawn in big pixels, cross the night at three depths, and a small
// Platinum window with the time bounces about among them. They are pictures of
// 32 by 32 that only move, so it costs the TV little; all of it moves, so nothing stays lit in one place on an OLED. The panel starts it,
// ends it and hands it what it shows (Launcher.qml, saverView).
Rectangle {
    id: saver
    color: "#000000"
    property string fontName: ""
    property bool heavy: false          // the face has no weight of its own: bold
    property string clock: ""
    property string day: ""
    readonly property real u: Math.max(0.1, Math.min(width/1920, height/1080))

    // In copland/: Copland's own icons, and mac-...: the classic Mac's.
    readonly property var pictures: ["mac-trash", "mac-trash-full", "mac-folder", "mac-folder-open", "mac-folder-documents", "mac-folder-music",
        "mac-floppy", "mac-cd", "mac-disk", "mac-search", "mac-help", "mac-writing", "mac-calculator", "mac-rescue", "mac-disk-tools",
        "computer", "compact", "tower", "terminal", "calendar", "alarm", "film", "card",
        "balloon", "letter", "lens", "notebook", "record", "tv", "chart", "sheet", "eye", "pen", "write"]
    function pick() { return "copland/" + pictures[Math.floor(Math.random()*pictures.length)] + ".png"; }

    // Stars: two of them go out and come up elsewhere every second.
    Repeater {
        id: stars
        model: 36
        Rectangle {
            width: Math.max(1, Math.round((index % 4 === 0 ? 3 : 2)*saver.u)); height: width
            color: index % 5 === 0 ? "#9999ff" : "#808080"
            function place() { x = Math.floor(Math.random()*saver.width); y = Math.floor(Math.random()*saver.height); }
            Component.onCompleted: place()
        }
    }
    onWidthChanged: scatter()
    onHeightChanged: scatter()
    function scatter() { for (var i = 0; i < stars.count; i++) if (stars.itemAt(i)) stars.itemAt(i).place(); }
    Timer { interval: 500; repeat: true; running: true; onTriggered: stars.itemAt(Math.floor(Math.random()*stars.count)).place() }

    // Far ones first, so that near ones pass in front.
    Repeater {
        id: flock
        model: 11
        Image {
            id: thing
            objectName: "saverThing"
            readonly property int depth: index < 5 ? 2 : index < 9 ? 4 : 6     // screen pixels to one of the drawing
            width: 32*Math.max(1, Math.round(depth*saver.u)); height: width; smooth: false
            opacity: depth === 2 ? 0.55 : depth === 4 ? 0.8 : 1
            // From the left edge, or for the first ones from anywhere, to the right and a little up.
            function launch(first) {
                if (saver.width <= 0) return;
                source = saver.pick();
                var from = first ? Math.random()*saver.width : -width, way = saver.width - from, y0 = Math.random()*saver.height*1.3 - (first ? 0 : height*0.5);
                goX.from = from; goX.to = saver.width;
                goY.from = y0; goY.to = y0 - way*0.3;
                go.span = Math.round(way/(saver.u*(14 + 14*depth))*1000);
                go.restart();
            }
            ParallelAnimation {
                id: go
                property int span: 1000
                onStopped: again.restart()
                NumberAnimation { id: goX; target: thing; property: "x"; duration: go.span }
                NumberAnimation { id: goY; target: thing; property: "y"; duration: go.span }
            }
            Timer { id: again; interval: 200; onTriggered: if (!go.running) thing.launch(false) }
            Component.onCompleted: launch(true)
        }
    }

    // The time, in a Platinum window that bounces off the edges.
    Item {
        id: face
        objectName: "saverFace"
        readonly property int t: Math.max(1, Math.round(2*saver.u))
        width: Math.round(Math.max(time.width + 90*saver.u, title.width + 130*saver.u)); height: bar.height + time.height + Math.round(34*saver.u)
        property real dx: 1
        property real dy: 1
        Timer {
            interval: 33; repeat: true; running: true
            onTriggered: {
                var step = 1.6*saver.u, right = saver.width - face.width, low = saver.height - face.height;
                face.x = Math.max(0, Math.min(right, face.x + face.dx*step)); face.y = Math.max(0, Math.min(low, face.y + face.dy*step*0.62));
                if (face.x <= 0) face.dx = 1; else if (face.x >= right) face.dx = -1;
                if (face.y <= 0) face.dy = 1; else if (face.y >= low) face.dy = -1;
            }
        }
        Component.onCompleted: { x = Math.random()*Math.max(0, saver.width - width); y = Math.random()*Math.max(0, saver.height - height); dx = Math.random() < 0.5 ? -1 : 1; dy = Math.random() < 0.5 ? -1 : 1; }
        // The outline, the relief, the face.
        Rectangle { anchors.fill: parent; color: "#555555" }
        Rectangle { anchors.fill: parent; anchors.margins: face.t; color: "#888888" }
        Rectangle { x: face.t; y: face.t; width: parent.width - 3*face.t; height: parent.height - 3*face.t; color: "#e6e6e6" }
        Rectangle { anchors.fill: parent; anchors.margins: 2*face.t; color: "#bbbbbb" }
        Item {
            id: bar
            x: 2*face.t; y: 2*face.t; width: parent.width - 4*face.t; height: Math.round(title.height + 10*saver.u)
            Column {
                anchors.centerIn: parent; spacing: face.t
                Repeater { model: 6; Rectangle { width: bar.width - 8*face.t; height: face.t; color: "#777777" } }
            }
            Rectangle { anchors.centerIn: parent; width: title.width + Math.round(24*saver.u); height: parent.height; color: "#bbbbbb" }
            Text { id: title; anchors.centerIn: parent; text: saver.day; font.family: saver.fontName; font.bold: saver.heavy; font.pixelSize: Math.max(1, Math.round(22*saver.u)); color: "#000000" }
        }
        // The well the time stands in.
        Rectangle {
            x: 5*face.t; y: bar.y + bar.height; width: parent.width - 10*face.t; height: parent.height - y - 5*face.t; color: "#000000"
            Text { id: time; anchors.centerIn: parent; text: saver.clock; font.family: saver.fontName; font.bold: saver.heavy; font.pixelSize: Math.max(1, Math.round(92*saver.u)); color: "#9999ff" }
        }
    }
}
