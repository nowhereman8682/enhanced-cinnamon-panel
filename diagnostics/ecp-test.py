#!/usr/bin/python3
"""Standalone ECP diagnostics candidate. Run in your own Cinnamon X11 session."""
import argparse, csv, fcntl, json, os, platform, signal, statistics as st, subprocess, time, sys, tempfile, shutil
from pathlib import Path
from contextlib import contextmanager
VERSION='0.1.0-rc1'
PROD='enhanced-panel@nowhereman8682'
KEYS=['enabled-applets','panels-enabled','panels-height','panels-autohide','next-applet-id']
PRESETS={'current':(100,1,240,300,3,10),'legacy':(100,3,300,300,0,10),'stress':(500,1,240,300,3,25)}
def mean(rows): return {k:st.mean(r[k] for r in rows) for k in rows[0]}
def delta(a,b): return {k:b[k]-a[k] for k in a}
def percentile(v,p):
    v=sorted(v); x=(len(v)-1)*p; i=int(x); return v[i]+(v[min(i+1,len(v)-1)]-v[i])*(x-i)
def fields(raw): return raw[raw.rfind(')')+2:].split()
def stop(*_): raise KeyboardInterrupt
class Engine:
    def __init__(self):
        if os.getuid()==0 or os.environ.get('XDG_SESSION_TYPE')!='x11': raise RuntimeError('Run without sudo in your own Cinnamon X11 desktop terminal.')
        from gi.repository import Gio, GLib
        self.Gio,self.GLib=Gio,GLib; self.s=Gio.Settings.new('org.cinnamon'); self.bus=Gio.bus_get_sync(Gio.BusType.SESSION,None)
        self.owner=self.call('org.freedesktop.DBus','/org/freedesktop/DBus','GetNameOwner',GLib.Variant('(s)',('org.Cinnamon',)))[0]
        pid=self.call('org.freedesktop.DBus','/org/freedesktop/DBus','GetConnectionUnixProcessID',GLib.Variant('(s)',(self.owner,)))[0]
        self.proc=Path('/proc')/str(pid)
        if self.proc.stat().st_uid!=os.getuid() or (self.proc/'comm').read_text().strip()!='cinnamon': raise RuntimeError('Unexpected Cinnamon process')
        self.start=self.stat()[19]; self.original=self.s.get_strv('enabled-extensions'); self.expected=self.original[:]; self.native={k:self.s.get_value(k) for k in KEYS}; self.runtime=set(self.running()); self.hz=os.sysconf('SC_CLK_TCK')
        self.data=Path(os.environ.get('XDG_DATA_HOME',str(Path.home()/'.local/share')))/'cinnamon/extensions'
    def call(self,dest,path,method,arg): return self.bus.call_sync(dest,path,dest,method,arg,None,self.Gio.DBusCallFlags.NONE,5000,None).unpack()
    def running(self): return self.call('org.Cinnamon','/org/Cinnamon','GetRunningXletUUIDs',self.GLib.Variant('(s)',('EXTENSION',)))[0]
    def stat(self): return fields((self.proc/'stat').read_text())
    def verify(self):
        if self.stat()[19]!=self.start or self.call('org.freedesktop.DBus','/org/freedesktop/DBus','GetNameOwner',self.GLib.Variant('(s)',('org.Cinnamon',)))[0]!=self.owner: raise RuntimeError('Cinnamon process changed')
        if any(not self.s.get_value(k).equal(v) for k,v in self.native.items()): raise RuntimeError('Native panel settings changed')
        if self.s.get_strv('enabled-extensions')!=self.expected: raise RuntimeError('Extension list changed externally')
    def metadata(self):
        roots=[self.data]+[Path(x)/'cinnamon/extensions' for x in os.environ.get('XDG_DATA_DIRS','/usr/local/share:/usr/share').split(':')]
        for root in roots:
            p=root/PROD/'metadata.json'
            if p.is_file():
                m=json.loads(p.read_text()); return p.parent,str(m.get('version','unknown'))
        raise RuntimeError('Production extension not found')
    def set_list(self,target,watch):
        self.verify(); self.write_list(target,watch)
    def write_list(self,target,watch):
        if not self.s.set_strv('enabled-extensions',target): raise RuntimeError('Cannot write extension list')
        self.Gio.Settings.sync(); self.expected=target[:]; end=time.monotonic()+20
        while time.monotonic()<end:
            active=self.running()
            if all((u in active)==(u in target) for u in watch) and self.s.get_strv('enabled-extensions')==target: return
            time.sleep(.1)
        raise RuntimeError('Runtime state transition failed')
    def snapshot(self):
        self.verify(); f=self.stat(); mem={}
        for line in (self.proc/'smaps_rollup').read_text().splitlines():
            p=line.split()
            if len(p)>=3 and p[2]=='kB': mem[p[0].rstrip(':')]=int(p[1])
        return dict(rss_mib=mem['Rss']/1024,pss_mib=mem['Pss']/1024,private_mib=(mem['Private_Clean']+mem['Private_Dirty'])/1024,threads=int(f[17]))
    def cpu(self):
        f=self.stat(); return time.monotonic(),int(f[11])+int(f[12])
    def restore(self,watch):
        if self.s.get_strv('enabled-extensions') not in (self.expected,self.original): raise RuntimeError('External settings change; use recover after review')
        self.write_list(self.original,watch); self.verify()
        if set(self.running())!=self.runtime: raise RuntimeError('Original runtime set not restored')
    def info(self):
        _,v=self.metadata(); return dict(toolkit=VERSION,extension_version=v,cinnamon=subprocess.check_output(['cinnamon','--version'],text=True).strip(),kernel=platform.release(),architecture=platform.machine(),logical_cpus=os.cpu_count(),session='x11')
def toggle(e,base,uuid,on):
    target=base[:]
    if on and uuid not in target: target.append(uuid)
    e.set_list(target,[uuid])
def ensure(e,uuid,on):
    e.verify()
    if (uuid in e.running())!=on: raise RuntimeError('Unexpected runtime state')
def idle(e,base,uuid,a):
    phases={}; rows=[]
    for label,on in [('A1',False),('B1',True),('A2',False),('B2',True)]:
        toggle(e,base,uuid,on); time.sleep(a.settle); ensure(e,uuid,on); samples=[e.snapshot()]; last=e.cpu(); start=time.monotonic(); cpus=[]
        for i in range(1,a.samples+1):
            time.sleep(max(0,start+i-time.monotonic())); now=e.cpu(); cpus.append(100*(now[1]-last[1])/e.hz/(now[0]-last[0])); last=now; samples.append(e.snapshot()); rows.append(dict(phase=label,sample=i,cpu_pct=cpus[-1],**samples[-1])); ensure(e,uuid,on)
        phases[label]=dict(**mean(samples),cpu_mean=st.mean(cpus),cpu_median=st.median(cpus),cpu_p95=percentile(cpus,.95)); print(label,phases[label],flush=True)
    off=mean([phases['A1'],phases['A2']]); on=mean([phases['B1'],phases['B2']]); d=delta(off,on)
    return dict(phases=phases,disabled=off,enabled=on,delta=d,targets={'cpu':d['cpu_mean']<1,'pss':d['pss_mib']<5}),rows
def lifecycle(e,base,uuid,a):
    rows=[]
    def avg():
        r=[]
        for i in range(5):
            if i: time.sleep(1)
            ensure(e,uuid,False); r.append(e.snapshot())
        return mean(r)
    def observe(seconds,label):
        start=time.monotonic()
        while time.monotonic()-start<seconds:
            time.sleep(min(30,max(0,seconds-(time.monotonic()-start)))); ensure(e,uuid,False); print(label,round(time.monotonic()-start),e.snapshot(),flush=True)
    toggle(e,base,uuid,False)
    for _ in range(a.warmup):
        toggle(e,base,uuid,True); time.sleep(a.dwell); toggle(e,base,uuid,False); time.sleep(a.dwell)
    time.sleep(a.settle); initial=avg(); observe(a.control,'control'); baseline=avg()
    for i in range(1,a.cycles+1):
        toggle(e,base,uuid,True); time.sleep(a.dwell); ensure(e,uuid,True); toggle(e,base,uuid,False); time.sleep(a.dwell); ensure(e,uuid,False); rows.append(dict(cycle=i,**e.snapshot()))
        if i%a.group==0 or i==a.cycles:
            chunk=rows[((i-1)//a.group)*a.group:i]; print('cycle',i,'mean PSS delta',round(st.mean(r['pss_mib'] for r in chunk)-baseline['pss_mib'],3),flush=True)
    post=avg(); observe(a.recovery,'recovery'); recovered=avg(); d=delta(baseline,recovered)
    return dict(control_drift=delta(initial,baseline),baseline=baseline,post_cycle=post,recovered=recovered,post_delta=delta(baseline,post),recovered_delta=d,targets={'pss':d['pss_mib']<=.5,'threads':d['threads']<=0}),rows
@contextmanager
def lock():
    root=Path(os.environ.get('XDG_STATE_HOME',str(Path.home()/'.local/state')))/'ecp-diagnostics'; root.mkdir(mode=0o700,parents=True,exist_ok=True)
    with (root/'lock').open('a') as f:
        fcntl.flock(f,fcntl.LOCK_EX|fcntl.LOCK_NB); yield root

def save_json(path,obj):
    fd,tmp=tempfile.mkstemp(dir=path.parent)
    with os.fdopen(fd,'w') as f: json.dump(obj,f,indent=2); f.flush(); os.fsync(f.fileno())
    os.replace(tmp,path)
def main():
    os.umask(0o077); p=argparse.ArgumentParser(); p.add_argument('--version',action='version',version=VERSION); sub=p.add_subparsers(dest='cmd',required=True)
    for name in ['check','info','recover']: sub.add_parser(name)
    for name in ['idle','lifecycle','stress','isolate']:
        q=sub.add_parser(name); q.add_argument('--yes',action='store_true'); q.add_argument('--output',type=Path,default=Path('ecp-results')); q.add_argument('--settle',type=int,default=15)
        if name=='idle': q.add_argument('--samples',type=int,default=60)
        else:
            if name=='isolate': q.add_argument('mode',choices=['noop','settings'])
            q.add_argument('--preset',choices=PRESETS,default='stress' if name in ('stress','isolate') else 'current')
            for k in ['cycles','control','recovery','warmup','group']: q.add_argument('--'+k,type=int)
            q.add_argument('--dwell',type=float)
    a=p.parse_args()
    if a.cmd in ('check','info'): e=Engine(); print(json.dumps(e.info(),indent=2)); e.snapshot(); print('Compatibility checks passed'); return
    with lock() as root:
        e=Engine()
        journal=root/'recovery.json'
        if a.cmd=='recover':
            if not journal.exists(): print('No recovery journal'); return
            j=json.loads(journal.read_text()); print('Restore saved extension list? This may replace intervening extension changes.')
            if input('Type RESTORE: ')!='RESTORE': return
            e.write_list(j['original'],j['watch']); journal.unlink(); print('Saved extension list restored; inspect any retained probe files manually.'); return
        if journal.exists(): raise RuntimeError('Recovery journal exists; run recover first')
        if a.cmd!='idle':
            for k,v in zip(['cycles','dwell','control','recovery','warmup','group'],PRESETS[a.preset]):
                if getattr(a,k) is None: setattr(a,k,v)
            if not (1<=a.cycles<=10000 and .1<=a.dwell<=60 and 0<=a.control<=3600 and 0<=a.recovery<=3600 and 0<=a.warmup<=100 and a.group>=1): p.error('Invalid benchmark parameters')
        elif not 1<=a.samples<=3600: p.error('Invalid sample count')
        if not 0<=a.settle<=3600: p.error('Invalid settle period')
        if not a.yes and input('This toggles extensions in your live desktop. Save work; type TEST to proceed: ')!='TEST': return
        info=e.info(); uuid=PROD; watch=[PROD]; probe=None
        if (PROD in e.original)!=(PROD in e.runtime) or '!'+PROD in e.original: raise RuntimeError('Production configured/runtime state mismatch or forced-load flag')
        if a.cmd=='isolate':
            uuid='ecp-diagnostic-'+a.mode+'@local'; watch.append(uuid); probe=e.data/uuid
            if probe.exists() or probe.is_symlink() or uuid in e.original or uuid in e.runtime: raise RuntimeError('Existing probe; inspect before testing')
        e.verify(); save_json(journal,dict(original=e.original,watch=watch)); made=False
        try:
            if probe:
                from probe_source import create_probe
                probe.parent.mkdir(parents=True,exist_ok=True); probe.mkdir(mode=0o700); made=True; create_probe(probe,a.mode,e.metadata()[0]); e.set_list([x for x in e.original if x!=PROD],watch)
            base=[x for x in e.original if x not in watch]
            result,rows=(idle if a.cmd=='idle' else lifecycle)(e,base,uuid,a)
        finally:
            e.restore(watch)
            if made: shutil.rmtree(probe)
            journal.unlink()
        report=dict(environment=info,parameters={k:v for k,v in vars(a).items() if k not in ('output','yes')},results=result,integrity='verified')
        a.output.mkdir(parents=True,exist_ok=True); out=Path(tempfile.mkdtemp(prefix='run-',dir=a.output)); save_json(out/'report.json',report)
        (out/'report.txt').write_text(json.dumps(report,indent=2)+'\n')
        with (out/'samples.csv').open('w',newline='') as f:
            w=csv.DictWriter(f,fieldnames=list(rows[0])); w.writeheader(); w.writerows(rows)
        print(json.dumps(report,indent=2)); print('Reports saved in new run directory')
if __name__=='__main__':
    signal.signal(signal.SIGTERM,stop); signal.signal(signal.SIGHUP,stop)
    try: main()
    except KeyboardInterrupt: print('Interrupted; inspect recovery journal if restoration failed',file=sys.stderr); sys.exit(130)
    except Exception as e: print('Test failed:',type(e).__name__,str(e),file=sys.stderr); sys.exit(1)
