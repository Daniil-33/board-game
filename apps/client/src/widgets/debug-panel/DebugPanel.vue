<script setup lang="ts">
import { ref } from 'vue';
import type { StateView } from '@game/game-core';
import type { ClientIntentRequest } from '../../shared/api/index';
import type { DebugCommandType } from '@game/protocol';
import { t } from '../../shared/i18n/index';
import { debugDisabledReason } from './availability';
import AssetControls from './AssetControls.vue';
import CasinoChanceControls from './CasinoChanceControls.vue';
import DiceControls from './DiceControls.vue';
import MoneyControls from './MoneyControls.vue';
import MoveControls from './MoveControls.vue';
import PauseControls from './PauseControls.vue';
import PendingOverrides from './PendingOverrides.vue';
import { registerDebugPanelLocales } from './locales';

registerDebugPanelLocales();

const props = defineProps<{
  view: StateView;
  me: string | null;
  connected: boolean;
  pending: readonly string[];
  messages: readonly { commandType?: string; message: string; code: string }[];
  nameOf: (id: string) => string;
}>();
const emit = defineEmits<{ command: [request: ClientIntentRequest] }>();
const open = ref(true);
function disabledReason(type: DebugCommandType): string {
  return debugDisabledReason(props, type);
}
function send(request: ClientIntentRequest): void {
  if (props.connected && props.view.debug && props.me !== null) emit('command', request);
}
</script>

<template>
  <section
    class="debug-panel game-surface"
    data-testid="debug-panel"
    :aria-label="t('debug_panel.title')"
  >
    <header>
      <h2>{{ t('debug_panel.title') }}</h2>
      <button
        type="button"
        data-testid="debug-collapse"
        :aria-expanded="open"
        @click="open = !open"
      >{{ open ? t('debug_panel.collapse') : t('debug_panel.expand') }}</button>
    </header>
    <div v-if="open" class="debug-content">
      <PendingOverrides :view="view" :messages="messages" />
      <DiceControls :disabled-reason="disabledReason" @command="send" />
      <CasinoChanceControls :disabled-reason="disabledReason" @command="send" />
      <PauseControls :view="view" :disabled-reason="disabledReason" @command="send" />
      <MoveControls
        :view="view"
        :me="me"
        :disabled-reason="disabledReason"
        @command="send"
      />
      <MoneyControls
        :view="view"
        :name-of="nameOf"
        :disabled-reason="disabledReason"
        @command="send"
      />
      <AssetControls
        :view="view"
        :name-of="nameOf"
        :disabled-reason="disabledReason"
        @command="send"
      />
    </div>
  </section>
</template>

<style scoped>
.debug-panel {
  min-height: 0;
  overflow: auto;
  scrollbar-color: var(--border-strong) var(--bg-deep);
  scrollbar-width: thin;
}

.debug-panel header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.debug-panel h2 {
  margin: 0;
}

.debug-content {
  display: grid;
  gap: var(--space-2);
}

.debug-content :deep(fieldset) {
  display: grid;
  gap: var(--space-1);
  min-width: 0;
  padding: var(--space-2);
  border: 1px solid var(--border-subtle);
  border-radius: var(--design-radius-md);
}

.debug-content :deep(label) {
  display: grid;
  gap: 2px;
  min-width: 0;
  color: var(--text-secondary);
  font-size: .85rem;
}

.debug-content :deep(input),
.debug-content :deep(select),
.debug-content :deep(button) {
  min-width: 0;
  max-width: 100%;
}

.debug-content :deep(label > input),
.debug-content :deep(label > select) {
  width: 100%;
  color: var(--text-primary);
  font-size: .9rem;
}

.debug-content :deep(button) {
  white-space: nowrap;
}

.debug-content :deep(.debug-input-reason) {
  margin: 0;
  color: var(--warning-text);
  font-size: .8rem;
  line-height: 1.3;
}

@media (max-width: 1023px) {
  .debug-panel {
    max-height: 68dvh;
    overflow-y: auto;
    overscroll-behavior: contain;
  }
}
</style>
