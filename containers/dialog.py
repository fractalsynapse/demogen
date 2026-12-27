"""Locate a showing GTK button. Never invoke the accessibility action."""
import pyatspi as a,sys
def lookup(node,depth=0):
    if depth>12:return
    try:
        if node.getRole()==a.ROLE_PUSH_BUTTON and node.name==sys.argv[1] and node.getState().contains(a.STATE_SHOWING):
            r=node.queryComponent().getExtents(a.DESKTOP_COORDS)
            if r.width>0 and r.height>0:
                print(r.x+r.width//2,r.y+r.height//2)
                sys.exit(0)
        for child in node:lookup(child,depth+1)
    except Exception:pass
lookup(a.Registry.getDesktop(0))
sys.exit(1)
