import type { PlayerId, StateView } from '@game/game-core';
import type { DebugCommandType } from '@game/protocol';
import { t } from '../../shared/i18n/index';

export interface DebugAvailability {
  view: StateView;
  me: string | null;
  connected: boolean;
  pending: readonly string[];
}

export function debugDisabledReason(
  state: DebugAvailability,
  type: DebugCommandType,
): string {
  const { view, me, connected, pending } = state;
  if (!connected) return t('debug_panel.reason_disconnected');
  if (
    me === null
    || !view.players.some(player => player.id === me)
    || view.eliminated.includes(me as PlayerId)
  ) {
    return t('debug_panel.reason_inactive_player');
  }
  if (view.phase !== 'playing' || view.turn === null) return t('debug_panel.reason_wrong_phase');
  if (pending.includes(type)) return t('debug_panel.reason_pending');
  if (type === 'DebugPause' && (view.auction !== null || view.purchase !== null)) {
    return t('debug_panel.reason_timer_not_pausable');
  }
  if (type === 'DebugPause' && view.debug?.pausedRemainingMs != null) return t('debug_panel.reason_already_paused');
  if (type === 'DebugResume' && view.debug?.pausedRemainingMs == null) return t('debug_panel.reason_not_paused');
  const blocked = view.auction !== null || view.purchase !== null || view.rent !== null || view.charge != null;
  if (['DebugMoveToken', 'DebugAdjustMoney', 'DebugGiveAsset', 'DebugSetHouses'].includes(type) && blocked) {
    return t('debug_panel.reason_pending_decision');
  }
  if (type === 'DebugMoveToken' && view.turn.playerId !== me) return t('debug_panel.reason_not_active_player');
  if (type === 'DebugMoveToken' && view.turn.rolled) return t('debug_panel.reason_already_rolled');
  if (type === 'DebugMoveToken' && Object.hasOwn(view.jail, me)) return t('debug_panel.reason_in_jail');
  return '';
}
