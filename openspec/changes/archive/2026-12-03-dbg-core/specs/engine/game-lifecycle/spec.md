# Spec Delta

## MODIFIED Requirements

### Requirement: Rules version gate
The engine SHALL accept CreateGame only for a rules version it explicitly supports. Any other version SHALL be rejected with UNSUPPORTED_RULES_VERSION. The engine MUST NOT run a game under a rules version it does not support. Only core-10 SHALL be supported for new games; all earlier versions SHALL be rejected.

#### Scenario: Unknown rules version
- **WHEN** CreateGame is issued with a rules version the engine does not list as supported
- **THEN** the engine SHALL reject it with UNSUPPORTED_RULES_VERSION

#### Scenario: Previous rules version
- **WHEN** CreateGame is issued with core-1 through core-9
- **THEN** the engine SHALL reject it with UNSUPPORTED_RULES_VERSION

### Requirement: Upgrade core-7 state
The pure state upgrade SHALL map a valid core-7 state through core-8 and core-9 to core-10 by setting charge to null, setting each mortgage `lockedTurnId` to null, adding `casino: null`, adding `debug: null`, and setting the final `rulesVersion` to core-10. Core-8 and core-9 states SHALL also upgrade to core-10 while preserving all existing data and jail entries.

#### Scenario: Upgrade legacy state
- **WHEN** a core-7 state contains a prisoner and mortgages
- **THEN** the upgraded state SHALL preserve all existing data and jail attempts, add charge null, mortgage `lockedTurnId: null`, casino null and debug null, and set rulesVersion to core-10

#### Scenario: Upgrade core-8 prisoner
- **WHEN** a core-8 state contains a prisoner
- **THEN** the upgraded state SHALL preserve jail attempts and all existing data, add debug null, and set rulesVersion to core-10

#### Scenario: Upgrade ordinary core-9 state
- **WHEN** a persisted core-9 state has no debug data
- **THEN** the upgraded state SHALL add `debug: null`, preserve every other field, and set rulesVersion to core-10

#### Scenario: Current state identity
- **WHEN** a core-10 state is upgraded
- **THEN** the result SHALL be identical to the input state

### Requirement: Core version upgrade chain
The current rules version SHALL be `core-10`. `upgradeState` SHALL preserve a genesis state with `rulesVersion: null`, recognize `core-10` unchanged, chain `core-7 → core-8 → core-9 → core-10`, upgrade core-8 through core-9, and upgrade core-9 by adding `debug: null`. Unsupported versions SHALL fail explicitly.

#### Scenario: Core-8 prisoner upgrades
- **WHEN** a core-8 state with a prisoner is upgraded
- **THEN** the result SHALL be core-10 with the same jail attempts and `debug: null`

#### Scenario: Core-9 ordinary state upgrades
- **WHEN** a core-9 state is upgraded
- **THEN** the result SHALL be core-10 with `debug: null` and all existing state preserved

#### Scenario: Genesis remains unchanged
- **WHEN** genesis is passed to `upgradeState`
- **THEN** the returned state SHALL equal genesis with `rulesVersion: null`
