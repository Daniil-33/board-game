<script setup lang="ts">
import { computed, ref, watchEffect } from 'vue';
import type { DebugRoomSettings } from '@game/protocol';
import ru from './debug-room-locales/ru.json';
import en from './debug-room-locales/en.json';
import { i18n, t } from '../../shared/i18n/index';

i18n.global.mergeLocaleMessage('ru', ru);
i18n.global.mergeLocaleMessage('en', en);

const settings = defineModel<DebugRoomSettings | null>('settings', { required: true });
const capital = ref('');
const duration = ref(120000);
const numericCapital = computed(() => capital.value === '' ? null : Number(capital.value));
const invalidCapital = computed(() => numericCapital.value !== null && (
  !Number.isInteger(numericCapital.value)
  || numericCapital.value < 1000
  || numericCapital.value > 1_000_000
  || numericCapital.value % 10 !== 0
));
watchEffect(() => {
  settings.value = invalidCapital.value
    ? null
    : {
      startingCapital: numericCapital.value,
      turnDurationMs: duration.value as DebugRoomSettings['turnDurationMs'],
    };
});
</script>

<template>
  <fieldset class="debug-fields" data-testid="debug-create-fields">
    <legend>{{ t('debug_panel.toggle') }}</legend>
    <label for="debug-capital">{{ t('debug_fields.capital') }}</label>
    <input
      id="debug-capital"
      v-model="capital"
      inputmode="numeric"
      type="number"
      min="1000"
      max="1000000"
      step="10"
      data-testid="debug-capital"
    />
    <p class="muted">{{ t('debug_fields.capital_hint') }}</p>
    <p
      v-if="invalidCapital"
      role="alert"
      class="error"
      data-testid="debug-capital-error"
    >{{ t('debug_fields.capital_invalid') }}</p>
    <label for="debug-duration">{{ t('debug_fields.duration') }}</label>
    <select id="debug-duration" v-model.number="duration" data-testid="debug-duration">
      <option :value="45 * 1000">{{ t('debug_fields.duration_45s') }}</option>
      <option :value="2 * 60 * 1000">{{ t('debug_fields.duration_2m') }}</option>
      <option :value="5 * 60 * 1000">{{ t('debug_fields.duration_5m') }}</option>
      <option :value="10 * 60 * 1000">{{ t('debug_fields.duration_10m') }}</option>
    </select>
  </fieldset>
</template>

<style scoped>
.debug-fields {
  display: grid;
  gap: var(--space-2);
  padding: var(--space-3);
  border: 1px solid var(--border-strong);
  border-radius: var(--design-radius-lg);
}

.debug-fields input,
.debug-fields select {
  min-width: 0;
  padding: 9px 10px;
  border: 1px solid var(--edge);
  border-radius: 6px;
  background: var(--bg);
  color: var(--text);
  font: inherit;
}

.debug-fields p {
  margin: 0;
}
</style>
