#!/bin/sh
# Télécharge les photos listées dans media-manifest.json et les réduit en JPEG ≤ 1600 px,
# plus une vignette t_<fichier> de 240 px (macOS : sips).
#   sh scripts/genealogie/prepare-media.sh <dossier de sortie de build-tree>
set -e
OUT="$1"
mkdir -p "$OUT/media-raw" "$OUT/media"
UA="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
node -e 'for (const m of require(process.argv[1])) console.log(m.url + "\t" + m.file)' "$OUT/media-manifest.json" |
while IFS="$(printf '\t')" read -r url file; do
  raw="$OUT/media-raw/$file"
  [ -s "$raw" ] || { curl -sf -A "$UA" -o "$raw" "$url" || echo "échec : $url"; sleep 0.3; }
  if [ -s "$raw" ]; then
    sips -Z 1600 -s format jpeg -s formatOptions 78 "$raw" --out "$OUT/media/$file" >/dev/null
    # Vignette pour les cartes des arbres.
    sips -Z 240 -s format jpeg -s formatOptions 75 "$raw" --out "$OUT/media/t_$file" >/dev/null
  fi
done
ls "$OUT/media" | wc -l
du -sh "$OUT/media"
