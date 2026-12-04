<script setup lang="ts">
import { ref } from 'vue';
import type { PlayerId, StateView } from '@game/game-core';
import type { ClientIntentRequest } from '../../shared/api/index';
import type { DebugCommandType } from '@game/protocol';
import { t } from '../../shared/i18n/index';

const props = defineProps<{
  view: StateView;
  nameOf: (id: string) => string;
  disabledReason: (type: DebugCommandType) => string;
}>();
const emit = defineEmits<{ command: [request: ClientIntentRequest] }>();
const amount = ref(1000);
const players = () => props.view.players.filter(player => !props.view.eliminated.includes(player.id));
function adjust(playerId: PlayerId, delta: number): void {
  emit('command', { type: 'DebugAdjustMoney', payload: { playerId, delta } });
}
</script>

<template>
  <fieldset>
    <legend>{{ t('debug_panel.money') }}</legend>
    <div v-for="player in players()" :key="player.id" class="debug-player">
      <span>{{ nameOf(player.id) }}</span>
      <input
        v-model.number="amount"
        type="number"
        step="10"
        :data-testid="`debug-money-amount-${player.id}`"
      />
      <button
        :data-testid="`debug-money-give-${player.id}`"
        :disabled="disabledReason('DebugAdjustMoney') !== ''"
        @click="adjust(player.id, amount)"
      >{{ t('debug_panel.give') }}</button>
      <button
        :data-testid="`debug-money-take-${player.id}`"
        :disabled="disabledReason('DebugAdjustMoney') !== ''"
        @click="adjust(player.id, -amount)"
      >{{ t('debug_panel.take') }}</button>
    </div>
  </fieldset>
</template>

<style scoped>
.debug-player {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 4rem auto auto;
  gap: var(--space-1);
  align-items: center;
}
</style>
