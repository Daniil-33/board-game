import { t } from '../../shared/i18n/index';

export function debugRejectionReason(code: string): string {
  switch (code) {
    case 'REVISION_MISMATCH': return t('debug_panel.rejection.REVISION_MISMATCH');
    case 'ACTOR_NOT_ALLOWED': return t('debug_panel.rejection.ACTOR_NOT_ALLOWED');
    case 'UNKNOWN_ACTOR': return t('debug_panel.rejection.UNKNOWN_ACTOR');
    case 'PHASE_NOT_ALLOWED': return t('debug_panel.rejection.PHASE_NOT_ALLOWED');
    case 'NOT_DEBUG_ROOM': return t('debug_panel.rejection.NOT_DEBUG_ROOM');
    case 'INVALID_PAYLOAD': return t('debug_panel.rejection.INVALID_PAYLOAD');
    case 'PLAYER_ELIMINATED': return t('debug_panel.rejection.PLAYER_ELIMINATED');
    case 'TIMER_NOT_PAUSABLE': return t('debug_panel.rejection.TIMER_NOT_PAUSABLE');
    case 'TIMER_ALREADY_PAUSED': return t('debug_panel.rejection.TIMER_ALREADY_PAUSED');
    case 'TIMER_NOT_PAUSED': return t('debug_panel.rejection.TIMER_NOT_PAUSED');
    case 'DEBUG_BLOCKED_PENDING_DECISION': return t('debug_panel.rejection.DEBUG_BLOCKED_PENDING_DECISION');
    case 'NOT_ACTIVE_PLAYER': return t('debug_panel.rejection.NOT_ACTIVE_PLAYER');
    case 'ALREADY_ROLLED': return t('debug_panel.rejection.ALREADY_ROLLED');
    case 'IN_JAIL': return t('debug_panel.rejection.IN_JAIL');
    case 'PLAYER_NOT_FOUND': return t('debug_panel.rejection.PLAYER_NOT_FOUND');
    case 'INSUFFICIENT_FUNDS': return t('debug_panel.rejection.INSUFFICIENT_FUNDS');
    case 'NOT_AN_ASSET': return t('debug_panel.rejection.NOT_AN_ASSET');
    case 'GROUP_HAS_HOUSES': return t('debug_panel.rejection.GROUP_HAS_HOUSES');
    case 'ALREADY_OWNER': return t('debug_panel.rejection.ALREADY_OWNER');
    case 'NOT_A_BUILDABLE_ASSET': return t('debug_panel.rejection.NOT_A_BUILDABLE_ASSET');
    case 'GROUP_INCOMPLETE': return t('debug_panel.rejection.GROUP_INCOMPLETE');
    case 'UNEVEN_BUILD': return t('debug_panel.rejection.UNEVEN_BUILD');
    case 'GROUP_MORTGAGED': return t('debug_panel.rejection.GROUP_MORTGAGED');
    case 'MALFORMED_FRAME': return t('debug_panel.rejection.MALFORMED_FRAME');
    case 'DEBUG_ROOMS_DISABLED': return t('debug_panel.rejection.DEBUG_ROOMS_DISABLED');
    default: return t('debug_panel.rejection.GENERIC');
  }
}
