"""Dark screen: black over everything, ended by the release of any button or a
click, which closes the panel; HOME closes it too; the timeout leaves it be."""
import importlib.util,json,tempfile
from pathlib import Path
from PySide6.QtCore import QObject,QUrl,QPoint,Qt
from PySide6.QtGui import QColor,QGuiApplication
from PySide6.QtQuick import QQuickView
from PySide6.QtTest import QTest
ROOT=Path(__file__).resolve().parents[1]
s=importlib.util.spec_from_file_location('render',ROOT/'tools/render-panel.py');rp=importlib.util.module_from_spec(s);s.loader.exec_module(rp)
app=QGuiApplication([])
count=0
def ok(cond,msg=''):
 global count
 assert cond,msg;count+=1
for W,H in [(1920,1080),(1280,720)]:
 with tempfile.TemporaryDirectory() as tmp:
  d=Path(tmp);rp.panel(d);p=d/'FavouriteStore.qml';p.write_text(p.read_text().replace('rawinLauncher','darkScreenTest'))
  main=(rp.MAIN%(W,H)).rstrip()[:-1]+'''
   property int closes: 0
   property int timeouts: 0
   Connections { target: shell
     function onCloseRequested() { closes++; shell.foreground = false; }
     function onTimeoutRequested() { timeouts++; } }
   function panel_visible() { return shell.children.some(function(c) { return c.lift !== undefined && c.visible; }); }
   function evaluate(code) { return JSON.stringify(eval(code)) || "null"; } }'''
  (d/'main.qml').write_text(main);v=QQuickView();v.engine().setOfflineStoragePath(str(d/'storage'));v.setSource(QUrl.fromLocalFile(str(d/'main.qml')));assert v.status()==QQuickView.Ready,v.errors();v.show();rp.wait(150);root=v.rootObject()
  def js(code):return json.loads(root.evaluate(code))
  def scene(page='home',**settings):
   js('shell.foreground=false');rp.wait(350);js('shell.foreground=true')
   root.scene(json.dumps(dict(page=page,favs=[x[0] for x in rp.APPS[:7]],inputs=rp.inputs(rp.INPUTS),settings=dict({'lang':'en','motion':False},**settings))));js('shell.ready=true');js('closes=0');js('timeouts=0');root.focusPanel();rp.wait(60)
  def black():
   img=v.grabWindow()
   return all(img.pixelColor(x,y)==QColor(0,0,0) for x in range(0,img.width(),37) for y in range(0,img.height(),29))
  # The tile: always on the System page, on the Home row only once switched on.
  scene();ok('dark' in js('shell.tools.map(function(x){return x.action||"";})'))
  ok('dark' not in js('shell.homeActions.map(function(x){return x.action;})'))
  js('shell.toggleCheck("homeShortcuts","dark")');ok(js('shell.homeActions.map(function(x){return x.action;})')==['apps','inputs','dark','system'])
  js('shell.removeHomeAction(2)');ok(js('shell.settings.homeDark') is False and js('closes')==0)
  # OK on it: the whole screen black once the line has gone; nothing is closed.
  scene(homeDark=True);js('shell.selected=shell.actionStart+2');ok(not black())
  QTest.keyClick(v,Qt.Key_Return);rp.wait(350);ok(js('shell.dark') and js('closes')==0)
  hint=root.findChild(QObject,'darkHint');ok(hint.property('opacity')==1 and 'any button' in hint.property('text'));rp.wait(3000);ok(hint.property('opacity')==0 and black(),'all black')
  # Any button: nothing on the press, the panel closes on the release.
  for key in (Qt.Key_Left,Qt.Key_Return,461,405,Qt.Key_5):
   scene();js('shell.startDark()');rp.wait(560);at=js('shell.selected')
   QTest.keyPress(v,Qt.Key(key));ok(js('shell.dark') and js('closes')==0,key)
   QTest.keyRelease(v,Qt.Key(key));ok(js('closes')==1 and js('shell.selected')==at,key)
   rp.wait(300);ok(not js('shell.dark'),key)
  # The bar never shows on the way out.
  scene(motion=True);js('shell.startDark()');rp.wait(600);js('shell.endDark()');ok(js('shell.dark') and not js('shell.foreground') and js('panel_visible()') is False)
  # The tail of the press that started it does not end it.
  scene();js('shell.startDark()');QTest.keyClick(v,Qt.Key_Return);ok(js('shell.dark') and js('closes')==0)
  # HOME closes; a click closes; opened again there is no black left.
  js('shell.foregroundSince=0');QTest.keyClick(v,Qt.Key_Super_L);ok(js('closes')==1)
  scene();js('shell.startDark()');rp.wait(560);QTest.mouseClick(v,Qt.LeftButton,Qt.NoModifier,QPoint(W//2,H//3));ok(js('closes')==1)
  scene();ok(not js('shell.dark') and not black())
  # "Hide after" does not end it.
  scene(timeout=3);js('shell.startDark()');rp.wait(3300);ok(js('timeouts')==0 and js('shell.dark'))
  scene(timeout=3);rp.wait(3300);ok(js('timeouts')==1)
  v.close()
print('ok',count)
