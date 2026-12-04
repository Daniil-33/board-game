<script setup lang="ts">
import { ref } from 'vue';
import type { ClientIntentRequest } from '../../shared/api/index';
import type { DebugCommandType } from '@game/protocol';
import { t } from '../../shared/i18n/index';

defineProps<{ disabledReason: (type: DebugCommandType) => string }>();
const emit = defineEmits<{ command: [request: ClientIntentRequest] }>();
const dieOne = ref(1);
const dieTwo = ref(1);
</script>

<template>
  <fieldset>
    <legend>{{ t('debug_panel.dice') }}</legend>
    <label>
      {{ t('debug_panel.die_one') }}
      <input v-model.number="dieOne" type="number" min="1" max="6" data-testid="debug-die-1" />
    </label>
    <label>
      {{ t('debug_panel.die_two') }}
      <input v-model.number="dieTwo" type="number" min="1" max="6" data-testid="debug-die-2" />
    </label>
    <button
      data-testid="debug-set-dice"
      :disabled="disabledReason('DebugSetDice') !== ''"
      :title="disabledReason('DebugSetDice') || undefined"
      @click="emit('command', { type: 'DebugSetDice', payload: { d1: dieOne, d2: dieTwo } })"
    >
      {{ t('debug_panel.set') }}
    </button>
  </fieldset>
</template>
