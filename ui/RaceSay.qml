// A line of the race's menus, in the theme's face. With room: no wider than that.
import QtQuick 2.6

Text {
    property var kit: null              // RaceMenu.qml
    property real size: 30
    property bool strong: false
    property real room: 0
    font.family: kit && kit.game ? kit.game.fontName : ""
    font.capitalization: kit && kit.game ? kit.game.caps : Font.MixedCase
    font.bold: strong && !!kit && !!kit.game && !kit.game.wideFace
    font.pixelSize: Math.max(1, Math.round(size*(kit ? kit.fu : 1)))
    width: room > 0 ? Math.min(room, implicitWidth) : implicitWidth
    fontSizeMode: room > 0 ? Text.HorizontalFit : Text.FixedSize
    minimumPixelSize: 8
    color: "#ffffff"
}
