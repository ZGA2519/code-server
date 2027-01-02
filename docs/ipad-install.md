# Installing on a server for an iPad

This installs the editor on a small Linux server, so that you can open it in
Safari from anywhere. You sign in with a password. Everything you do, including
the terminal, runs on that server.

## What you need

- A server with Ubuntu 24.04 or Debian 13, an Intel or AMD processor (not ARM),
  2 CPUs, 4 GB of memory and 40 GB of disk. Use it for nothing else.
- A domain or subdomain, for example `code.example.com`.
- A password of at least 12 characters that you do not use anywhere else.
  Anyone who has it can use the terminal on your server.

## Install

1. At your domain provider, add an `A` record for the domain with the IPv4
   address of the server. Add an `AAAA` record only if the server has IPv6.

2. Allow ports 80 and 443 in the firewall of your server provider, if it has
   one. Port 22 is for SSH; ideally allow it only from your own address.

3. Connect with SSH and install Docker and Git:

   ```bash
   sudo apt-get update && sudo apt-get install -y curl git
   curl -fsSL https://get.docker.com | sudo sh
   ```

4. Download the setup files. This does not download the source of VS Code.

   ```bash
   git clone --depth 1 --branch ipad-touch https://github.com/ZGA2519/code-server.git
   cd code-server/deploy
   ```

5. Run the setup. It asks for the domain and the password, and only stores a
   hash of the password.

   ```bash
   sudo ./setup.sh
   ```

6. Open `https://<your domain>` in Safari on the iPad and sign in. Then tap
   Share and **Add to Home Screen**, which hides the address bar.

The first time, the certificate can take a minute. See
[Using code-server with fingers](./ipad-touch.md) for the gestures, and for what
to check on a new iPad.

## Everyday tasks

Run these in `code-server/deploy` on the server.

| Task                          | Command                                                                    |
| ----------------------------- | -------------------------------------------------------------------------- |
| Update                        | `git pull && sudo docker compose pull && sudo docker compose up -d --wait` |
| Change the password or domain | `sudo ./setup.sh`                                                          |
| Back up                       | `sudo ./backup.sh`                                                         |
| Restore a backup              | `sudo ./restore.sh backups/<file>`                                         |
| See what is wrong             | `sudo docker compose logs --tail 100`                                      |
| Stop, keeping your files      | `sudo docker compose down`                                                 |
| Security updates for Linux    | `sudo apt-get update && sudo apt-get upgrade`                              |

Never add `--volumes` to `docker compose down`, since that deletes your files.

Backups are only on the server at first. Copy them to another computer, where
they help if the server is lost, for example with
`scp -r <user>@<server>:code-server/deploy/backups .` after making them readable
for your user. They contain everything in the editor, including keys and tokens.

Changing the password signs out every device. Do this if you lose the iPad.

### Going back to an older version

Every version has its own tag, for example `ipad-fc8b64a`. They are listed on
the [package page](https://github.com/ZGA2519/code-server/pkgs/container/code-server).
Set `IMAGE_TAG=ipad-<version>` in `.env`, then run
`sudo docker compose up -d --wait`. Set it back to `ipad` to get updates again.

## Good to know

- Only your home folder, `/home/coder`, is kept. Programs installed with
  `apt-get` are gone after an update.
- Sign-in allows about 14 wrong passwords an hour, shared by everyone. Someone
  who keeps guessing can therefore keep you from signing in for a while, but
  devices that are signed in keep working.
- Web apps opened through the built-in port forwarding share the address of the
  editor, so they can do anything you can. Only open apps you trust.
- Face ID and signing out a single device do not exist yet.

## If it does not work

- **Safari cannot open the page or warns about the certificate:** check that
  `dig +short <your domain>` shows the address of the server, and that ports 80
  and 443 are open. Then look for errors with
  `sudo docker compose logs caddy`.
- **Setup stops while it waits:** look at `sudo docker compose logs editor`.
- **"Port is already allocated":** another web server is running. Stop it, for
  example with `sudo systemctl disable --now nginx apache2`.
