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
    <!-- 顶部操作区：新建按钮独立一行靠左（对齐原型） -->
    <div>
      <Button
        theme="primary"
        @click="openCreate"
      >
        <i class="bkms-icon bkms-icon-jiahao text-[14px] mr-[4px]"></i>
        {{ $t('新建接入点') }}
      </Button>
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
      <TableException
        v-if="loadError"
        type="error"
        @refresh="loadData"
      />
      <TableException
        v-else-if="!accessPoints.length"
        type="empty"
      />
      <Table
        v-else
        :data="accessPoints"
        :row-height="64"
      >
        <TableColumn
          field="name"
          :label="$t('名称')"
          :min-width="220"
        >
          <template #default="{ row }">
            <div class="leading-[20px]">
              <div class="flex items-center gap-[4px]">
                <!-- 名称做成链路样式，点击进入编辑；控制台跳转为独立图标 -->
                <span class="truncate text-[#313238]">
                  {{ row.name }}
                </span>
                <a
                  v-if="row.consoleURL"
                  class="text-[#979BA5] hover:text-[#3A84FF] text-[16px] inline-flex items-center"
                  :href="row.consoleURL"
                  rel="noopener noreferrer"
                  target="_blank"
                  :title="$t('打开北极星控制台')"
                >
                  <i class="bkms-icon bkms-icon-jump-link"></i>
                </a>
              </div>
              <span class="text-[12px] text-[#979BA5]">
                {{ row.updater ? `${row.updater} · ` : '' }}
                <span
                  v-if="row.updatedAt"
                  v-bk-tooltips="{
                    content: formatRelativeTimeWithTooltip(row.updatedAt, { alwaysRelative: true }).tooltip,
                    placement: 'top',
                  }"
                >
                  {{ formatRelativeTimeWithTooltip(row.updatedAt, { alwaysRelative: true }).text }}{{ $t('更新') }}
                </span>
              </span>
            </div>
          </template>
        </TableColumn>

        <TableColumn
          field="clientHosts"
          :label="$t('客户端访问地址')"
          :min-width="200"
        >
          <template #default="{ row }">
            <span class="text-[12px] text-[#4D4F56] block truncate">
              {{ formatClientHosts(row.clientHosts) || '--' }}
            </span>
          </template>
        </TableColumn>

        <TableColumn
          field="boundClusterCount"
          :label="$t('绑定集群')"
          :width="130"
        >
          <template #default="{ row }">
            <div class="flex flex-col gap-[2px]">
              <!-- 第一行集群数量：非 0 时主色且悬停展开集群明细；第二行有待处理时橙色提示 -->
              <Popover
                placement="bottom"
                theme="light"
                trigger="hover"
              >
                <template #default>
                  <span
                    :class="[
                      'text-[12px] w-fit',
                      row.boundClusterCount ? 'text-[#3A84FF] cursor-pointer hover:text-[#699DF4]' : 'text-[#313238]',
                    ]"
                  >
                    {{ row.boundClusterCount || 0 }}
                  </span>
                </template>
                <template #content>
                  <div class="min-w-[280px] max-w-[420px] max-h-[340px] overflow-auto">
                    <div
                      v-for="cluster in clustersOf(row)"
                      :key="cluster.clusterID"
                      class="py-[8px] border-b border-[#F0F1F5] last:border-b-0"
                    >
                      <!-- 状态与集群名同行：左名称右状态 -->
                      <div class="flex items-center justify-between gap-[12px]">
                        <span class="text-[12px] text-[#313238] truncate">
                          {{ cluster.clusterID }} {{ cluster.clusterName }}
                        </span>
                        <span
                          class="flex items-center gap-[2px] text-[12px] shrink-0"
                          :class="OPERATOR_STATE_CLASS[cluster.operator.state]"
                        >
                          <StatusDotIcon
                            :icon="OPERATOR_STATE_ICON[cluster.operator.state]"
                            :size="12"
                          />
                          {{ $t(OPERATOR_STATE_LABEL[cluster.operator.state]) }}
                        </span>
                      </div>
                      <!-- 环境为蓝色文字链接，点击跳转环境详情 -->
                      <ClusterEnvTags
                        v-if="cluster.envs.length"
                        class="mt-[6px]"
                        :envs="cluster.envs"
                        link
                        @select="handleGoEnv"
                      />
                    </div>
                    <!-- 集群明细尚未加载完成时不能直接说「尚未绑定」，与第一行数量会自相矛盾 -->
                    <div
                      v-if="!clustersOf(row).length"
                      class="py-[8px] text-[12px] text-[#979BA5]"
                    >
                      {{ loadingClusters ? $t('加载中') : $t('尚未绑定集群') }}
                    </div>
                    <div
                      v-if="pendingClusterCount(row) > 0"
                      class="pt-[8px] text-[12px]"
                    >
                      <Button
                        text
                        theme="primary"
                        @click="openInstall(row)"
                      >
                        {{ $t('去安装组件') }}
                      </Button>
                    </div>
                  </div>
                </template>
              </Popover>
              <span
                v-if="pendingClusterCount(row) > 0"
                v-bk-tooltips="{
                  content: $t('查看并处理各集群的 bcs-polaris-operator'),
                  placement: 'top',
                }"
                class="text-[12px] text-[#F59500] cursor-pointer w-fit"
                @click="openInstall(row)"
              >
                {{ $t('{n} 个集群待处理', { n: pendingClusterCount(row) }) }}
              </span>
            </div>
          </template>
        </TableColumn>

        <TableColumn
          field="connectivity"
          :label="$t('连通状态')"
          :min-width="220"
        >
          <template #default="{ row }">
            <ConnectivityStatus
              :access-point="row"
              @retested="loadData"
            />
          </template>
        </TableColumn>

        <TableColumn
          field="operation"
          :label="$t('操作')"
          :width="180"
        >
          <template #default="{ row }">
            <div class="flex items-center gap-[16px] text-[12px]">
              <Button
                text
                theme="primary"
                @click.stop="openEdit(row)"
              >
                {{ $t('编辑') }}
              </Button>
              <Button
                text
                theme="primary"
                @click.stop="openReplaceToken(row)"
              >
                {{ $t('更换 Token') }}
              </Button>
              <Button
                text
                theme="primary"
                @click.stop="openDelete(row)"
              >
                {{ $t('删除') }}
              </Button>
            </div>
          </template>
        </TableColumn>
      </Table>
    </Skeleton>

    <!-- 新建 / 编辑 / 安装组件侧栏 -->
    <AccessPointFormSideslider
      v-model:is-show="formVisible"
      :options="formOptions"
      @finished="loadData"
    />
    <!-- 更换 Token -->
    <ReplaceTokenDialog
      v-model:is-show="replaceTokenVisible"
      :access-point="replaceTokenTarget"
      @confirmed="loadData"
    />
    <!-- 删除接入点 -->
    <DeleteAccessPointDialog
      v-model:is-show="deleteVisible"
      :access-point="deleteTarget"
      @deleted="loadData"
      @edit="openEdit"
    />
  </div>
</template>

<script setup lang="ts">
  import { computed, onMounted, ref } from 'vue';

  import { Table, TableColumn } from '@blueking/table';
  import { Button, Popover } from 'bkui-vue';
  import { useRouter } from 'vue-router';
  import Layout from '~/components/skeleton/skeleton-layout';
  // Skeleton 为项目内通用骨架屏组件，bkui-vue 未提供同名导出
  import Skeleton from '~/components/skeleton/skeleton.vue';
  // 状态图标统一走 StatusDotIcon：正常/异常为状态色圆点，其余回落彩色 SVG
  import StatusDotIcon from '~/components/status-dot-icon.vue';
  import TableException from '~/components/table-exception.vue';
  import { envDetailLocation } from '~/composables/use-env-manager';
  import { formatRelativeTimeWithTooltip } from '~/composables/use-time';
  import { usePolarisAccessPointStore } from '~/stores/polaris-access-point';

  import AccessPointFormSideslider from './components/access-point-form-sideslider.vue';
  import ClusterEnvTags from './components/cluster-env-tags.vue';
  import ConnectivityStatus from './components/connectivity-status.vue';
  import DeleteAccessPointDialog from './components/delete-access-point-dialog.vue';
  import ReplaceTokenDialog from './components/replace-token-dialog.vue';
  import { useAccessPointClusters } from './composables/use-access-point-clusters';
  import { formatClientHosts, OPERATOR_STATE_CLASS, OPERATOR_STATE_ICON, OPERATOR_STATE_LABEL } from './utils';

  import type { AccessPointFormOptions, ClusterBindingRow } from './utils';
  import type { AccessPointOutput, PolarisClusterEnvOutput } from '~/@types/v1/polaris-access-points';

  // 本页签自行管理侧栏与弹窗，不向父级抛「打开」事件（父级再回调会形成无限递归）

  const router = useRouter();
  const polarisStore = usePolarisAccessPointStore();
  const { clusterRows, loadingClusters, loadClusterRows } = useAccessPointClusters();

  const loading = computed(() => polarisStore.loading || loadingClusters.value);
  const accessPoints = computed(() => polarisStore.accessPoints);
  const loadError = ref(false);

  const formVisible = ref(false);
  const formOptions = ref<AccessPointFormOptions>({ mode: 'create' });
  const replaceTokenVisible = ref(false);
  const replaceTokenTarget = ref<AccessPointOutput>();
  const deleteVisible = ref(false);
  const deleteTarget = ref<AccessPointOutput>();

  /** 某接入点下已绑定集群的视图行 */
  function clustersOf(accessPoint: AccessPointOutput): ClusterBindingRow[] {
    if (!accessPoint.id) return [];
    return clusterRows.value.filter((cluster: ClusterBindingRow) => cluster.accessPointID === accessPoint.id);
  }

  /** 浮层里的环境标签点击后跳转到对应环境详情页 */
  function handleGoEnv(env: PolarisClusterEnvOutput) {
    if (!env?.id) return;
    router.push(envDetailLocation(env.id));
  }

  async function loadData() {
    loadError.value = false;
    try {
      await polarisStore.refresh();
      // 集群展开信息需要按集群查插件，与列表并行加载
      loadClusterRows();
    } catch (err) {
      console.error('加载北极星接入点失败:', err);
      loadError.value = true;
    }
  }

  function openCreate() {
    formOptions.value = { mode: 'create' };
    formVisible.value = true;
  }

  function openDelete(accessPoint: AccessPointOutput) {
    deleteTarget.value = accessPoint;
    deleteVisible.value = true;
  }

  function openEdit(accessPoint: AccessPointOutput) {
    formOptions.value = { accessPoint, mode: 'edit' };
    formVisible.value = true;
  }

  function openInstall(accessPoint: AccessPointOutput) {
    formOptions.value = { accessPoint, mode: 'install' };
    formVisible.value = true;
  }

  function openReplaceToken(accessPoint: AccessPointOutput) {
    replaceTokenTarget.value = accessPoint;
    replaceTokenVisible.value = true;
  }

  /** 组件未就绪的集群数量 */
  function pendingClusterCount(accessPoint: AccessPointOutput): number {
    console.log(accessPoint, 'accessPoint');

    return clustersOf(accessPoint).filter(cluster => cluster.operator.state !== 'ready').length;
  }

  onMounted(() => {
    loadData();
  });

  // 仅暴露集群绑定页签需要的入口，编辑/换 Token 由本页签内部触发
  defineExpose({ openCreate, openInstall, refresh: loadData });
</script>
