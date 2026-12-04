import type { GameEvent } from '@game/game-core';
import { t } from '../../shared/i18n/index';
import { formatMoney } from '../../shared/lib/index';

function chanceLabel(card: string): string {
  switch (card) {
    case 'gain-5': return t('chance.gain-5');
    case 'loss-5': return t('chance.loss-5');
    case 'gain-10': return t('chance.gain-10');
    case 'loss-10': return t('chance.loss-10');
    default: return '';
  }
}

type EventPayload = Record<string, unknown>;

function record(value: unknown): EventPayload {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as EventPayload
    : {};
}

function debugActionText(
  payload: EventPayload,
  nameOf: (id: string) => string,
  assetOf: (id: string) => string,
  cellOf: (index: number) => string,
): string {
  const details = record(payload.details);
  const player = typeof details.playerId === 'string' ? nameOf(details.playerId) : '';
  const asset = typeof details.assetId === 'string' ? assetOf(details.assetId) : '';
  const count = Number.isInteger(details.count) ? Number(details.count) : 0;
  let action = t('debug_journal.action_fallback');

  switch (payload.action) {
    case 'DebugSetDice':
      action = t('debug_journal.set_dice', { d1: details.d1 ?? '', d2: details.d2 ?? '' });
      break;
    case 'DebugSetCasino':
      action = t('debug_journal.set_casino', {
        result: details.result === 'win' ? t('debug_journal.casino_win') : t('debug_journal.casino_loss'),
      });
      break;
    case 'DebugSetChance':
      action = t('debug_journal.set_chance', {
        card: typeof details.card === 'string' ? chanceLabel(details.card) : '',
      });
      break;
    case 'DebugPause':
      action = t('debug_journal.pause');
      break;
    case 'DebugResume':
      action = t('debug_journal.resume');
      break;
    case 'DebugMoveToken':
      action = t('debug_journal.move', {
        cell: Number.isInteger(details.cell) ? cellOf(Number(details.cell)) : '',
      });
      break;
    case 'DebugAdjustMoney':
      if (typeof details.delta === 'number') {
        action = details.delta >= 0
          ? t('debug_journal.give_money', { player, amount: formatMoney(details.delta) })
          : t('debug_journal.take_money', { player, amount: formatMoney(Math.abs(details.delta)) });
      }
      break;
    case 'DebugGiveAsset':
      action = t('debug_journal.give_asset', { player, asset });
      break;
    case 'DebugSetHouses':
      action = t('debug_journal.set_houses', {
        houses: t('game_layout.house_count', { count }, count),
        asset,
      });
      break;
  }

  const actor = typeof payload.actorId === 'string' ? nameOf(payload.actorId) : '';
  return t('debug_journal.actor_prefix', { actor, action });
}

function debugOverrideText(payload: EventPayload): string {
  if (payload.kind === 'dice') {
    const dice = Array.isArray(payload.value) ? payload.value.filter(Number.isInteger).join(' + ') : '';
    return t('debug_journal.override_dice', { value: dice });
  }
  if (payload.kind === 'casino') {
    const result = payload.value === 'win' ? t('debug_journal.casino_win') : t('debug_journal.casino_loss');
    return t('debug_journal.override_casino', { result });
  }
  if (payload.kind === 'chance') {
    const card = typeof payload.value === 'string' ? chanceLabel(payload.value) : '';
    return t('debug_journal.override_chance', { card });
  }
  return t('debug_journal.action_fallback');
}

export function describeEvent(
  event: GameEvent,
  nameOf: (id: string) => string,
  assetOf: (id: string) => string,
  cellOf: (index: number) => string = String,
) {
  const payload = event.payload && typeof event.payload === 'object' ? event.payload as Record<string, unknown> : {};
  const name = (field: string) => typeof payload[field] === 'string' ? nameOf(payload[field]) : '';
  const money = (field: string) => typeof payload[field] === 'number' ? formatMoney(payload[field]) : '';
  const player = name('playerId');
  const asset = typeof payload.assetId === 'string' ? assetOf(payload.assetId) : '';
  switch (event.type) {
    case 'DebugActionApplied': return {
      icon: '⚙',
      text: debugActionText(payload, nameOf, assetOf, cellOf),
      debug: true,
      author: typeof payload.actorId === 'string' ? nameOf(payload.actorId) : '',
    };
    case 'DebugOverrideUsed': return { icon: '⚙', text: debugOverrideText(payload), debug: true };
    case 'DebugPauseEnded': return {
      icon: '⚙',
      text: t('debug_journal.pause_ended', {
        reason: payload.reason === 'purchase'
          ? t('debug_journal.purchase_reason')
          : t('debug_journal.auction_reason'),
      }),
      debug: true,
    };
    case 'DiceRolled': return { icon: '⚄', text: t('journal.dice', { player, dice: Array.isArray(payload.dice) ? payload.dice.filter(Number.isInteger).join(' + ') : '' }) };
    case 'OrderDieRolled': return { icon: '⚄', text: t('journal.order_die', { player, die: Number.isInteger(payload.value) ? payload.value : '' }) };
    case 'TurnStarted': return { icon: '▶', text: t('journal.turn', { player }) };
    case 'PlayerMoved': return { icon: '→', text: t('journal.move', { player, cell: Number.isInteger(payload.to) ? payload.to : '' }) };
    case 'BalanceChanged': return { icon: '◈', text: t('journal.balance', { player, amount: money('delta'), balance: money('balance') }) };
    case 'PurchaseOffered': return { icon: '◇', text: t('journal.offer', { player, asset }) };
    case 'AssetPurchased': return { icon: '◇', text: t('journal.purchase', { player, asset, amount: money('price') }) };
    case 'AuctionStarted': return { icon: '◇', text: t('journal.auction', { asset }) };
    case 'AuctionBid': return { icon: '◇', text: t('journal.bid', { player, amount: money('amount') }) };
    case 'AuctionWon': return { icon: '◇', text: t('journal.auction_won', { player, asset, amount: money('amount') }) };
    case 'RentDue': return { icon: '◈', text: t('journal.rent_due', { payer: name('payerId'), owner: name('ownerId'), amount: money('amount') }) };
    case 'RentPaid': return { icon: '◈', text: t('journal.rent_paid', { payer: name('payerId'), owner: name('ownerId'), amount: money('amount') }) };
    case 'ChargeDue': return { icon: '◈', text: t('journal.charge_due', { payer: name('payerId'), amount: money('amount') }) };
    case 'ChargePaid': return { icon: '◈', text: payload.auto
      ? t('journal.charge_auto_paid', { payer: name('payerId'), amount: money('amount') })
      : t('journal.charge_paid', { payer: name('payerId'), amount: money('amount') }) };
    case 'HouseBuilt': return { icon: '⌂', text: t('journal.build', { player, asset, amount: money('cost') }) };
    case 'HouseSold': return { icon: '⌂', text: t('journal.sell', { player, asset, amount: money('refund') }) };
    case 'AssetMortgaged': return { icon: '▣', text: t('journal.mortgage', { player, asset, amount: money('advance') }) };
    case 'AssetRedeemed': return { icon: '▣', text: t('journal.redeem', { player, asset, amount: money('amount') }) };
    case 'PlayerBankrupt': return { icon: '!', text: t('journal.bankrupt', { player, debt: money('debt') }) };
    case 'PlayerResigned': return { icon: '!', text: t('journal.resign', { player }) };
    case 'GameStarted': return { icon: '▶', text: t('journal.start') };
    case 'GameEnded': return { icon: '★', text: t('journal.end', { player: name('winner') }) };
    case 'GameCreated': return { icon: '◇', text: t('journal.created') };
    case 'BoardGenerated': return { icon: '▦', text: t('journal.board_generated') };
    case 'PlayerAdded': return { icon: '+', text: t('journal.join', { player }) };
    case 'PlayerLeftLobby': return { icon: '−', text: t('journal.leave', { player }) };
    case 'OrderRollStarted': return { icon: '⚄', text: t('journal.order_start') };
    case 'OrderTied': return { icon: '⚄', text: t('journal.order_tied') };
    case 'TurnOrderDetermined': return { icon: '⚄', text: t('journal.order_set') };
    case 'TurnPaused': return { icon: 'Ⅱ', text: t('turn_timer.paused') };
    case 'TurnResumed': return { icon: '▶', text: t('journal.resume') };
    case 'TurnContinued': return { icon: '▶', text: t('journal.continue') };
    case 'TurnEnded': return { icon: '■', text: t('journal.turn_end', { player }) };
    case 'SentToJail': return { icon: '▣', text: t('journal.jail', { player }) };
    case 'JailAttemptFailed': return { icon: '▣', text: t('journal.jail_failed', { player, attempts: payload.attemptsUsed }) };
    case 'JailReleased': return { icon: '→', text: t('journal.jail_release', { player, reason: payload.reason }) };
    case 'CasinoOffered': return { icon: '◇', text: t('journal.casino_offered', { player, cap: money('cap') }) };
    case 'CasinoResolved': return { icon: '◇', text: t('journal.casino_resolved', { player, amount: money('amount'), outcome: payload.won ? t('journal.won') : t('journal.lost') }) };
    case 'CasinoDeclined': return { icon: '◇', text: t('journal.casino_declined', { player }) };
    case 'ChanceDrawn': {
      const card = typeof payload.card === 'string' ? payload.card : '';
      const signed = card.startsWith('gain-') ? '+' : '−';
      return { icon: '◇', text: t('journal.chance_drawn', { player, card: chanceLabel(card), signedAmount: `${signed}${money('amount')}` }) };
    }
    case 'AuctionPassed': return { icon: '◇', text: t('journal.auction_pass', { player }) };
    case 'AuctionEndedUnsold': return { icon: '◇', text: t('journal.auction_unsold', { asset }) };
    case 'MortgageExpired': return { icon: '▣', text: t('journal.mortgage_expired', { asset }) };
    case 'AssetsReleased': return { icon: '▣', text: t('journal.assets_released', { player }) };
    case 'LiquidationApplied': return { icon: '!', text: t('journal.liquidation', { player: name('payerId'), amount: money('raised') }) };
    default: return null;
  }
}
