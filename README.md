# ZeroStreak

okay so the whole idea here is simple: there's a big red button keeping a survival streak alive and the moment you press it, the streak dies and the button gets mad at you.

built this for hack club crescent. no login walls, no accounts, just open the page and start clicking or trying to survive.

## what it actually does

- starts chill at threat level 1, then escalates into clones, locks, dodging, and full screen chaos.
- decoy buttons look identical to the real one (`RESET / DO NOT PRESS`), dodge around when you hover, and clicking them wipes your streak with zero credit—and they don't just vanish if you hit them.
- lock stages force you to break locks in strict order (`01`, `02`, `03`...), with a roaming lock and a dodging lock later on.
- every lock you break adds another decoy up to a cap of 15.
- if nobody touches anything for 10 mins, threat level and decoys drop back to level 1 (there's a countdown showing when that happens).
- optional name box at the bottom—type whatever handle you want, or leave it blank and it gives you a random `User #xxxxx` every time.
- keeps track of the last 5 streak breakers, total resets, and best streak in `localStorage`.
- synth sound effects made with web audio api (toggleable with `SFX: ON/OFF` if your ears need a break).

## files

- `index.html` — layout and ui elements
- `style.css` — full-screen arena, crt scanlines, red button styling, shake/meltdown effects
- `audio.js` — sound effects generator
- `main.js` — streak timer, threat levels, decoy/lock logic, idle timer, local storage stuff

## running it
- Just check it out live on github pages at https://sgbhai.github.io/ZeroStreak/
- OR
- put all four files in the same folder and open `index.html`, or run a quick local server:

```bash
python -m http.server 8000
then go to http://localhost:8000 