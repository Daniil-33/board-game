<script setup lang="ts">
import { ref } from 'vue';
import type { ClientIntentRequest } from '../../shared/api/index';
import type { DebugCommandType } from '@game/protocol';
import { t } from '../../shared/i18n/index';

const props = defineProps<{ disabledReason: (type: DebugCommandType) => string }>();
const emit = defineEmits<{ command: [request: ClientIntentRequest] }>();
const dieOne = ref(1);
const dieTwo = ref(1);
const invalidDice = () => !Number.isSafeInteger(dieOne.value) || dieOne.value < 1 || dieOne.value > 6
  || !Number.isSafeInteger(dieTwo.value) || dieTwo.value < 1 || dieTwo.value > 6;
const actionReason = () => invalidDice() ? t('debug_panel.reason_invalid_dice') : props.disabledReason('DebugSetDice');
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
    <p v-if="invalidDice()" class="debug-input-reason" role="status">{{ t('debug_panel.reason_invalid_dice') }}</p>
    <button
      data-testid="debug-set-dice"
      :disabled="actionReason() !== ''"
      :title="actionReason() || undefined"
      @click="emit('command', { type: 'DebugSetDice', payload: { d1: dieOne, d2: dieTwo } })"
    >
      {{ t('debug_panel.set') }}
    </button>
  </fieldset>
</template>
