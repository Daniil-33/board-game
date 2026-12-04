<script setup lang="ts">
import { computed, ref } from 'vue';
import type { StateView } from '@game/game-core';
import type { ClientIntentRequest } from '../../shared/api/index';
import type { DebugCommandType } from '@game/protocol';
import { t } from '../../shared/i18n/index';

const props = defineProps<{
  view: StateView;
  me: string | null;
  disabledReason: (type: DebugCommandType) => string;
}>();
const emit = defineEmits<{ command: [request: ClientIntentRequest] }>();
const cell = ref(0);
const diceSum = ref(7);
const cells = computed(() => props.view.board?.cells ?? []);
const selected = computed(() => cells.value.find(item => item.index === cell.value));
const needsDiceSum = computed(() => {
  const asset = selected.value?.asset;
  if (selected.value?.kind !== 'energy' || asset == null || props.me == null) return false;
  const owner = props.view.owners[asset.assetId];
  return owner !== undefined && owner !== props.me && !props.view.eliminated.includes(owner)
    && !props.view.mortgages?.[asset.assetId];
});
const actionReason = computed(() => {
  if (needsDiceSum.value && (!Number.isSafeInteger(diceSum.value) || diceSum.value < 2 || diceSum.value > 12)) {
    return t('debug_panel.reason_invalid_dice_sum');
  }
  return props.disabledReason('DebugMoveToken');
});
function move(): void {
  if (actionReason.value !== '') return;
  const payload = {
    cell: Number(cell.value),
    ...(needsDiceSum.value ? { diceSum: Number(diceSum.value) } : {}),
  };
  emit('command', { type: 'DebugMoveToken', payload });
}
</script>

<template>
  <fieldset>
    <legend>{{ t('debug_panel.move') }}</legend>
    <label>
      {{ t('debug_panel.cell') }}
      <select v-model.number="cell" data-testid="debug-cell">
        <option
          v-for="item in cells"
          :key="item.index"
          :value="item.index"
          :data-testid="`debug-cell-option-${item.index}`"
        >{{ t('debug_panel.cell_option', { index: item.index, name: item.asset?.name ?? item.kind }) }}</option>
      </select>
    </label>
    <label v-if="needsDiceSum">
      {{ t('debug_panel.dice_sum') }}
      <input v-model.number="diceSum" type="number" min="2" max="12" data-testid="debug-dice-sum" />
    </label>
    <p v-if="needsDiceSum && actionReason" class="debug-input-reason" role="status">{{ actionReason }}</p>
    <button
      :data-testid="`debug-move-token-${cell}`"
      :disabled="actionReason !== ''"
      :title="actionReason || undefined"
      @click="move"
    >{{ t('debug_panel.move_button') }}</button>
  </fieldset>
</template>
