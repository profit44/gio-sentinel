# Draws GIO Sentinel's icon programmatically (radar rings + sweep). Usage: python3 scripts/make-icon.py
from PIL import Image, ImageDraw
import math, os
out = os.path.join(os.path.dirname(__file__), '..', 'mobile', 'assets', 'images')
def draw(size, bg=True, pad=0.0):
    im = Image.new('RGBA', (size, size), (11, 15, 20, 255) if bg else (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    c = size / 2; R = size * (0.40 - pad)
    teal = (79, 209, 197, 255)
    # sweep wedge
    layer = Image.new('RGBA', im.size, (0, 0, 0, 0))
    ImageDraw.Draw(layer).pieslice([c - R, c - R, c + R, c + R], -90, -35, fill=(79, 209, 197, 80))
    im.alpha_composite(layer); d = ImageDraw.Draw(im)
    for k in (1.0, 0.68, 0.36):
        r = R * k; w = max(2, int(size * 0.018))
        d.ellipse([c - r, c - r, c + r, c + r], outline=teal, width=w)
    a = math.radians(-35); w = max(3, int(size * 0.022))
    d.line([c, c, c + R * math.cos(a), c + R * math.sin(a)], fill=teal, width=w)
    # blips: one orange (alert), one green
    for (ang, rr, col) in ((-60, 0.55, (224, 123, 57, 255)), (150, 0.8, (229, 72, 77, 255)), (60, 0.3, (59, 143, 106, 255))):
        x = c + R * rr * math.cos(math.radians(ang)); y = c + R * rr * math.sin(math.radians(ang)); b = size * 0.035
        d.ellipse([x - b, y - b, x + b, y + b], fill=col)
    return im
draw(1024).save(os.path.join(out, 'icon.png'))
draw(1024, bg=False, pad=0.1).save(os.path.join(out, 'android-icon-foreground.png'))
Image.new('RGBA', (1024, 1024), (11, 15, 20, 255)).save(os.path.join(out, 'android-icon-background.png'))
mono = draw(1024, bg=False, pad=0.1).convert('L').point(lambda v: 255 if v > 10 else 0)
Image.merge('RGBA', (mono, mono, mono, mono)).save(os.path.join(out, 'android-icon-monochrome.png'))
draw(512).convert('RGB').save(os.path.join(out, 'splash-icon.png'))
draw(512).convert('RGB').save(os.path.join(out, '..', '..', '..', 'docs', 'icon-512.png'))
print('icons written')
