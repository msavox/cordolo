"""The quick panel: UP from the Home row, the settings and their values, what
a choice sends, and the picture's values left out for another input."""
import importlib.util,json,tempfile
from pathlib import Path
from PySide6.QtCore import QObject,QUrl,Qt
from PySide6.QtGui import QGuiApplication
from PySide6.QtQuick import QQuickView
from PySide6.QtTest import QTest
ROOT=Path(__file__).resolve().parents[1]
s=importlib.util.spec_from_file_location('render',ROOT/'tools/render-panel.py');rp=importlib.util.module_from_spec(s);s.loader.exec_module(rp)
app=QGuiApplication([])
count=0
def ok(cond,msg=''):
 global count
 assert cond,msg;count+=1
U,D,L,R,OK,BACK=Qt.Key_Up,Qt.Key_Down,Qt.Key_Left,Qt.Key_Right,Qt.Key_Return,Qt.Key_Escape
for W,H in [(1920,1080),(1280,720)]:
 with tempfile.TemporaryDirectory() as tmp:
  d=Path(tmp);rp.panel(d);p=d/'FavouriteStore.qml';p.write_text(p.read_text().replace('rawinLauncher','quickPanelTest'))
  # The setup server's answers, held until the test gives them.
  q=(d/'Launcher.qml').read_text()
  for name,args in (('setupGet','pathname, done'),('setupPost','pathname, body, done')):
   head='    function %s(%s) {\n'%(name,args);assert q.count(head)==1
   q=q.replace(head,head+'        if (pathname === "/quick") { asked.push(%s); answer = done; return; }\n'%('body' if 'body' in args else '"read"'))
  q=q.replace('    property var quickInfo: []\n','    property var quickInfo: []\n    property var asked: []\n    property var answer: null\n')
  (d/'Launcher.qml').write_text(q)
  (d/'main.qml').write_text((rp.MAIN%(W,H)).rstrip()[:-1]+'property int closes: 0\nConnections { target: shell; function onCloseRequested() { closes++; } }\nfunction evaluate(code) { return JSON.stringify(eval(code)) || "null"; } }')
  v=QQuickView();v.engine().setOfflineStoragePath(str(d/'storage'));v.setSource(QUrl.fromLocalFile(str(d/'main.qml')));assert v.status()==QQuickView.Ready,v.errors();v.show();rp.wait(150);root=v.rootObject()
  def js(code):return json.loads(root.evaluate(code))
  def key(*ks):
   for k in ks:QTest.keyClick(v,k);rp.wait(260 if k==OK else 20)
  def home(selected=2,now='com.webos.app.hdmi2',**settings):
   root.scene(json.dumps(dict(page='home',selected=selected,nowId=now,favs=[x[0] for x in rp.APPS[:7]],inputs=rp.inputs(rp.INPUTS),settings=dict({'lang':'en','motion':False},**settings))))
   js('shell.ready=true');js('shell.asked=[]');js('shell.quickBusy=false');root.focusPanel();rp.wait(40)
  def give(items):js('shell.answer(%s)'%json.dumps(items and {'ok':True,'items':items}));rp.wait(30)
  def titles():return js('shell.quickTiles.map(function(x){return x.sub?x.title+"="+x.sub:x.title;})')
  def at():return js('[shell.page,shell.quickKey,shell.selected]')
  # UP opens it and reads; Dark screen is there at once, the rest with the answer; DOWN and BACK return to where the focus was.
  for out in (D,BACK):
   home();key(U);ok(at()==['quick','',0] and js('shell.asked')==['read'] and titles()==['Dark screen'])
   give(rp.QUICK);ok(titles()==['Dark screen','Sleep timer=30 min','Sound output=HDMI ARC','Picture mode=Cinema','Panel light=45'],titles())
   key(out);ok(at()==['home','',2] and js('closes')==0)
  # A setting's values open on the one it has; BACK goes back to the setting.
  home();key(U);give(rp.QUICK);key(R,OK);ok(at()==['quick','sleepTimer',2],at())
  ok(titles()==['Off','10 min','30 min','60 min','90 min','120 min'])
  # OK sends the choice, once, and stays; the answer moves the mark.
  key(R,OK,OK);ok(js('shell.asked')==['read',{'key':'sleepTimer','value':'60'}],js('shell.asked'))
  new=json.loads(json.dumps(rp.QUICK));new[0]['value']='60';give(new)
  ok(at()==['quick','sleepTimer',3] and js('shell.quickTiles.map(function(x){return x.on;})')==[False,False,False,True,False,False])
  key(BACK);ok(at()==['quick','',1] and titles()[1]=='Sleep timer=60 min')
  # Refused: said, and nothing changes.
  key(OK,L,OK);give(None);ok('did not take' in js('shell.hero').get('sub') and titles()[3]=='60 min' and not js('shell.quickBusy'))
  # The light in steps, with the value it has among them; the input goes along.
  home();key(U);give(rp.QUICK);key(R,R,R,R,OK);ok(titles()==['0','10','20','30','40','45','50','60','70','80','90','100'] and at()[2]==5)
  key(R,OK);ok(js('shell.asked')[-1]=={'key':'backlight','value':'50','input':'hdmi2'})
  # Another input on screen than the one the TV answers for: no picture settings. Over an app they stay.
  home(now='com.webos.app.hdmi1');key(U);give(rp.QUICK);ok(titles()==['Dark screen','Sleep timer=30 min','Sound output=HDMI ARC'])
  home(now='youtube.leanback.v4');key(U);give(rp.QUICK);ok(len(titles())==5)
  # The setting whose values are open disappears: back to the settings.
  key(R,R,R,OK);ok(at()[1]=='pictureMode');give(rp.QUICK[:2]);ok(at()==['quick','',0])
  # Not read: said, and Dark screen works.
  home();js('shell.quickInfo=[]');key(U);give(None);ok('could not be read' in js('shell.hero').get('sub'));key(OK);ok(js('shell.dark'));js('shell.dark=false')
  # An answer that comes after leaving changes nothing on the Home row.
  home();key(U,D);give(rp.QUICK);ok(at()==['home','',2])
  # Not while a tile is edited.
  home();js('shell.editIndex=2');key(U);ok(js('shell.page')=='home' and js('shell.asked')==[])
  # The names: a range only where the same mode is offered twice; an unknown id spelled out.
  def mode(i,*c):return js('shell.quickLabel({key:"pictureMode",choices:%s},"%s")'%(json.dumps(c),i))
  ok(mode('hdrCinema','hdrCinema','hdrGame')=='Cinema' and mode('hdrCinema','cinema','hdrCinema')=='HDR Cinema' and mode('cinema','cinema','hdrCinema')=='Cinema')
  ok(mode('dolbyHdrCinemaHome')=='Cinema Home' and mode('dolbyHdrFilmMaker')=='Filmmaker' and mode('newMode2')=='New Mode 2')
  ok(js('shell.quickLabel({key:"soundOutput"},"tv_speaker_bluetooth")')=='TV speakers + Bluetooth')
  # Every language: nothing missing, and the row and the Home hints inside the screen at the largest text.
  for lang in js('Object.keys(shell.languageNames||{})') or ['en','es','de','pl','fr','it','pt','pt_br','nl','cs']:
   home(selected=8,lang=lang,size='larger');key(U);give(rp.QUICK);rp.wait(30)
   ok(all(x and not x.startswith(('quick_','snd_','pic_','dark_')) for x in js('shell.quickTiles.map(function(x){return x.title;})')),lang)
  v.close()
 # With the helper: the screensaver at once, and its race at the wheel.
 with tempfile.TemporaryDirectory() as tmp:
  d=Path(tmp);rp.panel(d)
  with (d/'Config.js').open('a') as f:f.write('\nvar saver = true;\n')
  (d/'main.qml').write_text((rp.MAIN%(W,H)).rstrip()[:-1]+'function evaluate(code) { return JSON.stringify(eval(code)) || "null"; }\n}\n')
  v=QQuickView();v.engine().setOfflineStoragePath(str(d/'storage'));v.setSource(QUrl.fromLocalFile(str(d/'main.qml')));assert v.status()==QQuickView.Ready,v.errors();v.show();rp.wait(150);root=v.rootObject()
  def js(code):return json.loads(root.evaluate(code))
  for steps,racing in ((1,False),(2,True)):
   root.scene(json.dumps(dict(page='home',selected=2,nowId='com.webos.app.hdmi2',favs=[x[0] for x in rp.APPS[:7]],inputs=rp.inputs(rp.INPUTS),settings={'lang':'en','motion':False})))
   js('shell.ready=true');root.focusPanel();rp.wait(40);QTest.keyClick(v,U);rp.wait(60)
   ok(js('shell.quickTiles.slice(0,3).map(function(x){return x.title;})')==['Dark screen','Start screensaver','Cordolo Race'])
   for k in range(steps):QTest.keyClick(v,R);rp.wait(20)
   QTest.keyClick(v,OK);rp.wait(500)
   ok(js('[shell.saverOn,shell.racing,shell.raceNow]')==[True,False,racing],js('[shell.page,shell.selected,shell.saverOn,shell.racing]'))
   if racing:
    # The name is in the heading; the team first, and OK keeps it and starts; up and down turn the music.
    ok(js('shell.quickTiles[2].image')=='race.png')
    QTest.keyClick(v,L);QTest.keyClick(v,L);rp.wait(400);ok(not js('shell.racing') and js('shell.saverOn'))
    ok(root.findChild(QObject,'helpCard').property('visible'))
    QTest.keyClick(v,U);QTest.keyClick(v,D);ok(js('[shell.raceTrack,shell.racing,shell.saverOn]')==['volt',False,True])
    QTest.keyClick(v,OK);rp.wait(60);ok(js('shell.racing') and js('shell.settings.raceShip')==3,js('shell.settings.raceShip'))
    ok(js('shell.raceTrack')=='volt');QTest.keyClick(v,D);ok(js('[shell.raceTrack,shell.settings.raceMusic]')==['piston','piston']);QTest.keyClick(v,U);QTest.keyClick(v,U);ok(js('shell.raceTrack')=='afterburn' and js('shell.racing'))
   js('shell.dark=false');rp.wait(60)
  v.close()
print('ok',count)
