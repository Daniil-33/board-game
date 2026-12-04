<script setup lang="ts">
import type { StateView } from '@game/game-core';
import type { ClientIntentRequest } from '../../shared/api/index';
import type { DebugCommandType } from '@game/protocol';
import { t } from '../../shared/i18n/index';

const props = defineProps<{
  view: StateView;
  disabledReason: (type: DebugCommandType) => string;
}>();
const emit = defineEmits<{ command: [request: ClientIntentRequest] }>();
const paused = () => props.view.debug?.pausedRemainingMs != null;
</script>

<template>
  <fieldset>
    <legend>{{ t('debug_panel.turn') }}</legend>
    <button
      data-testid="debug-pause"
      :disabled="disabledReason(paused() ? 'DebugResume' : 'DebugPause') !== ''"
      @click="emit('command', {
        type: paused() ? 'DebugResume' : 'DebugPause',
        payload: null,
      })"
    >{{ paused() ? t('debug_panel.resume') : t('debug_panel.pause') }}</button>
    <p
      v-if="view.debug?.pausedRemainingMs != null"
      data-testid="debug-paused-time"
    >{{ t('debug_panel.paused_time', { seconds: Math.ceil(view.debug.pausedRemainingMs / 1000) }) }}</p>
  </fieldset>
</template>
