<script setup lang="ts">
import { ref } from 'vue';
import type { ClientIntentRequest } from '../../shared/api/index';
import type { DebugCommandType } from '@game/protocol';

defineProps<{ disabledReason: (type: DebugCommandType) => string }>();
const emit = defineEmits<{ command: [request: ClientIntentRequest] }>();
const casinoResult = ref<'win' | 'loss'>('win');
const card = ref<'gain-5' | 'loss-5' | 'gain-10' | 'loss-10'>('gain-5');
</script>

<template>
  <fieldset>
    <legend>Казино и шанс</legend>
    <label>
      Результат
      <select v-model="casinoResult" data-testid="debug-casino-result">
        <option value="win">Выигрыш</option>
        <option value="loss">Проигрыш</option>
      </select>
    </label>
    <button
      data-testid="debug-casino-set"
      :disabled="disabledReason('DebugSetCasino') !== ''"
      @click="emit('command', { type: 'DebugSetCasino', payload: { result: casinoResult } })"
    >Казино</button>
    <label>
      Карта
      <select v-model="card" data-testid="debug-chance-card">
        <option value="gain-5">+5</option>
        <option value="loss-5">−5</option>
        <option value="gain-10">+10</option>
        <option value="loss-10">−10</option>
      </select>
    </label>
    <button
      data-testid="debug-chance-set"
      :disabled="disabledReason('DebugSetChance') !== ''"
      @click="emit('command', { type: 'DebugSetChance', payload: { card } })"
    >Шанс</button>
  </fieldset>
</template>
