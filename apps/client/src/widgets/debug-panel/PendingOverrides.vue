<script setup lang="ts">
import { computed } from 'vue';
import type { StateView } from '@game/game-core';
import { t } from '../../shared/i18n/index';
import { debugRejectionReason } from './rejection-reason';

function chanceLabel(card: string): string {
  switch (card) {
    case 'gain-5': return t('chance.gain-5');
    case 'loss-5': return t('chance.loss-5');
    case 'gain-10': return t('chance.gain-10');
    case 'loss-10': return t('chance.loss-10');
    default: return '';
  }
}

const props = defineProps<{
  view: StateView;
  messages: readonly { commandType?: string; message: string; code: string }[];
}>();
const overrides = computed(() => [
  props.view.debug?.diceOverride
    ? t('debug_panel.pending_dice', { value: props.view.debug.diceOverride.join(' + ') })
    : '',
  props.view.debug?.casinoOverride
    ? t('debug_panel.pending_casino', {
      result: props.view.debug.casinoOverride === 'win'
        ? t('debug_panel.win')
        : t('debug_panel.loss'),
    })
    : '',
  props.view.debug?.chanceOverride
    ? t('debug_panel.pending_chance', { card: chanceLabel(props.view.debug.chanceOverride) })
    : '',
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
    >{{ debugRejectionReason(reason.code) }}</li>
  </ul>
</template>
