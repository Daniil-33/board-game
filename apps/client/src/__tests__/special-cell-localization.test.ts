import { afterEach, describe, expect, it } from 'vitest';
import type { GameEvent } from '@game/game-core';
import { describeEvent } from '../entities/event/describe';
import { registerDebugEventLocales } from '../entities/event/locales';
import { i18n } from '../shared/i18n/index';

const nameOf = (id: string) => id === 'a' ? (i18n.global.locale.value === 'ru' ? 'Алиса' : 'Alice') : id;
const assetOf = (id: string) => id;
const text = (type: string, payload: Record<string, unknown>) => describeEvent({ type, payload } as GameEvent, nameOf, assetOf)?.text ?? '';
const chanceCards = [
  ['gain-5', '+5% капитала', '+5% of capital', '+'],
  ['loss-5', '−5% капитала', '−5% of capital', '−'],
  ['gain-10', '+10% капитала', '+10% of capital', '+'],
  ['loss-10', '−10% капитала', '−10% of capital', '−'],
] as const;

afterEach(() => { i18n.global.locale.value = 'ru'; });
registerDebugEventLocales();

describe('stage 6 journal localization', () => {
  it.each(['ru', 'en'] as const)('%s describes every new special-cell event without raw chance ids', locale => {
    i18n.global.locale.value = locale;
    for (const [card, ru, en, signed] of chanceCards) {
      const entry = text('ChanceDrawn', { playerId: 'a', card, amount: 1490 });
      expect(entry).toContain(locale === 'ru' ? ru : en);
      expect(entry).toContain(`${signed}${locale === 'ru' ? '1 490' : '1,490'}`);
      expect(entry).not.toContain(card);
    }
    expect(text('CasinoOffered', { playerId: 'a', cap: 2000 })).toContain(locale === 'ru' ? 'может поставить в казино' : 'may bet up to');
    expect(text('CasinoResolved', { playerId: 'a', amount: 100, won: true })).toContain(locale === 'ru' ? 'выигрывает' : 'wins');
    expect(text('CasinoDeclined', { playerId: 'a', auto: false })).toContain(locale === 'ru' ? 'отказывается' : 'declines');
    expect(text('JailAttemptFailed', { playerId: 'a', attemptsUsed: 2 })).toContain(locale === 'ru' ? 'остаётся в тюрьме' : 'stays in jail');
    expect(text('JailReleased', { playerId: 'a', reason: 'fee' })).toContain(locale === 'ru' ? 'выходит из тюрьмы' : 'leaves jail');
    expect(text('ChargeDue', { payerId: 'a', amount: 100, cause: 'chance' })).toContain(locale === 'ru' ? 'должен банку' : 'owes the bank');
    expect(text('ChargePaid', { payerId: 'a', amount: 100, auto: false })).toContain(locale === 'ru' ? 'платит банку' : 'pays the bank');
    expect(text('ChargePaid', { payerId: 'a', amount: 100, auto: true })).toContain(locale === 'ru' ? 'автоматически' : 'automatically');
  });

  it.each([
    ['DebugSetDice', { d1: 3, d2: 4 }, 'поставил кубики 3 и 4 на следующий бросок'],
    ['DebugSetCasino', { result: 'win' }, 'задал результат казино: выигрыш'],
    ['DebugSetChance', { card: 'loss-10' }, 'поставил карту шанса «−10% капитала» на следующий розыгрыш'],
    ['DebugPause', null, 'поставил ход на паузу'],
    ['DebugResume', null, 'снял паузу хода'],
    ['DebugMoveToken', { cell: 15 }, 'переместил фишку на «Казино»'],
    ['DebugAdjustMoney', { playerId: 'b', delta: 500 }, 'дал игроку Петя 500'],
    ['DebugAdjustMoney', { playerId: 'b', delta: -500 }, 'забрал у игрока Петя 500'],
    ['DebugGiveAsset', { assetId: 'asset-1', playerId: 'b' }, 'передал игроку Петя актив «Энергия»'],
    ['DebugSetHouses', { assetId: 'asset-1', count: 3 }, 'установил 3 дома на «Энергия»'],
  ] as const)('describes %s in readable Russian without raw identifiers', (actionType, details, expected) => {
    const action = describeEvent(
      { type: 'DebugActionApplied', payload: { actorId: 'a', action: actionType, details } } as GameEvent,
      id => id === 'a' ? 'Алиса' : 'Петя',
      id => id === 'asset-1' ? 'Энергия' : id,
      index => index === 15 ? 'Казино' : String(index),
    );
    expect(action?.text).toBe(`Алиса (отладка): ${expected}`);
    expect(action?.author).toBe('Алиса');
    expect(action?.debug).toBe(true);
    expect(action?.text).not.toMatch(/Debug[A-Z]|dice|casino|chance|gain-5|loss-5|gain-10|loss-10/);
  });

  it.each([
    ['dice', [3, 4], 'Отладка: использованы заданные кубики 3 + 4'],
    ['casino', 'win', 'Отладка: заданный результат казино: выигрыш'],
    ['chance', 'loss-10', 'Отладка: заданная карта шанса: −10% капитала'],
  ] as const)('describes the %s override without raw kind or value ids', (kind, value, expected) => {
    const entry = text('DebugOverrideUsed', { kind, value });
    expect(entry).toBe(expected);
    expect(entry).not.toMatch(/Debug[A-Z]|dice|casino|chance|gain-5|loss-5|gain-10|loss-10/);
  });

  it('uses the English lazy debug journal locales', () => {
    i18n.global.locale.value = 'en';
    const action = describeEvent(
      {
        type: 'DebugActionApplied',
        payload: {
          actorId: 'a',
          action: 'DebugAdjustMoney',
          details: { playerId: 'b', delta: 500 },
        },
      } as GameEvent,
      id => id === 'a' ? 'Alice' : 'Bob',
      id => id,
    );
    expect(action?.text).toBe('Alice (debug): gave Bob 500');
    expect(text('DebugOverrideUsed', { kind: 'chance', value: 'loss-10' }))
      .toBe('Debug: set chance card: −10% of capital');
    expect(text('DebugPauseEnded', { reason: 'purchase' })).toBe('Debug: pause ended (purchase)');
  });

  it.each([
    ['purchase', 'Отладка: пауза завершена (покупка)'],
    ['auction', 'Отладка: пауза завершена (аукцион)'],
  ] as const)('describes debug pause completion after %s', (reason, expected) => {
    expect(text('DebugPauseEnded', { reason })).toBe(expected);
  });
});
