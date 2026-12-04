PKG_DIR="$HOME/www/react-sandbox/barcode-generator-hr-2.4.19"

python3 - "$PKG_DIR/test/install.test.js" <<'PY'
import sys
from pathlib import Path

path = Path(sys.argv[1])
lines = path.read_text().splitlines(keepends=True)

changed = 0

for i, line in enumerate(lines):
    if any(f'JSON.stringify({name})' in line
           for name in ('seedPlaces', 'seedOffices', 'seedMeta')):
        fixed = line.replace('\\\\n', '\\n')
        if fixed != line:
            lines[i] = fixed
            changed += 1

if changed != 3:
    raise SystemExit(
        f"Očekivane su 3 izmjene, pronađeno: {changed}. "
        "Datoteku nisam zapisao."
    )

path.write_text(''.join(lines))
print(f"Ispravljene su {changed} JSON datoteke u testnom fixtureu.")
PY
