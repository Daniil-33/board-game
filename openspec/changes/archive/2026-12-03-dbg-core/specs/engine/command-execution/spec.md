# Spec Delta

## MODIFIED Requirements

### Requirement: Entropy absorption on acceptance
When a command passes the envelope checks and the state holds an RNG state, the engine SHALL mix the context's entropy into it before the handler runs. Every accepted command's resulting RNG state SHALL reflect that entropy, even if the handler draws nothing, except that a debug override SHALL replace its matching random draw without advancing the RNG for that draw. With no RNG state yet (before `CreateGame`), nothing is mixed, so `CreateGame` yields an RNG state derived from the seed alone. A rejection SHALL leave the RNG state unchanged.

#### Scenario: Non-drawing command still absorbs entropy
- **WHEN** the same `AddPlayer` command is executed against the same `lobby` state with two contexts differing only in entropy
- **THEN** both results SHALL be accepted and their RNG states SHALL differ

#### Scenario: CreateGame ignores entropy
- **WHEN** `CreateGame` is executed against the genesis state with the same seed and two different entropies
- **THEN** the resulting RNG states SHALL be deep-equal

#### Scenario: Handler rejection discards the mix
- **WHEN** a handler receives the entropy-mixed state, draws from it, and rejects the command
- **THEN** the returned state SHALL be reference-equal to the input state

#### Scenario: Override replaces only its matching draw
- **WHEN** a debug dice, casino or chance override is consumed in place of its matching random draw
- **THEN** that draw SHALL not advance the RNG, while any independent random draw in the same transition SHALL retain its normal RNG behavior
