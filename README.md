# BlizzNux Launcher

Play Blizzard games on Linux. No Steam needed.

BlizzNux installs Blizzard's official Battle.net app on your computer and sets everything up so
your games just work: World of Warcraft, Hearthstone, Overwatch, Diablo, StarCraft, Heroes of the
Storm and more. You log in to Battle.net, install your games and play, just like on Windows.

**I maintain BlizzNux on [Link Robins](https://linkrobins.com/BlizzNux/launcher).**
Please [open issues](https://linkrobins.com/BlizzNux/launcher/issues) and
[submit pull requests](https://linkrobins.com/BlizzNux/launcher/pulls) there. GitHub mirrors the code and downloads.

## What it does

- **Installs Battle.net for you.** One click, and the launcher downloads it straight from
  Blizzard and gets it ready.
- **Sets everything up on its own.** Anything else your games need is downloaded and
  configured on the first start. There is nothing to tweak.
- **Checks your computer.** If something is missing for games to run, the launcher tells you
  and offers to fix it.
- **Keeps itself up to date.** You are told when a new version is ready.

## Get it

Download the file for your system from the
[releases page](https://github.com/BlizzNux/launcher/releases/latest):

| Your system | Download |
|---|---|
| Ubuntu, Linux Mint, Debian, Pop!_OS | the `.deb` file |
| Fedora, openSUSE | the `.rpm` file |
| Anything else | the `.AppImage` file |

Open the `.deb` or `.rpm` file to install it, then start **BlizzNux** from your app menu.
For the `.AppImage`, right-click it, open **Properties**, allow it to run as a program, then
double-click it.

### NixOS

NixOS packaging is maintained by [@caniko](https://github.com/caniko), the project's NixOS
maintainer. Problems that only happen on NixOS can go to them first.

## What works

The games made by Blizzard run. Call of Duty does not, because its anti-cheat does not allow
Linux. The full list is on the [BlizzNux wiki](https://blizznux.com/wiki).

## Contributing

Fork the [launcher on Link Robins](https://linkrobins.com/BlizzNux/launcher), push your changes
to a branch in your fork, then [open a pull request](https://linkrobins.com/BlizzNux/launcher/pulls)
against `main`. Include what you changed and how you tested it.

## Need help?

Ask on the [BlizzNux forum](https://blizznux.com) or
[open an issue](https://linkrobins.com/BlizzNux/launcher/issues).

---

BlizzNux is a free community project. It is not affiliated with, endorsed by, or sponsored by
Blizzard Entertainment. Battle.net and all game titles are trademarks of their owners. BlizzNux
never shares Blizzard's software: Battle.net is downloaded from Blizzard's own servers.

License: GPL-3.0-or-later. See [LICENSE](LICENSE).
