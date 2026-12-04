from pathlib import Path
import json
import sys
from PIL import Image

root, output, ids_file = map(Path, sys.argv[1:4])
ids = json.loads(ids_file.read_bytes())
cols, width, height = map(int, sys.argv[4:7])
rows = (len(ids) + cols - 1) // cols
atlas = Image.new('RGBA', (cols * width, rows * height))
for slot, tex in enumerate(ids):
    with Image.open(root / f'texture-{tex}.png') as image:
        image = image.convert('RGBA').resize((width-4, height-4), Image.Resampling.LANCZOS)
        x, y = slot % cols * width, slot // cols * height
        atlas.paste(image, (x+2, y+2))
        for i in (0, 1):
            atlas.paste(image.crop((0, 0, image.width, 1)), (x+2,y+i))
            atlas.paste(image.crop((0,image.height-1,image.width,image.height)), (x+2,y+height-1-i))
            atlas.paste(image.crop((0,0,1,image.height)), (x+i,y+2))
            atlas.paste(image.crop((image.width-1,0,image.width,image.height)), (x+width-1-i,y+2))
atlas.save(output)

