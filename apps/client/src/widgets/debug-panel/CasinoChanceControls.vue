<script setup lang="ts">
import { ref } from 'vue';
import type { ClientIntentRequest } from '../../shared/api/index';
import type { DebugCommandType } from '@game/protocol';
import { t } from '../../shared/i18n/index';

defineProps<{ disabledReason: (type: DebugCommandType) => string }>();
const emit = defineEmits<{ command: [request: ClientIntentRequest] }>();
const casinoResult = ref<'win' | 'loss'>('win');
const card = ref<'gain-5' | 'loss-5' | 'gain-10' | 'loss-10'>('gain-5');
</script>

<template>
  <fieldset>
    <legend>{{ t('debug_panel.casino_chance') }}</legend>
    <label>
      {{ t('debug_panel.result') }}
      <select v-model="casinoResult" data-testid="debug-casino-result">
        <option value="win">{{ t('debug_panel.win') }}</option>
        <option value="loss">{{ t('debug_panel.loss') }}</option>
      </select>
    </label>
    <button
      data-testid="debug-casino-set"
      :disabled="disabledReason('DebugSetCasino') !== ''"
      @click="emit('command', { type: 'DebugSetCasino', payload: { result: casinoResult } })"
    >{{ t('debug_panel.casino') }}</button>
    <label>
      {{ t('debug_panel.card') }}
      <select v-model="card" data-testid="debug-chance-card">
        <option value="gain-5">{{ t('debug_panel.gain_5') }}</option>
        <option value="loss-5">{{ t('debug_panel.loss_5') }}</option>
        <option value="gain-10">{{ t('debug_panel.gain_10') }}</option>
        <option value="loss-10">{{ t('debug_panel.loss_10') }}</option>
      </select>
    </label>
    <button
      data-testid="debug-chance-set"
      :disabled="disabledReason('DebugSetChance') !== ''"
      @click="emit('command', { type: 'DebugSetChance', payload: { card } })"
    >{{ t('debug_panel.chance') }}</button>
  </fieldset>
</template>
