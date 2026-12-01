# Joins screenshots side by side. Usage: python3 dev/sheet.py out.png a.png b.png ...
import sys
from PIL import Image
out=sys.argv[1]; files=sys.argv[2:]
ims=[Image.open(f) for f in files]
w=max(i.width for i in ims); h=max(i.height for i in ims)
S=Image.new('RGB',(w*len(ims)+10*(len(ims)-1),h),'white')
x=0
for i in ims: S.paste(i,(x,0)); x+=i.width+10
S.save(out)
