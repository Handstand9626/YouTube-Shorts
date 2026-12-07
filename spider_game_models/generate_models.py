"""Generate low-poly GLB models for an original web-swinging hero game (Unreal Engine).

Run:  python3 generate_models.py
Output: ./glb/*.glb  (glTF 2.0, meters, Y-up; Unreal's glTF importer converts to cm / Z-up)

All designs are original. Pivot of every model = bottom center (feet / base on the ground).
Each model is split into named parts with PBR materials, so Unreal creates one material slot per colour.
"""
import os
import numpy as np
import trimesh
from trimesh.visual.material import PBRMaterial
from trimesh.transformations import rotation_matrix

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "glb")

# ---------------------------------------------------------------- materials
def mat(name, rgb, metal=0.0, rough=0.6, emit=None):
    return PBRMaterial(
        name=name,
        baseColorFactor=[*rgb, 1.0],
        metallicFactor=metal,
        roughnessFactor=rough,
        emissiveFactor=emit,
    )

M = {
    # hero "Weaver": navy suit, orange accents, cyan visor
    "suit": mat("M_Hero_Suit", (0.05, 0.08, 0.18), rough=0.45),
    "accent": mat("M_Hero_Accent", (0.95, 0.45, 0.08), rough=0.4),
    "visor": mat("M_Hero_Visor", (0.2, 0.9, 1.0), rough=0.1, emit=(0.2, 0.9, 1.0)),
    "glove": mat("M_Hero_Glove", (0.12, 0.12, 0.14), rough=0.7),
    # enemies
    "hoodie": mat("M_Thug_Hoodie", (0.35, 0.05, 0.05), rough=0.9),
    "jeans": mat("M_Thug_Pants", (0.12, 0.15, 0.25), rough=0.9),
    "skin": mat("M_Skin", (0.78, 0.58, 0.45), rough=0.7),
    "mask": mat("M_Thug_Mask", (0.08, 0.08, 0.08), rough=0.8),
    "robot": mat("M_Robot_Body", (0.55, 0.57, 0.6), metal=0.9, rough=0.35),
    "robot_dark": mat("M_Robot_Dark", (0.12, 0.12, 0.14), metal=0.7, rough=0.5),
    "red_glow": mat("M_Robot_Eye", (1.0, 0.1, 0.05), rough=0.2, emit=(1.0, 0.1, 0.05)),
    "hazard": mat("M_Hazard_Yellow", (0.95, 0.75, 0.05), metal=0.3, rough=0.5),
    # city
    "concrete": mat("M_Concrete", (0.55, 0.55, 0.52), rough=0.95),
    "brick": mat("M_Brick", (0.55, 0.25, 0.18), rough=0.95),
    "glass": mat("M_Glass_Window", (0.25, 0.45, 0.6), metal=0.6, rough=0.08),
    "window_lit": mat("M_Window_Lit", (1.0, 0.85, 0.5), emit=(0.9, 0.75, 0.4)),
    "roof": mat("M_Roof", (0.22, 0.22, 0.24), rough=0.9),
    "metal": mat("M_Metal", (0.4, 0.4, 0.42), metal=1.0, rough=0.4),
    "asphalt": mat("M_Asphalt", (0.08, 0.08, 0.09), rough=0.95),
    "line_white": mat("M_Road_Line", (0.9, 0.9, 0.85), rough=0.7),
    "sidewalk": mat("M_Sidewalk", (0.62, 0.62, 0.6), rough=0.9),
    "wood": mat("M_Wood", (0.45, 0.3, 0.18), rough=0.85),
    "lamp_light": mat("M_Lamp_Light", (1.0, 0.95, 0.8), emit=(1.0, 0.9, 0.7)),
    # props
    "web": mat("M_Web", (0.92, 0.95, 1.0), rough=0.3, emit=(0.15, 0.17, 0.2)),
    "car_paint": mat("M_Car_Paint", (0.1, 0.35, 0.75), metal=0.7, rough=0.25),
    "tire": mat("M_Tire", (0.04, 0.04, 0.04), rough=0.9),
    "headlight": mat("M_Headlight", (1.0, 1.0, 0.9), emit=(1.0, 1.0, 0.85)),
    "taillight": mat("M_Taillight", (0.9, 0.05, 0.05), emit=(0.8, 0.05, 0.05)),
    "health": mat("M_Pickup_Health", (0.1, 0.9, 0.3), emit=(0.05, 0.6, 0.15)),
    "token": mat("M_Pickup_Token", (1.0, 0.75, 0.1), metal=1.0, rough=0.2, emit=(0.4, 0.3, 0.0)),
}

# ---------------------------------------------------------------- primitives
def _place(mesh, pos=(0, 0, 0), rot=None):
    if rot is not None:  # rot = (axis, degrees) or list of them
        rots = [rot] if isinstance(rot[1], (int, float)) else rot
        for axis, deg in rots:
            mesh.apply_transform(rotation_matrix(np.radians(deg), axis))
    mesh.apply_translation(pos)
    return mesh

def box(size, pos=(0, 0, 0), rot=None):
    return _place(trimesh.creation.box(extents=size), pos, rot)

def cyl(r, h, pos=(0, 0, 0), rot=None, sections=16):
    # trimesh cylinders run along Z; rotate to Y-up by default
    m = trimesh.creation.cylinder(radius=r, height=h, sections=sections)
    m.apply_transform(rotation_matrix(np.radians(-90), (1, 0, 0)))
    return _place(m, pos, rot)

def sphere(r, pos=(0, 0, 0), sub=2, scale=None):
    m = trimesh.creation.icosphere(subdivisions=sub, radius=r)
    if scale is not None:
        m.apply_scale(scale)
    return _place(m, pos)

def capsule(r, h, pos=(0, 0, 0), rot=None):
    m = trimesh.creation.capsule(radius=r, height=h, count=[12, 12])
    m.apply_transform(rotation_matrix(np.radians(-90), (1, 0, 0)))
    return _place(m, pos, rot)

def cone(r, h, pos=(0, 0, 0), rot=None, sections=16):
    m = trimesh.creation.cone(radius=r, height=h, sections=sections)
    m.apply_transform(rotation_matrix(np.radians(-90), (1, 0, 0)))
    return _place(m, pos, rot)

def torus(R, r, pos=(0, 0, 0), rot=None):
    m = trimesh.creation.torus(major_radius=R, minor_radius=r, major_sections=24, minor_sections=10)
    m.apply_transform(rotation_matrix(np.radians(-90), (1, 0, 0)))  # lie flat (ring in XZ plane)
    return _place(m, pos, rot)

# ---------------------------------------------------------------- model builder
class Model:
    def __init__(self, name):
        self.name = name
        self.parts = {}  # material key -> list of meshes

    def add(self, mkey, *meshes):
        self.parts.setdefault(mkey, []).extend(meshes)
        return self

    def save(self):
        scene = trimesh.Scene()
        for mkey, meshes in self.parts.items():
            merged = trimesh.util.concatenate(meshes)
            merged.visual = trimesh.visual.TextureVisuals(material=M[mkey])
            scene.add_geometry(merged, node_name=f"{self.name}_{mkey}", geom_name=f"{self.name}_{mkey}")
        path = os.path.join(OUT, f"{self.name}.glb")
        scene.export(path)
        tris = sum(len(g.faces) for g in scene.geometry.values())
        lo, hi = scene.bounds
        print(f"{self.name:28s} {tris:6d} tris  size {np.round(hi - lo, 2)} m")

# ================================================================ HERO
def humanoid(m, *, torso, arms, legs, hands, feet, height=1.8, bulk=1.0):
    """Generic blocky-capsule humanoid, feet at y=0, facing +Z, A-pose."""
    s = height / 1.8
    b = bulk
    for x in (-0.11, 0.11):
        m.add(legs, capsule(0.075 * s * b, 0.38 * s, (x * s * b, 0.66 * s, 0)))   # thigh
        m.add(legs, capsule(0.062 * s * b, 0.36 * s, (x * s * b, 0.27 * s, 0)))   # shin
        m.add(feet, box((0.11 * s * b, 0.07 * s, 0.24 * s), (x * s * b, 0.035 * s, 0.04 * s)))
    m.add(torso, box((0.32 * s * b, 0.16 * s, 0.2 * s * b), (0, 0.92 * s, 0)))    # pelvis
    m.add(torso, capsule(0.17 * s * b, 0.2 * s, (0, 1.17 * s, 0)))                # chest
    m.add(torso, box((0.44 * s * b, 0.12 * s, 0.22 * s * b), (0, 1.36 * s, 0)))  # shoulders
    for side in (-1, 1):
        x = side * 0.27 * s * b
        m.add(arms, capsule(0.058 * s * b, 0.26 * s, (x, 1.2 * s, 0), rot=((0, 0, 1), side * 12)))
        m.add(arms, capsule(0.05 * s * b, 0.24 * s, (x + side * 0.06 * s, 0.93 * s, 0), rot=((0, 0, 1), side * 12)))
        m.add(hands, sphere(0.055 * s * b, (x + side * 0.09 * s, 0.75 * s, 0), sub=1, scale=(0.8, 1.2, 0.6)))
    m.add(torso, cyl(0.055 * s, 0.1 * s, (0, 1.46 * s, 0)))                       # neck
    return s

def build_hero():
    m = Model("SM_Hero_Weaver")
    s = humanoid(m, torso="suit", arms="suit", legs="suit", hands="glove", feet="glove")
    # head + single wraparound visor (original design)
    m.add("suit", sphere(0.12 * s, (0, 1.62 * s, 0), sub=3, scale=(0.9, 1.1, 1.0)))
    m.add("visor", box((0.2 * s, 0.045 * s, 0.06 * s), (0, 1.64 * s, 0.095 * s)))
    # orange accents: hex chest emblem, side stripes, wrist shooters, boot cuffs, belt
    emblem = trimesh.creation.cylinder(radius=0.07 * s, height=0.02, sections=6)
    m.add("accent", _place(emblem, (0, 1.24 * s, 0.17 * s)))
    for side in (-1, 1):
        m.add("accent", box((0.03 * s, 0.5 * s, 0.03 * s), (side * 0.17 * s, 1.15 * s, 0.0)))
        m.add("accent", cyl(0.055 * s, 0.07 * s, (side * 0.36 * s, 0.82 * s, 0), rot=((0, 0, 1), side * 12)))
        m.add("visor", box((0.03 * s, 0.02 * s, 0.02 * s), (side * 0.37 * s, 0.82 * s, 0.05 * s)))  # shooter nozzle
        m.add("accent", cyl(0.07 * s, 0.05 * s, (side * 0.11 * s, 0.12 * s, 0)))                   # boot cuff
        m.add("accent", box((0.06 * s, 0.25 * s, 0.03 * s), (side * 0.11 * s, 0.66 * s, 0.07 * s)))  # thigh panel
    m.add("accent", box((0.34 * s, 0.05 * s, 0.22 * s), (0, 0.98 * s, 0)))  # belt
    m.save()

# ================================================================ ENEMIES
def build_thug():
    m = Model("SM_Enemy_Thug")
    s = humanoid(m, torso="hoodie", arms="hoodie", legs="jeans", hands="skin", feet="mask", bulk=1.1)
    m.add("mask", sphere(0.12 * s, (0, 1.62 * s, 0), sub=2, scale=(0.95, 1.1, 1.0)))   # balaclava
    m.add("skin", box((0.16 * s, 0.05 * s, 0.03 * s), (0, 1.64 * s, 0.1 * s)))         # eye slit
    m.add("hoodie", sphere(0.15 * s, (0, 1.66 * s, -0.03 * s), sub=2))                  # hood
    m.add("metal", cyl(0.025, 0.7, (0.42, 0.95, 0.15), rot=((1, 0, 0), 60)))            # pipe weapon
    m.save()

def build_drone():
    m = Model("SM_Enemy_Drone")
    h = 1.0  # hover height of body centre above pivot
    m.add("robot", sphere(0.3, (0, h, 0), sub=2, scale=(1.0, 0.7, 1.0)))
    m.add("robot_dark", torus(0.32, 0.04, (0, h, 0)))
    m.add("red_glow", sphere(0.09, (0, h, 0.26), sub=2))
    for i, a in enumerate((45, 135, 225, 315)):
        ang = np.radians(a)
        x, z = np.cos(ang) * 0.5, np.sin(ang) * 0.5
        m.add("robot_dark", box((0.5, 0.04, 0.06), (x / 2, h + 0.08, z / 2), rot=((0, 1, 0), -a)))
        m.add("robot", cyl(0.05, 0.08, (x, h + 0.12, z)))
        m.add("robot_dark", box((0.36, 0.01, 0.05), (x, h + 0.17, z), rot=((0, 1, 0), i * 45)))  # rotor blade
    m.add("hazard", cyl(0.04, 0.25, (0, h - 0.3, 0.1), rot=((1, 0, 0), 30)))  # blaster
    m.save()

def build_heavy():
    m = Model("SM_Enemy_HeavyMech")
    for x in (-0.45, 0.45):
        m.add("robot_dark", box((0.35, 0.15, 0.6), (x, 0.075, 0.05)))
        m.add("robot", box((0.28, 0.7, 0.3), (x, 0.5, 0)))
        m.add("hazard", box((0.3, 0.12, 0.32), (x, 0.9, 0)))
        m.add("robot", box((0.32, 0.6, 0.34), (x, 1.25, 0)))
    m.add("robot", box((1.4, 0.9, 0.9), (0, 2.0, 0)))
    m.add("robot_dark", box((1.0, 0.25, 0.05), (0, 2.15, 0.46)))
    m.add("red_glow", box((0.7, 0.08, 0.04), (0, 2.15, 0.48)))
    m.add("hazard", box((1.42, 0.12, 0.92), (0, 1.6, 0)))
    m.add("robot_dark", sphere(0.25, (0.85, 2.25, 0), sub=1))                     # right shoulder
    m.add("robot", cyl(0.18, 0.9, (0.95, 1.85, 0.3), rot=((1, 0, 0), 70)))         # cannon
    m.add("robot_dark", cyl(0.1, 0.3, (0.95, 1.7, 0.75), rot=((1, 0, 0), 70)))
    m.add("robot_dark", sphere(0.25, (-0.85, 2.25, 0), sub=1))                    # left shoulder
    m.add("robot", box((0.3, 0.8, 0.3), (-0.95, 1.7, 0)))
    for dz in (-0.1, 0.1):
        m.add("metal", box((0.08, 0.3, 0.06), (-0.95, 1.15, dz)))                 # claw
    m.add("robot_dark", box((0.2, 0.5, 0.2), (0.4, 2.6, -0.35)))                  # exhaust
    m.save()

# ================================================================ CITY
def windows_on_box(m, w, d, base_y, floors, cols_x, cols_z, lit_ratio, rng, floor_h):
    """Put thin window panes on all 4 facades of a box building."""
    for f in range(floors):
        y = base_y + f * floor_h + floor_h * 0.55
        for i in range(cols_x):
            x = -w / 2 + (i + 0.5) * w / cols_x
            for zf in (1, -1):
                key = "window_lit" if rng.random() < lit_ratio else "glass"
                m.add(key, box((w / cols_x * 0.6, floor_h * 0.55, 0.04), (x, y, zf * (d / 2 + 0.01))))
        for i in range(cols_z):
            z = -d / 2 + (i + 0.5) * d / cols_z
            for xf in (1, -1):
                key = "window_lit" if rng.random() < lit_ratio else "glass"
                m.add(key, box((0.04, floor_h * 0.55, d / cols_z * 0.6), (xf * (w / 2 + 0.01), y, z)))

def build_skyscraper(name, w, d, floors, facade, seed, setback=False, spire=False):
    rng = np.random.default_rng(seed)
    m = Model(name)
    fh = 3.5
    H = floors * fh
    m.add(facade, box((w, H, d), (0, H / 2, 0)))
    m.add("concrete", box((w + 0.6, 0.6, d + 0.6), (0, H + 0.3, 0)))  # roof ledge (grab/perch spot)
    m.add("concrete", box((w + 0.3, 4.0, d + 0.3), (0, 2.0, 0)))      # ground floor base
    windows_on_box(m, w, d, 4.0, floors - 2, max(2, int(w / 3)), max(2, int(d / 3)), 0.3, rng, fh)
    top = H + 0.6
    if setback:
        w2, d2, f2 = w * 0.65, d * 0.65, max(4, floors // 3)
        H2 = f2 * fh
        m.add(facade, box((w2, H2, d2), (0, top + H2 / 2, 0)))
        m.add("concrete", box((w2 + 0.5, 0.5, d2 + 0.5), (0, top + H2 + 0.25, 0)))
        windows_on_box(m, w2, d2, top, f2 - 1, max(2, int(w2 / 3)), max(2, int(d2 / 3)), 0.3, rng, fh)
        top += H2 + 0.5
    m.add("roof", box((w * 0.3, 3.0, d * 0.3), (w * 0.2, top + 1.5, -d * 0.2)))  # stair house
    m.add("metal", box((2.0, 1.2, 1.5), (-w * 0.25, top + 0.6, d * 0.2)))       # AC unit
    if spire:
        m.add("metal", cyl(0.3, 18, (0, top + 9, 0)))
        m.add("taillight", sphere(0.4, (0, top + 18.3, 0), sub=1))
    m.save()

def build_water_tower():
    m = Model("SM_Roof_WaterTower")
    for x in (-1.2, 1.2):
        for z in (-1.2, 1.2):
            m.add("metal", box((0.2, 3.0, 0.2), (x, 1.5, z)))
    m.add("wood", cyl(1.8, 3.0, (0, 4.5, 0), sections=20))
    m.add("roof", cone(2.0, 1.2, (0, 6.0, 0), sections=20))
    m.save()

def build_antenna():
    m = Model("SM_Roof_Antenna")
    m.add("metal", cyl(0.08, 8, (0, 4, 0), sections=8))
    for y in (2.5, 4.5, 6.5):
        m.add("metal", box((1.8 - y * 0.15, 0.05, 0.05), (0, y, 0)))
    m.add("taillight", sphere(0.15, (0, 8.1, 0), sub=1))
    m.save()

def build_street():
    m = Model("SM_Street_Segment_20m")  # 20 m long (Z), 2 lanes + sidewalks, tiles seamlessly
    m.add("asphalt", box((10, 0.1, 20), (0, 0.05, 0)))
    for z in np.arange(-9, 10, 4):
        m.add("line_white", box((0.15, 0.01, 2.0), (0, 0.105, z)))
    for x in (-6.5, 6.5):
        m.add("sidewalk", box((3, 0.25, 20), (x, 0.125, 0)))
        m.add("concrete", box((0.2, 0.27, 20), (x - np.sign(x) * 1.5, 0.135, 0)))  # curb
    m.save()

def build_street_lamp():
    m = Model("SM_StreetLamp")
    m.add("metal", cyl(0.12, 0.4, (0, 0.2, 0), sections=10))
    m.add("metal", cyl(0.06, 6.0, (0, 3.2, 0), sections=10))
    m.add("metal", box((1.4, 0.08, 0.08), (0.65, 6.1, 0)))
    m.add("metal", box((0.5, 0.15, 0.3), (1.3, 6.0, 0)))
    m.add("lamp_light", box((0.42, 0.03, 0.24), (1.3, 5.92, 0)))
    m.save()

# ================================================================ PROPS / FX
def build_web_line():
    # 1 m long along +X from origin: scale X in Unreal to stretch from hand to anchor point
    m = Model("SM_FX_WebLine_1m")
    m.add("web", cyl(0.02, 1.0, (0.5, 0, 0), rot=((0, 0, 1), -90), sections=6))
    m.save()

def build_web_impact():
    m = Model("SM_FX_WebSplat")  # flat decal-like mesh, lies on surface
    m.add("web", cyl(0.25, 0.02, (0, 0.01, 0), sections=12))
    for a in range(0, 360, 45):
        m.add("web", box((0.6, 0.015, 0.03), (0, 0.02, 0), rot=((0, 1, 0), a)))
    for r in (0.35, 0.55):
        m.add("web", torus(r, 0.012, (0, 0.02, 0)))
    m.save()

def build_web_ball():
    m = Model("SM_FX_WebBall")  # projectile, pivot centred
    m.add("web", sphere(0.12, (0, 0, 0), sub=1))
    m.save()

def build_car():
    m = Model("SM_Car_Sedan")
    m.add("car_paint", box((1.8, 0.6, 4.4), (0, 0.65, 0)))
    m.add("car_paint", box((1.6, 0.55, 2.2), (0, 1.22, -0.2)))
    m.add("glass", box((1.5, 0.42, 0.05), (0, 1.22, 0.92), rot=((1, 0, 0), -25)))
    m.add("glass", box((1.5, 0.42, 0.05), (0, 1.22, -1.32), rot=((1, 0, 0), 25)))
    for x in (-0.81, 0.81):
        m.add("glass", box((0.02, 0.38, 1.9), (x, 1.24, -0.2)))
    for x in (-0.82, 0.82):
        for z in (-1.4, 1.4):
            m.add("tire", cyl(0.34, 0.25, (x, 0.34, z), rot=((0, 0, 1), 90), sections=16))
    for x in (-0.6, 0.6):
        m.add("headlight", box((0.35, 0.12, 0.03), (x, 0.75, 2.21)))
        m.add("taillight", box((0.35, 0.12, 0.03), (x, 0.8, -2.21)))
    m.save()

def build_health():
    m = Model("SM_Pickup_Health")
    m.add("health", box((0.4, 0.12, 0.12), (0, 0.5, 0)))
    m.add("health", box((0.12, 0.4, 0.12), (0, 0.5, 0)))
    m.save()

def build_token():
    m = Model("SM_Pickup_Token")
    coin = trimesh.creation.cylinder(radius=0.25, height=0.05, sections=6)  # hex coin, faces +Z
    m.add("token", _place(coin, (0, 0.5, 0)))
    ring = trimesh.creation.torus(major_radius=0.15, minor_radius=0.015, major_sections=24, minor_sections=8)
    m.add("web", _place(ring, (0, 0.5, 0.03)))
    m.save()

def build_crate():
    m = Model("SM_Crate")
    m.add("wood", box((1, 1, 1), (0, 0.5, 0)))
    m.add("metal", box((1.02, 0.08, 1.02), (0, 0.1, 0)), box((1.02, 0.08, 1.02), (0, 0.9, 0)))
    m.save()

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    build_hero()
    build_thug(); build_drone(); build_heavy()
    build_skyscraper("SM_Building_Glass_Tall", 20, 20, 30, "glass", 1, spire=True)
    build_skyscraper("SM_Building_Office_Setback", 24, 18, 22, "concrete", 2, setback=True)
    build_skyscraper("SM_Building_Brick_Low", 14, 12, 8, "brick", 3)
    build_water_tower(); build_antenna(); build_street(); build_street_lamp()
    build_web_line(); build_web_impact(); build_web_ball()
    build_car(); build_health(); build_token(); build_crate()
