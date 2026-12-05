#!/usr/bin/env bash
# Potpuno izdanje projekta: provjere, sinkronizacija main/gh-pages i interaktivni commit/push.
# Pokreće se iz raspakiranog paketa; argument je postojeći Git repozitorij.
set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
ASSUME_YES=0
ALLOW_INCOMPLETE_POSTAL=0
TARGET_INPUT=""
ORIGINAL_BRANCH=""
REPO_ROOT=""

usage() {
  cat <<'HELP'
Upotreba:
  ./install.sh /putanja/do/git-repozitorija
  ./install.sh --yes /putanja/do/git-repozitorija
  ./install.sh --allow-incomplete-postal-data /putanja/do/git-repozitorija

Skripta izvodi cijeli postupak izdanja:
  1. provjerava Git repozitorij i sinkronizira lokalnu granu main s origin/main;
  2. čuva potpunije šifrarnike naselja i poštanskih ureda ako ih main već ima;
  3. sinkronizira statičku verziju, pokreće testove i Vite produkcijsku izgradnju;
  4. prenosi razvojni projekt na main te interaktivno traži potvrdu za commit i push;
  5. prenosi samo site/ u korijen grane gh-pages te zasebno traži potvrdu za commit i push;
  6. nakon uspjeha vraća repozitorij na početnu granu.

Ciljni direktorij mora biti korijen Git repozitorija s udaljenim granama
origin/main i origin/gh-pages. Radno stablo mora biti čisto. Skripta ne koristi
reset, clean ni prisilni push.

Oporavak nakon prekinute prethodne instalacije:
  Ako je Git radno stablo nečisto, skripta prikazuje promjene i nudi njihovo
  spremanje u sigurnosni stash (uključujući neversionirane datoteke), a zatim
  nastavlja cijeli postupak. Prije stashiranja čuva valjaniji potpuni poštanski
  šifrarnik iz lokalnog main stabla u direktorij paketa. Stash se ne briše niti
  automatski vraća jer može sadržavati djelomičnu staru objavu.

Opcije:
  --yes                          automatski potvrđuje sve upite, uključujući sigurnosni stash
  --allow-incomplete-postal-data izričito zaobilazi provjeru potpunog poštanskog indeksa (samo razvojno)
  -h, --help                     prikazuje ovu pomoć
HELP
}

while (($#)); do
  case "$1" in
    --yes|-y)
      ASSUME_YES=1
      shift
      ;;
    --allow-incomplete-postal-data)
      ALLOW_INCOMPLETE_POSTAL=1
      shift
      ;;
    --help|-h)
      usage
      exit 0
      ;;
    --*)
      echo "Nepoznata opcija: $1" >&2
      usage >&2
      exit 2
      ;;
    *)
      if [[ -n "$TARGET_INPUT" ]]; then
        echo "Navedeno je više ciljnih direktorija." >&2
        usage >&2
        exit 2
      fi
      TARGET_INPUT="$1"
      shift
      ;;
  esac
done

if [[ -z "$TARGET_INPUT" ]]; then
  usage >&2
  exit 2
fi

for command_name in git rsync node npm; do
  if ! command -v "$command_name" >/dev/null 2>&1; then
    echo "Pogreška: naredba '$command_name' nije instalirana ili nije u PATH-u." >&2
    exit 1
  fi
done


for required_file in \
  "$SCRIPT_DIR/package.json" \
  "$SCRIPT_DIR/src/data/postal-places.json" \
  "$SCRIPT_DIR/src/data/postal-offices.json" \
  "$SCRIPT_DIR/src/data/data-meta.json" \
  "$SCRIPT_DIR/scripts/sync-pages.mjs" \
  "$SCRIPT_DIR/site/index.html" \
  "$SCRIPT_DIR/site/app.js" \
  "$SCRIPT_DIR/site/autocomplete.js"; do
  if [[ ! -f "$required_file" ]]; then
    echo "Pogreška: nedostaje obvezna datoteka: $required_file" >&2
    exit 1
  fi
done

PACKAGE_VERSION="$(node -e 'const fs=require("node:fs"); const p=JSON.parse(fs.readFileSync(process.argv[1], "utf8")); process.stdout.write(p.version || "");' "$SCRIPT_DIR/package.json")"
if [[ -z "$PACKAGE_VERSION" ]]; then
  echo "Pogreška: nije moguće pročitati verziju iz package.json." >&2
  exit 1
fi

if [[ ! -d "$TARGET_INPUT" ]]; then
  echo "Pogreška: ciljni direktorij ne postoji: $TARGET_INPUT" >&2
  exit 1
fi

TARGET_DIR="$(cd -- "$TARGET_INPUT" && pwd -P)"
SOURCE_REAL="$SCRIPT_DIR"
REPO_ROOT="$(git -C "$TARGET_DIR" rev-parse --show-toplevel 2>/dev/null || true)"
if [[ -z "$REPO_ROOT" || "$REPO_ROOT" != "$TARGET_DIR" ]]; then
  echo "Pogreška: navedeni cilj mora biti korijenski direktorij Git repozitorija." >&2
  echo "Primljeno: $TARGET_DIR" >&2
  echo "Pronađeno: ${REPO_ROOT:-nije Git repozitorij}" >&2
  exit 1
fi

case "$REPO_ROOT/" in
  "$SOURCE_REAL/"*)
    echo "Pogreška: Git repozitorij ne smije biti unutar direktorija paketa." >&2
    exit 1
    ;;
esac
case "$SOURCE_REAL/" in
  "$REPO_ROOT/"*)
    echo "Pogreška: paket mora biti raspakiran izvan ciljnog Git repozitorija." >&2
    exit 1
    ;;
esac

if ! git -C "$REPO_ROOT" remote get-url origin >/dev/null 2>&1; then
  echo "Pogreška: ciljni repozitorij nema udaljeno spremište 'origin'." >&2
  exit 1
fi

ORIGINAL_BRANCH="$(git -C "$REPO_ROOT" branch --show-current)"
if [[ -z "$ORIGINAL_BRANCH" ]]; then
  echo "Pogreška: repozitorij je u detached HEAD stanju. Prije pokretanja odaberite granu." >&2
  exit 1
fi

confirm() {
  local prompt="$1"
  local answer=""
  if ((ASSUME_YES == 1)); then
    printf '%s [automatski potvrđeno]\n' "$prompt"
    return 0
  fi
  if [[ ! -t 0 ]]; then
    echo "Potreban je interaktivni terminal. Za automatizirani rad koristite --yes." >&2
    return 1
  fi
  read -r -p "$prompt [y/N] " answer || return 1
  [[ "$answer" =~ ^([yY]|[yY][eE][sS]|[dD][aA])$ ]]
}

fail_if_dirty() {
  local status
  status="$(git -C "$REPO_ROOT" status --porcelain --untracked-files=all)"
  if [[ -n "$status" ]]; then
    echo "Pogreška: Git radno stablo nije čisto nakon pripremne faze." >&2
    printf '%s\n' "$status" >&2
    return 1
  fi
}

# Ako je ranija verzija install.sh završila nakon rsync-a, ali prije commita,
# potpuni poštanski podaci mogu se nalaziti samo u nepohranjenom main stablu.
# Prije stashiranja provjeri ih u izoliranom direktoriju i sačuvaj u paketu
# samo ako prolaze iste kontrolne provjere kao podaci za objavu.
preserve_postal_data_from_interrupted_main() {
  local branch candidate_dir current_count candidate_count candidate_places_count candidate_places_status file
  branch="$(git -C "$REPO_ROOT" branch --show-current)"
  [[ "$branch" == "main" ]] || return 0

  for file in postal-places.json postal-offices.json data-meta.json; do
    if [[ ! -f "$REPO_ROOT/src/data/$file" ]]; then
      return 0
    fi
  done

  current_count="$(POSTAL_DATA_DIR="$SCRIPT_DIR/src/data" node "$SCRIPT_DIR/scripts/check-postal-index.mjs" --count-only 2>/dev/null || echo 0)"
  candidate_dir="$(mktemp -d "${TMPDIR:-/tmp}/hub3a-postal-recovery.XXXXXX")"
  for file in postal-places.json postal-offices.json data-meta.json; do
    cp "$REPO_ROOT/src/data/$file" "$candidate_dir/$file"
  done

  IFS=$'\t' read -r candidate_places_count candidate_places_status _ _ <<< "$(read_dataset_info_from_directory "$candidate_dir" "postal-places.json" "postalPlaces")"
  candidate_places_count="${candidate_places_count:-0}"
  if [[ "$candidate_places_status" != "full" ]] || ((candidate_places_count < 1000)); then
    rm -rf "$candidate_dir"
    return 0
  fi

  candidate_count="$(POSTAL_DATA_DIR="$candidate_dir" node "$SCRIPT_DIR/scripts/check-postal-index.mjs" --count-only 2>/dev/null || echo 0)"
  if [[ ! "$candidate_count" =~ ^[0-9]+$ ]] \
    || ! POSTAL_DATA_DIR="$candidate_dir" node "$SCRIPT_DIR/scripts/check-postal-index.mjs" --release-check >/dev/null 2>&1; then
    rm -rf "$candidate_dir"
    return 0
  fi

  local package_valid=0
  if (cd "$SCRIPT_DIR" && node scripts/check-postal-index.mjs --release-check >/dev/null 2>&1); then package_valid=1; fi
  if ((package_valid == 0)) || ((candidate_count > current_count)); then
    mkdir -p "$SCRIPT_DIR/src/data"
    for file in postal-places.json postal-offices.json data-meta.json; do
      cp "$candidate_dir/$file" "$SCRIPT_DIR/src/data/$file"
    done
    echo "Sačuvan je potpuni poštanski indeks iz prekinute lokalne main sinkronizacije: $candidate_count ureda."
  fi
  rm -rf "$candidate_dir"
}

read_dataset_info_from_directory() {
  node --input-type=commonjs - "$1" "$2" "$3" <<'NODE'
const fs = require('node:fs');
const path = require('node:path');
const [root, fileName, metaKey] = process.argv.slice(2);
let records = [];
let meta = {};
try { records = JSON.parse(fs.readFileSync(path.join(root, fileName), 'utf8')); } catch {}
try { meta = JSON.parse(fs.readFileSync(path.join(root, 'data-meta.json'), 'utf8')); } catch {}
const dataset = meta[metaKey] || {};
console.log(`${Array.isArray(records) ? records.length : 0}\t${dataset.status || 'unknown'}\t${dataset.importedAt || ''}`);
NODE
}

recover_dirty_worktree_if_confirmed() {
  local status unresolved stash_before stash_after stash_label
  status="$(git -C "$REPO_ROOT" status --porcelain --untracked-files=all)"
  [[ -n "$status" ]] || return 0

  unresolved="$(git -C "$REPO_ROOT" diff --name-only --diff-filter=U)"
  if [[ -n "$unresolved" ]]; then
    echo "Pogreška: radno stablo sadrži neriješene merge konflikte; njih nije moguće sigurno automatski spremiti." >&2
    printf '%s\n' "$unresolved" >&2
    return 1
  fi

  echo "Pronađene su lokalne promjene, moguće kao ostatak prekinute prethodne instalacije:" >&2
  printf '%s\n' "$status" >&2
  echo "Skripta ih može spremiti u sigurnosni Git stash (uključujući nove datoteke), a zatim nastaviti cijeli postupak." >&2
  echo "Stash će ostati sačuvan u lokalnom repozitoriju i neće se automatski vratiti." >&2
  if ! confirm "Napraviti sigurnosni stash i nastaviti sinkronizaciju main/gh-pages?"; then
    echo "Postupak je zaustavljen bez izmjena." >&2
    return 1
  fi

  preserve_postal_data_from_interrupted_main

  stash_before="$(git -C "$REPO_ROOT" rev-parse -q --verify refs/stash 2>/dev/null || true)"
  stash_label="hub3a-interrupted-install-recovery-$(date +%Y%m%d-%H%M%S)"
  git -C "$REPO_ROOT" stash push --include-untracked -m "$stash_label"
  stash_after="$(git -C "$REPO_ROOT" rev-parse -q --verify refs/stash 2>/dev/null || true)"

  if [[ -z "$stash_after" || "$stash_after" == "$stash_before" ]]; then
    echo "Pogreška: Git nije stvorio sigurnosni stash; radno stablo nije očišćeno." >&2
    return 1
  fi
  status="$(git -C "$REPO_ROOT" status --porcelain --untracked-files=all)"
  if [[ -n "$status" ]]; then
    echo "Pogreška: radno stablo nije čisto ni nakon stashiranja; ne nastavljam." >&2
    printf '%s\n' "$status" >&2
    return 1
  fi
  echo "Sigurnosna kopija spremljena je kao $(git -C "$REPO_ROOT" stash list -1 --format='%gd: %s')."
}

# node_modules i dist lokalni su artefakti, a ne sadržaj objave. Posebno su
# važni na gh-pages, gdje možda nema .gitignore. Putanja mora biti apsolutna:
# relativni rezultat rev-parse --git-path ovisi o trenutačnom direktoriju skripte.
ensure_local_build_excludes() {
  local exclude_file
  exclude_file="$(git -C "$REPO_ROOT" rev-parse --path-format=absolute --git-path info/exclude)"
  if [[ "$exclude_file" != /* ]]; then
    echo "Pogreška: nije moguće odrediti apsolutnu putanju Git exclude datoteke." >&2
    return 1
  fi
  mkdir -p "$(dirname -- "$exclude_file")"
  touch "$exclude_file"
  for pattern in '/node_modules/' '/dist/'; do
    if ! grep -Fqx -- "$pattern" "$exclude_file"; then
      printf '%s\n' "$pattern" >> "$exclude_file"
    fi
  done
}

restore_original_branch() {
  local current=""
  current="$(git -C "$REPO_ROOT" branch --show-current 2>/dev/null || true)"
  if [[ -n "$ORIGINAL_BRANCH" && -n "$current" && "$current" != "$ORIGINAL_BRANCH" ]]; then
    if [[ -z "$(git -C "$REPO_ROOT" status --porcelain --untracked-files=all 2>/dev/null || true)" ]]; then
      git -C "$REPO_ROOT" switch "$ORIGINAL_BRANCH" >/dev/null 2>&1 || {
        echo "Upozorenje: automatski povratak na granu '$ORIGINAL_BRANCH' nije uspio." >&2
      }
    else
      echo "Upozorenje: ostajem na grani '$current' jer postoje nepohranjene promjene." >&2
    fi
  fi
}
trap restore_original_branch EXIT

# Osiguraj da lokalni buildovi ne stvaraju lažno prljavo radno stablo na gh-pages.
ensure_local_build_excludes
recover_dirty_worktree_if_confirmed
fail_if_dirty

echo "Izvor paketa:    $SOURCE_REAL"
echo "Git repozitorij: $REPO_ROOT"
echo "Početna grana:   $ORIGINAL_BRANCH"
echo "Oporavak prekinute instalacije: automatski, uz sigurnosni stash i potvrdu."
echo

# Vite je potreban za provjeru React produkcijske izgradnje.
if [[ ! -x "$SCRIPT_DIR/node_modules/.bin/vite" ]]; then
  echo "Vite nije instaliran u direktoriju paketa: $SCRIPT_DIR"
  if confirm "Pokrenuti 'npm install --include=dev' u direktoriju paketa?"; then
    (cd "$SCRIPT_DIR" && npm install --include=dev)
  else
    echo "Instalirajte razvojne ovisnosti naredbom 'npm install --include=dev' i ponovite postupak." >&2
    exit 1
  fi
fi

# Prvo sinkroniziraj main kako bi se mogao sačuvati eventualno potpuniji šifrarnik
# koji je korisnik već ranije uvezao i pohranio u razvojnom repozitoriju.
echo "[1/6] Dohvat i sinkronizacija razvojne grane main..."
git -C "$REPO_ROOT" fetch origin
if ! git -C "$REPO_ROOT" show-ref --verify --quiet refs/remotes/origin/main; then
  echo "Pogreška: udaljena grana origin/main ne postoji." >&2
  exit 1
fi
if git -C "$REPO_ROOT" show-ref --verify --quiet refs/heads/main; then
  git -C "$REPO_ROOT" switch main
else
  git -C "$REPO_ROOT" switch --track -c main origin/main
fi
git -C "$REPO_ROOT" pull --ff-only origin main
fail_if_dirty

read_dataset_info() {
  node --input-type=commonjs - "$1" "$2" "$3" <<'NODE'
const fs = require('node:fs');
const path = require('node:path');
const [root, fileName, metaKey] = process.argv.slice(2);
let records = [];
let meta = {};
try { records = JSON.parse(fs.readFileSync(path.join(root, 'src/data', fileName), 'utf8')); } catch {}
try { meta = JSON.parse(fs.readFileSync(path.join(root, 'src/data', 'data-meta.json'), 'utf8')); } catch {}
const dataset = meta[metaKey] || {};
const explicitOfficeCodes = new Set((Array.isArray(records) ? records : [])
  .filter((record) => String(record?.postalOffice || record?.nazivPu || '').trim())
  .map((record) => String(record?.postalCode || record?.brojPu || '').trim())
  .filter((code) => /^\d{5}$/.test(code)));
console.log(`${Array.isArray(records) ? records.length : 0}\t${dataset.status || 'unknown'}\t${dataset.importedAt || ''}\t${explicitOfficeCodes.size}`);
NODE
}

preserve_full_dataset_from_main() {
  local file_name="$1"
  local meta_key="$2"
  local label="$3"
  local minimum="$4"
  local source_count source_status source_date source_office_codes
  local main_count main_status main_date main_office_codes use_main=0

  IFS=$'\t' read -r source_count source_status source_date source_office_codes <<< "$(read_dataset_info "$SCRIPT_DIR" "$file_name" "$meta_key")"
  IFS=$'\t' read -r main_count main_status main_date main_office_codes <<< "$(read_dataset_info "$REPO_ROOT" "$file_name" "$meta_key")"
  source_count="${source_count:-0}"
  main_count="${main_count:-0}"
  source_office_codes="${source_office_codes:-0}"
  main_office_codes="${main_office_codes:-0}"

  # Stariji šifrarnik na main može imati više naselja, ali samo postalCode + city.
  # Noviji primarni XML sadržava i izričiti naziv odredišnog ureda (postalOffice).
  # Kvalitetnija veza s uredom ima prednost pred malom razlikom u broju redaka.
  if [[ "$main_status" == "full" ]] && ((main_count >= minimum)); then
    if [[ "$file_name" == "postal-places.json" ]] \
      && ((source_office_codes > main_office_codes)); then
      use_main=0
    elif [[ "$source_status" != "full" ]] \
      || ((main_office_codes > source_office_codes)) \
      || { ((main_office_codes == source_office_codes)) && ((main_count > source_count)); } \
      || { ((main_office_codes == source_office_codes)) && ((main_count == source_count)) && [[ "$main_date" > "$source_date" ]]; }; then
      use_main=1
    fi
  fi

  if ((use_main == 1)); then
    echo "Pronađen je potpuniji šifrarnik '$label' na main: $main_count zapisa (izričita mapiranja ureda: $main_office_codes)."
    cp -f "$REPO_ROOT/src/data/$file_name" "$SCRIPT_DIR/src/data/$file_name"
    # Prenosi se samo metapodatak konkretnog skupa, ne cijeli data-meta.json.
    node --input-type=commonjs - "$SCRIPT_DIR/src/data/data-meta.json" "$REPO_ROOT/src/data/data-meta.json" "$meta_key" <<'NODE'
const fs = require('node:fs');
const [targetPath, sourcePath, key] = process.argv.slice(2);
const target = JSON.parse(fs.readFileSync(targetPath, 'utf8'));
const source = JSON.parse(fs.readFileSync(sourcePath, 'utf8'));
target[key] = source[key];
fs.writeFileSync(targetPath, `${JSON.stringify(target, null, 2)}\n`);
NODE
  fi
}

# Oba skupa podataka imaju različitu namjenu i moraju se čuvati neovisno.
preserve_full_dataset_from_main "postal-places.json" "postalPlaces" "naselja" 1000
preserve_full_dataset_from_main "postal-offices.json" "postalOffices" "poštanski uredi" 500

IFS=$'\t' read -r SOURCE_PLACES_COUNT SOURCE_PLACES_STATUS _ <<< "$(read_dataset_info "$SCRIPT_DIR" "postal-places.json" "postalPlaces")"
IFS=$'\t' read -r SOURCE_OFFICES_COUNT SOURCE_OFFICES_STATUS _ <<< "$(read_dataset_info "$SCRIPT_DIR" "postal-offices.json" "postalOffices")"
SOURCE_PLACES_COUNT="${SOURCE_PLACES_COUNT:-0}"
SOURCE_OFFICES_COUNT="${SOURCE_OFFICES_COUNT:-0}"

# Provjera stvarnog indeksa koji autocomplete koristi za polje poštanskog broja.
# Broj redaka u šifrarniku naselja nije dovoljan: stariji zapisi mogu imati
# samo postalCode + city, bez naziva odredišnog ureda. U tom slučaju treba osvježiti primarni XML naselja.
read_postal_office_index_count() {
  (cd "$SCRIPT_DIR" && node scripts/check-postal-index.mjs --count-only)
}

check_postal_index_for_release() {
  (cd "$SCRIPT_DIR" && node scripts/check-postal-index.mjs --release-check >/dev/null 2>&1)
}

report_postal_index_status() {
  (cd "$SCRIPT_DIR" && node scripts/check-postal-index.mjs --release-check) || true
}

echo
printf 'Šifrarnik naselja:         %s zapisa (status: %s)\n' "$SOURCE_PLACES_COUNT" "$SOURCE_PLACES_STATUS"
printf 'Šifrarnik poštanskih ureda: %s zapisa (status: %s)\n' "$SOURCE_OFFICES_COUNT" "$SOURCE_OFFICES_STATUS"
POSTAL_OFFICE_INDEX_COUNT="$(read_postal_office_index_count)"
printf 'Stvarni broj prijedloga poštanskih ureda: %s\n' "$POSTAL_OFFICE_INDEX_COUNT"
if ! check_postal_index_for_release; then
  report_postal_index_status
  echo >&2
  echo "UPOZORENJE: poštanski indeks nije potpun ili nema obvezne kontrolne zapise (trenutačno ${POSTAL_OFFICE_INDEX_COUNT:-0} ureda)." >&2
  echo "Najčešći uzrok je stariji šifrarnik naselja bez polja postalOffice/nazivPu uz početni popis ureda." >&2
  echo "Primarni XML 'Naselje i odredišni poštanski ured' sadrži brojPu i nazivPu te je dovoljan za puni autocomplete." >&2
  echo "Zasebni XML 'Poštanski ured' koristi se samo kao dopunski izvor." >&2

  if [[ ! -d "$SCRIPT_DIR/node_modules/fast-xml-parser" ]]; then
    echo "Za uvoz službenih XML datoteka potreban je fast-xml-parser."
    if confirm "Instalirati razvojne ovisnosti prije osvježavanja šifrarnika?"; then
      (cd "$SCRIPT_DIR" && npm install --include=dev)
    fi
  fi

  if [[ -d "$SCRIPT_DIR/node_modules/fast-xml-parser" ]] \
    && confirm "Sada pokrenuti 'npm run postal:refresh' i osvježiti primarni XML (uz opcionalni dopunski imenik)?"; then
    (cd "$SCRIPT_DIR" && npm run postal:refresh)
    POSTAL_OFFICE_INDEX_COUNT="$(read_postal_office_index_count)"
    printf 'Broj prijedloga nakon osvježavanja: %s\n' "$POSTAL_OFFICE_INDEX_COUNT"
  fi

  if ! check_postal_index_for_release; then
    report_postal_index_status
    POSTAL_DATA_INCOMPLETE=1
  fi
fi

# Osvježavanje zamjenjuje primarni šifrarnik naselja tek nakon provjere stvarnog
# indeksa; konačni status ponovno čitamo nakon pokušaja uvoza XML-a.
IFS=$'\t' read -r SOURCE_PLACES_COUNT SOURCE_PLACES_STATUS _ <<< "$(read_dataset_info "$SCRIPT_DIR" "postal-places.json" "postalPlaces")"
IFS=$'\t' read -r SOURCE_OFFICES_COUNT SOURCE_OFFICES_STATUS _ <<< "$(read_dataset_info "$SCRIPT_DIR" "postal-offices.json" "postalOffices")"
SOURCE_PLACES_COUNT="${SOURCE_PLACES_COUNT:-0}"
SOURCE_OFFICES_COUNT="${SOURCE_OFFICES_COUNT:-0}"

POSTAL_DATA_INCOMPLETE=0
if [[ ! "$SOURCE_PLACES_COUNT" =~ ^[0-9]+$ ]] || ((SOURCE_PLACES_COUNT < 1000)) || [[ "$SOURCE_PLACES_STATUS" != "full" ]]; then
  echo "UPOZORENJE: šifrarnik naselja nije potvrđen kao potpun." >&2
  POSTAL_DATA_INCOMPLETE=1
fi
if ! check_postal_index_for_release; then
  POSTAL_DATA_INCOMPLETE=1
fi

if ((POSTAL_DATA_INCOMPLETE == 1)); then
  if ((ALLOW_INCOMPLETE_POSTAL == 0)); then
    report_postal_index_status
    echo "Pogreška: objava je zaustavljena jer poštanski autocomplete nema potpun i provjeren indeks." >&2
    echo "Nije dovoljno imati velik popis naselja: moraju postojati stvarni nazivi ureda te kontrolni zapisi 10000 — Zagreb i 48306 — Sokolovac." >&2
    echo "Osvježite podatke naredbom 'npm run postal:refresh', provjerite 'npm run postal:check' i ponovno pokrenite install.sh." >&2
    echo "Nijedna Git grana nije sinkronizirana ni pushana." >&2
    exit 1
  else
    echo "UPOZORENJE: nastavljam s nepotpunim indeksom samo zbog izričite opcije --allow-incomplete-postal-data." >&2
  fi
fi

# Ovisnosti su provjerene prije uvoza; gh-pages ne treba node_modules.

# Sinkronizacija i provjere nad konačnim podacima izvode se prije commita.
echo
echo "[2/6] Sinkronizacija statičke verzije..."
(cd "$SCRIPT_DIR" && npm run pages:sync)

echo
echo "[3/6] Testovi i Vite produkcijska izgradnja..."
(cd "$SCRIPT_DIR" && npm test)
(cd "$SCRIPT_DIR" && npm run build)

# Prenesi razvojni projekt na main. Lokalni node_modules/dist i Git konfiguracija ostaju.
echo
echo "[4/6] Sinkronizacija razvojnog projekta na main..."
fail_if_dirty
rsync -a --delete \
  --exclude='/.git' \
  --exclude='/.github/' \
  --exclude='/node_modules/' \
  --exclude='/dist/' \
  --exclude='/CNAME' \
  --filter='P /.git' \
  --filter='P /.github/' \
  --filter='P /node_modules/' \
  --filter='P /dist/' \
  --filter='P /CNAME' \
  "$SOURCE_REAL/" "$REPO_ROOT/"

git -C "$REPO_ROOT" diff --check
if [[ -n "$(git -C "$REPO_ROOT" status --porcelain --untracked-files=all)" ]]; then
  echo
echo "Promjene pripremljene za main:"
  git -C "$REPO_ROOT" status --short
  git -C "$REPO_ROOT" diff --stat
  if ! confirm "Commitati ažurirani izvorni projekt na grani main?"; then
    echo "Postupak je zaustavljen. Promjene su ostavljene u radnom stablu main grane." >&2
    exit 1
  fi
  git -C "$REPO_ROOT" add -A
  git -C "$REPO_ROOT" commit -m "HUB3A generator v${PACKAGE_VERSION}: ujednačavanje tabova i forme"
else
  echo "Grana main već sadrži identičan izvorni projekt; nema novih promjena za commit."
fi

MAIN_AHEAD="$(git -C "$REPO_ROOT" rev-list --count origin/main..main)"
if ((MAIN_AHEAD > 0)); then
  if ! confirm "Poslati $MAIN_AHEAD commit(ova) na origin/main (git push origin main)?"; then
    echo "Push grane main nije potvrđen; objava gh-pages nije pokrenuta." >&2
    exit 1
  fi
  git -C "$REPO_ROOT" push -u origin main
else
  echo "origin/main je već ažuran; nema commita za slanje."
fi

# Objavi isključivo statički sadržaj site/ u korijen gh-pages grane.
echo
echo "[5/6] Priprema GitHub Pages objave na gh-pages..."
if ! git -C "$REPO_ROOT" show-ref --verify --quiet refs/remotes/origin/gh-pages; then
  git -C "$REPO_ROOT" fetch origin gh-pages
fi
if ! git -C "$REPO_ROOT" show-ref --verify --quiet refs/remotes/origin/gh-pages; then
  echo "Pogreška: udaljena grana origin/gh-pages ne postoji." >&2
  exit 1
fi
if git -C "$REPO_ROOT" show-ref --verify --quiet refs/heads/gh-pages; then
  git -C "$REPO_ROOT" switch gh-pages
else
  git -C "$REPO_ROOT" switch --track -c gh-pages origin/gh-pages
fi
git -C "$REPO_ROOT" pull --ff-only origin gh-pages
fail_if_dirty

rsync -a --delete \
  --exclude='/.git' \
  --exclude='/.github/' \
  --exclude='/node_modules/' \
  --exclude='/CNAME' \
  --exclude='/README.md' \
  --exclude='/LICENSE' \
  --exclude='/.gitignore' \
  --exclude='/.gitattributes' \
  --exclude='/.gitmodules' \
  --filter='P /.git' \
  --filter='P /.github/' \
  --filter='P /node_modules/' \
  --filter='P /CNAME' \
  --filter='P /README.md' \
  --filter='P /LICENSE' \
  --filter='P /.gitignore' \
  --filter='P /.gitattributes' \
  --filter='P /.gitmodules' \
  "$SCRIPT_DIR/site/" "$REPO_ROOT/"

test -f "$REPO_ROOT/index.html" || { echo "Pogreška: nakon sinkronizacije nema index.html u korijenu gh-pages." >&2; exit 1; }
git -C "$REPO_ROOT" diff --check
if [[ -n "$(git -C "$REPO_ROOT" status --porcelain --untracked-files=all)" ]]; then
  echo
echo "Promjene pripremljene za gh-pages:"
  git -C "$REPO_ROOT" status --short
  git -C "$REPO_ROOT" diff --stat
  if ! confirm "Commitati statičku objavu na grani gh-pages?"; then
    echo "Objava je ostavljena kao nepohranjena promjena na gh-pages." >&2
    exit 1
  fi
  git -C "$REPO_ROOT" add -A
  git -C "$REPO_ROOT" commit -m "Objava HUB3A generatora v${PACKAGE_VERSION}"
else
  echo "Sadržaj gh-pages već je ažuran; nema novih promjena za commit."
fi

PAGES_AHEAD="$(git -C "$REPO_ROOT" rev-list --count origin/gh-pages..gh-pages)"
if ((PAGES_AHEAD > 0)); then
  if ! confirm "Poslati $PAGES_AHEAD commit(ova) na origin/gh-pages (git push origin gh-pages)?"; then
    echo "Push grane gh-pages nije potvrđen. Lokalni commit ostaje na grani gh-pages." >&2
    exit 1
  fi
  git -C "$REPO_ROOT" push -u origin gh-pages
else
  echo "origin/gh-pages je već ažuran; nema commita za slanje."
fi

# Uspješan završetak: vrati korisnika na granu s koje je pokrenuo postupak.
echo
echo "[6/6] Završna provjera i povratak na početnu granu..."
git -C "$REPO_ROOT" switch "$ORIGINAL_BRANCH"
trap - EXIT

echo
echo "Objava je uspješno dovršena."
echo "Razvojni projekt: origin/main"
echo "GitHub Pages:     origin/gh-pages"
echo "Trenutačna grana: $(git -C "$REPO_ROOT" branch --show-current)"
