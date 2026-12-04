<script setup lang="ts">
import { computed, ref } from 'vue';
import type { AssetId, PlayerId, StateView } from '@game/game-core';
import type { ClientIntentRequest } from '../../shared/api/index';
import type { DebugCommandType } from '@game/protocol';
import { t } from '../../shared/i18n/index';

const props = defineProps<{
  view: StateView;
  nameOf: (id: string) => string;
  disabledReason: (type: DebugCommandType) => string;
}>();
const emit = defineEmits<{ command: [request: ClientIntentRequest] }>();
const assetId = ref<AssetId | ''>('');
const targetPlayer = ref<PlayerId | ''>('');
const houseCount = ref(0);
const assets = computed(() => (props.view.board?.cells ?? [])
  .flatMap(cell => cell.asset == null ? [] : [cell.asset]));
const players = computed(() => props.view.players
  .filter(player => !props.view.eliminated.includes(player.id)));
</script>

<template>
  <fieldset>
    <legend>{{ t('debug_panel.assets_houses') }}</legend>
    <label>
      {{ t('debug_panel.asset') }}
      <select v-model="assetId" data-testid="debug-asset">
        <option v-for="asset in assets" :key="asset.assetId" :value="asset.assetId">
          {{ asset.name }}
        </option>
      </select>
    </label>
    <label>
      {{ t('debug_panel.player') }}
      <select v-model="targetPlayer" data-testid="debug-asset-player">
        <option v-for="player in players" :key="player.id" :value="player.id">
          {{ nameOf(player.id) }}
        </option>
      </select>
    </label>
    <button
      :data-testid="`debug-give-asset-${assetId || 'none'}`"
      :disabled="!assetId || !targetPlayer || disabledReason('DebugGiveAsset') !== ''"
      @click="emit('command', {
        type: 'DebugGiveAsset',
        payload: { assetId: assetId as AssetId, playerId: targetPlayer as PlayerId },
      })"
    >{{ t('debug_panel.transfer') }}</button>
    <label>
      {{ t('debug_panel.houses') }}
      <select v-model.number="houseCount" data-testid="debug-house-count">
        <option v-for="count in [0, 1, 2, 3, 4]" :key="count" :value="count">
          {{ count }}
        </option>
      </select>
    </label>
    <button
      :data-testid="`debug-set-houses-${assetId || 'none'}`"
      :disabled="!assetId || disabledReason('DebugSetHouses') !== ''"
      @click="emit('command', {
        type: 'DebugSetHouses',
        payload: { assetId: assetId as AssetId, count: houseCount },
      })"
    >{{ t('debug_panel.set_houses') }}</button>
  </fieldset>
</template>
