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
});
