# Neon Horizon — Grand Prix

A first-person 3D futuristic racing game with a 50-design car creator and a 1.2 km circuit featuring multiple turns, elevation and a start/finish complex.

## Play

https://hihihi909.github.io/neon-horizon/

Create and save a car, then choose a power-up and race online in public lobbies, enter the eight-round bot tournament, try a quick bot race, or practice alone.

All cars share the same base top-speed limit. Saved dimensions determine estimated mass, drag, and downforce, which affect acceleration, braking and cornering. Earn virtual credits from completed races and use them in the Upgrades tab. Credits, upgrades, saved cars, settings and tournament progress are stored in the current browser.

- Disc launcher: select a target ahead, then launch a straight projectile. A moving target can evade it.
- Contact discs: physical contact transfers energy from other racers.
- Boost: use stored energy to temporarily exceed base speed.

Desktop: auto acceleration is enabled by default. A/D or left/right steer, S/down brakes, Shift boosts, T selects a target, Q or Space fires a disc. Settings includes auto acceleration and auto drift.

iPhone/iPad: drag the joystick horizontally to steer and pull it down to brake. Use the on-screen boost and disc buttons. Safari's Add to Home Screen provides an app icon and standalone display.

## Run locally

Run npm install then npm start. Open http://localhost:8080. Local players on the same server can share WebSocket lobbies. GitHub Pages uses the hosted public race service for live multiplayer.

The browser checks published build metadata and loads a newer version on the main menu without interrupting races or car creation.

## Offline play

Open the GitHub Pages game once while connected and wait until the main menu says **Offline ready**. On iPhone or iPad, you can also use Safari's Share menu and Add to Home Screen, then open the installed game once online.

After the offline download completes, the car creator, saved car, solo practice, bot races, tournaments, energy/disc mechanics, settings and upgrades work without internet. Your car and progression remain in local browser storage. Public lobbies reconnect when an internet connection is available. Clearing the browser's site data removes both the offline download and locally saved progress.
