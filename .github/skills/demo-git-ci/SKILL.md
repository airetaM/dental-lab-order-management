---
name: demo-git-ci
description: 'Git- und CI-Konventionen des Demo-Tools: Repository-Aufbau, Branch- und Commit-Namen, Pull Requests, GitHub-Actions-Workflows für Django/pytest mit Postgres-Service und Vue/Vitest, Branch-Schutz, typische Kommandozeilen-Aufgaben. USE FOR: Git initialisieren oder aufräumen, Branch anlegen, Commit formulieren, Änderungen zurücksetzen, PR beschreiben, GitHub-Actions-Workflow schreiben oder reparieren, CI-Fehler lesen, Branch-Schutz einrichten, "welcher Befehl macht …". DO NOT USE FOR: Code schreiben (demo-frontend, demo-backend), Projektumfang (PLAN.md), Demo-Ablauf (demo-praesentation).'
argument-hint: 'Git-Befehl, Branch/Commit, PR oder GitHub-Actions-Workflow'
---

# Git-Workflow und CI

Ziel: Verlauf und Pipeline sind selbst ein Arbeitsnachweis: nachvollziehbare Commits, kleine Änderungen, grüne Checks, ein PR, den man erklären kann.

## Wann diese Skill verwenden

- Repository initialisieren, `.gitignore` prüfen
- Branch anlegen, Änderungen committen, Verlauf aufräumen
- PR-Text formulieren, Review-Kommentare beantworten
- Workflow schreiben/reparieren, CI-Fehler deuten
- Branch-Schutz oder Status-Checks einrichten

## Repository-Grundlagen

```bash
git init -b main
git add .gitignore README.md .env.example compose.yaml
git commit -m "chore: Projektgerüst mit Doku und Compose angelegt"
git remote add origin git@github.com:<user>/labor-queue.git
git push -u origin main
```

`.gitignore`-Mindestinhalt: siehe `.gitignore` im Repo (`.env*`, `.venv/`, `node_modules/`, `dist/`, `docs/`).

**Nie committen:** `.env`, `node_modules/`, `.venv/`, `dist/`, `*.log`, Datenbank-Dumps, Screenshots mit echten Daten.

## Branch-Namen

| Zweck | Muster | Beispiel |
|---|---|---|
| Feature | `feat/<thema>` | `feat/statuswechsel` |
| Fehlerbehebung | `fix/<thema>` | `fix/leere-liste-bei-filter` |
| Doku | `doku/<thema>` | `doku/prozesse` |
| Tests | `test/<thema>` | `test/api` |
| Werkzeug | `chore/<thema>` | `chore/ci-setup` |

Kurz, klein geschrieben, Bindestriche. Ein Branch = ein Thema = ein PR.

## Commits

Format: `typ(bereich): Betreff` – Typ englisch, Betreff deutsch, Imperativ, ≤ 72 Zeichen.

```
feat(backend): Statuswechsel prüft Übergänge und schreibt Ereignis
fix(frontend): leere Liste zeigt Hinweis statt weißer Fläche
test(api): Fehlerformat für verbotene Übergänge abgesichert
docs: Prozesse und bekannte Probleme ergänzt
chore(ci): Postgres-Service für pytest ergänzt
refactor(services): Nummernvergabe in eigene Funktion
```

Regeln:

- Ein Commit = eine logische Änderung (Code + Test + Doku dürfen zusammen)
- Betreff sagt **was**, Body sagt **warum** (bei nicht offensichtlichen Änderungen)
- Keine Sammel-Commits („vieles"), keine `wip`-Commits auf `main`
- Vor dem Commit: `git diff --staged` wirklich lesen

## Pull Request (auch allein)

Ablauf:

```bash
git switch main && git pull
git switch -c feat/statuswechsel
# arbeiten, testen
git add -p                       # gezielt stagen
git commit -m "feat(backend): ..."
git push -u origin feat/statuswechsel
```

PR-Beschreibung (Vorlage: `.github/pull_request_template.md`):

```markdown
## Was
Statuswechsel prüft erlaubte Übergänge und schreibt ein Statusereignis.

## Warum
Rückverfolgbarkeit; verbotene Sprünge sollen mit 400 und deutscher Meldung scheitern.

## Wie geprüft
- [ ] pytest (neue Tests: test_statuswechsel.py)
- [ ] Vitest (Store lädt nach Wechsel neu)
- [ ] manuell: AU-2026-0001 von „Geprüft" nach „In Fertigung"

## Kontrakt / Doku
- keine API-Änderung / Typen im Frontend und `doku/api.md` aktualisiert
```

Nach dem Merge: Branch löschen (`git branch -d`, `git push origin --delete`), `main` aktualisieren.

## GitHub Actions

Zwei Workflows, zwei Status-Checks, keine Pfadfilter (siehe Fallstricke):

| Datei | Prüft | Dienst |
|---|---|---|
| `.github/workflows/backend.yml` | ruff, `makemigrations --check`, pytest | Postgres-16-Service |
| `.github/workflows/frontend.yml` | ESLint, Vue-Typprüfung (vue-tsc), Vitest, Build | – |

Vollständige Dateien: [GitHub-Actions-Workflows](./references/github-actions.md).

Grundregeln:

- Runner `ubuntu-latest`, Python `3.12`, Node `22`
- Frontend: `npm run type-check` **vor** dem Build; `npm run build` fährt `vue-tsc` erneut – doppelt ist Absicht, weil der Schritt den Fehler klarer benennt
- Caching über `setup-python`/`setup-node` mit Lockfile-Pfad
- Keine Secrets nötig; Testwerte direkt als `env`
- Jobs heißen `Backend` und `Frontend` (so erscheinen sie als Checks)
- Dauer im Blick behalten: unter 3 Minuten für beide

## Branch-Schutz (GitHub, einmal einrichten)

1. Settings → Branches → Add branch protection rule für `main`
2. „Require a pull request before merging" (1 Review reicht, bei Solo: 0, aber PR-Pflicht)
3. „Require status checks to pass": `Backend`, `Frontend`
4. „Require branches to be up to date before merging"
5. Kein Force-Push auf `main`, keine direkten Commits

## Kommandozeilen-Spickzettel

```bash
git status -sb                  # Kurzstatus mit Branch
git diff                        # ungestagte Änderungen
git diff --staged               # was in den Commit geht
git log --oneline --graph -15   # Verlauf
git switch -c feat/x            # Branch anlegen und wechseln
git restore <datei>             # Änderung verwerfen (ungestagt)
git restore --staged <datei>    # aus dem Index nehmen
git stash -u                    # alles beiseitelegen, inkl. neue Dateien
git stash pop
git fetch --prune               # Remotes aufräumen
git rebase -i main              # Commits zusammenfassen/umschreiben
git push --force-with-lease     # nach Rebase, nie nacktes --force
git revert <sha>                # Rückgängig als neuer Commit
git reflog                      # „wo war ich vorhin?"
```

`git reset --hard` löscht Arbeit unwiderruflich – vorher `git stash` oder Branch anlegen.

## CI-Fehler lesen

| Meldung | Ursache | Lösung |
|---|---|---|
| `No module named 'config'` | falsches Arbeitsverzeichnis | `defaults.run.working-directory: backend` |
| `could not connect to server` | Service nicht bereit oder falscher Host | `localhost:5432`, Healthcheck abwarten |
| `Migrations for 'auftraege'` bei `--check` | Migration fehlt | `makemigrations` lokal, committen |
| `npm ci` scheitert: kein Lockfile | `package-lock.json` nicht committet | Lockfile einchecken, nach Dependency-Änderung aktualisieren |
| `vitest: not found` | Dev-Dependencies nicht installiert | `npm ci` installiert sie; `NODE_ENV` nicht auf production setzen |
| `error TS…` im Frontend-Job | Typfehler oder fehlende API-Form | lokal `npm run type-check`, Typ in `src/types/` ergänzen |
| `Cannot find module '@/…'` | Alias fehlt in `tsconfig.json` **oder** `vite.config.ts` | Beide Stellen pflegen |
| Test grün lokal, rot in CI | Zeitzone, Locale, Reihenfolge | `USE_TZ`, `timezone.localdate()`, keine Reihenfolge-Annahmen |
| Check bleibt „pending", Merge blockiert | Pfadfilter + Required Check | Pfadfilter entfernen oder Fallback-Job |
| `Permission denied` beim Push | Remote per HTTPS ohne Token | SSH-Key oder PAT verwenden |
| `docker: command not found` | Docker Desktop ist bewusst nicht im Einsatz | `podman machine start`, dann `podman compose up -d db` |
| `Cannot connect to Podman` | Podman-Maschine läuft nicht | `podman machine start`, Verbindung mit `podman ps` prüfen |
| `No such file: docker-compose.yml` | Compose-File heißt `compose.yaml` | `podman compose up -d db`, Podman findet den Namen selbst |
| `external compose provider` fehlt | Weder `podman-compose` noch Compose-CLI installiert | `brew install podman-compose` |

## Fallstricke

| Fallstrick | Richtig |
|---|---|
| `git add .` blind | `git add -p` oder gezielte Pfade |
| `.env` im Repo | `.gitignore` + `.env.example` |
| Ein Riesen-Commit am Ende | In kleinen Schritten committen, auch wenn niemand zusieht |
| Pfadfilter bei Required Checks | Workflows immer laufen lassen |
| `paths` + `pull_request` + Branch-Schutz | Check fehlt bei Doku-PRs → Merge hängt |
| Force-Push auf `main` | Verboten, `--force-with-lease` nur auf eigenen Branches |
| CI ohne Postgres-Service | Backend-Tests brauchen echte DB, nicht SQLite |
| Coverage-Schwelle als Ziel | Tests für Verhalten, nicht Prozentzahl |
| Workflow-Änderung ohne Testlauf | Nach dem Push den Actions-Tab prüfen |

## Definition of Done (Git/CI)

- [ ] Branch name passt zum Thema, PR existiert
- [ ] Commits einzeln verständlich, Betreff im Format
- [ ] Beide Checks grün, ohne Warnungen im Log
- [ ] Keine Secrets, keine Artefakte im Diff
- [ ] PR-Beschreibung nennt Testnachweis
- [ ] Nach Merge: Branch gelöscht, `main` grün
