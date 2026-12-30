# Neon Horizon

A first-person 3D futuristic theme park and multiplayer arcade racing game.

## Run

Run npm install in this directory, then npm start. Open http://localhost:8080.

Players on the same reachable server share public lobbies through WebSockets. For Internet play, host the Node server with HTTPS and WebSocket support or use a temporary HTTPS tunnel. Lobbies and race state live in server memory. Garage unlocks and car customization are stored in the browser.

## Controls

- Park: WASD, mouse look, E to interact with nearby attractions.
- Coaster: ride the full Sky Pulse circuit to unlock the garage.
- Garage: choose body, paint, accent lights and wheels.
- Race: W/S or up/down to accelerate/brake, A/D or left/right to steer. Three-lap arcade races support up to eight players.
- On touchscreens, drag the scene to look around and use the on-screen controls.
