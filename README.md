# ZeroStreak

ZeroStreak is a tiny arcade game built around one bad idea: keep a streak going while a big red button does everything it can to get in your way. Press the real button and your run ends. Press the wrong one, and things get worse.

I made it for Hack Club Crescent. There’s nothing to sign up for; open the page and play.

## How it plays

- The threat starts low, then ramps up with decoy buttons, ordered locks, and moving targets.
- Decoys look like the real button and try to dodge your cursor. Pressing one ends the current run.
- Clear locks in order. Later levels add a drifting lock and one that dodges when you get close.
- Breaking locks adds more decoys, up to 15.
- Leave the game alone for 10 minutes and the threat level drops back to 1.
- Add a name if you like; otherwise, the game gives you a random `User #xxxxx` name.
- Your best streak, reset count, and recent breakers are saved in this browser.
- Sound effects are synthesized with the Web Audio API. Turn them off with the SFX button.

## Run it

Play it on [GitHub Pages](https://sgbhai.github.io/ZeroStreak/), or serve the project folder locally:

```bash
python -m http.server 8000
```

Then open <http://localhost:8000>.

## The files

- `index.html` holds the page layout.
- `style.css` styles the arena, button, and screen effects.
- `main.js` runs the streak timer, threat levels, decoys, and locks.
- `audio.js` generates the sound effects.
