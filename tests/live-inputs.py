"""Live inputs: which devices the TV says are on, the device an input is named
after, the light on the pill, and the inputs looked at again while shown."""
import importlib.util,json,tempfile
from pathlib import Path
from PySide6.QtCore import QUrl
from PySide6.QtGui import QGuiApplication
from PySide6.QtQuick import QQuickView
ROOT=Path(__file__).resolve().parents[1]
s=importlib.util.spec_from_file_location('render',ROOT/'tools/render-panel.py');rp=importlib.util.module_from_spec(s);s.loader.exec_module(rp)
app=QGuiApplication([])
count=0
def ok(cond,msg=''):
 global count
 assert cond,msg;count+=1
def port(n,**f):return dict({'id':'HDMI_%d'%n,'port':n,'label':'HDMI %d'%n,'appId':'com.webos.app.hdmi%d'%n,'subList':[]},**f)
def cec(name,**f):return dict({'id':'SIMPLINK','osdName':name,'cecpDevType':4},**f)
def lights(item):
 out=[c for c in item.childItems() if c.objectName()=='liveLight' and c.isVisible()]
 for c in item.childItems():out+=lights(c)
 return out
with tempfile.TemporaryDirectory() as tmp:
 d=Path(tmp);rp.panel(d);p=d/'FavouriteStore.qml';p.write_text(p.read_text().replace('rawinLauncher','liveInputsTest'))
 (d/'main.qml').write_text((rp.MAIN%(1920,1080)).rstrip()[:-1]+'function evaluate(code) { return JSON.stringify(eval(code)) || "null"; } }')
 v=QQuickView();v.engine().setOfflineStoragePath(str(d/'storage'));v.setSource(QUrl.fromLocalFile(str(d/'main.qml')));assert v.status()==QQuickView.Ready,v.errors();v.show();rp.wait(150);root=v.rootObject()
 def js(code):return json.loads(root.evaluate(code))
 def read(*ports):return js('shell.inputsFrom(%s)'%json.dumps(ports))
 def one(**f):return read(port(1,**f))[0]
 # A picture, or an answer over CEC, is on.
 ok(one(hdmiPlugIn=True,hdmiSignalExist=True)['on'] and one(subList=[cec('PS5',cecPower='On')])['on'])
 # A computer asleep keeps connected, hdmiPlugIn and activate: not on, yet there.
 asleep=one(connected=True,hdmiPlugIn=True,activate=True,hdmiSignalExist=False);ok(not asleep['on'] and asleep['present'])
 ok(not one(connected=True,activate=True)['on'],'a TV without the fields claims nothing')
 for state in ('Standby','Unknown','',None):ok(not one(subList=[cec('PS5',cecPower=state)])['on'],state)
 ok(not one(connected=True,hdmiPlugIn=False,hdmiSignalExist=False)['present'])
 # Several devices on a port: the one on, the last chosen, the first; a receiver only when alone.
 amp=cec('STEREO 70s',cecpDevType=5,uniqueId=5,cecPower='On');ps=cec('PlayStation 5',uniqueId=8);tv=cec('Apple TV',uniqueId=9)
 ok(one(subList=[amp])['cec']=='STEREO 70s' and one(subList=[amp,ps])['cec']=='PlayStation 5')
 ok(not one(subList=[amp,ps])['on'],'the receiver being on does not make the console on')
 ok(one(subList=[ps,tv])['cec']=='PlayStation 5' and one(subList=[ps,tv],lastUniqueId=9)['cec']=='Apple TV')
 ok(one(subList=[dict(ps,cecPower='On'),tv],lastUniqueId=9)['cec']=='PlayStation 5')
 ok(one(subList=[{'id':'OTHER','osdName':'x'}])['cec']=='' and one(subList=[ps],label='Console')['name']=='Console')
 # The light, on Home and on the Inputs page; the setting takes it off.
 def scene(page='home',**settings):
  root.scene(json.dumps(dict(page=page,favs=[x[0] for x in rp.APPS[:7]],inputs=rp.live(rp.INPUTS,(0,2)),settings=dict({'lang':'en','motion':False},**settings))));js('shell.ready=true');rp.wait(60)
 for page in ('home','inputs'):
  scene(page);ok(len(lights(root))==2,page)
  for l in lights(root):
   w=l.parentItem();ok(0<l.x() and l.x()+l.width()<w.width() and 0<l.y() and l.y()+l.height()<w.height())
  scene(page,liveInputs=False);ok(len(lights(root))==0)
 ok(js('shell.validSettings({}).liveInputs') is True and 'liveInputs' in js('shell.settingKeys'))
 # A device switched on while the panel is up: the light comes, the focus stays.
 scene();js('shell.selected=8');a=js('shell.allInputs');a[1]['on']=True;js('shell.setInputs(%s)'%json.dumps(a));rp.wait(40);ok(len(lights(root))==3 and js('shell.selected')==8)
 # Looked at again every 3 s, only where it shows.
 def looks():js('shell.inputLoads=0');rp.wait(3300);return js('shell.inputLoads')
 scene();ok(looks()==1)
 scene('apps');ok(looks()==0)
 scene(liveInputs=False);ok(looks()==0)
 scene();js('shell.editSourceIndex=0');ok(looks()==0);js('shell.editSourceIndex=-1')
 js('shell.startDark()');ok(looks()==0);js('shell.dark=false')
 js('shell.foreground=false');ok(looks()==0)
 v.close()
print('ok',count)
