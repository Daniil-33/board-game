import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import type { StateView } from '@game/game-core';
import DebugPanel from '../widgets/debug-panel/DebugPanel.vue';

function view(kind: string, owner?: string): StateView {
  return {
    players: [{ id: 'a' }, { id: 'b' }], eliminated: [], owners: owner ? { 'energy-asset': owner } : {},
    phase: 'playing', turn: { playerId: 'a', rolled: false }, jail: {},
    auction: null, purchase: null, rent: null, charge: null,
    board: { cells: [
      { index: 0, kind: 'chance', asset: null },
      { index: 12, kind, asset: { assetId: 'energy-asset', name: 'Энергетика' } },
    ] }, debug: { diceOverride: null, casinoOverride: null, chanceOverride: null, pausedRemainingMs: null },
  } as unknown as StateView;
}

async function move(viewValue: StateView) {
  const wrapper = mount(DebugPanel, { props: { view: viewValue, me: 'a', connected: true, pending: [], messages: [], nameOf: (id: string) => id } });
  await wrapper.get('[data-testid="debug-cell"]').setValue('12');
  if (wrapper.find('[data-testid="debug-dice-sum"]').exists()) await wrapper.get('[data-testid="debug-dice-sum"]').setValue('8');
  await wrapper.get('[data-testid="debug-move-token-12"]').trigger('click');
  const command = wrapper.emitted('command')?.[0]?.[0] as { type: string; payload: Record<string, unknown> };
  wrapper.unmount();
  return JSON.parse(JSON.stringify(command));
}

describe('debug panel command payload', () => {
  it('omits diceSum for non-energy, unowned, and mover-owned targets, and serializes it only for another active owner', async () => {
    expect(await move(view('chance'))).toEqual({ type: 'DebugMoveToken', payload: { cell: 12 } });
    expect(await move(view('energy'))).toEqual({ type: 'DebugMoveToken', payload: { cell: 12 } });
    expect(await move(view('energy', 'a'))).toEqual({ type: 'DebugMoveToken', payload: { cell: 12 } });
    expect(await move(view('energy', 'b'))).toEqual({ type: 'DebugMoveToken', payload: { cell: 12, diceSum: 8 } });
  });

  it('exposes controls for every debug action', async () => {
    const wrapper = mount(DebugPanel, {
      props: {
        view: view('chance'),
        me: 'a',
        connected: true,
        pending: [],
        messages: [],
        nameOf: (id: string) => id,
      },
    });
    await wrapper.get('[data-testid="debug-set-dice"]').trigger('click');
    await wrapper.get('[data-testid="debug-casino-set"]').trigger('click');
    await wrapper.get('[data-testid="debug-chance-set"]').trigger('click');
    await wrapper.get('[data-testid="debug-pause"]').trigger('click');
    await wrapper.get('[data-testid="debug-move-token-0"]').trigger('click');
    await wrapper.get('[data-testid="debug-money-give-a"]').trigger('click');
    await wrapper.get('[data-testid="debug-money-take-a"]').trigger('click');
    await wrapper.get('[data-testid="debug-asset"]').setValue('energy-asset');
    await wrapper.get('[data-testid="debug-asset-player"]').setValue('b');
    await wrapper.get('[data-testid="debug-give-asset-energy-asset"]').trigger('click');
    await wrapper.get('[data-testid="debug-set-houses-energy-asset"]').trigger('click');
    await wrapper.setProps({ view: { ...view('chance'), debug: {
      startingCapital: null,
      turnDurationMs: 120000,
      diceOverride: null,
      casinoOverride: null,
      chanceOverride: null,
      pausedRemainingMs: 1000,
    } } as StateView });
    await wrapper.get('[data-testid="debug-pause"]').trigger('click');
    const types = wrapper.emitted('command')?.map(([command]) => (command as { type: string }).type);
    expect(new Set(types)).toEqual(new Set([
      'DebugSetDice',
      'DebugSetCasino',
      'DebugSetChance',
      'DebugPause',
      'DebugResume',
      'DebugMoveToken',
      'DebugAdjustMoney',
      'DebugGiveAsset',
      'DebugSetHouses',
    ]));
    wrapper.unmount();
  });

  it('shows public pending overrides and inline server rejection reasons', () => {
    const state = {
      ...view('chance'),
      debug: {
        startingCapital: null,
        turnDurationMs: 120000,
        diceOverride: [2, 5] as const,
        casinoOverride: null,
        chanceOverride: null,
        pausedRemainingMs: null,
      },
    } as StateView;
    const wrapper = mount(DebugPanel, {
      props: {
        view: state,
        me: 'a',
        connected: true,
        pending: [],
        messages: [{ commandType: 'DebugSetDice', code: 'INVALID_PAYLOAD', message: 'private server detail' }],
        nameOf: (id: string) => id,
      },
    });
    expect(wrapper.get('[data-testid="debug-pending-overrides"]').text()).toContain('2 + 5');
    expect(wrapper.get('[data-testid="debug-rejection-reasons"]').text()).toContain('Некорректные данные действия.');
    expect(wrapper.get('[data-testid="debug-rejection-reasons"]').text()).not.toContain('private server detail');
    wrapper.unmount();
  });

  it('disables invalid dice and dice sums with translated reasons', async () => {
    const wrapper = mount(DebugPanel, { props: {
      view: { ...view('energy', 'b'), debug: { diceOverride: null, casinoOverride: null, chanceOverride: null, pausedRemainingMs: null } } as StateView,
      me: 'a', connected: true, pending: [], messages: [], nameOf: (id: string) => id,
    } });
    await wrapper.get('[data-testid="debug-die-1"]').setValue('7');
    expect(wrapper.get('[data-testid="debug-set-dice"]').attributes('disabled')).toBeDefined();
    expect(wrapper.get('[data-testid="debug-set-dice"]').attributes('title')).toContain('целыми числами от 1 до 6');
    await wrapper.get('[data-testid="debug-cell"]').setValue('12');
    await wrapper.get('[data-testid="debug-dice-sum"]').setValue('1.5');
    expect(wrapper.get('[data-testid="debug-move-token-12"]').attributes('disabled')).toBeDefined();
    expect(wrapper.get('[data-testid="debug-move-token-12"]').attributes('title')).toContain('целым числом от 2 до 12');
    wrapper.unmount();
  });

  it('validates each money amount and keeps a separate amount per player', async () => {
    const wrapper = mount(DebugPanel, { props: {
      view: view('chance'), me: 'a', connected: true, pending: [], messages: [], nameOf: (id: string) => id,
    } });
    for (const invalid of ['0', '-10', '11', '1.5', '1e16', '10000000000000000']) {
      await wrapper.get('[data-testid="debug-money-amount-a"]').setValue(invalid);
      expect(wrapper.get('[data-testid="debug-money-give-a"]').attributes('disabled')).toBeDefined();
      expect(wrapper.get('[data-testid="debug-money-give-a"]').attributes('title')).toContain('положительную сумму, кратную 10');
    }
    await wrapper.get('[data-testid="debug-money-amount-a"]').setValue('120');
    await wrapper.get('[data-testid="debug-money-amount-b"]').setValue('230');
    expect((wrapper.get('[data-testid="debug-money-amount-a"]').element as HTMLInputElement).value).toBe('120');
    expect((wrapper.get('[data-testid="debug-money-amount-b"]').element as HTMLInputElement).value).toBe('230');
    await wrapper.get('[data-testid="debug-money-give-a"]').trigger('click');
    await wrapper.get('[data-testid="debug-money-give-b"]').trigger('click');
    const payloads = wrapper.emitted('command')?.map(([command]) => (command as { payload: { delta: number } }).payload.delta);
    expect(payloads).toEqual([120, 230]);
    wrapper.unmount();
  });

  it('rejects unsafe integers for dice and dice sums', async () => {
    const wrapper = mount(DebugPanel, { props: {
      view: view('energy', 'b'), me: 'a', connected: true, pending: [], messages: [], nameOf: (id: string) => id,
    } });
    await wrapper.get('[data-testid="debug-die-1"]').setValue('1e16');
    expect(wrapper.get('[data-testid="debug-set-dice"]').attributes('disabled')).toBeDefined();
    await wrapper.get('[data-testid="debug-cell"]').setValue('12');
    await wrapper.get('[data-testid="debug-dice-sum"]').setValue('1e16');
    expect(wrapper.get('[data-testid="debug-move-token-12"]').attributes('disabled')).toBeDefined();
    wrapper.unmount();
  });

  it('lays out each money row as name, full-width amount, then one-line actions and a separate reason row', async () => {
    const longName = 'Очень длинное имя игрока для проверки';
    const wrapper = mount(DebugPanel, { props: {
      view: view('chance'), me: 'a', connected: true, pending: [], messages: [],
      nameOf: (id: string) => id === 'a' ? longName : id,
    } });
    const name = wrapper.get('[data-testid="debug-money-name-a"]');
    expect(name.classes()).toContain('debug-player-name');
    expect(name.attributes('title')).toBe(longName);
    expect(name.text()).toBe(longName);
    const amount = wrapper.get('[data-testid="debug-money-amount-a"]');
    expect(amount.classes()).toContain('debug-player-amount');
    expect(amount.attributes('aria-label')).toContain(longName);
    await amount.setValue('1000000');
    expect((amount.element as HTMLInputElement).value).toBe('1000000');
    expect(wrapper.find('.debug-player .debug-input-reason').exists()).toBe(false);
    await wrapper.get('[data-testid="debug-money-take-a"]').trigger('click');
    expect(wrapper.emitted('command')?.at(-1)).toEqual([{ type: 'DebugAdjustMoney', payload: { playerId: 'a', delta: -1000000 } }]);
    await amount.setValue('15');
    const row = amount.element.parentElement!;
    const children = [...row.children].map(child => child.getAttribute('data-testid') ?? child.className);
    expect(children).toEqual([
      'debug-money-name-a', 'debug-money-amount-a', 'debug-input-reason', 'debug-money-give-a', 'debug-money-take-a',
    ]);
    wrapper.unmount();
  });

  it('does not request diceSum for a mortgaged energy asset', async () => {
    const state = { ...view('energy', 'b'), mortgages: { 'energy-asset': {} } } as unknown as StateView;
    const wrapper = mount(DebugPanel, { props: {
      view: state, me: 'a', connected: true, pending: [], messages: [], nameOf: (id: string) => id,
    } });
    await wrapper.get('[data-testid="debug-cell"]').setValue('12');
    expect(wrapper.find('[data-testid="debug-dice-sum"]').exists()).toBe(false);
    await wrapper.get('[data-testid="debug-move-token-12"]').trigger('click');
    expect(wrapper.emitted('command')?.[0]?.[0]).toEqual({ type: 'DebugMoveToken', payload: { cell: 12 } });
    wrapper.unmount();
  });
});
