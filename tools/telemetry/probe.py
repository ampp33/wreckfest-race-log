import sys, struct, subprocess
import os  # the Python probe tool lives in the sibling wreckfest-telemetry repo
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "wreckfest-telemetry"))
from wreckfest_telemetry import *
from wreckfest_telemetry import _mem_and_bases, _hash_registry_lookup, _rd
def pid():
    found = subprocess.run(["pgrep","-f","Wreckfest_x64.exe"], capture_output=True).stdout.split()
    for p in found:
        try:
            if "Wreckfest_x64" in open(f"/proc/{int(p)}/maps").read(): return int(p)
        except Exception: pass
    sys.exit("Wreckfest isn't running (no Wreckfest_x64.exe process). Start the game, then run this again.")
PID = pid()
RACE_SIM_ARRAY_OFF=0x183c2c8
def sims(f, mb):
    out=[]
    for i in range(24):
        s=ru64(f, mb+RACE_SIM_ARRAY_OFF+i*8)
        if s: out.append((i,s))
    return out
def car_path(f, tb, rec):
    idx=ri32(f, rec+0x78)
    return rcstr(f, tb+NAME_ARR_OFF+idx*REGISTRY_STRIDE, 96) if idx is not None else None
if __name__=="__main__":
    with _mem_and_bases(PID) as (f, mb, tb):
        print("pid",PID,"module",hex(mb),"table",hex(tb))
        for i,s in sims(f,mb):
            rec=ru64(f,s+0xb38)
            print(i,hex(s),hex(rec or 0), car_path(f,tb,rec) if rec else None)
