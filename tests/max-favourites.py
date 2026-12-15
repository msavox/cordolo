"""Maximum favourites: 1 to 15, 15 unless chosen. The row takes that many and
stays inside the margins; favourites past a lowered maximum leave the row but
stay saved through every edit, and come back."""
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
ids=[x[0] for x in rp.APPS]
for W,H in [(1920,1080),(1280,720)]:
 with tempfile.TemporaryDirectory() as tmp:
  d=Path(tmp);rp.panel(d);p=d/'FavouriteStore.qml';p.write_text(p.read_text().replace('rawinLauncher','maxFavouritesTest'))
  main=(rp.MAIN%(W,H)).rstrip()[:-1]+'function evaluate(code) { return JSON.stringify(eval(code)) || "null"; } }'
  (d/'main.qml').write_text(main);v=QQuickView();v.engine().setOfflineStoragePath(str(d/'storage'));v.setSource(QUrl.fromLocalFile(str(d/'main.qml')));assert v.status()==QQuickView.Ready,v.errors();v.show();rp.wait(150);root=v.rootObject()
  def js(code):return json.loads(root.evaluate(code))
  def scene(favs,**settings):
   root.scene(json.dumps(dict(page='home',favs=favs,inputs=rp.inputs(rp.INPUTS),settings=dict({'lang':'en','motion':False},**settings))));js('shell.ready=true');rp.wait(60)
  def toggle(i):js('shell.toggleFavourite({id:"%s"})'%ids[i])
  for given,want in [('{}',15),('{maxFavourites:7}',7),('{maxFavourites:1}',1),('{maxFavourites:0}',15),('{maxFavourites:16}',15),('{maxFavourites:"9"}',15)]:
   ok(js('shell.validSettings(%s).maxFavourites'%given)==want,given)
  scene(ids[:3])
  ok(js('shell.optionsFor("maxFavourites").map(function(o){return o.id;})')==list(range(1,16)))
  ok(js('shell.settingFor("maxFavourites")')['title']=='Maximum favourites' and js('shell.settingFor("maxFavourites").value')=='15')
  # Adding stops at the maximum.
  scene(ids[:14]);toggle(14);ok(js('shell.favCount')==15);toggle(15);ok(js('shell.favouriteKeys')==ids[:15] and '15' in js('shell.notice'))
  # Lowered: off the row, still saved, through a move, a removal and back up.
  js('shell.setSetting("maxFavourites",5)');ok(js('shell.favouriteKeys')==ids[:5] and js('shell.favouriteIds')==ids[:15])
  toggle(9);ok(js('shell.favouriteIds')==ids[:15] and '5' in js('shell.notice'),'one past the maximum is not added or removed')
  js('shell.moveFavourite(0,1)');ok(js('shell.favouriteIds')==[ids[1],ids[0]]+ids[2:15])
  js('shell.removeFavourite(4)');ok(js('shell.favouriteKeys')==[ids[1],ids[0],ids[2],ids[3],ids[5]] and js('shell.selected')==4,'the next saved one takes the place')
  js('shell.setSetting("maxFavourites",15)');ok(js('shell.favCount')==14)
  # A backup keeps them all, with the maximum.
  js('shell.setSetting("maxFavourites",3)');ok(js('shell.applyBackup(JSON.parse(JSON.stringify(shell.backupData())))') and js('shell.favouriteIds.length')==14 and js('shell.favCount')==3)
  # The row as drawn stays inside both margins.
  for order in ['favourites','inputs']:
   for level in [False,True]:
    for text in ['normal','larger']:
     for n in [7,10,15]:
      scene(ids[:n],rowOrder=order,levelRow=level,size=text,tv=True)
      used=js('shell.sourcesWidth+shell.favsWidth+shell.actionWidth+(shell.railGroups-1)*shell.railGroupGap');room=js('shell.width-2*shell.margin')
      tile=js('shell.favouriteTile');zoom=min(1,room/used)
      print(W,order,level,text,n,'tile',tile,'zoom %.2f'%zoom)
      ok(js('shell.favCount')==n and tile*zoom>=js('shell.px(36)'),'tiles still readable')
print('max favourites: %d checks'%count)
