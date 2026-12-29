#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
python3 - "$ROOT/src/styles" "$ROOT/index.html" "$ROOT/src" <<'PY'
import re
import sys
from pathlib import Path

styles_dir, html_path, src_path = map(Path, sys.argv[1:])
css_files = sorted(styles_dir.glob('*.css'))
if not css_files:
    raise SystemExit('FAIL: no feature CSS modules found.')
css = '\n'.join(path.read_text() for path in css_files)
theme = (styles_dir / 'theme.css').read_text()
base = (styles_dir / 'base.css').read_text()
html = html_path.read_text()

if not re.search(r'<meta\s+name="color-scheme"\s+content="light"\s*/?>', html):
    raise SystemExit('FAIL: browser color-scheme must explicitly be light.')
if not re.search(r'<meta\s+name="theme-color"\s+content="#f5f7fa"\s*/?>', html, re.I):
    raise SystemExit('FAIL: browser theme-color must match the light canvas (#f5f7fa).')
if re.search(r'color-scheme.{0,30}dark|theme-color.{0,50}#1c0d1c', html, re.I):
    raise SystemExit('FAIL: stale dark browser theme metadata remains.')

forbidden_palette = re.compile(r'\b(?:pink|rose|fuchsia|magenta|violet|purple)\b|#(?:1c0d1c|ec4899|db2777|f472b6|fda4af|fb7185)\b', re.I)
for path in [*src_path.rglob('*.tsx'), *src_path.rglob('*.ts'), *src_path.rglob('*.css')]:
    content = path.read_text()
    match = forbidden_palette.search(content)
    if match:
        line = content.count('\n', 0, match.start()) + 1
        raise SystemExit(f'FAIL: forbidden pink/purple palette token at {path}:{line}.')

# All design tokens live in theme.css; base.css owns browser/element defaults.
tokens = dict(re.findall(r'(--color-[\w-]+):\s*(#[0-9a-fA-F]{6})\s*;', theme))
required_tokens = (
    '--color-canvas', '--color-surface', '--color-ink', '--color-muted',
    '--color-subtle', '--color-brand', '--color-brand-strong', '--color-brand-soft',
    '--color-success', '--color-success-soft', '--color-danger', '--color-danger-soft',
    '--color-warning', '--color-warning-soft',
)
missing = [token for token in required_tokens if token not in tokens]
if missing:
    raise SystemExit('FAIL: missing theme tokens in theme.css: ' + ', '.join(missing))

if not re.search(r'button\s*\{\s*@apply[^}]*appearance-none[^}]*bg-transparent', base, re.S):
    raise SystemExit('FAIL: browser-native button colors must be reset in base.css.')


def luminance(color: str) -> float:
    rgb = [int(color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    values = [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in rgb]
    return .2126 * values[0] + .7152 * values[1] + .0722 * values[2]


def contrast(foreground: str, background: str) -> float:
    a, b = sorted((luminance(foreground), luminance(background)), reverse=True)
    return (a + .05) / (b + .05)


pairs = {
    'ink on surface': (tokens['--color-ink'], tokens['--color-surface']),
    'ink on canvas': (tokens['--color-ink'], tokens['--color-canvas']),
    'muted on surface': (tokens['--color-muted'], tokens['--color-surface']),
    'muted on canvas': (tokens['--color-muted'], tokens['--color-canvas']),
    'muted on slate-50': (tokens['--color-muted'], '#f8fafc'),
    'muted on slate-100': (tokens['--color-muted'], '#f1f5f9'),
    'subtle on surface': (tokens['--color-subtle'], tokens['--color-surface']),
    'subtle on slate-50': (tokens['--color-subtle'], '#f8fafc'),
    'subtle on slate-100': (tokens['--color-subtle'], '#f1f5f9'),
    'brand on surface': (tokens['--color-brand'], tokens['--color-surface']),
    'brand on brand-soft': (tokens['--color-brand'], tokens['--color-brand-soft']),
    'brand-strong on brand-soft': (tokens['--color-brand-strong'], tokens['--color-brand-soft']),
    'white on brand': ('#ffffff', tokens['--color-brand']),
    'success on success-soft': (tokens['--color-success'], tokens['--color-success-soft']),
    'danger on danger-soft': (tokens['--color-danger'], tokens['--color-danger-soft']),
    'warning on warning-soft': (tokens['--color-warning'], tokens['--color-warning-soft']),
    'disabled text on disabled surface': ('#475569', '#f1f5f9'),
}
failures = [(name, contrast(fg, bg)) for name, (fg, bg) in pairs.items() if contrast(fg, bg) < 4.5]
if failures:
    details = '\n'.join(f'  {name}: {ratio:.2f}:1 (minimum 4.50:1)' for name, ratio in failures)
    raise SystemExit('FAIL: text contrast below WCAG AA:\n' + details)

required_states = (
    '.field input:focus-visible', '.input-with-icon input:focus-visible',
    '.otp-digit-group input:focus-visible', '.time-picker-stepper input:focus-visible',
    '.button:disabled', '.terminal-button:disabled', '.terminal-save-button:disabled',
    '.calendar-pager button:disabled', '.terminal-day[aria-pressed="true"]',
    '.calendar-date-option[aria-pressed="true"]', '.calendar-slot[aria-pressed="true"]',
    '.filter-tabs button[aria-selected="true"]', '.auth-tabs button[aria-pressed="true"]',
)
missing_states = [selector for selector in required_states if selector not in css]
if missing_states:
    raise SystemExit('FAIL: missing readable focus/selected/disabled state styles: ' + ', '.join(missing_states))

print(f'PASS: light browser theme, neutral palette, {len(pairs)} WCAG AA text pairs >= 4.5:1, and readable focus/selected/disabled states across {len(css_files)} modules.')
PY
