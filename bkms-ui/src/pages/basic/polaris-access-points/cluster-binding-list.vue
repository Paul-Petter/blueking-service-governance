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
  <div class="flex flex-col gap-[12px]">
    <!-- 筛选与搜索 -->
    <div class="flex items-center justify-between gap-[12px]">
      <div class="flex items-center gap-[8px]">
        <span
          v-for="item in filterOptions"
          :key="item.value"
          :class="[
            'px-[12px] h-[28px] leading-[28px] rounded-[2px] text-[12px] cursor-pointer',
            filter === item.value ? 'bg-[#E1ECFF] text-[#3A84FF]' : 'text-[#4D4F56] hover:bg-[#F0F1F5]',
          ]"
          @click="filter = item.value"
        >
          {{ item.label }}
        </span>
      </div>
      <Input
        v-model="keyword"
        class="w-[320px]"
        clearable
        :placeholder="$t('搜索集群 ID、名称或环境')"
        type="search"
      />
    </div>

    <Skeleton
      :loading="loading"
      theme="gray"
    >
      <template #loading>
        <Layout.table
          class="min-h-[240px]"
          :rows="3"
        />
      </template>
      <!-- 无接入点：引导先新建 -->
      <div
        v-if="!accessPoints.length"
        class="flex flex-col items-center justify-center gap-[12px] py-[48px]"
      >
        <span class="text-[14px] text-[#313238]">{{ $t('还没有北极星接入点') }}</span>
        <span class="text-[12px] text-[#979BA5]">
          {{ $t('集群需要先绑定接入点，才能使用北极星的服务发现与配置能力。') }}
        </span>
        <Button
          theme="primary"
          @click="emit('create')"
        >
          {{ $t('新建接入点') }}
        </Button>
      </div>

      <TableException
        v-else-if="!visibleRows.length"
        :type="keyword || filter !== 'all' ? 'search' : 'empty'"
        @clear="clearFilters"
        @refresh="refresh"
      />
      <Table
        v-else
        :data="visibleRows"
        :row-class-name="rowClassName"
        :row-height="56"
      >
        <TableColumn
          field="cluster"
          :label="$t('集群')"
          :min-width="220"
        >
          <template #default="{ row }">
            <div class="flex flex-col gap-[2px] py-[6px]">
              <span class="text-[14px] text-[#313238]">{{ row.clusterName }}</span>
              <span class="text-[12px] text-[#979BA5]">{{ row.clusterID }}</span>
            </div>
          </template>
        </TableColumn>

        <TableColumn
          field="envs"
          :label="$t('环境')"
          :min-width="220"
        >
          <template #default="{ row }">
            <ClusterEnvTags
              v-if="row.envs.length"
              :envs="row.envs"
            />
            <span
              v-else
              class="text-[12px] text-[#979BA5]"
            >
              {{ $t('无环境') }}
            </span>
          </template>
        </TableColumn>

        <TableColumn
          field="accessPoint"
          :label="$t('北极星接入点')"
          :min-width="180"
        >
          <template #default="{ row }">
            <div class="flex flex-col gap-[2px]">
              <span
                v-if="row.accessPointName"
                class="text-[12px] text-[#313238]"
              >
                {{ row.accessPointName }}
              </span>
              <span
                v-else
                class="text-[12px] text-[#F59500]"
              >
                {{ $t('未绑定') }}
              </span>
              <span
                v-if="!row.accessPointID && row.hasEnv"
                class="text-[12px] text-[#F59500]"
              >
                {{ $t('集群上的环境无法使用北极星') }}
              </span>
            </div>
          </template>
        </TableColumn>

        <TableColumn
          field="operator"
          :label="$t('bcs-polaris-operator')"
          :min-width="180"
        >
          <template #default="{ row }">
            <div class="flex flex-col gap-[2px]">
              <span class="inline-flex items-center gap-[2px] text-[12px]">
                <!-- 状态图标统一走 StatusDotIcon，仅文字使用状态色 -->
                <StatusDotIcon
                  :icon="OPERATOR_STATE_ICON[row.operator.state as PolarisOperatorState]"
                  :size="12"
                />
                <span :class="operatorTextClass(row)">{{ operatorLabel(row) }}</span>
              </span>
              <span
                v-if="row.operator.state === 'failed' && row.operator.message"
                class="text-[12px] text-[#EA3636] truncate max-w-[220px]"
                :title="row.operator.message"
              >
                {{ row.operator.message }}
              </span>
            </div>
          </template>
        </TableColumn>

        <TableColumn
          field="operation"
          :label="$t('操作')"
          :min-width="200"
        >
          <template #default="{ row }">
            <div class="flex items-center gap-[12px] text-[12px]">
              <!-- 未绑定：绑定接入点 -->
              <template v-if="!row.accessPointID">
                <span
                  v-if="accessPoints.length"
                  class="text-[#3A84FF] cursor-pointer hover:text-[#699DF4]"
                  @click="openBind(row)"
                >
                  {{ $t('绑定接入点') }}
                </span>
                <span
                  v-else
                  class="text-[#3A84FF] cursor-pointer hover:text-[#699DF4]"
                  @click="emit('create')"
                >
                  {{ $t('先新建接入点') }}
                </span>
              </template>
              <template v-else>
                <span
                  v-if="operatorActionLabel(row)"
                  class="text-[#3A84FF] cursor-pointer hover:text-[#699DF4]"
                  @click="handleOperatorAction(row)"
                >
                  {{ operatorActionLabel(row) }}
                </span>
                <span
                  :class="[
                    'cursor-pointer',
                    row.inUse ? 'text-[#C4C6CC] cursor-not-allowed' : 'text-[#3A84FF] hover:text-[#699DF4]',
                  ]"
                  :title="row.inUse ? $t('集群上的环境正被北极星配置使用，不能更换接入点') : ''"
                  @click="!row.inUse && openBind(row)"
                >
                  {{ $t('更换接入点') }}
                </span>
              </template>
            </div>
          </template>
        </TableColumn>
      </Table>
    </Skeleton>

    <BindAccessPointDialog
      ref="bindDialogRef"
      @bound="handleBound"
    />
  </div>
</template>

<script setup lang="ts">
  import { computed, onMounted, ref, watch } from 'vue';

  import { Table, TableColumn } from '@blueking/table';
  import { Button, Input } from 'bkui-vue';
  import { useI18n } from 'vue-i18n';
  import Layout from '~/components/skeleton/skeleton-layout';
  // Skeleton 为项目内通用骨架屏组件，bkui-vue 未提供同名导出
  import Skeleton from '~/components/skeleton/skeleton.vue';
  // 状态图标统一走 StatusDotIcon：正常/异常为状态色圆点，其余回落彩色 SVG
  import StatusDotIcon from '~/components/status-dot-icon.vue';
  import TableException from '~/components/table-exception.vue';
  import { usePolarisAccessPointStore } from '~/stores/polaris-access-point';

  import BindAccessPointDialog from './components/bind-access-point-dialog.vue';
  import ClusterEnvTags from './components/cluster-env-tags.vue';
  import { useAccessPointClusters } from './composables/use-access-point-clusters';
  import { filterClusterRows, OPERATOR_STATE_CLASS, OPERATOR_STATE_ICON, OPERATOR_STATE_LABEL } from './utils';

  import type { ClusterBindingFilter, ClusterBindingRow, PolarisOperatorState } from './utils';
  import type { AccessPointOutput } from '~/@types/v1/polaris-access-points';

  const emit = defineEmits<{
    bind: [clusterID: string];
    create: [];
    install: [accessPoint: AccessPointOutput];
  }>();

  const { t } = useI18n();
  const polarisStore = usePolarisAccessPointStore();
  const { clusterRows, loadingClusters, loadClusterRows } = useAccessPointClusters();

  const filter = ref<ClusterBindingFilter>('all');
  const keyword = ref('');
  const bindDialogRef = ref<InstanceType<typeof BindAccessPointDialog> | null>(null);

  const accessPoints = computed(() => polarisStore.accessPoints);
  const loading = computed(() => polarisStore.loading || loadingClusters.value);

  const filterOptions = computed(() => [
    { label: t('全部'), value: 'all' as ClusterBindingFilter },
    { label: t('未绑定'), value: 'unbound' as ClusterBindingFilter },
    { label: t('组件待处理'), value: 'pending' as ClusterBindingFilter },
  ]);

  const visibleRows = computed(() => filterClusterRows(clusterRows.value, filter.value, keyword.value));

  function accessPointOf(row: ClusterBindingRow) {
    return accessPoints.value.find(item => item.id === row.accessPointID);
  }

  function clearFilters() {
    keyword.value = '';
    filter.value = 'all';
  }

  /** 绑定或更换成功后直接进入该接入点的安装组件步骤 */
  async function handleBound(_clusterID: string, accessPointID: string) {
    await polarisStore.refresh();
    await loadClusterRows({ force: true });
    const target = accessPoints.value.find(item => item.id === accessPointID);
    if (target) emit('install', target);
  }

  /** 安装 / 重试 / 更新 / 查看进度统一进入该接入点的安装组件步骤 */
  function handleOperatorAction(row: ClusterBindingRow) {
    const target = accessPointOf(row);
    if (target) emit('install', target);
  }

  function openBind(row: ClusterBindingRow) {
    bindDialogRef.value?.open(row);
    emit('bind', row.clusterID);
  }

  /** operator 状态对应的行操作文案：已就绪无需操作 */
  function operatorActionLabel(row: ClusterBindingRow): string {
    const labelMap: Record<string, string> = {
      failed: t('重新安装'),
      installing: t('查看进度'),
      needUpdate: t('更新组件'),
      notInstalled: t('安装组件'),
    };
    return labelMap[row.operator.state] || '';
  }

  function operatorLabel(row: ClusterBindingRow) {
    return t(OPERATOR_STATE_LABEL[row.operator.state as PolarisOperatorState]);
  }

  function operatorTextClass(row: ClusterBindingRow) {
    return OPERATOR_STATE_CLASS[row.operator.state as PolarisOperatorState];
  }

  function refresh() {
    polarisStore.refresh();
    loadClusterRows({ force: true });
  }

  /** 未绑定且有环境的集群整行浅橙底，未绑定且无环境灰显 */
  function rowClassName({ row }: { row: ClusterBindingRow }) {
    if (row.accessPointID) return '';
    return row.hasEnv ? 'binding-row-warning' : 'binding-row-muted';
  }

  watch(accessPoints, () => {
    // 接入点列表就绪后补拉一次集群视图，保证「未绑定」「组件待处理」筛选准确
    if (accessPoints.value.length) loadClusterRows();
  });

  onMounted(() => {
    loadClusterRows();
  });

  defineExpose({ refresh, openBind });
</script>

<style lang="postcss" scoped>
  :deep(.binding-row-warning) {
    background: #fff8f0;
  }

  :deep(.binding-row-muted) {
    color: #979ba5;
  }
</style>
