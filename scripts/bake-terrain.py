"""Makes src/assets/terrain.bin and terrain.jpg (see src/Terrain.jsx).

  python3 scripts/bake-terrain.py LATITUDE LONGITUDE SHEETS_DIR      (needs Pillow)

The exact place is an argument on purpose: this repository is public. SHEETS_DIR holds
glo24.tif and glo25.tif (Copernicus GLO-30, sheets N46 E024 and E025, AWS copernicus-dem-30m) and
wc.tif (ESA WorldCover 2021 v200, sheet N45E024).
"""
import os,sys,math,array,random,struct,zlib
LA,LO,D=float(sys.argv[1]),float(sys.argv[2]),os.path.join(sys.argv[3],'')
class WC:
    def __init__(s,level=0):
        s.f=open(D+'wc.tif','rb');b=s.f.read(16);assert b[:2]==b'II'
        assert struct.unpack('<H',b[2:4])[0]==42
        off=struct.unpack('<I',b[4:8])[0]
        for _ in range(level+1):
            s.f.seek(off);n=struct.unpack('<H',s.f.read(2))[0];e=s.f.read(12*n);off=struct.unpack('<I',s.f.read(4))[0];s.t={}
            for i in range(n):
                tag,ty,c=struct.unpack('<HHI',e[12*i:12*i+8]);v=e[12*i+8:12*i+12];sz={1:1,2:1,3:2,4:4,5:8,12:8,16:8}[ty]*c
                if sz>4:
                    p=s.f.tell();s.f.seek(struct.unpack('<I',v)[0]);v=s.f.read(sz);s.f.seek(p)
                if ty in(3,4,1,12,16):s.t[tag]=struct.unpack('<%d%s'%(c,{1:'B',3:'H',4:'I',12:'d',16:'Q'}[ty]),v[:sz])
        s.W,s.H=s.t[256][0],s.t[257][0];s.tw=s.t[322][0];s.th=s.t[323][0];s.nx=(s.W+s.tw-1)//s.tw;s.c={}
        s.pred=s.t.get(317,(1,))[0]
    def at(s,lat,lon):
        x=int((lon-24)/3*s.W);y=int((48-lat)/3*s.H);k=(y//s.th)*s.nx+x//s.tw
        if k not in s.c:
            s.f.seek(s.t[324][k]);r=s.f.read(s.t[325][k]);s.c[k]=zlib.decompress(r) if r else bytes(s.tw*s.th)
        return s.c[k][(y%s.th)*s.tw+x%s.tw]
from multiprocessing import Pool
from PIL import Image
KY=111170;KX=111320*math.cos(math.radians(LA));AX=342  # compass direction of world +x
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','src','assets','')
class Glo:
    def __init__(s,lo):
        s.f=open(D+f'glo{lo}.tif','rb');b=s.f.read(8);assert b[:4]==b'II*\0'
        s.f.seek(struct.unpack('<I',b[4:])[0]);n=struct.unpack('<H',s.f.read(2))[0];e=s.f.read(12*n);t={}
        for i in range(n):
            tag,ty,c=struct.unpack('<HHI',e[12*i:12*i+8]);v=e[12*i+8:12*i+12];q={3:('H',2),4:('I',4),12:('d',8)}.get(ty)
            if not q:continue
            if q[1]*c>4:
                s.f.seek(struct.unpack('<I',v)[0]);v=s.f.read(q[1]*c)
            t[tag]=struct.unpack('<%d%s'%(c,q[0]),v[:q[1]*c])
        s.t=t;s.W,s.H=t[256][0],t[257][0];s.tw,s.th=t[322][0],t[323][0];s.nx=(s.W+s.tw-1)//s.tw;s.c={}
    def tile(s,k):
        if k not in s.c:
            s.f.seek(s.t[324][k]);r=bytearray(zlib.decompress(s.f.read(s.t[325][k])));w=s.tw;p=s.t.get(317,(1,))[0];out=array.array('f')
            for y in range(s.th):
                row=r[y*w*4:(y+1)*w*4]
                if p==3:
                    a=0
                    for i in range(len(row)):a=(a+row[i])&255;row[i]=a
                    z=bytearray(w*4);z[3::4]=row[0:w];z[2::4]=row[w:2*w];z[1::4]=row[2*w:3*w];z[0::4]=row[3*w:];row=z
                out.frombytes(bytes(row))
            s.c[k]=out
        return s.c[k]
    def px(s,i,j):
        i=min(max(i,0),s.H-1);j=min(max(j,0),s.W-1);return s.tile((i//s.th)*s.nx+j//s.tw)[(i%s.th)*s.tw+j%s.tw]
G={}
def H(lat,lon):
    lat=min(46.9999,max(46.0001,lat))
    lo=24 if lon<25 else 25
    if lo not in G:G[lo]=Glo(lo)
    g=G[lo];r=(47-lat)*g.H-0.0;c=(lon-lo)*g.W;i=int(r);j=int(c);f=r-i;q=c-j      # pixel centers lie on whole arc-seconds
    return (g.px(i,j)*(1-f)+g.px(i+1,j)*f)*(1-q)+(g.px(i,j+1)*(1-f)+g.px(i+1,j+1)*f)*q
def geo(x,z):
    r=math.hypot(x,z);t=math.atan2(z,x)+math.radians(AX)
    return LA+r*math.cos(t)/KY,LO+r*math.sin(t)/KX
def soft(x,z):
    r=math.hypot(x,z);w=12 if r<500 else 0
    if not w:return H(*geo(x,z))
    return sum(H(*geo(x+a*w,z+b*w)) for a in(-1,0,1) for b in(-1,0,1))/9
N,M,R0,R1=480,150,12.,30000.
def h1(i,j):
    n=(i*374761393+j*668265263)&0xffffffff;n=((n^(n>>13))*1274126177)&0xffffffff;return ((n^(n>>16))&0xffff)/65535
def noise(x,y):
    i=math.floor(x);j=math.floor(y);f=x-i;g=y-j;f=f*f*(3-2*f);g=g*g*(3-2*g)
    return (h1(i,j)*(1-f)+h1(i+1,j)*f)*(1-g)+(h1(i,j+1)*(1-f)+h1(i+1,j+1)*f)*g
COL={10:(47,68,34),20:(84,100,50),30:(108,124,64),40:(141,142,80),50:(120,122,92),60:(140,134,112),80:(74,100,120),90:(80,110,70),0:(108,124,64)}
W,HH,T0=4096,896,60.
def rows(j):
    w=rows.w if hasattr(rows,'w') else WC();rows.w=w
    r=T0*(R1/T0)**((j+.5)/HH);out=bytearray()
    for i in range(W):
        t=2*math.pi*(i+.5)/W;x=r*math.cos(t);z=r*math.sin(t)
        s=14;dx=(noise(x/s,z/s)-.5)*16;dz=(noise(x/s+40,z/s+9)-.5)*16
        c=w.at(*geo(x+dx,z+dz))
        if c in(10,50) and r<(450 if c==10 else 330) and 78<(math.degrees(t)+AX)%360<137:c=30
        q=COL.get(c,COL[30])
        v=noise(i/2.6,j/1.9);u=noise(i/17+5,j/11);b=noise(x/90+3,z/90)
        k=(.72+.5*v+.06*u) if c==10 else (.90+.10*v+.10*u+.06*(b-.5))
        if c==50:
            if v>.72:q=(196,186,170);k=1
            elif v>.55:q=(140,84,62);k=1
            elif v<.4:q=COL[10];k=1
        elif c==30 and b>.62:q=(124,130,72)
        out+=bytes(min(255,int(p*k)) for p in q)
    return bytes(out)
if __name__=='__main__':
    h0=soft(0,0);hs=array.array('h')
    for j in range(M):
        r=R0*(R1/R0)**(j/(M-1))
        for i in range(N):
            t=2*math.pi*i/N;v=soft(r*math.cos(t),r*math.sin(t))-h0-r*r*.87/12742000
            hs.append(int(round(max(-3200,min(3200,v))*10)))
    w=WC();rnd=random.Random(5);trees=array.array('h');houses=array.array('h')
    st=10
    for a in range(-240,241):
        for b in range(-240,241):
            x=a*st;z=b*st;r=math.hypot(x,z)
            if r<45 or r>2400:continue
            c=w.at(*geo(x,z));x+=rnd.uniform(-4,4);z+=rnd.uniform(-4,4)
            # cleared since: open towards the town on a photo of 2025 (compass 78 to 137)
            if c==10 and r<450 and 78<(math.degrees(math.atan2(z,x))+AX)%360<137:continue
            if c==50 and r<330:continue                    # placed by hand from the photo, see Terrain.jsx
            if c==10 and r<750 and (r<450 or rnd.random()<.6): trees.extend((int(x*10),int(z*10)))
            if c==50 and rnd.random()<.28: houses.extend((int(x*10),int(z*10)))
    print('h0',round(h0,1),'range',min(hs)/10,max(hs)/10,'trees',len(trees)//2,'houses',len(houses)//2)
    open(OUT+'terrain.bin','wb').write(struct.pack('<6H',N,M,int(R0),int(R1),len(trees)//2,len(houses)//2)+hs.tobytes()+trees.tobytes()+houses.tobytes())
    with Pool(8) as p: data=b''.join(p.map(rows,range(HH),chunksize=16))
    im=Image.frombytes('RGB',(W,HH),data);im.save(OUT+'terrain.jpg',quality=82,optimize=True)
