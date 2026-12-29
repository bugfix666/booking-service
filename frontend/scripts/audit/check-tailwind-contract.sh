#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FRONTEND_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

python3 - "$FRONTEND_ROOT" <<'PY'
import json
import re
import sys
from pathlib import Path

frontend = Path(sys.argv[1])
src = frontend / 'src'
styles = src / 'styles'
package = json.loads((frontend / 'package.json').read_text())
vite = (frontend / 'vite.config.ts').read_text()
main = (src / 'main.tsx').read_text()
entry = (src / 'index.css').read_text()

expected_version = '4.3.5'
for name in ('tailwindcss', '@tailwindcss/vite'):
    actual = package.get('devDependencies', {}).get(name)
    if actual != expected_version:
        raise SystemExit(f'FAIL: {name} must be pinned to {expected_version}; found {actual!r}.')

if "import tailwindcss from '@tailwindcss/vite'" not in vite or 'plugins: [tailwindcss(), react()]' not in vite:
    raise SystemExit('FAIL: Vite must register the official Tailwind CSS plugin.')

modules = [
    'theme.css', 'base.css', 'layout.css', 'components.css', 'forms.css',
    'home.css', 'auth.css', 'admin.css', 'calendar.css', 'client.css',
    'overlays.css', 'responsive.css',
]
expected_imports = ['@import "tailwindcss";'] + [f'@import "./styles/{name}";' for name in modules]
actual_imports = [line.strip() for line in entry.splitlines() if line.strip()]
if actual_imports != expected_imports:
    raise SystemExit('FAIL: index.css must be a deterministic import-only entry point in dependency order.')

css_files = sorted(p.relative_to(src).as_posix() for p in src.rglob('*.css'))
expected_files = ['index.css'] + [f'styles/{name}' for name in modules]
if css_files != sorted(expected_files):
    raise SystemExit(f'FAIL: unexpected CSS module inventory. Expected {sorted(expected_files)}, found {css_files}.')

imports = re.findall(r"^import\s+['\"]([^'\"]+\.css)['\"];?\s*$", main, re.M)
if imports != ['./index.css']:
    raise SystemExit(f'FAIL: main.tsx must import only index.css; found {imports}.')

source_files = [p for p in src.rglob('*') if p.suffix in {'.ts', '.tsx', '.js', '.jsx'}]
violations = []
for path in source_files:
    source = path.read_text()
    checks = (
        (r'\bstyle\s*=', 'inline style prop'),
        (r'\bcssText\b', 'dynamic CSS text'),
        (r'\.[ \t]*style\.[A-Za-z_$]', 'direct DOM style mutation'),
        (r'\.setAttribute\(\s*["\']style["\']', 'style attribute mutation'),
        (r'<style\b', 'style element'),
    )
    for pattern, description in checks:
        for match in re.finditer(pattern, source):
            line = source.count('\n', 0, match.start()) + 1
            violations.append(f'{path.relative_to(frontend)}:{line}: {description}')
if violations:
    raise SystemExit('FAIL: inline/dynamic styles are forbidden:\n' + '\n'.join(violations))

# Native declarations are permitted only in Tailwind's @theme token/keyframe block.
def remove_block(text: str, marker: str, label: str) -> str:
    start = text.find(marker)
    if start < 0:
        return text
    opening = text.find('{', start)
    depth = 0
    quote = None
    escaped = False
    for index in range(opening, len(text)):
        char = text[index]
        if quote:
            if escaped:
                escaped = False
            elif char == '\\':
                escaped = True
            elif char == quote:
                quote = None
            continue
        if char in ('"', "'"):
            quote = char
        elif char == '{':
            depth += 1
        elif char == '}':
            depth -= 1
            if depth == 0:
                return text[:start] + text[index + 1:]
    raise SystemExit(f'FAIL: unclosed {marker} block in {label}.')

all_css = {p.name: p.read_text() for p in styles.glob('*.css')}
if '@theme' not in all_css['theme.css']:
    raise SystemExit('FAIL: design tokens must be owned by styles/theme.css.')
if '@layer base' not in all_css['base.css']:
    raise SystemExit('FAIL: global element reset must be owned by styles/base.css.')
for filename, content in all_css.items():
    if filename not in {'theme.css', 'base.css', 'responsive.css'} and '@layer components' not in content:
        raise SystemExit(f'FAIL: {filename} must declare its component layer.')
    if filename == 'responsive.css' and '@media' not in content:
        raise SystemExit('FAIL: responsive.css must own breakpoint and reduced-motion behavior.')

required_ownership = {
    'layout.css': ('.site-header {', '.page-frame {'),
    'components.css': ('.button {', '.loading-state {'),
    'forms.css': ('.field {', '.form-alert {'),
    'home.css': ('.home-page {', '.hero-section {'),
    'auth.css': ('.auth-layout,', '.auth-aside {'),
    'admin.css': ('.terminal-dashboard {', '.terminal-schedule-form {'),
    'calendar.css': ('.calendar-page {', '.calendar-slot {'),
    'client.css': ('.client-cabinet-page {', '.client-booking-item {'),
    'overlays.css': ('.time-picker-dialog {', '.otp-dialog {'),
}
for filename, selectors in required_ownership.items():
    content = all_css[filename]
    for selector in selectors:
        if selector not in content:
            raise SystemExit(f'FAIL: {selector} must be defined in styles/{filename}.')

apply_count = 0
for filename, content in all_css.items():
    checked = content if filename != 'theme.css' else remove_block(content, '@theme', filename)
    raw_declarations = re.findall(r'(?m)^\s*([a-zA-Z][\w-]*)\s*:\s*[^;{}]+;\s*$', checked)
    if raw_declarations:
        raise SystemExit(
            f'FAIL: raw CSS declarations in styles/{filename}; use Tailwind @apply.\n'
            + '\n'.join(raw_declarations)
        )

    clean = re.sub(r'/\*.*?\*/', '', checked, flags=re.S)
    clean = re.sub(r'"(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\'', '""', clean)
    depth = 0
    for index, char in enumerate(clean):
        if char == '{':
            depth += 1
        elif char == '}':
            depth -= 1
            if depth < 0:
                raise SystemExit(f'FAIL: unexpected closing brace in styles/{filename} near offset {index}.')
    if depth != 0:
        raise SystemExit(f'FAIL: unbalanced CSS braces in styles/{filename} (depth={depth}).')
    apply_count += content.count('@apply')

if apply_count < 300:
    raise SystemExit(f'FAIL: expected Tailwind @apply across component modules; found {apply_count} directives.')

print(
    f'PASS: Tailwind {expected_version}, import-only entry point, {len(modules)} responsibility-based style modules, '
    f'no inline styles, @apply-only selectors, and balanced CSS ({apply_count} @apply directives; {len(source_files)} source files).'
)
PY
