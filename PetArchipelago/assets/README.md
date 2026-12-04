# Eigene Modelle (z. B. aus Blender)

Dieser Ordner wird von Rojo nach `ServerStorage/Assets` synchronisiert.
Fehlt ein Modell, baut der Server einen Platzhalter aus Parts. Liegt ein Modell mit dem
passenden Namen hier (als `.rbxm`) oder in Studio unter `ServerStorage/Assets/...`, wird es benutzt.

| Ordner      | Name                                  | Erwartung |
|-------------|---------------------------------------|-----------|
| `Pets`      | `BubbleCrab`, `CoralRay`, `CrownOctopus` (Pet-ID aus `PetConfig.luau`) | Model. Pivot unten in der Mitte (Bodenkontakt), Blickrichtung −Z. Ohne PrimaryPart setzt der Server den Pivot auf die Unterseite der Bounding Box. |
| `Rods`      | `BasicRod`, `BetterRod` (Tool-ID aus `ToolConfig.luau`) | Tool mit Part `Handle`. Optional ein Attachment `RodTip` im Handle für die Angelschnur. |
| `Locations` | `CoralBay`, `Harbor`, `HomeIsland`    | Model. Pivot = Inselmitte auf Wasserhöhe (Y = 0). Der Server setzt den Pivot auf den Ursprung aus `WorldLayout.luau`. |

Funktionspunkte (Spawn, Angelplätze, Ladentheke, Pet-Plätze) gehören NICHT ins Modell.
Sie stehen in `src/shared/Config/WorldLayout.luau` (relativ zum Ursprung des Ortes).
Mit `showDebugPoints = true` werden sie im Spiel sichtbar, damit du sie an dein Modell anpassen kannst.
