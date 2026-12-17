// Lines of a number, a name and a value: arrivals, points, records.
import QtQuick 2.6

Column {
    id: table
    property var kit: null
    property string head: ""
    property var rows: []
    property bool small: false
    readonly property real u: kit ? kit.u : 1
    spacing: Math.round((small ? 10 : 18)*u)
    RaceSay { kit: table.kit; visible: table.head !== ""; text: table.head; size: 22; color: table.kit ? table.kit.accent : "#ffffff"; room: table.width }
    Repeater {
        model: table.rows
        Item {
            width: table.width; height: Math.round((table.small ? 34 : 58)*table.u)
            readonly property color ink: modelData.mine ? "#ffffff" : "#b8b8b8"
            Rectangle { visible: modelData.mine && !table.small; x: -Math.round(18*table.u); width: Math.round(6*table.u); height: parent.height; color: table.kit ? table.kit.accent : "#ffffff" }
            RaceSay { id: number; kit: table.kit; anchors.verticalCenter: parent.verticalCenter; text: modelData.n; size: table.small ? 22 : 32; color: parent.ink }
            RaceSay { kit: table.kit; x: Math.round((table.small ? 34 : 62)*table.u); anchors.verticalCenter: parent.verticalCenter; text: modelData.name; size: table.small ? 22 : 32; strong: modelData.mine; color: parent.ink; room: Math.max(1, value.x - x - 12*table.u) }
            RaceSay { id: value; kit: table.kit; x: parent.width - width; anchors.verticalCenter: parent.verticalCenter; text: modelData.value; size: table.small ? 22 : 30; color: parent.ink }
        }
    }
}
