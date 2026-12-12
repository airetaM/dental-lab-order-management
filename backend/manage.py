#!/usr/bin/env python
"""Django-Kommandozeile für das Labor-Queue-Backend."""

import os
import sys


def main() -> None:
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
    try:
        from django.core.management import execute_from_command_line
    except ImportError as exc:  # pragma: no cover - Startfehler
        raise ImportError(
            "Django ist nicht installiert. Ist die virtuelle Umgebung aktiv "
            "und wurden die Abhängigkeiten installiert?"
        ) from exc
    execute_from_command_line(sys.argv)


if __name__ == "__main__":
    main()
