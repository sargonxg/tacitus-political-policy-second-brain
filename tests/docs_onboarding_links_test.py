#!/usr/bin/env python3
"""Lightweight relative-link check for engineer onboarding docs only.

Scoped to README.md and docs/TOUR.md so the large inherited EdgeQuake
docs/specs trees are not treated as false positives.
"""
from __future__ import annotations

import os
import re
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOCS = [
    os.path.join(ROOT, "README.md"),
    os.path.join(ROOT, "docs", "TOUR.md"),
]
LINK = re.compile(
    r"(?<!\!)\[[^\]]*\]\(([^)\s]+)(?:\s+\"[^\"]*\")?\)"
    r"|!\[[^\]]*\]\(([^)\s]+)\)"
)
FENCE = re.compile(r"^```.*?^```", re.S | re.M)


def relative_targets(path: str) -> list[str]:
    text = open(path, encoding="utf-8").read()
    body = FENCE.sub("", text)
    body = re.sub(r"`[^`\n]*`", "", body)
    found: list[str] = []
    for match in LINK.finditer(body):
        url = (match.group(1) or match.group(2)).split("#", 1)[0].strip()
        if not url or url.startswith(("http://", "https://", "mailto:", "/", "<")):
            continue
        found.append(url)
    return found


class OnboardingDocsLinksTest(unittest.TestCase):
    def test_readme_and_tour_relative_links_resolve(self) -> None:
        missing: list[str] = []
        for path in DOCS:
            self.assertTrue(os.path.isfile(path), f"missing onboarding doc: {path}")
            for url in relative_targets(path):
                target = os.path.normpath(os.path.join(os.path.dirname(path), url))
                if not os.path.exists(target):
                    missing.append(f"{os.path.relpath(path, ROOT)} -> {url}")
        self.assertEqual(missing, [], "broken relative links:\n" + "\n".join(missing))


if __name__ == "__main__":
    suite = unittest.defaultTestLoader.loadTestsFromModule(sys.modules[__name__])
    result = unittest.TextTestRunner(verbosity=2).run(suite)
    sys.exit(0 if result.wasSuccessful() else 1)
