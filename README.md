# Lofy Study Timer
![Screenshot](https://i.ibb.co/MxfDxVw1/Screenshot-2026-12-26-at-9-20-15-PM.png)<br>
A small study timer I made to actually sit down and get work done. It's a pomodoro-style timer with a cozy winter look — snow falls on the buttons, and a little snowman slowly builds himself as your session goes on.

No build step, no frameworks. Just open `index.html` in a browser and it works.

## How it works

- **Focus** : 25 min, then a short break
- **Short Break** : 5 min
- **Long Break** : 15 min, after four focus sessions
- Click the minutes to type a custom time (1–180), or scroll on the timer to nudge it up and down
- Four dots at the bottom track your focus sessions in the current cycle
- Snow piles up on the buttons and the snowman fills in as the timer runs down
- A soft chime + snowball burst when time's up (there's also a confetti burst when you hit Start, because why not)

## Controls

| Action | How |
| --- | --- |
| Start / pause | `Space` or the Start button |
| Reset | `R` or the reset icon |
| Skip session | Skip button |
| Toggle snow | ❄ button in the top right |
| Throw a snowball | Click the snowman |

The page title updates with the countdown while a session is running, so you can keep it in a background tab.

## Files

- `index.html` : page structure
- `styles.css` : all the styling, mode backgrounds and snowman animation
- `script.js` : timer logic, sounds, snow and confetti

Fonts come from Google Fonts and Tailwind + canvas-confetti are loaded from CDNs, so the first load needs internet. Everything else is local.

## Notes

- Timer runs on `requestAnimationFrame` + `performance.now()`, so it stays accurate when the tab is hidden
- Respects `prefers-reduced-motion` — snow starts off and animations are toned down
- Works on mobile too, and the snowman hides on small screens

**Made with ❤️ by Arohi.**