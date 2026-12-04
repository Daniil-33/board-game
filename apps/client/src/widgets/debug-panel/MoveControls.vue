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
  return owner !== undefined && owner !== props.me && !props.view.eliminated.includes(owner);
});
function move(): void {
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
    <button
      :data-testid="`debug-move-token-${cell}`"
      :disabled="disabledReason('DebugMoveToken') !== '' || needsDiceSum && (diceSum < 2 || diceSum > 12)"
      :title="disabledReason('DebugMoveToken') || undefined"
      @click="move"
    >{{ t('debug_panel.move_button') }}</button>
  </fieldset>
</template>
