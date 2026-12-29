from pathlib import Path
import io
import cairosvg
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SVG = ROOT / "public" / "brand-wallet.svg"
ANDROID_RES = ROOT / "android" / "app" / "src" / "main" / "res"

png = cairosvg.svg2png(url=str(SVG), output_width=512, output_height=512)
image = Image.open(io.BytesIO(png)).convert("RGBA")
densities = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
for density, size in densities.items():
    folder = ANDROID_RES / f"mipmap-{density}"
    folder.mkdir(parents=True, exist_ok=True)
    icon = image.resize((size, size), Image.Resampling.LANCZOS)
    icon.save(folder / "ic_launcher.png", optimize=True)
    icon.save(folder / "ic_launcher_round.png", optimize=True)
    icon.save(folder / "ic_launcher_foreground.png", optimize=True)
print("Ícones Android atualizados com o símbolo oficial.")
