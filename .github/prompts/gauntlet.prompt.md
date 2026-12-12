---
description: "Startet die Gauntlet-Schleife über PLAN.md bis alle Schritte abgehakt sind"
agent: "gauntlet-orchestrator"
argument-hint: "Optional: Nummer eines Schritts, um dort zu starten"
---

Starte die Gauntlet-Schleife.

1. Lies `PLAN.md`.
2. Nimm den ersten Schritt mit `- [ ]` (oder den in der Eingabe genannten).
3. Arbeite die Schritte der Reihe nach ab: `gauntlet-implementer` → `gauntlet-verifier` → höchstens eine Nachbesserung → abhaken → committen.
4. Beende die Schleife erst, wenn alle Schritte abgehakt sind.

Nicht nachfragen, nicht vorzeitig stoppen, ein Commit pro Schritt.
