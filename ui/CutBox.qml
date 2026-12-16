import QtQuick 2.6
// A box with its top left and bottom right corners cut at 45 degrees, for the
// themes whose shape is "cut". Built from rectangles that do not overlap, so
// a translucent colour stays even; edge > 0 adds an outline of that width.
Item {
    id: box
    property color color: "#000000"
    property color edgeColor: "transparent"
    property int edge: 0
    // Its rectangles exist only while this is true: a tile has boxes for its
    // focus and for the cut themes, most of them unused at any moment.
    property bool built: true
    property int cut: Math.round(Math.min(width, height)*0.24)

    Loader { anchors.fill: parent; active: box.built && box.edge > 0; sourceComponent: shape; onLoaded: { item.fill = Qt.binding(function() { return box.edgeColor; }); item.c = Qt.binding(function() { return box.cut; }); } }
    Loader {
        anchors.fill: parent; anchors.margins: box.edge; active: box.built; sourceComponent: shape
        onLoaded: { item.fill = Qt.binding(function() { return box.color; }); item.c = Qt.binding(function() { return Math.max(0, box.cut - Math.round(box.edge*0.586)); }); }
    }
    Component {
        id: shape
        Item {
            id: s
            property color fill: "#000000"
            property int c: 0
            // Whole pixels: a box of a fractional size would leave a seam at the cut.
            readonly property int w: Math.round(width)
            readonly property int h: Math.round(height)
            Rectangle { x: s.c; width: s.w - s.c; height: s.c; color: s.fill }
            Rectangle { y: s.c; width: s.w; height: Math.max(0, s.h - 2*s.c); color: s.fill }
            Rectangle { y: s.h - s.c; width: s.w - s.c; height: s.c; color: s.fill }
            // The two cut corners: the half of a turned square that falls inside each corner cell.
            Item {
                width: s.c; height: s.c; clip: true
                Rectangle { width: s.c*1.41421; height: width; x: s.c - width/2; y: s.c - width/2; rotation: 45; antialiasing: true; color: s.fill }
            }
            Item {
                x: s.w - s.c; y: s.h - s.c; width: s.c; height: s.c; clip: true
                Rectangle { width: s.c*1.41421; height: width; x: -width/2; y: -width/2; rotation: 45; antialiasing: true; color: s.fill }
            }
        }
    }
}
