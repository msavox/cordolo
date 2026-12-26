"""The cut themes: Volt is the theme with none saved, the title's face is a
setting shown only in a cut theme with three values, the tag above the name
counts the places, and the lines round the screen's edge are drawn only there."""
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
 # No theme saved, or one that is not known: Volt, with the squared title.
 ok(js('shell.validSettings({}).theme')=='copland_dark' and js('shell.validSettings({theme:"nope"}).theme')=='copland_dark')
 ok(js('shell.validSettings({theme:"default"}).theme')=='default','a saved theme is kept')
 ok(js('shell.validSettings({}).cutTitle')=='michroma' and js('shell.validSettings({cutTitle:"x"}).cutTitle')=='michroma')
 for f in ['michroma','chakra','inter']:ok(js('shell.validSettings({cutTitle:"%s"}).cutTitle'%f)==f)
 # The three faces are loaded and differ.
 scene(settings={'theme':'cut_volt','motion':False,'lang':'en'});ok(js('shell.cut'))
 fonts=set()
 for f in ['michroma','chakra','inter']:
  js('shell.settings=shell.validSettings({theme:"cut_volt",motion:false,cutTitle:"%s"})'%f);rp.wait(60);fonts.add(js('shell.titleFont'))
 ok(len(fonts)==3,fonts)
 # The setting: in a cut theme only, after the theme, three values; OK on one keeps it.
 scene(page='settings',setting='cutTitle',settings={'theme':'cut_volt','motion':False,'lang':'en'})
 ok(js('shell.valueKey')=='cutTitle',js('shell.valueKey'));ok(js('shell.optionsFor("cutTitle").map(function(o){return o.id;})')==['michroma','chakra','inter'])
 ok(js('shell.t("set_cut_title")')=='Title font')
 js('shell.ready=true');root.focusPanel();rp.wait(50)
 key(Qt.Key_Return);ok(js('shell.pane')==1,'OK opens the values')
 key(Qt.Key_Down);key(Qt.Key_Return);rp.wait(100);ok(js('shell.settings.cutTitle')=='chakra',js('shell.settings.cutTitle'))
 ok(js('shell.settingKeys.indexOf("cutTitle")')==js('shell.settingKeys.indexOf("theme")')+1,'right after the theme')
 scene(page='settings',setting='theme',settings={'theme':'default','motion':False,'lang':'en'})
 ok(not js('shell.cut') and js('shell.settingKeys.indexOf("cutTitle")')==-1,'not offered in a rounded theme')
 # The tag counts the places of the row; the edge lines exist only in a cut theme.
 scene(selected=4,settings={'theme':'cut_ice','motion':False,'tv':True,'lang':'en'})
 ok(js('shell.placesCount')==js('shell.favSlots+shell.sourceCount+shell.homeActions.length') and js('shell.two(shell.selected+1)')=='05')
 tag=items('cutTag');ok(len(tag)==1 and tag[0].isVisible());ok(len(items('edgeDash'))==12)
 # Animations off: the pulse is at rest and the lines stand still.
 a=js('shell.edgePhase');js('shell.selected=2');rp.wait(300);ok(js('shell.cutPulse')==1 and js('shell.edgePhase')==a)
 # Animations on: the lines move, the pulse runs and comes to rest.
 js('shell.settings=shell.validSettings({theme:"cut_ice",motion:true})');rp.wait(300);b=js('shell.edgePhase');rp.wait(300);ok(js('shell.edgePhase')!=b)
 js('shell.selected=3');rp.wait(120);ok(0<js('shell.cutPulse')<1,js('shell.cutPulse'));rp.wait(700);ok(js('shell.cutPulse')==1)
 # The lit length is the same all round the lap, and every piece is on the screen.
 for i in range(0,200):
  js('shell.settings=shell.validSettings({theme:"cut_ice",motion:false})') if i==0 else None
  js('shell.edgePhase=%s'%(i/200.0))
  segs=js('(function(){var o=[];for(var d=0;d<3;d++)for(var k=0;k<4;k++)o.push(shell.edgeSeg(d,k));return o;})()')
  tot=sum(max(g[2],g[3]) for g in segs if g[2]>0 and g[3]>0)
  ok(abs(tot-3*js('shell.edgeLength'))<=4,(i,tot))
  ok(all(g[0]>=0 and g[1]>=0 and g[0]+g[2]<=1920 and g[1]+g[3]<=1080 for g in segs),(i,segs))
 scene(settings={'theme':'default','motion':False,'lang':'en'});ok(len(items('edgeDash'))==0 and not items('cutTag')[0].isVisible())
print('PASS cut themes: %d checks'%count)
