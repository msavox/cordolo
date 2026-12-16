"""What a closed panel keeps: All applications and Launcher settings are built
when opened, kept while the panel is open, and dropped after it has closed."""
import importlib.util,json,tempfile
from pathlib import Path
from PySide6.QtCore import QUrl
from PySide6.QtGui import QGuiApplication
from PySide6.QtQuick import QQuickView
ROOT=Path(__file__).resolve().parents[1]
s=importlib.util.spec_from_file_location('render',ROOT/'tools/render-panel.py');rp=importlib.util.module_from_spec(s);s.loader.exec_module(rp)
app=QGuiApplication([]);count=0
def ok(cond,msg=''):
 global count
 assert cond,msg;count+=1
def items(i):return 1+sum(items(c) for c in i.childItems())
for theme in ('cut_volt','glass'):
 with tempfile.TemporaryDirectory() as tmp:
  d=Path(tmp);rp.panel(d);q=d/'Launcher.qml';t=q.read_text();assert t.count('interval: 5000; running: !shell.foreground')==1
  q.write_text(t.replace('interval: 5000; running: !shell.foreground','interval: 200; running: !shell.foreground'))
  (d/'main.qml').write_text((rp.MAIN%(1920,1080)).rstrip()[:-1]+'function evaluate(code) { return JSON.stringify(eval(code)) || "null"; } }')
  v=QQuickView();v.setSource(QUrl.fromLocalFile(str(d/'main.qml')));assert v.status()==QQuickView.Ready,v.errors();v.show();rp.wait(150);root=v.rootObject()
  def js(code):return json.loads(root.evaluate(code))
  root.scene(json.dumps(dict(page='home',selected=0,favs=[a[0] for a in rp.APPS[:7]],inputs=rp.inputs(rp.INPUTS),settings={'lang':'en','theme':theme,'motion':False})));js('shell.foreground=true');rp.wait(3000)
  home=items(root)
  # Nothing is built ahead, however long the panel stays open.
  ok(not js('shell.menuLoaded') and not js('shell.appsLoaded') and home<1300,(theme,home))
  js('shell.page="system"');rp.wait(60);ok(items(root)>home);js('shell.page="home"');rp.wait(60);ok(items(root)==home,(home,items(root)))
  js('shell.page="apps"');rp.wait(80);apps=items(root);ok(apps>home+300 and js('shell.appsLoaded'))
  js('shell.page="settings"');rp.wait(80);both=items(root);ok(both>apps and js('shell.menuLoaded'))
  # Kept while open: back on a page, it is there already.
  js('shell.page="home"');rp.wait(500);ok(js("shell.menuLoaded") and js("shell.appsLoaded") and items(root)>home+300)
  # Closed for a moment only: kept. Closed for longer: dropped, all of it.
  js('shell.foreground=false');rp.wait(60);js('shell.foreground=true');rp.wait(400);ok(js('shell.menuLoaded') and js('shell.appsLoaded'))
  js('shell.page="settings"');js('shell.foreground=false');rp.wait(600);ok(not js('shell.menuLoaded') and not js('shell.appsLoaded') and items(root)<=home+5,(home,items(root)))
  # And opened again, both are built as the first time.
  js('shell.foreground=true');js('shell.page="apps"');rp.wait(80);ok(abs(items(root)-apps)<=5,(apps,items(root)));js('shell.page="settings"');rp.wait(80);ok(js('shell.menuLoaded'))
  v.close()
  print(theme,'home',home,'with apps',apps,'with settings',both)
print('ok',count)
