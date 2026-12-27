# Swoop

A card game for 3 to 8 players in the browser. Pass one device around, or join from separate devices with a link or code. No accounts, no server, no build step.

## Put it online

Settings → Pages → Deploy from a branch → `main`, `/ (root)` → Save.

## Playing on separate devices

One person taps **Start a new game** and sends the invite link. That device runs the game, so keep its page open; a computer is the best choice. If anyone drops out, reopening the page on the same device brings them back.

Devices connect directly, using [PeerJS](https://peerjs.com) and its free public server to find each other. Some strict networks (work, school, a few mobile carriers) block this. Being on the same Wi-Fi usually helps.

## Files

- `engine.js`: the rules and the computer players
- `net.js`: connecting devices, and deciding who may see what
- `app.js`, `index.html`: the table

## Tests

`npm test` runs the rules and networking tests (Node 20+, nothing to install). `node e2e.cjs` plays the page in real browsers and needs Playwright.

## Security notes

- The host's device checks every move and sends each player only their own hand. The host's device does hold every card.
- Anyone with the six-letter code can take a seat until the cards are dealt. Check the names before dealing.
- Connected devices can see each other's network address, as with any direct connection.

Rules follow [Pagat's description](https://pagat.com/beating/swoop.html).
