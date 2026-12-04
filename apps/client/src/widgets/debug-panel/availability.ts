import type { PlayerId, StateView } from '@game/game-core';
import type { DebugCommandType } from '@game/protocol';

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
  if (!connected) return 'Нет соединения с сервером.';
  if (
    me === null
    || !view.players.some(player => player.id === me)
    || view.eliminated.includes(me as PlayerId)
  ) {
    return 'Игрок не может управлять этой партией.';
  }
  if (view.phase !== 'playing' || view.turn === null) return 'Доступно только во время партии.';
  if (pending.includes(type)) return 'Ждём ответа сервера.';
  if (type === 'DebugPause' && (view.auction !== null || view.purchase !== null)) {
    return 'Нельзя поставить ход на паузу во время покупки или аукциона.';
  }
  if (type === 'DebugPause' && view.debug?.pausedRemainingMs != null) return 'Ход уже приостановлен.';
  if (type === 'DebugResume' && view.debug?.pausedRemainingMs == null) return 'Ход не приостановлен.';
  const blocked = view.auction !== null || view.purchase !== null || view.rent !== null || view.charge != null;
  if (['DebugMoveToken', 'DebugAdjustMoney', 'DebugGiveAsset', 'DebugSetHouses'].includes(type) && blocked) {
    return 'Сначала завершите открытое решение.';
  }
  if (type === 'DebugMoveToken' && view.turn.playerId !== me) return 'Перемещать фишку может только активный игрок.';
  if (type === 'DebugMoveToken' && view.turn.rolled) return 'Игрок уже бросил кубики в этом ходу.';
  if (type === 'DebugMoveToken' && Object.hasOwn(view.jail, me)) return 'Игрок в тюрьме.';
  return '';
}
