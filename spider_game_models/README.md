# Spinnen-Held-Spiel: Low-Poly-Modelle für Unreal Engine

Eigene Designs (kein Marvel-Material). Held „Weaver“: navy Anzug, orange Akzente, cyan Visier.

## Dateien
- `glb/*.glb` – 18 Modelle (glTF 2.0, Meter, Pivot unten Mitte)
- `generate_models.py` – erzeugt alle Modelle neu (`pip install trimesh numpy`)
- `render_preview.py` / `preview.png` – Übersicht

| Gruppe | Modelle |
|---|---|
| Held | `SM_Hero_Weaver` |
| Gegner | `SM_Enemy_Thug`, `SM_Enemy_Drone`, `SM_Enemy_HeavyMech` |
| Stadt | `SM_Building_Glass_Tall` (124 m), `SM_Building_Office_Setback` (106 m), `SM_Building_Brick_Low` (32 m), `SM_Street_Segment_20m`, `SM_StreetLamp`, `SM_Roof_WaterTower`, `SM_Roof_Antenna` |
| Props/FX | `SM_FX_WebLine_1m`, `SM_FX_WebSplat`, `SM_FX_WebBall`, `SM_Car_Sedan`, `SM_Crate`, `SM_Pickup_Health`, `SM_Pickup_Token` |

## Import in Unreal (5.x)
1. `.glb` in den Content Browser ziehen (Interchange-glTF-Importer).
2. Option „Combine Meshes“ an: ein Static Mesh pro Datei, ein Material-Slot pro Farbe.
3. Maßstab passt automatisch (m zu cm, Y-up zu Z-up).
4. Gebäude: Kollision „Use Complex as Simple“ oder Box-Kollision, damit Netz-Traces greifen.

## Hinweise
- `SM_FX_WebLine_1m`: 1 m lang entlang +X ab Ursprung. Am Handgelenk spawnen, zum Ankerpunkt drehen, X-Scale = Distanz in m.
- Held/Gegner sind Static Meshes ohne Skelett. Für Animation: in Blender riggen oder Mixamo-Auto-Rig, dann auf UE5-Mannequin retargeten.
- Emissive-Materialien (Visier, Fenster, Lampen) leuchten mit Bloom automatisch.
