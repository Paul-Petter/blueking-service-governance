<!--
 - TencentBlueKing is pleased to support the open source community by making
 - 蓝鲸智云 - 服务治理 (BlueKing Service Governance) available.
 - Copyright (C) Tencent. All rights reserved.
 - Licensed under the MIT License (the "License"); you may not use this file except
 - in compliance with the License. You may obtain a copy of the License at
 -
 -  http://opensource.org/licenses/MIT
 -
 - Unless required by applicable law or agreed to in writing, software distributed under
 - the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND,
 - either express or implied. See the License for the specific language governing permissions and
 - limitations under the License.
 -
 - We undertake not to change the open source license (MIT license) applicable
 - to the current version of the project delivered to anyone in the future.
-->

<template>
  <Dialog
    v-model:is-show="visible"
    :title="$t('删除北极星接入点')"
    :width="560"
    render-directive="if"
  >
    <div class="flex flex-col gap-[12px]">
      <div class="text-[12px] text-[#4D4F56]">
        {{ $t('删除后不可恢复，接入点绑定的集群将无法继续使用北极星。') }}
      </div>
      <Alert
        v-if="boundClusters.length"
        theme="warning"
        :title="$t('该接入点仍绑定着以下集群，请先在「集群绑定」中解绑后再删除。')"
      />
      <div
        v-if="boundClusters.length"
        class="max-h-[200px] overflow-auto border border-[#DCDEE5] rounded-[2px] divide-y divide-[#F0F1F5]"
      >
        <div
          v-for="cluster in boundClusters"
          :key="cluster.clusterID"
          class="px-[12px] py-[8px] flex items-center gap-[8px]"
        >
          <span class="text-[12px] text-[#313238]">{{ cluster.clusterName || cluster.clusterID }}</span>
          <span class="text-[12px] text-[#979BA5]">{{ cluster.clusterID }}</span>
        </div>
      </div>
    </div>
    <template #footer>
      <div class="flex justify-end gap-[8px]">
        <Button @click="visible = false">{{ $t('取消') }}</Button>
        <Button
          :disabled="boundClusters.length > 0"
          :loading="deleting"
          theme="danger"
          @click="handleDelete"
        >
          {{ $t('删除') }}
        </Button>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
  import { computed, ref, watch } from 'vue';

  import { Alert, Button, Dialog, Message } from 'bkui-vue';
  import { useI18n } from 'vue-i18n';
  import { PolarisAccessPointsService } from '~/api/modules/v1';
  import { usePolarisAccessPointStore } from '~/stores/polaris-access-point';
  import { useSpaceStore } from '~/stores/space';

  import { getBoundClusters } from '../utils';

  import type { AccessPointOutput, PolarisClusterOutput } from '~/@types/v1/polaris-access-points';

  const props = defineProps<{
    /** 要删除的接入点 */
    accessPoint?: AccessPointOutput;
  }>();

  const emit = defineEmits<{
    deleted: [];
  }>();

  // 显隐由父级双向绑定，打开时加载绑定集群用于阻断删除
  const visible = defineModel<boolean>('isShow', { default: false });

  const { t } = useI18n();
  const spaceStore = useSpaceStore();
  const polarisStore = usePolarisAccessPointStore();

  const deleting = ref(false);
  const current = computed(() => props.accessPoint);
  const clusters = ref<PolarisClusterOutput[]>([]);

  /** 仍需先解绑的集群 */
  const boundClusters = computed(() => getBoundClusters(clusters.value, current.value?.id));

  watch(visible, async value => {
    if (!value) return;
    clusters.value = [];
    try {
      const list = await PolarisAccessPointsService.listPolarisClusters(
        { workspaceID: spaceStore.currentSpace },
        { interceptorErr: false },
      );
      clusters.value = list || [];
    } catch (err) {
      console.error('加载集群列表失败:', err);
    }
  });

  async function handleDelete() {
    if (!current.value?.id || boundClusters.value.length) return;
    deleting.value = true;
    try {
      await PolarisAccessPointsService.deletePolarisAccessPoint(
        { accessPointID: current.value.id, workspaceID: spaceStore.currentSpace },
        { interceptorErr: false },
      );
      await polarisStore.refresh();
      Message({ message: t('删除成功'), theme: 'success' });
      visible.value = false;
      emit('deleted');
    } catch (err) {
      console.error('删除接入点失败:', err);
      Message({ message: t('删除失败，接入点可能仍被集群或北极星配置使用'), theme: 'error' });
    } finally {
      deleting.value = false;
    }
  }
</script>
