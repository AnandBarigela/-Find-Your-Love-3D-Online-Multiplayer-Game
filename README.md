# Find Your Love — 3D Online Multiplayer Game

A starter project for a browser-based 3D two-player game. One player joins as a Boy and another as a Girl. Each chooses the other from the waiting list. The match starts only after both have selected each other. Both players then complete eight mini-levels; the final meeting scene unlocks after both have finished Level 8.

## Requirements
- Node.js 18 or newer
- npm
- Internet connection for installing packages (and Google Fonts)

## Run locally
1. Extract this ZIP.
2. Open the extracted folder in VS Code.
3. Open a terminal in this folder.
4. Install dependencies:
   ```bash
   npm install
   ```
5. Start the server and frontend:
   ```bash
   npm run dev
   ```
6. Open the Vite URL printed in the terminal (usually `http://localhost:5173`).
7. Open the same URL in a second browser window/device. Join one as Boy and one as Girl, then select each other.

## Online deployment
The frontend and Socket.IO backend need to be reachable by both players.
- Deploy the Node server to a host that supports persistent WebSocket connections (for example Render, Railway, or a VPS).
- Deploy the Vite frontend to a static host (for example Netlify or Vercel).
- Set the frontend Socket.IO URL to your deployed backend URL. In `src/main.js`, replace `io()` with `io("https://YOUR-BACKEND-DOMAIN")`.
- Configure your backend CORS to allow your deployed frontend domain instead of `"*"` before public launch.
- For a single-service deployment, add a static frontend build/serve setup to Express; this starter keeps the client and server development workflows separate.

## Controls
- Move: W/A/S/D or arrow keys
- Jump: Space
- Mobile: on-screen direction and jump buttons

## What is included
- Boy/Girl player roles
- Live waiting-player list
- Mutual selection required for a match
- Eight 3D collectible levels
- Server-side partner completion tracking
- Final meeting overlay after both players finish

## Important starter limitations
- This is a playable prototype, not a production-ready game.
- Players are matched in memory; restarting the server clears waiting players and matches.
- The game currently tracks each player's level completion, but the two 3D characters are not yet synchronized as moving avatars in the same world.
- Add persistent accounts, room codes/private invites, moderation/reporting, rate limits, HTTPS, and database storage before a public launch.
- Do not share private contact details in public player names. Only play with people you know and have their consent.
