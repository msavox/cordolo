// A circuit seen from above, as one closed line.
import QtQuick 2.6
import "Race.js" as Race

Canvas {
    id: road
    property string course: ""          // its id in Race.js
    property color ink: "#ffffff"
    property color startInk: "#ffffff"
    property real line: 5
    readonly property var dots: course === "" ? [] : Race.outline(Race.circuit(course))
    readonly property real lap: course === "" ? 1 : Race.circuit(course).lap
    readonly property real k: Math.max(0, Math.min((width - 4*line)/1.6, height - 4*line))
    readonly property real left_: (width - 1.6*k)/2
    readonly property real top_: (height - k)/2
    readonly property real around: { var s = 0; for (var i=0; i<dots.length; i++) s += side(i); return s; }
    function side(i) { var a = dots[i], b = dots[(i + 1) % dots.length]; return Math.sqrt((b[0] - a[0])*(b[0] - a[0]) + (b[1] - a[1])*(b[1] - a[1])); }
    // Where a ship is that has driven so far, in this item.
    function spot(driven) {
        if (!dots.length) return [0, 0];
        var at = ((driven % lap) + lap) % lap/lap*around, i = 0;
        while (i < dots.length - 1 && at > side(i)) { at -= side(i); i++; }
        var a = dots[i], b = dots[(i + 1) % dots.length], f = Math.min(1, at/Math.max(0.0001, side(i)));
        return [left_ + k*(a[0] + (b[0] - a[0])*f), top_ + k*(a[1] + (b[1] - a[1])*f)];
    }
    onDotsChanged: requestPaint()
    onInkChanged: requestPaint()
    onKChanged: requestPaint()
    onPaint: {
        var c = getContext("2d"), i;
        c.reset();
        if (!dots.length) return;
        c.lineJoin = "miter"; c.lineWidth = line; c.strokeStyle = ink;
        c.beginPath();
        for (i=0; i<dots.length; i++) { if (i) c.lineTo(left_ + k*dots[i][0], top_ + k*dots[i][1]); else c.moveTo(left_ + k*dots[i][0], top_ + k*dots[i][1]); }
        c.closePath(); c.stroke();
        // The line it starts from: the first side is level.
        c.strokeStyle = startInk; c.beginPath(); c.moveTo(left_ + k*dots[0][0], top_ + k*dots[0][1] - 2*line); c.lineTo(left_ + k*dots[0][0], top_ + k*dots[0][1] + 2*line); c.stroke();
    }
}
