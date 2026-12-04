import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import type { ClientCommandType } from '@game/protocol';
import type { HudMessage } from '../entities/game/index';
import { rejectedCommandCopy } from '../entities/game/rejected-command';
import { i18n } from '../shared/i18n/index';
import { HudStatus } from '../widgets/turn-header/index';

const commands: readonly [ClientCommandType, string][] = [
  ['RollForOrder', 'Нельзя бросить кость за порядок'],
  ['RollDice', 'Нельзя бросить кости'],
  ['EndTurn', 'Нельзя завершить ход'],
  ['Resign', 'Нельзя сдаться'],
  ['BuyAsset', 'Нельзя купить актив'],
  ['StartAuction', 'Нельзя начать аукцион'],
  ['Bid', 'Нельзя сделать ставку'],
  ['PassAuction', 'Нельзя отказаться от аукциона'],
  ['PayRent', 'Нельзя оплатить ренту'],
  ['BuildHouse', 'Нельзя построить дом'],
  ['SellHouse', 'Нельзя продать дом'],
  ['Mortgage', 'Нельзя заложить актив'],
  ['Redeem', 'Нельзя выкупить актив'],
];

function message(overrides: Partial<HudMessage> = {}): HudMessage {
  return { id: 1, code: 'UNKNOWN_CODE', message: 'server supplied text', commandType: 'BuildHouse', ...overrides };
}

function serverMessage(code: string, messageText = 'server supplied text'): HudMessage {
  return { id: 1, code, message: messageText };
}

describe('rejected command copy', () => {
  it.each(commands)('gives %s its localized action title', (commandType, title) => {
    expect(rejectedCommandCopy(message({ commandType })).title).toBe(title);
  });

  it('uses the translated house reason without protocol or server text in the HUD', () => {
    const rejection = message({ code: 'BUILD_QUOTA_USED', message: 'BUILD_QUOTA_USED' });
    const wrapper = mount(HudStatus, { props: { fatal: null, connected: true, problem: null, messages: [rejection] } });
    const row = wrapper.get('[data-testid="message"]');

    expect(row.text()).toBe('Нельзя построить дом — Дом уже построен в этом ходу.×');
    expect(row.attributes('data-code')).toBe('BUILD_QUOTA_USED');
    expect(row.text()).not.toContain(rejection.code);
    expect(row.text()).not.toContain(rejection.message);
  });

  it('localizes a debug revision rejection in the HUD without exposing server diagnostics', () => {
    const rejection = message({
      commandType: 'DebugSetDice' as ClientCommandType,
      code: 'REVISION_MISMATCH',
      message: 'private server revision detail',
    });
    const wrapper = mount(HudStatus, { props: { fatal: null, connected: true, problem: null, messages: [rejection] } });
    const row = wrapper.get('[data-testid="message"]');
    expect(row.text()).toContain('Отладка — Состояние партии изменилось. Повторите действие.');
    expect(row.text()).not.toContain(rejection.message);
    wrapper.unmount();
  });

  it('uses the required server error title and mapped reason for commandless Error frames', () => {
    const failure = serverMessage('MALFORMED_FRAME', 'private server detail');
    expect(rejectedCommandCopy(failure)).toEqual({ title: 'Ошибка сервера', reason: 'Некорректная команда.' });

    const wrapper = mount(HudStatus, { props: { fatal: null, connected: true, problem: null, messages: [failure] } });
    const row = wrapper.get('[data-testid="message"]');
    expect(row.text()).toContain('Ошибка сервера — Некорректная команда.');
    expect(row.text()).not.toContain(failure.code);
    expect(row.text()).not.toContain(failure.message);
  });

  it('uses a retry fallback for unknown codes and never exposes the code or server message', () => {
    const rejection = message({ code: 'UNMAPPED_PROTOCOL_CODE' });
    expect(rejectedCommandCopy(rejection)).toEqual({ title: 'Нельзя построить дом', reason: 'Попробуйте ещё раз.' });

    const wrapper = mount(HudStatus, { props: { fatal: null, connected: true, problem: null, messages: [rejection] } });
    const row = wrapper.get('[data-testid="message"]');
    expect(row.text()).toContain('Нельзя построить дом — Попробуйте ещё раз.');
    expect(row.text()).not.toContain(rejection.code);
    expect(row.text()).not.toContain(rejection.message);
  });

  it('uses the retry fallback for a commandless server error with an unmapped code', () => {
    expect(rejectedCommandCopy(serverMessage('UNMAPPED_PROTOCOL_CODE'))).toEqual({
      title: 'Ошибка сервера', reason: 'Попробуйте ещё раз.',
    });
  });

  it('shows both reconnect lines in the HUD', () => {
    const wrapper = mount(HudStatus, { props: { fatal: null, connected: false, problem: null, messages: [] } });
    expect(wrapper.get('[data-testid="offline"]').text()).toBe('Соединение потеряно, переподключаемся…Партия продолжается, таймеры идут');
  });

  it('localizes rejection and reconnect feedback in English', () => {
    i18n.global.locale.value = 'en';
    try {
      expect(rejectedCommandCopy(message({ code: 'BUILD_QUOTA_USED' }))).toEqual({
        title: "Can't build a house",
        reason: 'You have already built a house this turn.',
      });
      expect(rejectedCommandCopy(message({ commandType: 'DebugSetDice' as ClientCommandType })).title).toBe('Debug');
      expect(rejectedCommandCopy(serverMessage('MALFORMED_FRAME'))).toEqual({
        title: 'Server error', reason: 'Invalid command.',
      });
      const wrapper = mount(HudStatus, { props: { fatal: null, connected: false, problem: null, messages: [] } });
      expect(wrapper.get('[data-testid="offline"]').text()).toBe('Connection lost. Reconnecting…The game continues, and timers keep running');
    } finally {
      i18n.global.locale.value = 'ru';
    }
  });
});
