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
  <div class="flex flex-col h-full min-h-0">
    <!-- 页签与导航标题完全独立：标题由 space-layout 的 header 渲染，页签独占内容区首行 -->
    <TabHeader
      v-model:active-tab="activeTab"
      class="shrink-0 polaris-tab-header"
      :tabs="tabs"
    />

    <div class="flex-1 min-h-0 overflow-auto py-[16px]">
      <!-- 接入点页签自行管理侧栏与弹窗，父级只按需调用其暴露的方法 -->
      <AccessPointList
        v-show="activeTab === TAB_NAMES.point"
        ref="accessPointListRef"
      />
      <ClusterBindingList
        v-show="activeTab === TAB_NAMES.binding"
        ref="clusterBindingListRef"
        @bind="handleBind"
        @create="handleCreate"
        @install="handleGotoInstall"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed, nextTick, ref } from 'vue';

  import TabHeader from '~/components/tab-header.vue';
  import { useUrlQuerySync } from '~/composables/use-url-query-sync';
  import { i18n } from '~/modules/i18n';
  import { usePolarisAccessPointStore } from '~/stores/polaris-access-point';

  import AccessPointList from './access-point-list.vue';
  import ClusterBindingList from './cluster-binding-list.vue';

  import type { AccessPointOutput } from '~/@types/v1/polaris-access-points';

  // 页签名称常量（模板、URL 校验同源）
  const TAB_NAMES = {
    point: 'accessPoint',
    binding: 'clusterBinding',
  } as const;

  const { fields } = useUrlQuerySync({
    activeTab: {
      queryKey: 'activeTab',
      data: {
        allowed: Object.values(TAB_NAMES),
        default: TAB_NAMES.point,
      },
    },
  });
  const activeTab = fields.activeTab;

  const tabs = computed(() => [
    { label: i18n.global.t('接入点'), name: TAB_NAMES.point },
    { label: i18n.global.t('集群绑定'), name: TAB_NAMES.binding },
  ]);

  const polarisStore = usePolarisAccessPointStore();
  const accessPointListRef = ref<InstanceType<typeof AccessPointList> | null>(null);
  const clusterBindingListRef = ref<InstanceType<typeof ClusterBindingList> | null>(null);

  /** 集群绑定页签已自行打开绑定弹窗，这里只保证页签内数据同步 */
  function handleBind() {
    accessPointListRef.value?.refresh();
  }

  /** 集群绑定页签点击「新建接入点」：切到接入点页签并打开新建侧栏（单向调用，不回抛事件） */
  async function handleCreate() {
    activeTab.value = TAB_NAMES.point;
    await nextTick();
    accessPointListRef.value?.openCreate();
  }

  /** 安装组件步骤统一由接入点页签的侧栏承接 */
  async function handleGotoInstall(accessPoint: AccessPointOutput) {
    activeTab.value = TAB_NAMES.point;
    await nextTick();
    accessPointListRef.value?.openInstall(accessPoint);
  }

  /** 刷新两个页签的数据：接入点列表由 store 统一缓存 */
  async function refreshAll() {
    await polarisStore.refresh();
    accessPointListRef.value?.refresh();
    clusterBindingListRef.value?.refresh();
  }

  defineExpose({ refreshAll });
</script>

<style lang="postcss" scoped>
  :deep(.polaris-tab-header) {
    background-color: transparent;
    padding: 0;
    box-shadow: none;
    border-bottom: 1px solid #dcdee5;

    .bk-tab-header-nav .bk-tab-header-item {
      font-size: 12px;
    }
  }
</style>
