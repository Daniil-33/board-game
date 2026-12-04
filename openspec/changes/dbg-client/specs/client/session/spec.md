# Spec Delta

## MODIFIED Requirements

### Requirement: Game screen code is deferred
The client SHALL keep game-screen presentation code and dependencies out of the initial login, lobby, and waiting-room loads. This includes the board, PixiJS, sound engine, game-only widgets, game dialogs, and debug panel. When the session enters setup or playing, the client SHALL load these dependencies through the async game-screen boundary and show a loading state until the screen is ready.

#### Scenario: Login, lobby, and waiting room
- **WHEN** a guest loads login, lobby, or waiting-room screens
- **THEN** the browser SHALL NOT download PixiJS or game-screen presentation code

#### Scenario: Async game dependencies
- **WHEN** login, lobby, or waiting-room is shown
- **THEN** the browser SHALL NOT download board, PixiJS, sound engine, game-only widgets, or game dialogs

#### Scenario: Enter game
- **WHEN** the server view enters setup or playing
- **THEN** the client SHALL load the async game-screen dependencies and display the game after it is ready

#### Scenario: Reload directly into an active game
- **WHEN** a stored guest reloads while its room is in setup or playing
- **THEN** the client SHALL reconnect, load the async game-screen dependencies, and render the recovered authoritative view

#### Scenario: Game screen chunk is unavailable after a redeploy
- **WHEN** loading the async game or game-over screen chunk fails
- **THEN** the client SHALL retry the import once
- **AND WHEN** the retry also fails
- **THEN** the client SHALL show a translated load error with a Reload button that calls `location.reload()`

### Requirement: Identity survives a reload
On start the client SHALL read the stored guest from `localStorage`. With a stored guest it SHALL skip the login screen and use the stored token for every lobby request and `Hello`. With a stored room id it SHALL reconnect to that room. If the recovered server view is in setup or playing, the client SHALL load and show the game screen after recovery completes. If a stored room summary fails validation against the current protocol schema, the client SHALL refetch that room summary by id and preserve the stored current-room pointer while refresh is pending or recoverable.

#### Scenario: Reload in the lobby
- **WHEN** a logged-in guest reloads the page
- **THEN** the lobby SHALL be shown without a new guest login request

#### Scenario: Token rejected
- **WHEN** a lobby request or the socket answers `UNAUTHENTICATED`
- **THEN** the client SHALL clear the stored guest and show the login screen

#### Scenario: Reload directly into an active game
- **WHEN** a guest with a stored room reloads the game's direct URL and the server restores a setup or playing view
- **THEN** the client SHALL load and show the game screen with the recovered view

#### Scenario: Game screen chunk is unavailable after a redeploy
- **WHEN** loading the async game or game-over screen chunk fails
- **THEN** the client SHALL retry the import once
- **AND WHEN** the retry also fails
- **THEN** the client SHALL show a translated load error with a Reload button that calls `location.reload()`

#### Scenario: Legacy room summary lacks current fields
- **WHEN** a stored room summary fails current schema validation but contains a room id
- **THEN** the client SHALL retain the current-room pointer and refetch the room summary from the server by that id

#### Scenario: Legacy summary refresh succeeds
- **WHEN** the refetched room summary passes the current schema
- **THEN** the client SHALL restore the refreshed room and continue normal reconnection

#### Scenario: Legacy summary refresh reports unavailable room
- **WHEN** refetching the legacy room returns not-found or not-a-member
- **THEN** the client SHALL use existing unavailable-room cleanup and clear the stored room pointer

#### Scenario: Legacy summary refresh fails transiently
- **WHEN** refetching the legacy room fails with a network or server error
- **THEN** the client SHALL retain the stored room pointer
- **AND** the next client start SHALL retry the refresh

#### Scenario: Invalid stored entry has no valid room id
- **WHEN** a stored room entry fails schema validation and contains no valid room id
- **THEN** the client SHALL drop that invalid entry using existing cleanup behavior
