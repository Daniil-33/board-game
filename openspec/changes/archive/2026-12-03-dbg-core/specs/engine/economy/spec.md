# Spec Delta

## MODIFIED Requirements

### Requirement: Every balance change emits an event
Each balance change SHALL emit public `BalanceChanged { playerId, delta, balance, reason }`; reasons SHALL include starting-capital, lap-reward, purchase, auction and debug-adjustment. Purchase and auction SHALL debit atomically only when affordable, emitting negative delta and the resulting balance. StartGame events SHALL be GameStarted, one BalanceChanged per player in join order, then the existing order-roll events.

#### Scenario: Initial credits
- **WHEN** a two-player game starts
- **THEN** two starting-capital events SHALL report delta and balance 29910 in join order before OrderRollStarted

#### Scenario: Debug money adjustment
- **WHEN** a debug adjustment changes a player's balance
- **THEN** a public BalanceChanged event SHALL report the delta, resulting balance and reason `debug-adjustment`

### Requirement: Starting capital and fixed economy
StartGame SHALL fix economy.startingCapital to the configured debug starting capital when present, otherwise to 10 × floor(600 × 56740 / (569 × N × 10)); economy.lapReward SHALL remain 10 × floor(2 × startingCapital / 150), using exact integer arithmetic. Each participant SHALL receive that capital. Before StartGame economy SHALL be null and balances empty.

#### Scenario: All supported player counts
- **WHEN** an ordinary game starts with N respectively 2,3,4,5,6
- **THEN** capital SHALL be respectively 29910,19940,14950,11960,9970 and reward 3980,2650,1990,1590,1320

#### Scenario: Debug starting capital
- **WHEN** a debug game starts with a configured starting capital
- **THEN** every participant SHALL receive that capital and lapReward SHALL be calculated from it by the existing formula

#### Scenario: Formula capital in a debug game
- **WHEN** a debug game starts with startingCapital null
- **THEN** the ordinary formula SHALL determine capital and lap reward

#### Scenario: Lobby membership changes
- **WHEN** a player leaves before StartGame
- **THEN** the actual remaining participant count SHALL determine the economy
