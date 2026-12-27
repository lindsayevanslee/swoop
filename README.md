# Swoop

A card game for 3 to 8 players in the browser. Pass one device around, or join from separate devices with a link or code. No accounts, no server, no build step.

## Put it online

Settings → Pages → Deploy from a branch → `main`, `/ (root)` → Save.

## Playing on separate devices

One person taps **Start a new game** and sends the invite link. That device runs the game, so keep its page open; a computer is the best choice. If anyone drops out, reopening the page on the same device brings them back.

Any mix of Wi-Fi and mobile data works. Devices send encrypted messages through three free public MQTT relays (EMQX, HiveMQ, Mosquitto) at once, so one being down does not matter. They are test services with no uptime guarantee; to use your own, change `URLS` in `relay.js` and `connect-src` in `index.html`.

## Files

- `engine.js`: the rules and the computer players
- `net.js`: joining games, encryption, and deciding who may see what
- `relay.js`: carrying messages between devices
- `app.js`, `index.html`: the table
- `birds.js`: the bird drawn on each number card
- `sound.js`: sound effects, made in the browser with no audio files

## Tests

`npm test` runs the rules and networking tests (Node 20+, nothing to install). `node e2e.cjs` plays the page in real browsers and needs Playwright.

## Security notes

- The host's device checks every move and sends each player only their own hand. The host's device does hold every card.
- Anyone with the six-letter code can take a seat until the cards are dealt. Check the names before dealing.
- Messages are encrypted between each player and the host. The relays can see that a device is connected and its network address, but not names or cards.

## Rules

The boxed game: numbers 1 to 12 plus Swoop cards. 1 to 9 score 5, 10 to 12 score 10, Swoop cards 50. A flipped mystery card is played on its own.
