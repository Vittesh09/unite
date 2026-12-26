"""Draws from back to front: what a solid shape covers is cut away, so no line crosses another by accident."""
import re
from svgpathtools import parse_path, Path, Line, CubicBezier, QuadraticBezier, Arc
from shapely.geometry import Polygon, Point
from shapely.prepared import prep

def smooth(text, closed=False):
    """A soft curve through points 'x,y'. A point ending in ! is a sharp corner."""
    P=[]; corner=[]
    for t in text.split():
        corner.append(t.endswith('!')); x,y=t.rstrip('!').split(','); P.append(complex(float(x),float(y)))
    if closed and abs(P[0]-P[-1])<1e-6: P.pop(); corner.pop()
    n=len(P); segs=[]
    def tan(i):
        if closed: a,b=P[(i-1)%n],P[(i+1)%n]
        else: a,b=P[max(0,i-1)],P[min(n-1,i+1)]
        if not closed and i in(0,n-1): return b-a
        u,v=P[i]-a,b-P[i]
        return u/abs(u)*abs(v)+v/abs(v)*abs(u)
    def unit(z): return z/abs(z) if abs(z) else 0
    for i in range(n if closed else n-1):
        j=(i+1)%n; d=abs(P[j]-P[i])
        endA=corner[i] or (not closed and i==0); endB=corner[j] or (not closed and j==n-1)
        tb=unit(tan(j)); ta=unit(tan(i))
        if endA and endB: segs.append(Line(P[i],P[j])); continue
        c2=P[j]-tb*d*.37 if not endB else None; c1=P[i]+ta*d*.37 if not endA else None
        if c1 is None: c1=P[i]+(c2-P[i])*.45
        if c2 is None: c2=P[j]+(c1-P[j])*.45
        segs.append(CubicBezier(P[i],c1,c2,P[j]))
    return Path(*segs)
def P(d): return parse_path(d)
def ell(x,y,rx,ry=None):
    ry=ry or rx; return P(f'M{x-rx} {y}A{rx} {ry} 0 1 1 {x+rx} {y}A{rx} {ry} 0 1 1 {x-rx} {y}Z')
def arcline(x,y,rx,ry,low=True): return P(f'M{x-rx} {y}A{rx} {ry} 0 0 {0 if low else 1} {x+rx} {y}')
def box(x,y,w,h,r=0):
    if not r: return P(f'M{x} {y}H{x+w}V{y+h}H{x}Z')
    return P(f'M{x+r} {y}H{x+w-r}A{r} {r} 0 0 1 {x+w} {y+r}V{y+h-r}A{r} {r} 0 0 1 {x+w-r} {y+h}H{x+r}A{r} {r} 0 0 1 {x} {y+h-r}V{y+r}A{r} {r} 0 0 1 {x+r} {y}Z')
def cubic(p):
    out=[]
    for s in p:
        if isinstance(s,Arc): out+=arc_cubics(s)
        elif isinstance(s,QuadraticBezier): out.append(CubicBezier(s.start,s.start+2/3*(s.control-s.start),s.end+2/3*(s.control-s.end),s.end))
        else: out.append(s)
    return Path(*[s for s in out if abs(s.start-s.end)>1e-6 or isinstance(s,CubicBezier)])
def arc_cubics(a):
    import math,cmath
    n=max(1,math.ceil(abs(a.delta)/90-1e-9)); out=[]
    rot=cmath.exp(1j*math.radians(a.rotation)); rx,ry=a.radius.real,a.radius.imag
    f=lambda t:a.center+rot*complex(rx*math.cos(t),ry*math.sin(t)); g=lambda t:rot*complex(-rx*math.sin(t),ry*math.cos(t))
    step=math.radians(a.delta)/n; k=4/3*math.tan(step/4); t=math.radians(a.theta)
    for i in range(n):
        A,B=t+i*step,t+(i+1)*step; out.append(CubicBezier(f(A),f(A)+k*g(A),f(B)-k*g(B),f(B)))
    return out
def mirror(p,about=50):
    m=lambda z:complex(2*about-z.real,z.imag)
    return Path(*[type(s)(*[m(z) for z in s.bpoints()]) for s in cubic(p)])
def turn(p,deg,x=50,y=50): return cubic(p).rotated(deg,origin=complex(x,y))
def shift(p,dx,dy): return cubic(p).translated(complex(dx,dy))
def size(p,k,x=50,y=50): return cubic(p).scaled(k,origin=complex(x,y))
def region(p):
    pts=[]
    for s in cubic(p):
        n=1 if isinstance(s,Line) else 24
        pts+=[s.point(i/n) for i in range(n)]
    g=Polygon([(z.real,z.imag) for z in pts]); return g if g.is_valid else g.buffer(0)

class Drawing:
    def __init__(self): self.lines=[]   # (Path, fine)
    def solid(self,p,gap=0,fine=False,line=True):
        self.cut(p,gap)
        if line: self.line(p,fine)
        return self
    def cut(self,p,gap=0):
        g=region(p); g=g.buffer(gap or .03)
        self.lines=[(q,f) for l,f in self.lines for q in clip(l,g,False)]
    def line(self,p,fine=False,inside=None):
        ps=[cubic(p)] if isinstance(p,Path) else [cubic(q) for q in p]
        for q in ps:
            for c in q.continuous_subpaths() if len(q) else []:
                self.lines+= [(k,fine) for k in (clip(c,region(inside).buffer(.02),True) if inside is not None else [c])]
        return self
    def both(self,p,**k): self.line(p,**k); self.line(mirror(p),**k); return self
    def d(self,small=False): return ''.join(fmt(p) for p,f in self.lines if not(small and f))

def clip(path,g,keep):
    """The parts of `path` inside `g` (keep) or outside it."""
    G=prep(g); inn=lambda z:G.contains(Point(z.real,z.imag))==keep
    runs=[];cur=[]
    for s in path:
        n=max(8,int(s.length(error=1e-2)/.5)) ; ts=[i/n for i in range(n+1)]
        cuts=[0]; states=[inn(s.point(1e-4))]
        prev=states[0]
        for a,b in zip(ts,ts[1:]):
            now=inn(s.point(min(b,1-1e-4)))
            if now!=prev:
                lo,hi=max(a,1e-4),b
                for _ in range(22):
                    m=(lo+hi)/2
                    if inn(s.point(m))==prev: lo=m
                    else: hi=m
                cuts.append((lo+hi)/2); states.append(now); prev=now
        cuts.append(1)
        for a,b,ok in zip(cuts,cuts[1:],states):
            if ok:
                q=s if (a==0 and b==1) else s.cropped(a,b)
                cur.append(q)
                if b<1: runs.append(cur); cur=[]
            elif cur: runs.append(cur); cur=[]
    if cur: runs.append(cur)
    # A closed line cut somewhere else joins up again at its start.
    if len(runs)>1 and abs(runs[0][0].start-runs[-1][-1].end)<1e-3 and abs(path[0].start-path[-1].end)<1e-3 and abs(runs[0][0].start-path[0].start)<1e-3:
        runs[0]=runs.pop()+runs[0]
    return [Path(*r) for r in runs if sum(q.length(error=1e-2) for q in r)>.35]

def fmt(p):
    n=lambda v:(f'{v:.1f}'.rstrip('0').rstrip('.') or '0').replace('-0.','-.').replace('0.','.',1) if abs(v)<1 else f'{v:.1f}'.rstrip('0').rstrip('.')
    xy=lambda z:f'{n(z.real)} {n(z.imag)}'
    o='M'+xy(p[0].start); closed=abs(p[0].start-p[-1].end)<1e-3
    for i,s in enumerate(p):
        if isinstance(s,Line):
            if closed and i==len(p)-1: continue
            o+='L'+xy(s.end)
        else: o+='C'+' '.join(xy(z) for z in s.bpoints()[1:])
    return o+('Z' if closed else '')

def near(path,x,y):
    """The point of `path` closest to x,y, so that a branch starts right on it."""
    z=min((q.point(i/200) for q in cubic(path) for i in range(201)),key=lambda w:abs(w-complex(x,y))); return f'{z.real},{z.imag}'
