# North Star

A goals and habits tracker you host yourself. You set your own goals, daily challenges and routines, tick them off,
and see your day, week, month and year. Your entries stay on your own computer. No account, no tracking, no ads.

**Free for personal use.** The code is here to read, run and change, but not to make money from. See [Licence](#licence).

**Just want a look?** Open `demo.html` in a browser. It has made-up entries and needs nothing installed.

## Install

You need [Python](https://www.python.org/downloads/) 3.8 or newer. There is nothing else to install.

1. Download this repository (green **Code** button, then **Download ZIP**) and unzip it.
2. Open a terminal in that folder and run:

   ```
   python3 server.py
   ```

   On Windows, type `python` instead of `python3`.
3. Choose a password, then open http://localhost:8080 and add your goals.

It also runs on an old Android tablet with [Termux](https://termux.dev): `pkg install python`, then the same command.

## Use it on your phone

By default only the computer it runs on can open it. To let your phone in on your own Wi-Fi:

```
python3 server.py --lan
```

Open the address it shows, then use your browser's **Add to Home Screen**.

Away from home, use a private network such as [Tailscale](https://tailscale.com), on both the computer and your phone.
Only devices you sign in can then reach it.

## Stay safe

- **Never open it to the internet.** No router port forwarding, no Tailscale Funnel, no public tunnel.
- Use `--lan` only on Wi-Fi you trust. That connection isn't encrypted, so someone on the same network could read it.
  `tailscale serve` gives you an encrypted https address that only your own devices can open.
- Choose a password you don't use anywhere else.
- Your entries are in `north-star-data` in your home folder. Never put that folder, or a file you downloaded from
  Settings, on GitHub. They aren't encrypted, so protect the computer itself too.
- Signed-in devices keep a copy so the app works when the server is off. Use **Settings, Sign out** to remove it.

## Updates

It never updates itself and never contacts anyone. When you want a newer version, download it again and replace the
folder. Your entries are kept somewhere else, so they stay.

## Good to know

- Daily backups for the last 30 days are in `north-star-data/backups`.
- Forgot the password? Run `python3 server.py password`. It also signs every device out.
- If two devices change the same day while offline, the last one to connect wins.

## Change the code

`web/` is the app, `server.py` is the server. After changing `web/`, run `python3 make_demo.py` to rebuild `demo.html`.
What an entry may contain is written down twice, in `server.py` and `web/store.js`. Change both.

Ideas and bug reports are welcome. Code changes from other people aren't being accepted for now.

## Licence

North Star is source-available under the [PolyForm Noncommercial License 1.0.0](LICENSE.md). In short:

- **You may** use it, change it and share it for free, for yourself or any other noncommercial purpose.
- **You may not** sell it, charge for it, or use it for a business.

The licence text is what counts, not this summary. For commercial use, ask first.

The icons and font belong to other people and keep their own licences, in `THIRD-PARTY.md` and `OFL.txt`.
