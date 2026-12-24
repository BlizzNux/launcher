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
- **Manages Battle.net and its files.** Settings, Labs options, WoW addons and a log you can read.
- **Shares compatibility reports, if you let it.** Anonymous, with no account: see
  [REPORTING.md](REPORTING.md).

The launcher is only the tool. It shows no web pages and has no accounts. Its **Website** button
opens [blizznux.com](https://blizznux.com) (guides, the compatibility table and the list of
known issues) and its **Source code** button opens this repository, both in your browser.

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
Linux. The full list is on the [BlizzNux website](https://blizznux.com).

## Contributing

Fork the [launcher on Link Robins](https://linkrobins.com/BlizzNux/launcher), push your changes
to a branch in your fork, then [open a pull request](https://linkrobins.com/BlizzNux/launcher/pulls)
against `main`. Include what you changed and how you tested it.

## Need help?

[Open an issue](https://linkrobins.com/BlizzNux/launcher/issues) for a problem or a question.
In the launcher, **Settings > Report a problem** opens a new issue there with your setup and log
already filled in; you see exactly what it contains first, and you sign in to post it. The
website lists the open issues.

---

BlizzNux is a free community project. It is not affiliated with, endorsed by, or sponsored by
Blizzard Entertainment. Battle.net and all game titles are trademarks of their owners. BlizzNux
never shares Blizzard's software: Battle.net is downloaded from Blizzard's own servers.

License: GPL-3.0-or-later. See [LICENSE](LICENSE).
