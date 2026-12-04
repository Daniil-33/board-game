<script setup lang="ts">
import { computed } from 'vue';
import type { StateView } from '@game/game-core';

const props = defineProps<{
  view: StateView;
  messages: readonly { commandType?: string; message: string; code: string }[];
}>();
const overrides = computed(() => [
  props.view.debug?.diceOverride
    ? `Кубики: ${props.view.debug.diceOverride.join(' + ')}`
    : '',
  props.view.debug?.casinoOverride
    ? `Казино: ${props.view.debug.casinoOverride === 'win' ? 'выигрыш' : 'проигрыш'}`
    : '',
  props.view.debug?.chanceOverride ? `Шанс: ${props.view.debug.chanceOverride}` : '',
].filter(Boolean));
const reasons = computed(() => props.messages
  .filter(message => message.commandType?.startsWith('Debug')));
</script>

<template>
  <ul v-if="overrides.length" data-testid="debug-pending-overrides">
    <li v-for="item in overrides" :key="item">{{ item }}</li>
  </ul>
  <ul v-if="reasons.length" class="debug-reasons" data-testid="debug-rejection-reasons">
    <li
      v-for="(reason, index) in reasons"
      :key="`${reason.code}-${index}`"
      :data-testid="`debug-rejection-${reason.code}-${index}`"
    >{{ reason.message }}</li>
  </ul>
</template>
