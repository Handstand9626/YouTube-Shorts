"""Render a contact sheet (preview.png) of all GLB models with matplotlib."""
import glob, os
import numpy as np
import trimesh
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from mpl_toolkits.mplot3d.art3d import Poly3DCollection

HERE = os.path.dirname(os.path.abspath(__file__))
files = sorted(glob.glob(os.path.join(HERE, "glb", "*.glb")))
cols = 6
rows = int(np.ceil(len(files) / cols))
fig = plt.figure(figsize=(cols * 3.2, rows * 3.6), facecolor="#202428")
light = np.array([0.4, 0.8, 0.6]); light /= np.linalg.norm(light)

for i, f in enumerate(files):
    ax = fig.add_subplot(rows, cols, i + 1, projection="3d", facecolor="#202428")
    scene = trimesh.load(f, force="scene")
    for g in scene.dump():
        mat = g.visual.material
        bc = getattr(mat, "baseColorFactor", None)
        base = np.array([200, 200, 200, 255] if bc is None else bc, float)
        base = base[:3] / (255 if base.max() > 1 else 1)
        emit = getattr(mat, "emissiveFactor", None)
        shade = np.clip(g.face_normals @ light, 0, 1) * 0.7 + 0.3
        if emit is not None and np.max(emit) > 0.3:
            shade = np.ones_like(shade)
        cols_f = np.clip(base[None, :] * shade[:, None], 0, 1)
        v = g.vertices[:, [0, 2, 1]]  # Y-up -> matplotlib Z-up
        pc = Poly3DCollection(v[g.faces], facecolors=cols_f, edgecolors="none")
        ax.add_collection3d(pc)
    lo, hi = scene.bounds
    c = (lo + hi) / 2; r = (hi - lo).max() / 2
    ax.set_xlim(c[0] - r, c[0] + r); ax.set_ylim(c[2] - r, c[2] + r); ax.set_zlim(c[1] - r, c[1] + r)
    ax.view_init(elev=15, azim=-60)
    ax.set_axis_off()
    ax.set_title(os.path.basename(f)[:-4], color="white", fontsize=9)

plt.tight_layout()
plt.savefig(os.path.join(HERE, "preview.png"), dpi=110, facecolor=fig.get_facecolor())
print("saved preview.png")
