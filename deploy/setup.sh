#!/usr/bin/env bash
# Asks for the domain and a password, then starts the editor.  Run it again to
# change either of them.  Your files are not touched.
set -euo pipefail
cd "$(dirname "$0")"

fail() {
  echo "$*" >&2
  exit 1
}

docker compose version > /dev/null 2>&1 || fail "Install Docker first, see docs/ipad-install.md."
docker info > /dev/null 2>&1 || fail "Cannot use Docker. Run this with sudo."
case "$(uname -m)" in
  x86_64 | amd64) ;;
  *) fail "The image is only built for x86-64 (Intel or AMD) servers." ;;
esac

setting() {
  if [ -f .env ]; then sed -n "s/^$1=//p" .env; fi
}
old_domain=$(setting DOMAIN)
tag=$(setting IMAGE_TAG)
tag=${tag:-ipad}
timezone=$(setting TZ)
timezone=${timezone:-$(cat /etc/timezone 2> /dev/null || echo UTC)}

read -rp "Domain, for example code.example.com${old_domain:+ [$old_domain]}: " domain
domain=${domain:-$old_domain}
[[ $domain =~ ^[A-Za-z0-9.-]+$ ]] || fail "Enter only the domain, without https:// or a path."

read -rsp "New password, at least 12 characters: " password && echo
[ "${#password}" -ge 12 ] || fail "The password is too short."
read -rsp "Same password again: " repeated && echo
[ "$password" = "$repeated" ] || fail "The passwords are different."

echo "Downloading, this takes a few minutes the first time..."
printf 'DOMAIN=%s\nIMAGE_TAG=%s\nTZ=%s\n' "$domain" "$tag" "$timezone" > .env
docker compose pull --quiet

# Only the hash is stored.  The password goes through a pipe so that it does not
# show up in the list of processes.
hash=$(printf '%s' "$password" | docker compose run --rm --no-deps -T --entrypoint /usr/lib/code-server/lib/node editor -e '
  const argon2 = require("/usr/lib/code-server/node_modules/argon2")
  let password = ""
  process.stdin.setEncoding("utf8")
  process.stdin.on("data", (data) => (password += data))
  process.stdin.on("end", async () => console.log(await argon2.hash(password, { type: argon2.argon2id })))
')
[[ $hash == \$argon2id\$* ]] || fail "Could not hash the password."

mkdir -p config
(umask 077 && printf 'auth: password\nhashed-password: "%s"\n' "$hash" > config/config.yaml)
# The editor runs as this user.
chown 1000:1000 config/config.yaml

docker compose up --detach --wait --force-recreate
echo
echo "Running. Open https://$domain on your iPad."
