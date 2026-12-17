#!/usr/bin/env python3
"""Draws ui/race.png, the icon of Cordolo Race: a wireframe ship over its road.

Needs PySide6, as the other render tools do:  QT_QPA_PLATFORM=offscreen python3 tools/race-icon.py
"""
import math, pathlib
from PySide6.QtCore import QPointF, Qt
from PySide6.QtGui import QBrush, QColor, QImage, QPainter, QPen, QPolygonF
ROOT = pathlib.Path(__file__).resolve().parents[1]
W = 1024
EYE, PITCH, YAW, F = (2.6, 4.3, -9.2), math.radians(21), math.radians(-15), 2.0


def project(p):
    x, y, z = p[0] - EYE[0], p[1] - EYE[1], p[2] - EYE[2]
    x, z = x*math.cos(YAW) - z*math.sin(YAW), x*math.sin(YAW) + z*math.cos(YAW)
    y, z = y*math.cos(PITCH) + z*math.sin(PITCH), -y*math.sin(PITCH) + z*math.cos(PITCH)
    z = max(z, 0.4)
    return W*0.57 + x/z*F*W/2, W*0.45 - y/z*F*W/2, z


faces = []      # (distance, points, fill, stroke, width)


def face(points, fill, stroke="#ffd60a", width=9):
    q = [project(p) for p in points]
    faces.append((sum(p[2] for p in q)/len(q), q, fill, stroke, width))


def hull(x, y, rings, sides=8, glow=True):
    """Rings (z, half width, half height, rise) from the tail to the nose."""
    def ring(r):
        z, w, h, up = r
        return [(x + w*math.cos(math.pi/sides + i*2*math.pi/sides), y + up + h*math.sin(math.pi/sides + i*2*math.pi/sides), z) for i in range(sides)]
    for a, b in zip(rings, rings[1:]):
        p, q = ring(a), ring(b)
        for i in range(sides):
            j = (i + 1) % sides
            face([p[i], p[j], q[j], q[i]], "#151200")
    tail = ring(rings[0])
    face(tail, "#ffd60a" if glow else "#151200", "#fff3b0", 10)


def slab(points, t=0.1):
    face(points, "#2a2300")


hull(0, 0.5, [(-2.2, 1.0, 0.55, 0), (-0.6, 1.1, 0.7, 0.05), (1.4, 0.75, 0.5, 0), (3.6, 0.12, 0.12, -0.15)])
for s in (-1, 1):
    hull(s*2.35, 0.25, [(-3.0, 0.62, 0.62, 0), (-0.8, 0.66, 0.66, 0), (2.2, 0.42, 0.42, 0), (5.0, 0.06, 0.06, -0.1)])
    slab([(s*0.95, 0.55, -1.2), (s*1.8, 0.4, -1.6), (s*1.8, 0.4, 0.8), (s*0.85, 0.55, 1.0)])
    slab([(s*2.35, 0.85, -2.6), (s*2.75, 2.2, -3.3), (s*2.75, 2.2, -2.3), (s*2.35, 0.85, -0.2)])

image = QImage(W, W, QImage.Format_RGB32)
image.fill(QColor("#07080a"))
paint = QPainter(image)
paint.setRenderHint(QPainter.Antialiasing)


def line(a, b, colour, width):
    p, q = project(a), project(b)
    paint.setPen(QPen(QColor(colour), width, Qt.SolidLine, Qt.RoundCap))
    paint.drawLine(QPointF(p[0], p[1]), QPointF(q[0], q[1]))


for i in range(0, 26):
    z = -5 + i*i*0.18 + i*1.6
    line((-6.5, -1.3, z), (6.5, -1.3, z), "#5b6675", max(2, 7 - i*0.35))
for x in (-3.25, 0, 3.25):
    line((x, -1.3, -5), (x, -1.3, 150), "#5b6675", 5)
for s in (-1, 1):
    line((s*6.5, -1.3, -5), (s*6.5, -1.3, 150), "#ffd60a", 10)
for d, q, fill, stroke, width in sorted(faces, key=lambda f: -f[0]):
    paint.setPen(QPen(QColor(stroke), width, Qt.SolidLine, Qt.RoundCap, Qt.RoundJoin))
    paint.setBrush(QBrush(QColor(fill)))
    paint.drawPolygon(QPolygonF([QPointF(p[0], p[1]) for p in q]))
paint.end()
image.scaled(320, 320, Qt.KeepAspectRatio, Qt.SmoothTransformation).save(str(ROOT/"ui/race.png"))
