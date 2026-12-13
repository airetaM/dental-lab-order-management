# Branch-Schutz für `main`

Die beiden Workflows `Backend` und `Frontend` sind die Prüfungen, die vor einem Merge grün sein müssen. Damit das auch durchgesetzt wird, wird `main` in GitHub geschützt. Einmal in den Repository-Einstellungen einrichten:

1. **Settings → Branches → Add branch protection rule** für `main` anlegen.
2. **„Require a pull request before merging"** aktivieren. Ein Review reicht; im Solo-Betrieb sind 0 Reviews erlaubt, die PR-Pflicht bleibt.
3. **„Require status checks to pass"** aktivieren und die Checks `Backend` und `Frontend` auswählen. Beide Jobs heißen in den Workflows genauso (`.github/workflows/backend.yml`, `.github/workflows/frontend.yml`) und laufen bewusst ohne `paths`-Filter, damit sie bei jedem PR erscheinen.
4. **„Require branches to be up to date before merging"** aktivieren, damit ein PR gegen den aktuellen Stand von `main` geprüft wird.
5. **Kein Force-Push auf `main`, keine direkten Commits:** „Allow force pushes" aus lassen und „Do not allow bypassing the above settings" für alle Rollen setzen.

Ergebnis: Jede Änderung kommt über einen Pull Request, `Backend` und `Frontend` müssen grün sein, und `main` bleibt ein nachvollziehbarer Verlauf ohne überschriebene Commits.
