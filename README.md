# Neon Horizon

A first-person 3D futuristic theme park and multiplayer arcade racing game.

## Run

Run npm install in this directory, then npm start. Open http://localhost:8080.

Players on the same reachable server share public lobbies through WebSockets. For Internet play, host the Node server with HTTPS and WebSocket support or use a temporary HTTPS tunnel. Lobbies and race state live in server memory. Saved car designs and dimensions are stored in the browser. The menu opens directly into the 50-design car creator or the saved-car race hub.

## Controls

- Park: WASD, mouse look, E to interact with nearby attractions.
- Coaster: ride the full Sky Pulse circuit to unlock the garage.
- Garage: choose one of 50 designs, rotate the live preview, customize front and rear dimensions, paint, accent lights and wheels, then save.
- Race: W/S or up/down to accelerate/brake, A/D or left/right to steer. Three-lap arcade races support up to eight online players or four computer-controlled opponents.
- On iPhone and iPad, drag the car preview to rotate it. The compact creator uses Overall, Front, Rear and Finish tabs. Hold the on-screen pedals and steering controls together for racing. Safari's Add to Home Screen uses the included app icon and standalone layout.


