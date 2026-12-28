"""Clock the unnormalized source, then encode a seekable constant-rate track."""
import time, gi, json, sys, resource
gi.require_version('Gst','1.0')
from gi.repository import Gst, GLib
Gst.init(None)
pipeline=Gst.parse_launch(
    'ximagesrc name=screen use-damage=false show-pointer=true ! video/x-raw,framerate=30/1 ! '
    'queue name=pending max-size-bytes=0 max-size-time=0 max-size-buffers=40 ! videorate ! videoconvert n-threads=3 ! video/x-raw,format=I420 ! '
    'vp8enc deadline=1 threads=6 cpu-used=14 target-bitrate=6500000 keyframe-max-dist=30 ! '
    'webmmux ! filesink location=/work/capture.webm')
loop=GLib.MainLoop()
times=[]
arrivals=[]
depths=[]
def stamp(pad,info):
    buf=info.get_buffer()
    if not times:
        print(json.dumps({'origin':(time.monotonic_ns()-buf.pts)/1e6}),flush=True)
    arrivals.append(round(time.monotonic_ns()/1e6,3))
    depths.append(pipeline.get_by_name('pending').get_property('current-level-buffers'))
    times.append(round(buf.pts/1e6,3))
    return Gst.PadProbeReturn.OK
pipeline.get_by_name('screen').get_static_pad('src').add_probe(Gst.PadProbeType.BUFFER,stamp)
def finish(*args):
    pipeline.send_event(Gst.Event.new_eos())
    return False
def received(bus,msg):
    if msg.type == Gst.MessageType.ERROR:
        print(msg.parse_error(),file=sys.stderr)
        loop.quit()
    elif msg.type == Gst.MessageType.EOS:
        usage=resource.getrusage(resource.RUSAGE_SELF)
        with open('/work/timing.json','w') as f:
            json.dump(dict(times=times,arrivals=arrivals,depths=depths,cpu=usage.ru_utime+usage.ru_stime,rssKiB=usage.ru_maxrss),f)
        loop.quit()
bus=pipeline.get_bus()
bus.add_signal_watch()
bus.connect('message',received)
GLib.io_add_watch(sys.stdin,GLib.IO_IN|GLib.IO_HUP,finish)
pipeline.set_state(Gst.State.PLAYING)
loop.run()
pipeline.set_state(Gst.State.NULL)
