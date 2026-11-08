# DEADZONE Multiplayer PvP - Free Server & Hosting Guide

## 1. How It Works (Zero-Setup Free P2P Cloud Matchmaking)
The game is pre-configured with **PeerJS WebRTC Cloud Broker** (`0.peerjs.com`), a 100% free open-source WebRTC signaling server.
- Simply open `index.html` in your browser (or via any local web server / Live Server).
- Enter your **Callsign** (e.g. `Taheer`).
- Click **"ENTER MULTIPLAYER MATCH"**.
- Friends can join the exact same match by entering the same **Room Code** (or leave it blank to auto-join the global lobby `GLOBAL-PVP`)!
- **Zero cost, zero installation required.**

---

## 2. Free 24/7 Dedicated Server Hosting (Render.com, Railway, Glitch)
If you want a dedicated cloud server URL (e.g., `https://my-deadzone.onrender.com`):

### Option A: Render.com (100% Free Web Service)
1. Push this folder to a GitHub repository.
2. Go to [https://render.com](https://render.com) and create a free account.
3. Click **"New +"** ➔ **"Web Service"**.
4. Select your GitHub repository.
5. Set:
   - **Environment**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `node server.js`
   - **Instance Type**: `Free`
6. Click **Create Web Service**.
7. Render gives you a free HTTPS/WSS URL (e.g., `https://deadzone-pvp.onrender.com`).
8. Anyone can visit that link in their browser and play together in real-time!

### Option B: Glitch.com (Instant Free Web Hosting)
1. Go to [https://glitch.com](https://glitch.com).
2. Click **"New Project"** ➔ **"Import from GitHub"** or upload these files.
3. It will install packages and launch the server automatically with a free public URL!

---

## 3. Features Included
- **Human vs Human PvP Deathmatch**: Tactical combat operators with Kevlar helmets, visors, plate carriers, and animated limbs holding weapons.
- **Shotgun Headshot Decapitation**: Blasting an opponent in the head at close range (< 4.2m) with the shotgun explodes their head into skull/bone/brain gibs with an arterial high-pressure blood fountain, wet crunch SFX, and neck stump!
- **Killer Killcam**: Upon being eliminated, the camera detaches into a cinematic 3rd-person replay tracking the killer with their remaining HP, weapon card, distance, and 3.5s countdown before respawning at a tactical spawn point.
- **Interactive Leaderboard (TAB Key)**: Press <kbd>TAB</kbd> (or tap the on-screen `📊 [TAB] LEADERBOARD` button) to pop out the scoreboard in real-time, showing rank badges (🥇, 🥈, 🥉), kills, deaths, K/D ratio, score, and ping. Press <kbd>TAB</kbd> again to hide it.
- **Live Killfeed**: Broadcasts kills in real-time in the top-right corner.

