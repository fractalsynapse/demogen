"""Deliver timed XTEST motion in desktop pixels, including while dragging."""
import ctypes as c,sys,time
X=c.CDLL('libX11.so.6')
T=c.CDLL('libXtst.so.6')
X.XOpenDisplay.restype=c.c_void_p
d=c.c_void_p(X.XOpenDisplay(None))
assert d
a=[c.c_int() for _ in range(7)]
X.XQueryPointer(d,X.XDefaultRootWindow(d),*[c.byref(i) for i in a])
ox,oy=a[2].value,a[3].value
x,y,duration,bend=map(float,sys.argv[1:])
dx,dy=x-ox,y-oy
n=max(1,round(duration/8))
start=time.monotonic()
for i in range(1,n+1):
    f=i/n
    u=f**3*(10+f*(-15+6*f))
    b=u*(1-u)*bend
    T.XTestFakeMotionEvent(d,0,round(ox+dx*u+dy*b),round(oy+dy*u-dx*b),0)
    X.XFlush(d)
    time.sleep(max(0,start+duration*f/1000-time.monotonic()))
X.XCloseDisplay(d)
