"""The Copland theme: its colours and relief, and nothing of it in the other themes."""
import importlib.util,json,tempfile
from pathlib import Path
from PySide6.QtCore import Qt,QUrl,QCoreApplication,QEvent
from PySide6.QtGui import QGuiApplication,QKeyEvent
from PySide6.QtQuick import QQuickView
ROOT=Path(__file__).resolve().parents[1]
s=importlib.util.spec_from_file_location('render',ROOT/'tools/render-panel.py');rp=importlib.util.module_from_spec(s);s.loader.exec_module(rp)
app=QGuiApplication([])
count=0
def ok(cond,msg=''):
 global count
 assert cond,msg;count+=1
with tempfile.TemporaryDirectory() as tmp:
 d=Path(tmp);rp.panel(d);p=d/'FavouriteStore.qml';p.write_text(p.read_text().replace('rawinLauncher','cutThemesTest'))
 main=(rp.MAIN%(1920,1080)).rstrip()[:-1]+'function evaluate(code) { return JSON.stringify(eval(code)) || "null"; } }'
 (d/'main.qml').write_text(main);v=QQuickView();v.engine().setOfflineStoragePath(str(d/'storage'));v.setSource(QUrl.fromLocalFile(str(d/'main.qml')));assert v.status()==QQuickView.Ready,v.errors();v.show();rp.wait(500)
 root=v.rootObject()
 def js(code):return json.loads(root.evaluate(code))
 def key(code):
  QCoreApplication.sendEvent(v,QKeyEvent(QEvent.KeyPress,code,Qt.NoModifier,'',False,1));rp.wait(20)
  QCoreApplication.sendEvent(v,QKeyEvent(QEvent.KeyRelease,code,Qt.NoModifier,'',False,1));rp.wait(40)
 def items(prefix):
  out=[];stack=[root]
  while stack:
   o=stack.pop()
   if o.objectName().startswith(prefix):out.append(o)
   stack.extend(o.childItems())
  return out
 def scene(**k):
  k.setdefault('favs',[x[0] for x in rp.APPS[:3]]);k.setdefault('inputs',rp.inputs(rp.INPUTS));k.setdefault('page','home')
  root.scene(json.dumps(k));rp.wait(200)
 scene(settings={'theme':'copland','motion':False,'lang':'it'})
 ok(js('shell.platinum') and not js('shell.cut') and js('shell.t("theme_copland")')=='Copland')
 ok(js('shell.validSettings({theme:"copland"}).theme')=='copland','a saved Copland is kept')
 # Every colour the other themes have is there too: a missing one is an error in QML.
 mine=set(js('Object.keys(shell.theme)'))
 scene(settings={'theme':'lime','motion':False});ok(set(js('Object.keys(shell.theme)'))<=mine)
 scene(settings={'theme':'copland','motion':False,'lang':'it'})
 # Three favourites, the inputs, the shortcuts and the bar at the top have a relief; the focused one is lit.
 n=len([o for o in items('relief') if o.isVisible()]);ok(n>=8,n)
 lit=[o for o in items('relief') if o.isVisible() and o.property('lit')];ok(len(lit)==1,len(lit))
 ok(js('shell.barText')!=js('shell.theme.text') and js('shell.round(18)')==js('shell.px(5)') and js('shell.tileCorner(100,true)')==js('shell.px(5)'))
 ok(not js('shell.macFace') and js('shell.fontName')==js('shell.titleFont'),'no Charcoal file: Inter')
 # Copland Dark: the same shapes and names of colours, dark faces with light text.
 scene(settings={'theme':'copland_dark','motion':False,'lang':'it'})
 ok(js('shell.platinum') and set(js('Object.keys(shell.theme)'))==mine and js('shell.chip')=='#3c3c3c' and js('shell.ink')=='#f0f0f0')
 ok(js('shell.t("theme_copland_dark")')=='Copland scuro')
 # One menu bar across the top, with the mark, the weather and the status in it.
 bar=items('menuBar')[0];mark=items('coplandMark')[0];chips=[mark,items('weatherChip')[0],items('statusChip')[0]]
 ok(bar.isVisible() and bar.y()==0 and bar.width()==js('shell.width') and all(0<=c.y() and c.y()+c.height()<=bar.height() for c in chips))
 ok(mark.isVisible() and chips[1].x()>=mark.x()+mark.width() and chips[2].x()>=chips[1].x()+chips[1].width())
 saver=(ROOT/'ui/Saver.qml').read_text();names=__import__('re').findall(r'"([\w-]+)"',saver[saver.index('var pictures'):saver.index('function pick')])
 ok(len(names)>=30 and {n+'.png' for n in names}|{'mark.png'}=={f.name for f in (ROOT/'ui/copland').iterdir()})
 # The other themes keep their shapes and colours.
 for name in ['default','cut_volt','amoled','cobalt']:
  scene(settings={'theme':name,'motion':False,'lang':'en'})
  ok(not js('shell.platinum') and len(items('relief'))==0 and not items('menuBar')[0].isVisible(),name)
  ok(js('shell.barText')==js('shell.theme.text') and js('shell.chipAccent')==js('shell.theme.ring') and js('shell.edgeWidth')==1 and js('shell.round(18)')==js('shell.px(18)'),name)
print('PASS copland theme: %d checks'%count)
