<script setup lang="ts">
import type { StateView } from '@game/game-core';
import type { ClientIntentRequest } from '../../shared/api/index';
import type { DebugCommandType } from '@game/protocol';

const props = defineProps<{
  view: StateView;
  disabledReason: (type: DebugCommandType) => string;
}>();
const emit = defineEmits<{ command: [request: ClientIntentRequest] }>();
const paused = () => props.view.debug?.pausedRemainingMs != null;
</script>

<template>
  <fieldset>
    <legend>Ход</legend>
    <button
      data-testid="debug-pause"
      :disabled="disabledReason(paused() ? 'DebugResume' : 'DebugPause') !== ''"
      @click="emit('command', {
        type: paused() ? 'DebugResume' : 'DebugPause',
        payload: null,
      })"
    >{{ paused() ? 'Продолжить' : 'Пауза' }}</button>
    <p
      v-if="view.debug?.pausedRemainingMs != null"
      data-testid="debug-paused-time"
    >Пауза: {{ Math.ceil(view.debug.pausedRemainingMs / 1000) }} с осталось</p>
  </fieldset>
</template>
