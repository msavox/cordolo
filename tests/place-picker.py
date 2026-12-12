"""The weather place typed on the TV: OK on Weather place opens the letter grid,
the arrows and OK type, erase and move between the keys, the actions and the
places found, BACK steps out, and the pointer's click does what OK does."""
import importlib.util,json,tempfile
from pathlib import Path
from PySide6.QtCore import Qt,QUrl,QCoreApplication,QEvent,QPointF,QPoint
from PySide6.QtGui import QGuiApplication,QKeyEvent
from PySide6.QtQuick import QQuickView,QQuickItem
from PySide6.QtTest import QTest
ROOT=Path(__file__).resolve().parents[1]
s=importlib.util.spec_from_file_location('render',ROOT/'tools/render-panel.py');rp=importlib.util.module_from_spec(s);s.loader.exec_module(rp)
app=QGuiApplication([])
count=0
def ok(cond,msg=''):
 global count
 assert cond,msg;count+=1
with tempfile.TemporaryDirectory() as tmp:
 d=Path(tmp);rp.panel(d);p=d/'FavouriteStore.qml';p.write_text(p.read_text().replace('rawinLauncher','placePickerTest'))
 main=(rp.MAIN%(1920,1080)).rstrip()[:-1]+'function evaluate(code) { return JSON.stringify(eval(code)) || "null"; } }'
 (d/'main.qml').write_text(main);v=QQuickView();v.engine().setOfflineStoragePath(str(d/'storage'));v.setSource(QUrl.fromLocalFile(str(d/'main.qml')));assert v.status()==QQuickView.Ready,v.errors();v.show();rp.wait(500)
 root=v.rootObject()
 def js(code):return json.loads(root.evaluate(code))
 def key(code):
  QCoreApplication.sendEvent(v,QKeyEvent(QEvent.KeyPress,code,Qt.NoModifier,'',False,1));rp.wait(20)
  QCoreApplication.sendEvent(v,QKeyEvent(QEvent.KeyRelease,code,Qt.NoModifier,'',False,1));rp.wait(40)
 def find(name):
  stack=[root]
  while stack:
   o=stack.pop()
   if o.objectName()==name:return o
   stack.extend(o.childItems())
 root.scene(json.dumps({'favs':[],'inputs':rp.inputs(rp.INPUTS),'settings':{'lang':'en','motion':False,'weather':True},'page':'settings','setting':'place'}));rp.wait(200)
 root.focusPanel();js('shell.ready=true');rp.wait(50)
 ok(js('shell.valueKey')=='place' and not js('shell.placePicker'))
 # The pane says how, and OK on the row opens the grid on the first letter.
 ok('OK' in js('shell.t("place_ok_hint")'))
 key(Qt.Key_Return);ok(js('shell.placePicker') and js('shell.placeKeyIndex')==0 and js('shell.placeQuery')=='' and find('placePopup').isVisible())
 # Typing: T (row 1, column 9), O, R; a space; erase it.
 key(Qt.Key_Down);ok(js('shell.placeKeyIndex')==10)
 key(Qt.Key_Left);ok(js('shell.placeKeyIndex')==19,'the row wraps')
 key(Qt.Key_Return);ok(js('shell.placeQuery')=='T')
 js('shell.placeKeyIndex=14');key(Qt.Key_Return);js('shell.placeKeyIndex=17');key(Qt.Key_Return);ok(js('shell.placeQuery')=='TOR')
 js('shell.placeKeyIndex=28');key(Qt.Key_Return);ok(js('shell.placeQuery')=='TOR ')
 key(Qt.Key_Right);ok(js('shell.placeKeys[shell.placeKeyIndex]')=='back');key(Qt.Key_Return);ok(js('shell.placeQuery')=='TOR')
 # Down from the last row reaches the actions; Up goes back to a letter.
 key(Qt.Key_Down);ok(js('shell.placeKeys[shell.placeKeyIndex]')=='close')
 key(Qt.Key_Left);key(Qt.Key_Left);ok(js('shell.placeKeys[shell.placeKeyIndex]')=='search')
 key(Qt.Key_Left);ok(js('shell.placeKeyIndex')==30,'no wrap on the actions')
 key(Qt.Key_Up);ok(js('shell.placeKeyIndex')==21);key(Qt.Key_Down);ok(js('shell.placeKeyIndex')==30)
 key(Qt.Key_Down);ok(js('shell.placeKeyIndex')==30 and js('shell.placeResultIndex')==-1,'nothing found yet: Down stays')
 # Search with no server: it says so, and the letters still work.
 key(Qt.Key_Return);ok(js('shell.placeNote') in ('searching','failed'));rp.wait(600);ok(js('shell.placeNote')=='failed')
 # The places found: Down enters them, Up leaves from the first, BACK leaves from any.
 js('shell.placeResults=[{name:"Torino",detail:"Piemonte, Italia",lat:45.07,lon:7.69},{name:"Torino di Sangro",detail:"Abruzzo, Italia",lat:42.19,lon:14.54}];shell.placeNote=""');rp.wait(50)
 key(Qt.Key_Down);ok(js('shell.placeResultIndex')==0)
 key(Qt.Key_Down);key(Qt.Key_Down);ok(js('shell.placeResultIndex')==1,'stops at the last')
 key(Qt.Key_Up);key(Qt.Key_Up);ok(js('shell.placeResultIndex')==-1 and js('shell.placeKeyIndex')==30)
 key(Qt.Key_Down);key(Qt.Key_Escape);ok(js('shell.placeResultIndex')==-1 and js('shell.placePicker'),'BACK on a result: back to the keys')
 # The pointer: a click on a letter types it, on a place chooses it, outside the card closes.
 def click(name):
  o=find(name);c=o.mapToScene(QPointF(o.width()/2,o.height()/2));QTest.mouseClick(v,Qt.LeftButton,Qt.NoModifier,QPoint(int(c.x()),int(c.y())));rp.wait(60)
 click('placeKey8');ok(js('shell.placeQuery')=='TORI' and js('shell.placeKeyIndex')==8)
 click('placeKey29');ok(js('shell.placeQuery')=='TOR')
 click('placeResult1');rp.wait(600);ok(js('shell.placeNote')=='failed' and js('shell.placePicker'),'no server: the choice is not saved and the grid stays')
 QTest.mouseClick(v,Qt.LeftButton,Qt.NoModifier,QPoint(20,20));rp.wait(60);ok(not js('shell.placePicker'),'a click outside closes')
 # BACK on the keys closes; the menu is where it was.
 key(Qt.Key_Return);ok(js('shell.placePicker') and js('shell.placeQuery')=='');key(Qt.Key_Escape);ok(not js('shell.placePicker') and js('shell.page')=='settings' and js('shell.valueKey')=='place')
 # Every language has the texts.
 langs=[o for o in js('shell.optionsFor("lang").map(function(o){return o.id;})') if o!='system'];ok(len(langs)==10,langs)
 for l in langs:
  js('shell.settings=shell.validSettings({lang:"%s"})'%l)
  for k in ['place_type','place_search','place_auto_btn','place_close','place_none','place_failed','place_searching','place_ok_hint','set_weather_left','set_level_row','set_cut_title']:
   ok(js('shell.t("%s")'%k) not in ('',k,None),(l,k,js('shell.t("%s")'%k)))
 js('shell.settings=shell.validSettings({lang:"it"})');ok(js('shell.t("place_search")')=='Cerca')
print('PASS place picker: %d checks'%count)
