<script setup lang="ts">
import { reactive } from 'vue';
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
const amounts = reactive<Record<string, number>>({});
const players = () => props.view.players.filter(player => !props.view.eliminated.includes(player.id));
function amountFor(playerId: PlayerId): number {
  return amounts[playerId] ?? 1000;
}
function invalidAmount(playerId: PlayerId): boolean {
  const amount = amountFor(playerId);
  return !Number.isInteger(amount) || amount <= 0 || amount % 10 !== 0;
}
function reason(playerId: PlayerId): string {
  return invalidAmount(playerId) ? t('debug_panel.reason_invalid_money') : props.disabledReason('DebugAdjustMoney');
}
function setAmount(playerId: PlayerId, event: Event): void {
  amounts[playerId] = Number((event.target as HTMLInputElement).value);
}
function adjust(playerId: PlayerId, sign: 1 | -1): void {
  if (invalidAmount(playerId)) return;
  const delta = amountFor(playerId) * sign;
  emit('command', { type: 'DebugAdjustMoney', payload: { playerId, delta } });
}
</script>

<template>
  <fieldset>
    <legend>{{ t('debug_panel.money') }}</legend>
    <div v-for="player in players()" :key="player.id" class="debug-player">
      <span>{{ nameOf(player.id) }}</span>
      <input
        :value="amountFor(player.id)"
        type="number"
        step="10"
        @input="setAmount(player.id, $event)"
        :data-testid="`debug-money-amount-${player.id}`"
      />
      <span
        v-if="invalidAmount(player.id)"
        class="debug-input-reason"
        role="status"
      >{{ t('debug_panel.reason_invalid_money') }}</span>
      <button
        :data-testid="`debug-money-give-${player.id}`"
        :disabled="reason(player.id) !== ''"
        :title="reason(player.id) || undefined"
        @click="adjust(player.id, 1)"
      >{{ t('debug_panel.give') }}</button>
      <button
        :data-testid="`debug-money-take-${player.id}`"
        :disabled="reason(player.id) !== ''"
        :title="reason(player.id) || undefined"
        @click="adjust(player.id, -1)"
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
