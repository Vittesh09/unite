"""The traditional sign of each nakshatra, in order. Run `python3 scripts/signs/draw.py` after a change, then
`node --experimental-strip-types scripts/build-widget-data.mjs` for the widgets. Needs `pip install svgpathtools shapely`."""
import math
import pathlib
import sys
from ink import *
S={}
def new(name): S[name]=Drawing(); return S[name]
def dot(x,y,r=1.1): return ell(x,y,r)

# 1 Horse's head
d=new('Ashwini')
d.solid(smooth('54.500,19.500! 62,20.500 72,30 80,45 85,66 87,91! 49,91! 51,80 54,70 52,61 44,63 36,70 30,78 24,82 18,80 15.500,75! 13,70 13.500,64 18,57 25,46 32,34 39,25 45,20!',True))
d.solid(Path(*smooth('45,20! 44,13 48,6! 53,11 54.500,19.500!'),*P('M54.500 19.500L45 20')),line=False,gap=.25)
d.line(smooth('45,20! 44,13 48,6! 53,11 54.500,19.500!')); d.line(smooth('48.500,11 47.600,15 48.600,19'),fine=True)
for i,a in enumerate(('57,24! 62,32 61,42 66,51!','65.500,29.500! 70,39 68.500,49 73,59!','72.500,39! 76,49 74.500,60 79,70!')): d.line(smooth(a),fine=i%2==1)
d.line(smooth('36,37! 39.500,34.500 43.500,36.500! 40,38.800 36,37!'))
d.line(smooth('18,67 20.500,65.500 21.500,67.800')); d.line(smooth('15.500,75! 21,74.500 26,71!'))
d.line(smooth('51.500,60.500! 55.500,54 54,46'),fine=True)

# 2 A vessel holding a seed
d=new('Bharani')
d.solid(P('M38.500 17C40 25 36 29 28.500 36C21 43 16 51 16 62C16 79 30 91 50 91C70 91 84 79 84 62C84 51 79 43 71.500 36C64 29 60 25 61.500 17'))
d.solid(ell(50,15,15,4.2))
d.line(smooth('36.300,28.500! 50,32.500 63.700,28.500!'),fine=True)
d.line(P('M50 41C55 49 63 54 63 63.500A13 13 0 0 1 37 63.500C37 54 45 49 50 41Z'))
d.line(smooth('50.500,71 44.500,68.500 43.700,61.500 49,57.500 55,60 55,65 50.500,66'))

# 3 A blade
d=new('Krittika')
b=Drawing()
b.line(smooth('43,66! 38,50 38,32 43,17 53,2! 60,18 62,36 60,50 57,66!'))
b.line(smooth('50,57 48.8,40 49.6,26 52.4,14'),fine=True)
b.line(box(46.500,69,7,18)); b.line([P('M46.500 74.500L53.500 72.500'),P('M46.500 78.700L53.500 76.700'),P('M46.500 82.900L53.500 80.900')],fine=True)
b.solid(smooth('36,62! 50,64.500 64,62! 66,66 63,69! 50,69.500 37,69! 34,66 36,62!'))
b.solid(ell(50,90,4.6))
for p,f in b.lines: d.lines.append((shift(turn(p,38,50,50),-2,2),f))

# 4 A cart
d=new('Rohini')
d.line(smooth('74,56.500! 84,57 94,64!'));d.line(P('M94 57.500V70.500'))
d.solid(smooth('16,53! 14,34 24,18 44,15 64,18 72,34 70,53!')); 
for x,k in((30,5),(44,1),(57,-3)): d.line(smooth(f'{x},53! {x-1.5+k*.2},36 {x+k*.3},16.200!'),fine=x!=44)
d.solid(box(8,53,68,8,1.5))
d.solid(ell(42,69,20)); d.solid(ell(42,69,16)); d.solid(ell(42,69,4))
for k in range(8):
    a=math.radians(k*45+22.5); c,s=math.cos(a),math.sin(a)
    d.line(P(f'M{42+4*c} {69+4*s}L{42+16*c} {69+16*s}'),fine=k%2==1)

# 5 A deer's head
d=new('Mrigashira')
beam=smooth('44.500,42! 40,34 30,29 25,20 26,6!')
d.both(beam)
d.both(smooth(near(beam,39,33.7)+'! 40.500,26 37,18!')); d.both(smooth(near(beam,28,26.5)+'! 20,25 14,17!')); d.both(smooth(near(beam,25,16)+'! 19,13 17,7!'),fine=True)
ear='36,49! 26,51 17,47 11,39! 21,36.500 31,39 37.500,45!'
d.both(smooth(ear)); d.both(smooth('33,46.500 26,45.500 19,41.500'),fine=True)
d.solid(smooth('50,41 60,42 65,48 64.500,57 60.500,66 58.500,78 56.500,88 50,92 43.500,88 41.500,78 39.500,66 35.500,57 35,48 40,42',True))
d.both(smooth('39.800,57! 42.500,54.500 46,57.500! 42.500,58.800 39.800,57!'))
d.line(smooth('45,82! 50,80.500 55,82! 53.500,85.500 50,87 46.500,85.500 45,82!'))
d.both(smooth('46.500,62 46.300,69 45,76'),fine=True); d.line(smooth('50,45 48.500,49 50,53 51.500,49 50,45'),fine=True)

# 6 A teardrop
d=new('Ardra')
d.line(P('M50 6C56 24 74 38 74 57A24 23 0 0 1 26 57C26 38 44 24 50 6Z'))
d.line(P('M33.500 57A16.500 16 0 0 0 46 72.500')); d.line(P('M34.300 50C35 47.500 36.200 45.200 37.600 43'),fine=True)
d.line(P('M28 83C41 88.500 59 88.500 72 83')); d.line(P('M15 86C36 96.500 64 96.500 85 86'),fine=True)

# 7 A quiver of arrows
d=new('Punarvasu')
def arrow(b,x,top,deg):
    """Point up. What it stands in front of is cut away, with a little air round the shaft."""
    t=lambda p:turn(p,deg,x,48)
    b.cut(t(box(x-.1,top+9,.2,40)),gap=1); b.solid(t(P(f'M{x} {top}L{x+5.5} {top+12.5}L{x} {top+9}L{x-5.5} {top+12.5}Z'))); b.line(t(P(f'M{x} {top+9}V60')))
b=Drawing()
b.line(P('M36 38A14 3.600 0 0 1 64 38'))
for x,t,g in((43.500,10,-15),(56.500,10,15),(50,1,0)): arrow(b,x,t,g)
b.solid(P('M36 38A14 3.600 0 0 0 64 38L60 92A10 3 0 0 1 40 92Z'))
b.line(P('M36.500 45A13.500 3.600 0 0 0 63.500 45')); b.line(P('M39.400 84A10.600 3.200 0 0 0 60.600 84'))
b.line([P('M37 52A13 3.600 0 0 0 63 52'),P('M38.900 77A11.100 3.200 0 0 0 61.100 77')],fine=True)
b.line(smooth('50,60! 54,66.500 50,73! 46,66.500 50,60!'),fine=True)
d.lines=[(shift(turn(p,14,50,50),0,2),f) for p,f in b.lines]

# 8 A cow's udder
d=new('Pushya')
d.line(P('M46.300 60C46.300 67 46 73.500 50 73.500C54 73.500 53.700 67 53.700 60'))
d.solid(P('M7 20C15 22 16 29 16.500 38C17.500 51 24 59 31.500 63C32 69 31 77.500 36 77.500C41 77.500 40 70 41.500 65.700C47 67 53 67 58.500 65.700C60 70 59 77.500 64 77.500C69 77.500 68 69 68.500 63C76 59 82.500 51 83.500 38C84 29 85 22 93 20'))
d.line(smooth('50,28 49,38 50,48'),fine=True); d.both(smooth('27,33 28,43 33,50'),fine=True)
for x,y in((36,82),(64,82),(50,78.500)): d.line(smooth(f'{x},{y}! {x+2.600},{y+6} {x},{y+9.200} {x-2.600},{y+6} {x},{y}!'))

# 9 A coiled serpent
d=new('Ashlesha')
d.line(smooth('82,77! 90,75 94,68 91,61!')) ; d.line(smooth('84,86 93,81 95.500,70 91,61!'))
d.solid(box(10,74,78,16,8)); d.solid(box(18,60,62,15.500,7.700)); d.solid(box(27,47.500,44,14,7))
body=smooth('41,49 41,53.500 46,56 53,56 58.500,53 59,46 56,40! 60,32 62.500,24 59,14 50,8.500 41,14 37.500,24 40,32 44,40! 42,44 41,49',True)
d.solid(body)
d.line(smooth('50,14 54.500,17 55,22 52.500,26.500 50,28 47.500,26.500 45,22 45.500,17 50,14'))
d.line([dot(47.900,20.500,.5),dot(52.100,20.500,.5)],fine=True)
d.line(P('M50 28V32.500M50 32.500L48 35.500M50 32.500L52 35.500'))
d.line([smooth('45.500,43 50,44.200 54.500,43'),smooth('44.500,48 50,49.300 55.500,48')],fine=True)
for y,xs in((82,(22,34,46,58,70)),(67.800,(30,42,54,66))):
    for x in xs: d.line(smooth(f'{x},{y-3}! {x+3.500},{y}! {x},{y+3}! {x-3.500},{y}! {x},{y-3}!'),fine=True)

# 10 A royal throne
d=new('Magha')
d.solid(smooth('28,62! 28,34 31,24 40,20 46,15 50,8! 54,15 60,20 69,24 72,34 72,62!'))
d.line(smooth('35,56! 35,37 38,30 45,26 50,20! 55,26 62,30 65,37 65,56!'),fine=True)
d.line(ell(50,40,5.500)); 
for k in range(8):
    a=math.radians(k*45); c,s=math.cos(a),math.sin(a); d.line(P(f'M{50+8*c} {40+8*s}L{50+10.500*c} {40+10.500*s}'),fine=True)
d.line(dot(50,4.800,1.7))
d.both(P('M22 50V63'))
d.solid(box(24,56,52,7,3.500),fine=True); d.solid(box(20,63,60,7,1.200))
for m in(lambda p:p,mirror):
    d.solid(m(box(15,43.500,16,7,3.500)))
d.line(smooth('28,70! 30,79 38,80 44,76 50,82 56,76 62,80 70,79 72,70!'),fine=True)
d.lines=[(p,f) for p,f in d.lines]
d.both(smooth('22,70! 23.500,76 21,82 22,86!')); d.both(smooth('28,70! 26.500,78 27.500,82 27,86!'),fine=True)
d.solid(box(12,86,76,6,1.200))

def leg(x,top,h):
    """A turned wooden leg."""
    y=lambda k:top+h*k
    L=f'{x-4},{y(0)}! {x-4},{y(.14)}! {x-2.200},{y(.2)} {x-4.600},{y(.36)} {x-4.200},{y(.5)} {x-1.900},{y(.66)}! {x-3.400},{y(.7)} {x-3.400},{y(.76)} {x-1.900},{y(.8)}! {x-2.200},{y(.9)} {x-3.800},{y(1)}!'
    p=smooth(L); return Path(*p,Line(complex(x-3.8,y(1)),complex(x+3.8,y(1))),*mirror(p,x).reversed())
def rings(d,x,top,h):
    y=lambda k:top+h*k
    d.line([P(f'M{x-4} {y(.14)}H{x+4}'),P(f'M{x-1.9} {y(.66)}H{x+1.9}'),P(f'M{x-1.9} {y(.8)}H{x+1.9}')],fine=True)

# 11 The front legs of a bed
d=new('Purva Phalguni')
for x in(18,82): d.line(leg(x,52,38)); rings(d,x,52,38)
d.line(smooth('26,52! 27,63 38,65 44,59 50,66 56,59 62,65 73,63 74,52!'),fine=True)
d.solid(box(10,44,80,8,1.500)); d.solid(box(13,33,74,11,4.500))
d.solid(box(24,20,52,13,6.500)); d.line([smooth('31,20.300! 28.500,26.500 31,32.700!'),smooth('69,20.300! 71.500,26.500 69,32.700!')])
d.line(smooth('50,22.700! 53,26.500 50,30.300! 47,26.500 50,22.700!'),fine=True)
for x in(26,38,50,62,74): d.line(smooth(f'{x},45.700! {x+2.300},48 {x},50.300! {x-2.300},48 {x},45.700!'),fine=True)

# 12 The back legs of a bed
d=new('Uttara Phalguni')
for x in(18,82): d.line(leg(x,69,24)); rings(d,x,69,24)
d.solid(smooth('18,60! 18,32 24,24 36,22 44,17 50,9! 56,17 64,22 76,24 82,32 82,60!'))
d.line(smooth('25,48! 25,35 29,30.500 39,28.500 46,24 50,18.500! 54,24 61,28.500 71,30.500 75,35 75,48!'))
d.line(smooth('50,27! 54,33 50,40! 46,33 50,27!'),fine=True); d.both(smooth('46.700,36! 40,33.500 36.500,37! 41,41 48.200,38.500!'),fine=True)
d.solid(box(21,45,27,12,5.500)); d.solid(box(52,45,27,12,5.500)); d.solid(box(13,55,74,7,3),fine=True); d.solid(box(10,62,80,7,1.500))

# 13 A hand
d=new('Hasta')
hand=P('M35.500 84C35.500 78 34 74.500 31 71.500C25 66 19.500 60 14 52.500C11.500 49 12.500 45 15.500 43.500C18.500 42 21.500 43.200 23.500 46L30.500 54.500C31.300 55.500 32.700 55 32.600 53.700L30.300 25C29.900 20.500 31.800 18 34.800 17.800C37.800 17.600 39.700 19.800 40.100 23.500L42.300 43.500C42.400 44.700 43.900 44.700 43.900 43.500L44.200 14.500C44.200 10.200 46.200 8 49.200 8C52.200 8 54.200 10.200 54.200 14.500L54.400 43.500C54.400 44.700 55.800 44.800 56 43.600L58.900 20.500C59.500 16.500 61.500 14.500 64.300 14.900C67.200 15.300 68.600 17.800 68.200 21.800L66 46.500C65.900 47.700 67.300 48 67.700 46.900L72.200 33C73.300 29.700 75.500 28.200 78 29C80.500 29.800 81.500 32.300 80.700 35.800L75 61C73 70 67.500 74 66.500 84')
d.line(hand)
d.line(smooth('35,59 41,63 43.500,70 42.500,78')); d.line(smooth('38,56.500 47,60 56,60.500 64,65'),fine=True); d.line(smooth('45,52 54,55.500 63,54.500 69,50.500'))
d.line(box(32.500,84,37,7.500,3.700)); d.line([dot(x,87.750,.9) for x in(39,45,51,57,63)],fine=True)

# 14 A bright jewel
d=new('Chitra')
d.line(P('M30 36H70L87 53L50 92L13 53Z')); d.line(P('M13 53H87')); d.line(P('M30 36L36.500 53L50 36L63.500 53L70 36')); d.line(P('M36.500 53L50 92L63.500 53'))
def spark(x,y,r): return smooth(f'{x},{y-r}! {x+r*.2},{y-r*.2} {x+r},{y}! {x+r*.2},{y+r*.2} {x},{y+r}! {x-r*.2},{y+r*.2} {x-r},{y}! {x-r*.2},{y-r*.2} {x},{y-r}!')
def star(x,y,r): return P(f'M{x} {y-r}Q{x} {y} {x+r} {y}Q{x} {y} {x} {y+r}Q{x} {y} {x-r} {y}Q{x} {y} {x} {y-r}Z')
d.line(star(50,18,10)); d.line(star(23,22,6)); d.line(star(79,24,7))

# 15 A shoot in the wind
d=new('Swati')
stem='40,90! 41,74 46,58 56,43 66,34!'
d.line(smooth(stem))
d.line(smooth('66,34! 67,22 77,13 92,13! 91,27 81,35.500 66,34!')); d.line(smooth('66,34! 74,28.500 84,19.500'),fine=True)
d.line(smooth('46.500,57! 34,58 24,50 21,36! 35,37 45,45 46.500,57!')); d.line(smooth('46.500,57! 39,50 29,42.500'),fine=True)
d.line(smooth('42.300,70! 50,61 61,60 71,66! 62,74 51,75.500 42.300,70!')); d.line(smooth('42.300,70! 52,68.500 63,66.500'),fine=True)
d.line(P('M22 90H60'))
d.line(P('M8 25H37.500A7 7 0 1 0 30.500 18'))
d.line(smooth('8,31.500 14,31.500 20,31.500'),fine=True)
d.line(P('M64 83H85A5.800 5.800 0 1 0 79.200 77.200'))

# 16 A decorated arch
d=new('Vishakha')
arch=smooth('24,40! 24,29 31,22 40,20 46,15.500 50,9! 54,15.500 60,20 69,22 76,29 76,40!')
d.line(arch)
d.line(smooth('32,40! 32.500,33 38,29 43.500,27.500 47.500,24 50,19.500! 52.500,24 56.500,27.500 62,29 67.500,33 68,40!'))
d.line(dot(50,5.500,1.900))
for m in(lambda p:p,mirror):
    d.solid(m(box(20,40,16,4.500,1.200))); d.line(m(P('M23 44.500V82M33 44.500V82'))); d.solid(m(box(18,82,20,8,1.200)))
    d.line(m(smooth('28,52! 31,58 28,64! 25,58 28,52!')),fine=True); d.line(m(P('M23 48.500H33M23 78H33')),fine=True)
d.line(smooth('36,42.300! 43,46.500 50,47.500 57,46.500 64,42.300!'))
for x,y,l in((41,45.900,9),(50,47.500,11),(59,45.900,9)): d.solid(smooth(f'{x},{y}! {x+3},{y+l*.5} {x},{y+l}! {x-3},{y+l*.5} {x},{y}!'))

# 17 A lotus
d=new('Anuradha')
petal=lambda w,h:smooth(f'50,76! {50-w*.75},{76-h*.28} {50-w},{76-h*.55} {50-w*.55},{76-h*.82} 50,{76-h}! {50+w*.55},{76-h*.82} {50+w},{76-h*.55} {50+w*.75},{76-h*.28} 50,76!')
for deg,w,h in((-78,8,45),(78,8,45),(-54,10,50),(54,10,50),(-28,11,55),(28,11,55),(0,12,60)): d.solid(turn(petal(w,h),deg,50,76))
d.line(smooth('50,30 49.500,44 50,58'),fine=True)
for a in(-28,28): d.line(turn(smooth('50,33 49.500,38 50,43'),a,50,76),fine=True)
d.line(smooth('30,84 40,87 50,87.800 60,87 70,84')); d.line(smooth('16,80.500 18,82 20.500,83.300'),fine=True);d.line(smooth('84,80.500 82,82 79.500,83.300'),fine=True)

# 18 An earring
d=new('Jyeshtha')
d.line(P('M50 24V19.500C50 14.500 56 14 56 9A5.700 5.700 0 0 0 44.600 9'))
d.solid(ell(50,31,8)); d.line(ell(50,31,3)); 
for k in range(8):
    a=math.radians(k*45); c,s=math.cos(a),math.sin(a); d.line(P(f'M{50+4.600*c} {31+4.600*s}L{50+6.400*c} {31+6.400*s}'),fine=True)
d.line(P('M50 39V44'))
d.line(smooth('45,46.500! 34,50 26,58 24,68!')); d.line(smooth('55,46.500! 66,50 74,58 76,68!'))
d.line(box(45,44,10,3.500,1.200))
d.solid(box(21,68,58,6.500,3.200))
d.line(smooth('29,59.500 39,62.500 50,63.500 61,62.500 71,59.500'),fine=True)
d.both(smooth('46.500,51 43,54 41,58'),fine=True); d.line(smooth('50,51! 52,54.500 50,58! 48,54.500 50,51!'),fine=True)
for x,l in((27,3),(38.500,6),(50,9),(61.500,6),(73,3)): d.line(P(f'M{x} 74.500V{74.5+l}')); d.line(ell(x,74.500+l+2.700,2.700))
d.line([dot(x,71.250,.8) for x in(29,36,43,50,57,64,71)],fine=True)

# 19 A bundle of roots
d=new('Mula')
def root(t): return smooth(t,False)
for m in(lambda p:p,mirror):
    d.solid(m(root('33,45! 31,57 22,64 10,71! 25,69 36,62 40,45!')))
    d.solid(m(root('37,45! 37,62 30,74 20,87! 36,77 45,63 45.500,45!')))
d.solid(root('44,45! 45,62 47,78 51,95! 54,78 55.500,62 56,45!'))
d.line([smooth('50,52 50,62 50.700,72')],fine=True)
d.line(smooth('33.500,33! 32,22 26,13!')) ; d.line(smooth('66.500,33! 68,22 74,13!'))
d.both(smooth('40,33! 40,21 36.500,9!'),fine=True); d.both(smooth('46.700,33! 47,20 46,6!'))
d.solid(box(30,33,40,12,3),gap=.3); d.line([P('M30.500 37H69.500'),P('M30.500 41H69.500')],fine=True)

# 20 A winnowing basket
d=new('Purva Ashadha')
outer=P('M8 78C14 56 16.500 41 20 30C23 20 31 17 50 17C69 17 77 20 80 30C83.500 41 86 56 92 78')
inner=P('M15.500 78C20.500 58 23 45 26.500 35C29 27 35 24.500 50 24.500C65 24.500 71 27 73.500 35C77 45 79.500 58 84.500 78')
d.line(outer); d.line(inner)
floor=Path(*inner,Line(inner[-1].end,inner[0].start))
xs=[(33,26.700),(41.500,25.100),(50,24.500),(58.500,25.100),(67,26.700)]
bots=[27,38.500,50,61.500,73]
for (x,y),b in zip(xs,bots): d.line(P(f"M{near(inner,x,y).replace(',',' ')}L{b} 78"),fine=b in(38.5,61.5))
allx=[lambda y:15.5+(78-y)*.243]+[ (lambda y,a=x,b=b,t=t:b+(a-b)*(78-y)/(78-t)) for (x,t),b in zip(xs,bots)]+[lambda y:84.5-(78-y)*.243]
for i in range(6):
    for j,y in enumerate((37,46,55,64,73) if i%2 else (41.5,50.5,59.5,68.5)):
        a,b=allx[i](y)+2.200,allx[i+1](y)-2.200
        if i in(0,5) and y<45: continue
        d.line(P(f'M{a} {y}H{b}'),fine=True)
d.solid(box(5,77,90,5,2.400))
for x,y in((30,88),(44,90.500),(57,87.500),(70,90)): d.line(turn(smooth(f'{x-2.800},{y}! {x},{y-1.600} {x+2.800},{y}! {x},{y+1.600} {x-2.800},{y}!'),-20,x,y),fine=x in(30,57))

# 21 An elephant's tusk
d=new('Uttara Ashadha')
d.line(smooth('19,29! 22,52 38,74 62,84 91,80! 70,72 55,58 49,42 48,25!'))
d.line(smooth('29,40 34,54 45,66 59,74'),fine=True)
b=smooth('15.500,14 32,7.500 49.500,10! 50.500,17 50.500,25! 34,22.500 18,29! 16,22 15.500,14!')
d.solid(b); d.line(smooth('16,19.500! 33,13 50.300,15.500!')); d.line([turn(dot(x,y,1),0) for x,y in((24,21.500),(33.500,18.800),(43,18.800))],fine=True)
d.line(smooth('10,44! 34,33.500 60,37!'),inside=smooth('19,29! 22,52 38,74 62,84 91,80! 70,72 55,58 49,42 48,25!'))

# 22 An ear
d=new('Shravana')
d.line(smooth('32.500,46 28.500,32 33,17 47,8 62,10 73.500,21 75.500,37 69,51 60,61 57,73 50,86 39.500,90.500 31.500,84 31,74'))
d.line(smooth('40,45 37.500,32 43.500,21 54,17.500 64,24 67,36 61.500,48 53.500,55.500 50.500,65 48,74'))
d.line(smooth('46.500,42 46,33.500 51,28.500 57,32 57.500,40 51.500,46.500 45,50.500'))
d.line(smooth('32.500,52.500 38,55 39,61 33.500,66')); d.line(ell(41.500,82,2.600))

# 23 A drum
b=Drawing()
b.solid(P('M20 22L43 50L20 78A30 7.500 0 0 0 80 78L57 50L80 22Z'),line=False)
b.line(P('M20 22L43 47M57 47L80 22M43 53L20 78A30 7.500 0 0 0 80 78L57 53'))
b.solid(ell(50,22,30,7.500)); b.line(ell(50,22,24.500,5),fine=True)
for x in(-15,0,15):
    y=22+7.5*math.sqrt(1-(x/30)**2); y2=78+7.5*math.sqrt(1-(x/30)**2)
    b.line(P(f'M{50+x} {y}L{50+x*.2} 47'),fine=x!=0); b.line(P(f'M{50+x*.2} 53L{50+x} {y2}'),fine=x!=0)
b.line(box(41.500,47,17,6,2.200))
d=new('Dhanishta')
d.lines=[(turn(p,-16),f) for p,f in b.lines]
d.line(smooth('58.200,47.600 68,45 78,47 83,54')); d.line(ell(84.500,57.800,4))

# 24 An empty circle
d=new('Shatabhisha')
d.line(ell(50,50,40)); d.line(ell(50,50,35),fine=True)

def cot(front):
    d=Drawing()
    A,B,C,D=(12,58),(88,58),(74,34),(26,34)
    if front:
        top=P('M26 34H74L88 58H12Z'); inn=P('M27.500 38H72.500L81.500 54H18.500Z')
        for x,s in((26,-1),(74,1)): d.line(P(f'M{x-2} 58V72H{x+2}V58'))
        d.solid(top); d.line(inn,fine=True)
        for k in range(-3,8):
            d.both(P(f'M50 {36+k*5}L20 {21+k*5}'),inside=inn,fine=True)
        d.line(P('M50 38V54'))
        for x in(14,86):
            d.solid(leg(x,64,28)); 
        d.solid(box(14,56,72,6.500))
        for x in(14,86): d.solid(box(x-4.500,52,9,12,1.500)); d.line(ell(x,49.500,2.500))
    return d
# 25 The front of a cot
S['Purva Bhadrapada']=cot(True); d=S['Purva Bhadrapada']; d.lines=[(shift(p,0,-10),f) for p,f in d.lines]

# 26 The back of a cot
d=new('Uttara Bhadrapada')
d.line(P('M10 75H90V79.500H10'),fine=True)
panel=box(14.500,26,71,28)
inn=P('M14.500 24C34 12 66 12 85.500 24V52H14.500Z')
d.solid(inn)
for x,t in((26,19.200),(38,15.900),(50,15),(62,15.900),(74,19.200)): d.line(P(f'M{x} {t}V52'),fine=x in(38,62))
d.solid(box(14.500,46,71,6),fine=True)
d.solid(box(9.500,56,81,8))
for k in range(9): d.line(P(f'M{18+k*8-2} 64L{18+k*8+2} 56'),fine=True)
for x in(12,88): d.solid(box(x-2.500,20,5,72,1)); d.solid(ell(x,16.500,3.500))

# 27 A fish
d=new('Revati')
bodyp='9,52! 20,38 38,31 56,36 72,48! 72,54! 56,66 38,72 20,66 9,52!'
d.line(smooth('30,33! 38,20 54,19 64,23! 58,29 58.500,37!')); d.line(smooth('42,71! 47,80 55,82! 55,75 58,65!'))
d.line(smooth('72,48! 81,41 91,29! 88,42 87.500,51 88.500,61 91,74! 81,62 72,54!'))
d.line([smooth('77,49 82,44.500 86,39'),smooth('78,51.300 82,51.300 85,51.300'),smooth('77,53.600 82,58.500 86,64.500')],fine=True)
B=smooth(bodyp); d.solid(B)
d.line(smooth('28,30! 36,42 36,60 28,74!'),inside=B)
d.line(ell(21,46,2.200)); d.line(smooth('9,52! 13,54.500 17,54.500'))
def scale(x,y,r=5): return P(f'M{x} {y-r}A{r} {r} 0 0 1 {x} {y+r}')
for x,ys in((41.500,(41.300,51.300,61.300)),(49,(46.300,56.300)),(56.500,(51.300,))):
    for y in ys: d.line(scale(x,y),fine=x>55)

names=list(S)
assert len(names)==27,len(names)
rows = lambda small: ''.join(f"  // {n}\n  '{S[n].d(small)}',\n" for n in names)
pathlib.Path(__file__).parents[2].joinpath('src/indian/signs.ts').write_text(f"""/** Drawn by scripts/signs/draw.py. The traditional sign of each nakshatra, in order, as lines in a 100 by 100 box. */
export const SIGNS: string[] = [
{rows(False)}];

/** The same with fewer details, for where they are small. */
export const SIGNS_SMALL: string[] = [
{rows(True)}];
""")

def crossings():
    """Every place where one line still runs across another."""
    from shapely.geometry import LineString
    for n in names:
        L=[LineString([(q.point(i/20).real,q.point(i/20).imag) for q in p for i in range(21)]) for p,_ in S[n].lines]
        for i,a in enumerate(L):
            for b in L[i+1:]:
                x=a.intersection(b)
                for g in getattr(x,'geoms',[x]):
                    if g.is_empty: continue
                    c=g.centroid; m=lambda l:min(c.distance(Point(l.coords[0])),c.distance(Point(l.coords[-1]))) if l.coords[0]!=l.coords[-1] else 9
                    if m(a)>.5 and m(b)>.5: yield n,round(c.x,1),round(c.y,1)
if '--check' in sys.argv: print(list(crossings()))
