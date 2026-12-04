# Spec Delta

## MODIFIED Requirements

### Requirement: Current turn
In phase `playing` there SHALL always be exactly one current turn, identified by a `turn` target whose id is never reused in the game and owned by one player. Its deadline SHALL be 45 000 ms after the `now` of the command that started it in an ordinary game, or after the configured `turnDurationMs` in a debug game. Starting a turn SHALL emit `TurnStarted` with the turn id, player, deadline and whether it is a bonus turn.

#### Scenario: Turn ids are never reused
- **WHEN** a seeded game plays 200 turns
- **THEN** every `TurnStarted` event SHALL carry a distinct turn id

#### Scenario: Ordinary turn duration
- **WHEN** a turn starts in an ordinary game
- **THEN** its deadline SHALL be 45 000 ms after the start command time

#### Scenario: Debug turn duration
- **WHEN** a turn starts in a debug game with configured duration D
- **THEN** its deadline SHALL be D milliseconds after the start command time

#### Scenario: Purchase opened during debug pause
- **WHEN** a turn opens a purchase decision while debug-paused
- **THEN** its deadline SHALL be restored from the saved remaining time and the purchase timer SHALL run normally

### Requirement: Doubles grant a bonus turn
A double outside jail that is not the third consecutive one SHALL mark a bonus turn as pending. When the turn closes, by `EndTurn` or by `Timeout`, the same player SHALL start a new turn with a fresh deadline and fresh build and offer quotas, and `TurnStarted` SHALL carry `bonus: true`. The count of consecutive doubles carries into the bonus turn and resets when a non-double is rolled or play passes to another player. The new deadline SHALL use the ordinary 45 000 ms duration or the debug game's configured `turnDurationMs`.

#### Scenario: Manual double
- **WHEN** a rolls 3 and 3 and then issues `EndTurn`
- **THEN** the next turn SHALL belong to a with `bonus: true`, a new turn id and a deadline 45 000 ms after the `EndTurn` time in an ordinary game

#### Scenario: Debug bonus turn
- **WHEN** a debug game's player earns a bonus turn and closes the current turn at time T
- **THEN** the new turn SHALL have a deadline T plus the configured `turnDurationMs`

#### Scenario: Bonus roll opens purchase during pause
- **WHEN** a debug bonus turn is paused and its roll opens a purchase decision
- **THEN** the pause SHALL end, the purchase timer SHALL run normally, and the turn SHALL retain its bonus-turn state

#### Scenario: Automatic double
- **WHEN** a `Timeout` before the roll rolls a double for a, and later a `Timeout` closes that continued turn
- **THEN** the turn that starts next SHALL belong to a with `bonus: true`
