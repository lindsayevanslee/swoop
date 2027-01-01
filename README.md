# Swoop

An unofficial, fan-made browser version of the card game Swoop, for 3 to 8 players. Pass one device around, or join from separate devices with a link or code. No accounts, no server, no build step.

**Play it: https://lindsayevanslee.github.io/swoop/**

## Disclaimer

I didn't invent this game. This is a free, non-commercial version I made to play with my family, and it was vibe coded with [Claude](https://claude.ai).

- **Where the game comes from:** Swoop seems to be a folk game with no known inventor. According to [Pagat](https://pagat.com/beating/swoop.html), it appeared in North America in the 2010s, was probably inspired by an older game called Shithead, and is also known as Swipe, Swoosh and Swish. It is often played with ordinary cards.
- **The boxed version:** the rules here follow the [SWOOP Card Game](https://swoop-cards.com) from Mukanāna Games, whose instructions are dated 2024, so the game itself appears to be older than that edition. If you enjoy this, please buy their deck.
- **No connection:** this project is not affiliated with, endorsed by or sponsored by Mukanāna Games. The SWOOP name and logo belong to their owner.
- **What's in this repo:** the code, bird drawings and sounds were made for this project with Claude. No artwork or text from the boxed game is used.

## How to play

**Goal:** be the first to get rid of all your cards each round. Cards you are left with score points, and the lowest total wins.

### The cards

Each deck has 54 cards: four each of the numbers 1 to 12, and six Swoop cards. Games with 3 to 5 players use two decks, and games with 6 to 8 use three.

### Setup

Everyone gets 19 cards:

- 4 **mystery cards**, face down. Nobody may look at them, including you.
- 4 **face-up cards**, one covering each mystery card. Everyone can see these.
- 11 cards in your **hand**, which only you can see.

Players can each pick one of 12 bird characters before the cards are dealt. This is only for looks.

A random player starts the first round. The start then moves to the next player each round.

### Your turn

Do one of these:

1. **Play one or more cards of the same number** from your hand, your face-up cards or both. They must be **equal to or lower than** the top card of the pile. If the pile is empty, any number will do.
2. **Play a Swoop card.** You can do this whatever is on the pile.
3. **Flip a mystery card**, if the card covering it has gone. It is played straight away and on its own. If it is too high, you take it and the whole pile into your hand, and your turn ends.

**If nothing in your hand or face-up cards can be played,** and you don't flip a mystery card, show one card that is too high. Take it and the whole pile into your hand. Your turn ends, and the next player starts a new pile. You can't choose to take the pile if you have a card you could play.

### Swooping

A swoop removes the whole pile from the round, and **you go again**. It happens when:

- someone plays a Swoop card, or
- four or more cards of the same number are together on top of the pile. They can come from several players, so you can finish a set that others started.

For example, the pile ends 9, 6, 6. You play two more 6s, which makes four in a row. The pile is swooped away, and you start a new one with anything you like.

### Ending a round

The round stops as soon as one player has no cards left in their hand, face up or face down. Everyone else's remaining cards are shown and scored:

| Card | Points |
|---|---|
| 1 to 9 | 5 each |
| 10 to 12 | 10 each |
| Swoop card | 50 each |

### Winning

The person starting the game chooses how it ends:

- **Points** (200 by default): the game ends after the round in which someone reaches the target.
- **Rounds** (5 by default): the game ends after that many rounds.

Either way, the lowest total wins.

### Optional house rule

Under **Game settings**, "Take pile, then play" changes what happens with a card that is too high: you pick up the whole pile first, then play your card to start a new one. With this setting you can play a high card even if you have a lower one.

## Put your own copy online

Settings → Pages → Deploy from a branch → `main`, `/ (root)` → Save.

## Playing on separate devices

One person taps **Start a new game** and sends the invite link. That device runs the game, so keep its page open; a computer is the best choice. If anyone drops out, reopening the page on the same device brings them back.

Any mix of Wi-Fi and mobile data works. Devices send encrypted messages through three free public MQTT relays (EMQX, HiveMQ, Mosquitto) at once, so one being down does not matter. They are test services with no uptime guarantee; to use your own, change `URLS` in `relay.js` and `connect-src` in `index.html`.

Tap the speech bubble on your character to send everyone one of 12 ready-made messages. Only the message's number is sent, never text. The list is `QUIPS` in `app.js`; if its length changes, change `QUIPS` in `net.js` too.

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
