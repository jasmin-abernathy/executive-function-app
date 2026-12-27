#!/usr/bin/env bash
# Synchronisation non destructive du catalogue et du point d’entrée public du questionnaire.
# Usage: bash scripts/deploy-app-catalogue.sh --check|--apply
set -euo pipefail
umask 077

MODE="${1:---check}"
case "$MODE" in --check|--apply) ;; *) echo "Usage: $0 --check|--apply" >&2; exit 2;; esac

REPO="${APP_REPO:-$HOME/repositories/executive-function-app}"
LIVE="${APP_LIVE:-$HOME/public_html/app/app.lepotager.org}"
SRC="web/app.lepotager.org"
fail() { printf 'ERREUR: %s\n' "$*" >&2; exit 1; }
warn() { printf 'ATTENTION: %s\n' "$*" >&2; }

command -v git >/dev/null || fail "Git introuvable."
command -v cmp >/dev/null || fail "cmp introuvable."
command -v realpath >/dev/null || fail "realpath introuvable."
[[ -d "$REPO/.git" ]] || fail "Clone absent: $REPO (renseigner APP_REPO)."
[[ -d "$LIVE" && -f "$LIVE/index.html" && -f "$LIVE/en/index.html" && -f "$LIVE/assets/style.css" ]] || fail "Dossier public non identifié: $LIVE (vérifier le DocumentRoot cPanel et APP_LIVE)."
[[ ! -L "$LIVE" ]] || fail "Le dossier public est un lien symbolique imprévu."
LIVE="$(cd "$LIVE" && pwd -P)"
HOME_REAL="$(cd "$HOME" && pwd -P)"
[[ "$LIVE" == "$HOME_REAL"/public_html/* && "$(basename "$LIVE")" == "app.lepotager.org" ]] || fail "Destination refusée : $LIVE"
[[ "$LIVE" != "/" && "$LIVE" != "$HOME_REAL" ]] || fail "Destination dangereuse."
REMOTE="$(git -C "$REPO" remote get-url origin)"
[[ "$REMOTE" == *"jasmin-abernathy/executive-function-app"* ]] || fail "Dépôt inattendu : $REMOTE"

echo "Récupération de origin/main sans modifier le checkout serveur..."
git -C "$REPO" fetch --quiet origin main
SHA="$(git -C "$REPO" rev-parse origin/main)"
printf 'Révision GitHub : %s\nDossier cible : %s\n' "$SHA" "$LIVE"

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

FILES=(index.html en/index.html mentions-legales.html en/legal-notice.html assets/style.css assets/app.js assets/apk-version.js apk-release.php assets/project-detail.css accessibility.js sitemap.xml adhd-app/.htaccess adhd-app/v2/index.php soutenir/index.html soutenir/paiement.php)
[[ -f "$LIVE/adhd-app/v2/index.php" && ! -L "$LIVE/adhd-app/v2/index.php" ]] || fail "Point d’entrée existant du questionnaire non identifié."
PAGES=()
git -C "$REPO" ls-tree -r --name-only origin/main -- "$SRC/projets" "$SRC/en/projects" > "$TMP/pages-list.txt" || fail "Liste des fiches Git indisponible."
while IFS= read -r path; do
  rel="${path#"$SRC/"}"
  case "$rel" in
    projets/*/index.html|en/projects/*/index.html) PAGES+=("$rel");;
  esac
done < "$TMP/pages-list.txt"
[[ "${#PAGES[@]}" -eq 50 ]] || fail "50 fiches attendues dans Git, ${#PAGES[@]} trouvées."
MM_FILES=(downloads/meds-mood/Meds-Mood.apk downloads/meds-mood/SHA256SUMS.txt downloads/meds-mood/release.json)
MM_COUNT=0
for rel in "${MM_FILES[@]}"; do
  if git -C "$REPO" cat-file -e "origin/main:$SRC/$rel" 2>/dev/null; then MM_COUNT=$((MM_COUNT+1)); fi
done
[[ "$MM_COUNT" -eq 0 || "$MM_COUNT" -eq 3 ]] || fail "Distribution Meds & Mood incomplète."
if [[ "$MM_COUNT" -eq 3 ]]; then FILES+=("${MM_FILES[@]}"); fi
FILES+=(downloads/meds-mood/.htaccess downloads/scrabble-scores-fr/Scrabble-Scores-FR.apk downloads/scrabble-scores-fr/SHA256SUMS.txt downloads/scrabble-scores-fr/release.json downloads/scrabble-scores-fr/.htaccess downloads/scrabble-scores-en/Scrabble-Scores-EN.apk downloads/scrabble-scores-en/SHA256SUMS.txt downloads/scrabble-scores-en/release.json downloads/scrabble-scores-en/.htaccess "${PAGES[@]}")
# Fiches historiques ciblées uniquement : jamais de suppression globale.
RETIRED_PAGES=("projets/sans-effort/index.html" "en/projects/sans-effort/index.html" "projets/communication-libre/index.html" "en/projects/communication-libre/index.html")

mkdir -p "$TMP/staging"
for rel in "${FILES[@]}"; do
  target="$TMP/staging/$rel"
  mkdir -p "$(dirname "$target")"
  git -C "$REPO" show "origin/main:$SRC/$rel" > "$target" || fail "Source Git manquante: $rel"
  [[ -s "$target" ]] || fail "Source Git vide: $rel"
  live_target="$LIVE/$rel"
  safe_target="$(realpath -m "$live_target")"
  [[ "$safe_target" == "$LIVE/"* ]] || fail "Chemin ou lien symbolique dangereux: $rel"
  [[ ! -L "$live_target" ]] || fail "Fichier cible en lien symbolique: $rel"
done

# Keep the last signed distribution intact if integrity verification fails.
if [[ "$MM_COUNT" -eq 3 ]]; then
(cd "$TMP/staging/downloads/meds-mood" && sha256sum -c SHA256SUMS.txt) || fail "APK Meds & Mood : contrôle SHA-256 échoué."
grep -Fq 'fb4d58075ef803889e2c07e10813412469c00bcf65ae609bb2faa85e07ddf24e' "$TMP/staging/downloads/meds-mood/release.json" || fail "Certificat Meds & Mood inattendu."
fi
(cd "$TMP/staging/downloads/scrabble-scores-en" && sha256sum -c SHA256SUMS.txt) || fail "APK LettroScore EN : contrôle SHA-256 échoué."
grep -Fq '7bb6f3f2b0de8c6ba462d6d3e592a24209edbbf63acd2fe1593b54b3d1f315a9' "$TMP/staging/downloads/scrabble-scores-en/release.json" || fail "Certificat EN inattendu."
(cd "$TMP/staging/downloads/scrabble-scores-fr" && sha256sum -c SHA256SUMS.txt) || fail "APK LettroScore FR : contrôle SHA-256 échoué."
 grep -Fq 'b4a0d8efffecee9ec1a8a432f9c8ca97e8d8d7cf14e448053ec058700a3c5d62' "$TMP/staging/downloads/scrabble-scores-fr/release.json" || fail "Certificat de distribution inattendu."

grep -Fq 'href="https://revolut.me/jasumino"' "$TMP/staging/soutenir/index.html" || fail "Bouton de contribution Revolut absent."
if grep -Eq 'payment_intents|product_paypal.*start' "$TMP/staging/soutenir/paiement.php"; then fail "Ancien formulaire de contribution encore actif."; fi

grep -Fq 'class="project-card-link"' "$TMP/staging/index.html" || fail "L'accueil FR Git ne contient pas les cartes cliquables."
grep -Fq 'class="project-card-link"' "$TMP/staging/en/index.html" || fail "L'accueil EN Git ne contient pas les cartes cliquables."
for lang in index.html en/index.html; do
  grep -Fq 'data-project-filter="wordpress"' "$TMP/staging/$lang" || fail "Filtre WordPress absent: $lang"
  grep -Fq 'data-project-group="sites"' "$TMP/staging/$lang" || fail "Section Gestion de sites absente: $lang"
  [[ "$(grep -Fc '<h3>LettroScore</h3>' "$TMP/staging/$lang")" -eq 1 ]] || fail "Carte unique LettroScore absente: $lang"
  grep -Fq 'Dendrila Forms' "$TMP/staging/$lang" || fail "Dendrila Forms absent: $lang"
  grep -Fq 'Carte Terrain' "$TMP/staging/$lang" || fail "Carte Terrain absent: $lang"
  grep -Fq 'Dendrila Visio' "$TMP/staging/$lang" || fail "Dendrila Visio absent: $lang"
  grep -Fq 'Livraison Commune' "$TMP/staging/$lang" || fail "Livraison Commune absente: $lang"
  grep -Fq 'simplex-chat/' "$TMP/staging/$lang" || fail "Contributions SimpleX absentes: $lang"
  if grep -Fq 'Communication libre' "$TMP/staging/$lang"; then fail "Ancien projet Communication libre encore affiché : $lang"; fi
  grep -Fq 'Dendrila Accessibility Assistant' "$TMP/staging/$lang" || fail "Nouveau catalogue WordPress absent: $lang"
  grep -Fq 'Dendrila Age Assurance' "$TMP/staging/$lang" || fail "Age Assurance absent: $lang"
  grep -Fq 'data-project-filter="webapps"' "$TMP/staging/$lang" || fail "Filtre Applis web absent : $lang"
  grep -Fq 'data-project-group="webapps"' "$TMP/staging/$lang" || fail "Section Applis web absente : $lang"
  grep -Fq 'data-project-filter="games"' "$TMP/staging/$lang" || fail "Filtre Jeux absent : $lang"
  grep -Fq 'data-project-group="games"' "$TMP/staging/$lang" || fail "Section Jeux absente : $lang"
  grep -Fq 'href="https://epub-gen.lepotager.org/"' "$TMP/staging/$lang" || fail "Lien vers l'outil EPUB en ligne absent : $lang"
  if grep -Eq 'data-project-(filter|group|category)="autres"' "$TMP/staging/$lang"; then fail "Ancienne rubrique Autres encore présente : $lang"; fi
done
grep -Fq 'https://github.com/jasmin-abernathy/dendrila-forms' "$TMP/staging/projets/dendrila-forms/index.html" || fail "Fiche Dendrila Forms invalide."
grep -Fq 'aucun paiement' "$TMP/staging/projets/livraison-commune/index.html" || fail "Fiche Livraison Commune doit être un prototype fictif."
grep -Fq 'Aucun test de soumission réelle' "$TMP/staging/projets/dendrila-form-sentinel/index.html" || fail "Limites Form Sentinel absentes."
grep -Fq 'RGAA' "$TMP/staging/projets/dendrila-accessibility-assistant/index.html" || fail "Limites Accessibility Assistant absentes."
grep -Fq 'https://github.com/jasmin-abernathy/simplex-chat/pull/2' "$TMP/staging/projets/simplex-chat/index.html" || fail "PR capteur SimpleX absente."
grep -Fq 'https://github.com/jasmin-abernathy/simplex-chat/pull/1' "$TMP/staging/en/projects/simplex-chat/index.html" || fail "PR Resilience Vault SimpleX absente."
grep -Fq 'href="https://vevak.lepotager.org/"' "$TMP/staging/index.html" || fail "La carte VeVak n'utilise pas son site dédié."
grep -Fq 'project-card-link' "$TMP/staging/assets/style.css" || fail "Le CSS des cartes cliquables manque."
if grep -Fq 'project-expand' "$TMP/staging/assets/app.js"; then fail "Ancien accordéon toujours présent dans le JS Git."; fi
grep -Fq 'href="/projets/dendrila-privacy/"' "$TMP/staging/index.html" || fail "La carte Dendrila Privacy FR ne renvoie pas à sa fiche."
grep -Fq 'href="/en/projects/dendrila-privacy/"' "$TMP/staging/en/index.html" || fail "La carte Dendrila Privacy EN ne renvoie pas à sa fiche."
grep -Fq 'privacy-offers' "$TMP/staging/projets/dendrila-privacy/index.html" || fail "Les offres Dendrila Privacy sont absentes."
grep -Fq '20261010-mobilefix1' "$TMP/staging/projets/dendrila-privacy/index.html" || fail "Le CSS de la fiche Dendrila n'est pas actualisé."
grep -Fq '.privacy-offers .project-card {' "$TMP/staging/assets/project-detail.css" || fail "Le correctif mobile des cartes Dendrila est absent."
for rel in "${PAGES[@]}"; do
  grep -Fq 'detail-section' "$TMP/staging/$rel" || fail "Fiche HTML incomplète: $rel"
done
if command -v node >/dev/null; then
  node --check "$TMP/staging/assets/app.js" >/dev/null || fail "JavaScript du catalogue invalide."
  node --check "$TMP/staging/assets/apk-version.js" >/dev/null || fail "JavaScript des versions APK invalide."
fi

if command -v php >/dev/null; then
  php -l "$TMP/staging/apk-release.php" >/dev/null || fail "Point de version APK invalide."
fi

RETIRED_EXISTING=()
for rel in "${RETIRED_PAGES[@]}"; do
  target="$LIVE/$rel"
  safe_target="$(realpath -m "$target")"
  [[ "$safe_target" == "$LIVE/"* ]] || fail "Page obsolète hors DocumentRoot : $rel"
  [[ ! -L "$target" && ! -L "$(dirname "$target")" ]] || fail "Lien symbolique inattendu : $rel"
  if [[ -e "$target" ]]; then
    [[ -f "$target" ]] || fail "Page obsolète non régulière : $rel"
    RETIRED_EXISTING+=("$rel")
    printf "À RETIRER (sauvegardé avant suppression) : %s\n" "$rel"
  fi
done

CHANGED=()
for rel in "${FILES[@]}"; do
  if ! cmp -s "$TMP/staging/$rel" "$LIVE/$rel"; then
    CHANGED+=("$rel")
    printf 'DIFFÉRENT OU ABSENT : %s\n' "$rel"
  fi
done
printf 'Comparaison des %d fichiers statiques : %d différents, %d identiques.\n' "${#FILES[@]}" "${#CHANGED[@]}" "$((${#FILES[@]}-${#CHANGED[@]}))"

check_http() {
  if ! command -v curl >/dev/null; then
    warn "curl absent : impossible de vérifier le HTML réellement renvoyé."
    return
  fi
  local stamp http_root http_detail
  stamp="$(date +%s)"
  http_root="https://app.lepotager.org/?_catalogue_check=$stamp"
  http_detail="https://app.lepotager.org/projets/dendrila-privacy/?_catalogue_check=$stamp"
  if curl -fsSL --max-time 20 -H 'Cache-Control: no-cache' "$http_root" -o "$TMP/public-home.html"; then
    if grep -Fq 'class="project-card-link"' "$TMP/public-home.html" && grep -Fq 'href="https://vevak.lepotager.org/"' "$TMP/public-home.html" && grep -Fq 'href="/projets/dendrila-privacy/"' "$TMP/public-home.html" && grep -Fq 'Dendrila Forms' "$TMP/public-home.html" && grep -Fq 'data-project-group="sites"' "$TMP/public-home.html" && grep -Fq 'Dendrila Accessibility Assistant' "$TMP/public-home.html" && grep -Fq 'Dendrila Age Assurance' "$TMP/public-home.html" && grep -Fq 'simplex-chat/' "$TMP/public-home.html" && grep -Fq 'data-project-group="webapps"' "$TMP/public-home.html" && grep -Fq 'href="https://epub-gen.lepotager.org/"' "$TMP/public-home.html" && grep -Fq 'data-project-group="games"' "$TMP/public-home.html" && grep -Fq 'href="/projets/communist-world-simulator/"' "$TMP/public-home.html"; then
      echo "HTTP accueil : nouveau catalogue détecté."
    else
      warn "HTTP accueil : ANCIEN HTML encore servi (dossier incorrect, cache ou synchronisation non appliquée)."
    fi
  else
    warn "Contrôle HTTP de l'accueil impossible depuis le serveur."
  fi
  if curl -fsSL --max-time 20 -H 'Cache-Control: no-cache' "$http_detail" -o "$TMP/public-detail.html"; then
    if grep -Fq 'privacy-offers' "$TMP/public-detail.html" && grep -Fq 'https://wordpress.org/support/plugin/dendrila-privacy/' "$TMP/public-detail.html"; then
      echo "HTTP fiche Dendrila Privacy : nouvelle page détectée."
    else
      warn "HTTP fiche Dendrila Privacy : contenu inattendu."
    fi
  else
    warn "HTTP fiche Dendrila Privacy : requête impossible ou page absente."
  fi
}

if [[ "$MODE" == "--check" ]]; then
  echo "Mode diagnostic : aucune modification effectuée."
  check_http
  exit 0
fi

# Les répertoires/fichiers du catalogue sont PUBLICS. Une synchronisation
# automatisée peut écrire des 0700/0600 sous umask 077, provoquant HTTP 403.
# Normaliser UNIQUEMENT les chemins statiques explicitement suivis ici.
fix_public_permissions() {
  local rel target parent
  for rel in en projets en/projects soutenir downloads downloads/meds-mood downloads/scrabble-scores-fr downloads/scrabble-scores-en; do
    target="$LIVE/$rel"
    [[ -d "$target" && ! -L "$target" ]] || fail "Répertoire de catalogue inattendu : $rel"
    chmod 0755 "$target"
  done
  for rel in "${FILES[@]}"; do
    target="$LIVE/$rel"
    [[ -f "$target" && ! -L "$target" ]] || fail "Fichier de catalogue manquant : $rel"
    parent="$(dirname "$target")"
    [[ "$parent" == "$LIVE" || "$parent" == "$LIVE/"* ]] || fail "Parent hors catalogue : $rel"
    [[ ! -L "$parent" ]] || fail "Lien symbolique interdit : $parent"
    case "$rel" in
      projets/*/index.html|en/projects/*/index.html)
        chmod 0755 "$parent"
        ;;
    esac
    chmod 0644 "$target"
  done
  echo "Permissions vérifiées : pages statiques publiques 0644, répertoires 0755."
}

if [[ "${#CHANGED[@]}" -eq 0 && "${#RETIRED_EXISTING[@]}" -eq 0 ]]; then
  echo "Les ${#FILES[@]} fichiers du DocumentRoot sont déjà identiques à Git."
  fix_public_permissions
  check_http
  exit 0
fi

STAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP="$HOME/private/app-catalogue-backups/$STAMP"
mkdir -p "$BACKUP"
printf 'Sauvegarde avant modification : %s\n' "$BACKUP"
for rel in "${CHANGED[@]}"; do
  target="$LIVE/$rel"
  mkdir -p "$(dirname "$target")"
  if [[ -f "$target" ]]; then
    mkdir -p "$BACKUP/$(dirname "$rel")"
    cp -p "$target" "$BACKUP/$rel"
  fi
  tmp_target="${target}.catalogue-$$.tmp"
  install -m 0644 "$TMP/staging/$rel" "$tmp_target"
  mv -f "$tmp_target" "$target"
  cmp -s "$TMP/staging/$rel" "$target" || fail "Comparaison après copie échouée : $rel"
done
for rel in "${RETIRED_EXISTING[@]}"; do
  target="$LIVE/$rel"
  mkdir -p "$BACKUP/$(dirname "$rel")"
  cp -p "$target" "$BACKUP/$rel"
  rm -- "$target"
  rmdir "$(dirname "$target")" 2>/dev/null || true
  printf 'Ancienne fiche retirée du DocumentRoot : %s\n' "$rel"
done
printf 'Copie terminée : %d fichiers corrigés, %d fiches retirées depuis GitHub %s\n' "${#CHANGED[@]}" "${#RETIRED_EXISTING[@]}" "$SHA"
fix_public_permissions
echo "Aucun --delete global : seules les fiches historiques ciblées peuvent être retirées. Seul le point d’entrée du questionnaire est synchronisé ; les réponses, réglages et services restent hors du lot."
check_http
echo "Important : vérifier dans un navigateur les cartes FR/EN, les filtres et les fiches."
