#!/usr/bin/env bash
# Prüft die Projektkonventionen des Demo-Tools.
# Read-only: liest Dateien, startet optional Tests, ändert nichts.
#
# Nutzung:
#   bash .github/skills/demo-projekt/scripts/check-konventionen.sh          # nur Struktur
#   bash .github/skills/demo-projekt/scripts/check-konventionen.sh --tests  # + Tests/Lint

set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../../.." && pwd)"
RUN_TESTS=0
[[ "${1:-}" == "--tests" ]] && RUN_TESTS=1

fehlt=0
warnung=0

ok()      { printf '  \033[32mOK\033[0m    %s\n' "$1"; }
fehlt_out(){ printf '  \033[31mFEHLT\033[0m %s\n' "$1"; fehlt=$((fehlt + 1)); }
warn()    { printf '  \033[33mHINWEIS\033[0m %s\n' "$1"; warnung=$((warnung + 1)); }

check_file() {
  if [[ -f "$ROOT/$1" ]]; then ok "$1"; else fehlt_out "$1"; fi
}

check_dir() {
  if [[ -d "$ROOT/$1" ]]; then ok "$1/"; else fehlt_out "$1/"; fi
}

echo "Repository: $ROOT"
echo
echo "== Wurzel =="
check_file "README.md"
check_file ".gitignore"
check_file ".env.example"
check_file "docker-compose.yml"
[[ -d "$ROOT/.git" ]] && ok ".git/" || warn "kein Git-Repository (git init fehlt)"

echo
echo "== Skills =="
for s in demo-projekt demo-frontend demo-backend demo-git-ci demo-praesentation; do
  check_file ".github/skills/$s/SKILL.md"
done

echo
echo "== CI =="
check_file ".github/workflows/backend.yml"
check_file ".github/workflows/frontend.yml"
check_file ".github/pull_request_template.md"

echo
echo "== Backend =="
check_dir "backend"
check_file "backend/manage.py"
check_file "backend/requirements.txt"
check_file "backend/requirements-dev.txt"
check_file "backend/auftraege/models.py"
check_file "backend/auftraege/services.py"
check_file "backend/auftraege/filters.py"
check_file "backend/auftraege/serializers.py"
check_file "backend/auftraege/views.py"
check_file "backend/auftraege/management/commands/seed_demo.py"
check_dir "backend/auftraege/migrations"
check_dir "backend/auftraege/tests"
if [[ -d "$ROOT/backend/auftraege/migrations" ]]; then
  migr=$(find "$ROOT/backend/auftraege/migrations" -maxdepth 1 -name '*.py' ! -name '__init__.py' | wc -l | tr -d ' ')
  if [[ "$migr" -gt 0 ]]; then
    ok "mindestens eine Migration ($migr)"
  else
    warn "keine Migration gefunden"
  fi
fi

echo
echo "== Frontend =="
check_dir "frontend"
check_file "frontend/package.json"
check_file "frontend/vite.config.ts"
check_file "frontend/tsconfig.json"
check_file "frontend/src/main.ts"
check_file "frontend/src/App.vue"
check_file "frontend/src/env.d.ts"
check_file "frontend/src/types/auftraege.ts"
check_file "frontend/src/api/client.ts"
check_file "frontend/src/stores/auftraege.ts"
check_file "frontend/src/components/AuftragTabelle.vue"
check_file "frontend/src/styles/tokens.css"

echo
echo "== Doku =="
check_file "doku/architektur.md"
check_file "doku/prozesse.md"
check_file "doku/api.md"
check_file "doku/entscheidungen.md"

echo
echo "== Hygiene =="
if git -C "$ROOT" rev-parse --git-dir >/dev/null 2>&1; then
  for f in "backend/.env" "frontend/.env"; do
    if [[ -f "$ROOT/$f" ]]; then
      if git -C "$ROOT" check-ignore -q "$f" 2>/dev/null; then
        ok "$f ist ignoriert"
      else
        fehlt_out "$f existiert, ist aber nicht in .gitignore"
      fi
    fi
  done
  if git -C "$ROOT" ls-files --error-unmatch .env >/dev/null 2>&1; then
    fehlt_out ".env ist versioniert – sofort entfernen"
  else
    ok "keine .env im Index"
  fi
  if command -v rg >/dev/null 2>&1; then
    hits=$(rg -l --hidden -g '!node_modules' -g '!.git' -g '!docs' '\b(TODO|FIXME)\b' "$ROOT" 2>/dev/null | head -5)
    if [[ -z "$hits" ]]; then
      ok "keine TODO/FIXME-Marker"
    else
      warn "TODO/FIXME in: $(echo "$hits" | tr '\n' ' ')"
    fi
  fi
else
  warn "kein Git-Repository – Hygiene-Prüfung übersprungen"
fi

if ((RUN_TESTS)); then
  echo
  echo "== Backend-Tests =="
  if [[ -x "$ROOT/backend/.venv/bin/pytest" ]]; then
    ( cd "$ROOT/backend" && .venv/bin/pytest -q ) && ok "pytest grün" || fehlt_out "pytest fehlgeschlagen"
  else
    warn "backend/.venv fehlt – Tests übersprungen"
  fi

  echo
  echo "== Frontend-Tests =="
  if [[ -d "$ROOT/frontend/node_modules" ]]; then
    ( cd "$ROOT/frontend" && npm run test --silent ) && ok "Vitest grün" || fehlt_out "Vitest fehlgeschlagen"
  else
    warn "frontend/node_modules fehlt – Tests übersprungen"
  fi
fi

echo
echo "Ergebnis: ${fehlt} fehlend, ${warnung} Hinweis(e)"
((fehlt == 0)) || exit 1
