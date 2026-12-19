"""Prepare transparent VP9 clips from the original animation folder (FFmpeg + NumPy)."""
import os, subprocess as sp, sys, json, concurrent.futures
from pathlib import Path
import numpy as np
ff=os.getenv('FF','ffmpeg')
src=Path(sys.argv[1])
dest=Path('public/animations')
manifest=json.loads((src/'manifest.json').read_text(encoding='utf8'))
def decode(name):
    data=sp.check_output([ff,'-v','error','-threads','2','-c:v','libvpx-vp9','-i',str(src/name),
        '-vf','crop=440:440:160:120','-pix_fmt','rgba','-f','rawvideo','-'])
    return np.frombuffer(data,np.uint8).reshape(-1,440,440,4).copy()
def encode(name,frames,shifts=None):
    wide=shifts is not None
    w,h=(960,600) if wide else (440,440)
    cmd=[ff,'-v','error','-y','-f','rawvideo','-s',f'{w}x{h}','-pix_fmt','rgba','-r','24','-i','-']
    if not wide:cmd+=['-vf','pad=960:600:160:120:color=black@0']
    cmd+=['-c:v','libvpx-vp9','-pix_fmt','yuva420p','-threads','3','-row-mt','1','-auto-alt-ref','0','-speed','5','-crf','18','-b:v','0',str(dest/name)]
    with sp.Popen(cmd,stdin=sp.PIPE) as enc:
        for i,f in enumerate(frames):
            if wide:
                x=270+int(shifts[i])
                out=np.zeros((600,960,4),np.uint8)
                out[120:560,x:x+440]=f
                f=out
            enc.stdin.write(f.tobytes())
        enc.stdin.close()
        if enc.wait():raise RuntimeError(name)
    print(name,len(frames),flush=True)
def nose(f):
    y,x=np.where((f[130:304,244:290,1]<55)&(f[130:304,244:290,3]>185))
    return int(np.median(x))+244,int(np.median(y))+130
def clean(f,name):
    # Reduce charcoal remnants in the transparent matte. Protect eyes and dark fabric.
    y=f[:,:,1].astype('int16')
    a=f[:,:,3]
    cap=np.clip((y-89)*6,0,255).astype('uint8')
    if 'play-spin' in name:
        cap[120:303,207:328]=255
    elif name.startswith('whitefox-'):
        cap[170:314,196:339]=255
    else:
        cap[208:316,160:287]=255
        if name.startswith('outfit-'):
            cap[286:420,144:336]=255
            if 'wake' in name or 'sleep' in name:cap[302:420,107:333]=255
    a[:]=np.minimum(a,cap)
    f[a==0,:3]=0
def spin():
    name='whitefox-play-spin.webm'
    frames=decode(name)
    # Match the intact ears to the nose on airborne frames cropped by the original export.
    template=frames[64].copy()
    tx,ty=nose(template)
    for j,f in enumerate(frames):
        if j>=70 and (f[110,:,3]>180).sum()>8:
            x,y=nose(f)
            assert abs(tx-x)<12 and 145<y<274,(j,x,y,tx,ty)
            head=np.roll(template,(y-ty,x-tx),(0,1))
            seam=y-24
            f[:seam]=head[:seam]
            for k in range(8):
                f[seam+k]=(head[seam+k]*(1-k/8)+f[seam+k]*(k/8)).astype(np.uint8)
        clean(f,name)
    encode(name,frames)
    # One short anticipation, four airborne strides and a stable landing.
    ids=[0,1,2,3,4,5,6,7,8]+list(range(68,124))
    # Start from a relaxed blink, then load the legs.
    ids[6:9]=[63,65,67]
    shifts=np.array([sum(60*np.clip((i-t)/8,0,1) for t in (71,83,95,105)) for i in ids],int)
    idle=decode('whitefox-idle-tail.webm')[:65]
    for f in idle:clean(f,'whitefox-idle-tail.webm')
    for side,sign in [('left',-1),('right',1)]:
        for leg,fs,xs in [('run',frames[ids],shifts),('return',frames[ids[::-1]],shifts[::-1]),('side',idle,[240]*len(idle))]:
            n=f'whitefox-{leg}-{side}.webm'
            encode(n,fs,sign*np.array(xs))
            manifest['anchors'][n].update(height=145,midX=240,footY=269)
            manifest['guestClips'][leg+'-'+side]=dict(run='向%s跃去',side='%s侧等候',**{'return':'从%s侧跳回'})[leg]%('左' if sign==-1 else '右')
    manifest['travelOffsets']=shifts.tolist()
def process(name):
    fs=decode(name)
    for f in fs:clean(f,name)
    encode(name,fs)
if __name__=='__main__':
    if src.resolve()==dest.resolve():raise ValueError('Use the original source directory')
    spin()
    for n in ['fox-look-right.webm','fox-wave-right.webm']:
        manifest['anchors'][n]['midX']=167  # mirrored tail changes sides but the face and paws are already aligned
    for clip,mid,height,foot in [('field-intro',172,117,270),('idle-calm',165,116,268),('intro',168,117,269),('grumpy',167,119,270),('idle',166,132,266),('sit',166,132,266),('pat',167,116,268),('sleep',174,117,269)]:
        manifest['anchors']['whitefox-'+clip+'.webm'].update(midX=mid,height=height,footY=foot)
    (dest/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    if '--all' in sys.argv:
        names=[n for n in manifest['anchors'] if n.startswith(('outfit-','fox-')) or n in ['whitefox-idle-tail.webm','whitefox-pat-paw.webm','whitefox-grumpy-tired.webm','whitefox-sleep-intro.webm','whitefox-sleep-loop.webm']]
        with concurrent.futures.ThreadPoolExecutor(3) as pool:list(pool.map(process,names))
