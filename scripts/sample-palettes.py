from pathlib import Path
from PIL import Image
import json,sys
root=Path(sys.argv[1])
data=json.loads((root/'scene-city.json').read_text('utf8'))
with (root/'palette-samples.bin').open('wb') as samples:
 for i in range(len(data['textures'])):
  p=root/f'texture-{i}.png'
  if p.exists():
   with Image.open(p) as im:samples.write(im.convert('RGBA').resize((32,32),Image.Resampling.BOX).tobytes())
  else:samples.write(bytes([255])*4096)
