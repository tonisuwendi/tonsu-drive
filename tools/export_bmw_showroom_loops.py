#!/usr/bin/env python3
"""Export widget-free production Android Showroom lighting loops for BMW M4 F82.

Reproduces the two owner-approved Milestone 5.2 visual baselines verbatim with
ZERO dashboard UI or readability scrims baked in, so the real Android app
composites live interactive widgets cleanly over the animated scene:

  - Night: Variant H Ultimate (render_variant_h_ultimate.py)
      -> android/app/src/main/res/raw/bmw_showroom_night_loop.mp4
  - Day:   Signature Master (render_day_showroom_master.py)
      -> android/app/src/main/res/raw/bmw_showroom_day_loop.mp4

Encoding profile calibrated for Android 13 / Allwinner T527 (ORCA G3) CedarX
hardware H.264 decoding and seamless ExoPlayer REPEAT_MODE_ONE looping:
  - 1280 x 720, 30 fps, exact 720 frames (24.000 s seamless loop)
  - H.264 Main/High level 4.0, yuv420p, BT.709 color tags (exact sRGB match)
  - Closed GOP every 2 s (-g 60 -keyint_min 60 -sc_threshold 0), zero B-frames
    (-bf 0) for instant loop wrap, low decoder surface memory, and fast resume
  - Video-only (-an) so Showroom playback never touches Android AudioFocus
  - -movflags +faststart for instant local RawResourceDataSource startup
"""

import argparse
from pathlib import Path
import subprocess
import sys

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
PROTO_DIR = ROOT / "docs/previews/phase-5-milestone-5-realistic"
RAW_DIR = ROOT / "android/app/src/main/res/raw"

sys.path.insert(0, str(PROTO_DIR))


def _encode_raw_loop(out_path: Path, frames_iter, width=1280, height=720, fps=30, crf=17):
    out_path.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        "ffmpeg", "-v", "error", "-y",
        "-f", "rawvideo", "-pix_fmt", "rgb24",
        "-video_size", f"{width}x{height}", "-framerate", str(fps), "-i", "-",
        "-an",
        "-c:v", "libx264", "-preset", "slow", "-crf", str(crf),
        "-profile:v", "main", "-level:v", "4.0",
        "-pix_fmt", "yuv420p",
        "-g", "60", "-keyint_min", "60", "-sc_threshold", "0", "-bf", "0",
        "-colorspace", "bt709", "-color_primaries", "bt709",
        "-color_trc", "bt709", "-color_range", "tv",
        "-movflags", "+faststart",
        str(out_path),
    ]
    with subprocess.Popen(cmd, stdin=subprocess.PIPE) as enc:
        for im in frames_iter:
            enc.stdin.write(im.tobytes())
        enc.stdin.close()
        if enc.wait():
            raise RuntimeError(f"FFmpeg failed encoding {out_path}")
    print(f"Exported {out_path} ({out_path.stat().st_size / 1024:.1f} KiB)", flush=True)


def export_night(crf=17):
    from render_night import DURATION, FPS
    from render_variant_e import H, W
    from render_variant_h import BASIS_ARCHIVE_H
    from render_variant_h_final import VariantHFinalRenderer
    from render_variant_h_ultimate import HIGHBEAM_ARCHIVE, VariantHUltimateRenderer

    renderer = VariantHUltimateRenderer(BASIS_ARCHIVE_H, HIGHBEAM_ARCHIVE)
    # Lock renderer onto the completely unmasked widget-free `showroom-dark.webp` master!
    renderer.base = renderer.master_lin
    renderer.ui_keepout = np.ones((H, W), dtype=np.float32)
    renderer.above_dock = np.ones((H, W), dtype=np.float32)

    def gen():
        for i in range(DURATION * FPS):
            # Calling VariantHFinalRenderer.frame on VariantHUltimateRenderer invokes
            # our upgraded _apply_main_projectors while skipping dashboard-night.png UI compositing!
            yield VariantHFinalRenderer.frame(renderer, i / FPS)

    _encode_raw_loop(RAW_DIR / "bmw_showroom_night_loop.mp4", gen(), crf=crf)


def export_day(crf=17):
    from render_day_showroom import DAY_BASIS_ARCHIVE
    from render_day_showroom_final import FINAL_ENV_ARCHIVE
    from render_day_showroom_master import MASTER_DAY_ARCHIVE, DayShowroomMasterRenderer
    from render_day_showroom_ultimate import ULTIMATE_DAY_ARCHIVE
    from render_night import DURATION, FPS, display

    renderer = DayShowroomMasterRenderer(
        DAY_BASIS_ARCHIVE, FINAL_ENV_ARCHIVE, ULTIMATE_DAY_ARCHIVE, MASTER_DAY_ARCHIVE
    )

    def gen():
        for i in range(DURATION * FPS):
            lin = renderer.render_scene_lin(i / FPS, body_only=False)
            yield Image.fromarray(np.uint8(display(lin) * 255.0 + 0.5))

    _encode_raw_loop(RAW_DIR / "bmw_showroom_day_loop.mp4", gen(), crf=crf)


def main():
    parser = argparse.ArgumentParser(description="Export widget-free BMW M4 Showroom Android loops")
    parser.add_argument("--theme", choices=("all", "night", "day"), default="all")
    parser.add_argument("--crf", type=int, default=17)
    opts = parser.parse_args()

    if opts.theme in ("all", "night"):
        export_night(crf=opts.crf)
    if opts.theme in ("all", "day"):
        export_day(crf=opts.crf)


if __name__ == "__main__":
    main()
