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
  <div class="flex flex-col h-full">
    <div class="flex-1 min-h-0 overflow-y-auto px-[24px] pt-[20px] pb-[16px] flex flex-col gap-[16px]">
      <!-- 无绑定集群：空状态 -->
      <Exception
        v-if="!loading && !hasClusters"
        :description="$t('在上一步绑定集群后，这里为它们安装 bcs-polaris-operator')"
        scene="part"
        :title="$t('还没有绑定集群')"
        :type="ExceptionEnum.EMPTY"
      />

      <template v-else>
        <!-- 安装参数 -->
        <Alert theme="info">
          <template #title>
            <div class="flex flex-col gap-[4px] text-[12px] leading-[20px]">
              <span class="font-700">{{ $t('安装参数（由接入点自动生成）') }}</span>
              <span>{{ $t('服务端地址') }}：{{ serviceAddress || '--' }}</span>
              <span>{{ $t('OpenAPI 地址') }}：{{ openAPIAddress || '--' }}</span>
              <span>{{ $t('Token') }}：{{ accessPoint.hasToken ? $t('已配置') : $t('未配置') }}</span>
            </div>
          </template>
        </Alert>

        <Alert
          theme="warning"
          :title="$t('已在腾讯云 TSF 关联过的集群，请先在 TSF 中解除关联，避免与 bcs-polaris-operator 重复注册实例。')"
        />

        <Loading :loading="loading">
          <div class="flex flex-col gap-[8px]">
            <!-- 按集群列出 bcs-polaris-operator -->
            <div
              v-for="row in rows"
              :key="row.clusterID"
              class="border border-[#DCDEE5] rounded-[2px] px-[16px] py-[12px] flex items-center gap-[16px]"
            >
              <div class="min-w-[200px] flex flex-col gap-[2px]">
                <span class="text-[12px] font-700 text-[#313238]">{{ row.clusterName }}</span>
                <span class="text-[12px] text-[#979BA5]">{{ row.clusterID }}</span>
              </div>

              <div class="flex items-center gap-[4px]">
                <span class="text-[12px] text-[#979BA5]">{{ $t('命名空间') }}</span>
                <span class="text-[12px] text-[#313238]">{{ row.namespace }}</span>
              </div>

              <Select
                v-model="row.selectedVersion"
                class="w-[160px]"
                :disabled="row.status.state === 'installing'"
                :placeholder="$t('选择 Chart 版本')"
              >
                <Select.Option
                  v-for="version in row.availableVersions"
                  :id="version"
                  :key="version"
                  :name="version"
                />
              </Select>

              <div class="flex items-center gap-[6px] ml-auto">
                <!-- 状态图标统一走 StatusDotIcon，仅安装中需呼吸动效 -->
                <StatusDotIcon
                  :class="row.status.state === 'installing' ? 'animate-pulse' : ''"
                  :icon="OPERATOR_STATE_ICON[row.status.state as PolarisOperatorState]"
                  :size="12"
                />
                <span :class="['text-[12px]', OPERATOR_STATE_CLASS[row.status.state as PolarisOperatorState]]">
                  {{ $t(OPERATOR_STATE_LABEL[row.status.state as PolarisOperatorState]) }}
                </span>
                <span
                  v-if="row.status.state === 'failed' && row.status.message"
                  v-bk-tooltips="{ content: row.status.message, placement: 'top' }"
                  class="text-[12px] text-[#EA3636] cursor-help max-w-[200px] truncate"
                >
                  {{ row.status.message }}
                </span>
              </div>

              <div class="shrink-0 w-[80px] text-right">
                <Button
                  v-if="row.status.state === 'notInstalled' || row.status.state === 'failed'"
                  :loading="installingClusterIDs.has(row.clusterID)"
                  text
                  theme="primary"
                  @click="handleUpsert(row)"
                >
                  {{ row.status.state === 'failed' ? $t('重试') : $t('安装') }}
                </Button>
                <Button
                  v-else-if="row.status.state === 'needUpdate'"
                  :loading="installingClusterIDs.has(row.clusterID)"
                  text
                  theme="primary"
                  @click="handleUpsert(row)"
                >
                  {{ $t('更新') }}
                </Button>
                <span
                  v-else-if="row.status.state === 'installing'"
                  class="text-[12px] text-[#3A84FF]"
                >
                  {{ $t('安装中') }}
                </span>
                <span
                  v-else
                  class="text-[12px] text-[#979BA5]"
                >
                  {{ $t('无需操作') }}
                </span>
              </div>
            </div>
          </div>
        </Loading>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed, onMounted, ref } from 'vue';

  import { Alert, Button, Exception, Loading, Message, Select } from 'bkui-vue';
  import { ExceptionEnum } from 'bkui-vue/lib/exception';
  import { useI18n } from 'vue-i18n';
  import { PolarisAccessPointsService } from '~/api/modules/v1';
  // 状态图标统一走 StatusDotIcon：正常/异常为状态色圆点，其余回落彩色 SVG
  import StatusDotIcon from '~/components/status-dot-icon.vue';
  import { useSpaceStore } from '~/stores/space';

  import { useAccessPointInstall } from '../composables/use-access-point-install';
  import { OPERATOR_STATE_CLASS, OPERATOR_STATE_ICON, OPERATOR_STATE_LABEL, toOpenAPIAddress } from '../utils';

  import type { InstallClusterRow } from '../composables/use-access-point-install';
  import type { PolarisOperatorState } from '../utils';
  import type { AccessPointOutput } from '~/@types/v1/polaris-access-points';

  const props = defineProps<{
    accessPoint: AccessPointOutput;
  }>();

  const emit = defineEmits<{
    finished: [];
  }>();

  const { t } = useI18n();
  const spaceStore = useSpaceStore();

  const { rows, loading, installingClusterIDs, pendingRows, installAll, loadClusterAddons, upsertCluster } =
    useAccessPointInstall();

  const installing = ref(false);
  const hasClusters = computed(() => rows.value.length > 0);

  /** 服务端地址：取第一个客户端地址的 SDK 端口 */
  const serviceAddress = computed(() => {
    const host = props.accessPoint.clientHosts?.[0];
    return host ? `${host}:8091` : '';
  });
  const openAPIAddress = computed(() => {
    const host = props.accessPoint.clientHosts?.[0];
    return host ? toOpenAPIAddress(host) : '';
  });

  async function handleInstallAll() {
    if (installing.value) return;
    installing.value = true;
    try {
      const count = await installAll();
      if (count) Message({ message: t('已下发 {n} 个集群的安装任务', { n: count }), theme: 'success' });
    } finally {
      installing.value = false;
    }
  }

  async function handleUpsert(row: InstallClusterRow) {
    if (!row.selectedVersion) {
      Message({ message: t('请先选择 Chart 版本'), theme: 'warning' });
      return;
    }
    const success = await upsertCluster(row);
    if (success) {
      Message({ message: t('已下发安装任务'), theme: 'success' });
    } else {
      Message({ message: t('安装失败，请稍后重试'), theme: 'error' });
    }
  }

  async function loadData() {
    const workspaceID = spaceStore.currentSpace;
    if (!workspaceID || !props.accessPoint.id) return;
    try {
      const clusters = await PolarisAccessPointsService.listPolarisClusters({ workspaceID }, { interceptorErr: false });
      const bound = (clusters || []).filter(
        cluster => cluster.accessPointID === props.accessPoint.id && cluster.clusterID,
      );
      await loadClusterAddons(
        bound.map(cluster => ({
          clusterID: cluster.clusterID as string,
          clusterName: cluster.clusterName || (cluster.clusterID as string),
        })),
        props.accessPoint.id,
      );
    } catch (err) {
      console.error('加载集群列表失败:', err);
    }
  }

  onMounted(() => {
    loadData();
  });

  defineExpose({
    refresh: loadData,
    hasClusters,
    installing,
    pendingRows,
    installAll: handleInstallAll,
    emit_finished: () => emit('finished'),
  });
</script>

<style lang="postcss" scoped>
  :deep(.bk-exception-img) {
    width: 200px;
    height: 120px;
  }

  :deep(.bk-exception-title) {
    margin-top: 12px;
    font-size: 14px;
    color: #63656e;
  }

  :deep(.bk-exception-description) {
    margin-top: 4px;
    font-size: 12px;
    color: #979ba5;
  }
</style>
