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
        messages: [{ commandType: 'DebugSetDice', code: 'INVALID_DEBUG_VALUE', message: 'Invalid dice' }],
        nameOf: (id: string) => id,
      },
    });
    expect(wrapper.get('[data-testid="debug-pending-overrides"]').text()).toContain('2 + 5');
    expect(wrapper.get('[data-testid="debug-rejection-reasons"]').text()).toContain('Invalid dice');
    wrapper.unmount();
  });
});
