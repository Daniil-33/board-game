# deployment/debug-rooms Specification

## Purpose

Enable debug rooms in local development and staging while making production
configuration fail closed.

## Requirements

### Requirement: Environment-specific debug-room deployment

Application Compose SHALL pass `DEBUG_ROOMS` and `DEPLOY_ENV` to the server.
Local Compose SHALL enable debug rooms. `deploy/deploy.sh` SHALL force
`DEBUG_ROOMS=1` for staging and `DEBUG_ROOMS=0` for production after deployment
environment selection, regardless of inherited caller or env-file values.

#### Scenario: Staging enables debug rooms
- **WHEN** staging is rendered for deployment
- **THEN** the server environment SHALL contain `DEBUG_ROOMS=1`

#### Scenario: Production forces debug rooms off
- **WHEN** production is rendered with `DEBUG_ROOMS=1` in both caller
  environment and env file
- **THEN** the server environment SHALL contain `DEBUG_ROOMS=0`
