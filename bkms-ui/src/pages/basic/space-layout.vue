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
  <CustomNavigation
    v-model:active-key="activeKey"
    :list="menuList"
    :need-title="false"
  >
    <!-- 仅承载当前菜单标题；页签类页面把 TabHeader 放在自己的内容区，二者互不嵌套 -->
    <template #header>
      <div
        id="space-page-header"
        class="w-full"
      >
        <span class="text-[16px] space-page-header-title">{{ headerTitle }}</span>
      </div>
    </template>
    <RouterView :key="routerViewKey"></RouterView>
  </CustomNavigation>
</template>

<script lang="ts" setup>
  import { computed, ref, watch } from 'vue';

  import { useRoute, useRouter } from 'vue-router';
  import { getBasicMenuList } from '~/composables/use-router-menu';
  import { usePolarisAccessPointStore } from '~/stores/polaris-access-point';

  const route = useRoute();
  const router = useRouter();

  // 菜单依赖功能开关与「空间是否已有自建接入点」，改为 computed 使异步数据到位后菜单自动出现
  const menuList = computed(() => getBasicMenuList());
  const activeKey = ref<string>(
    (Array.isArray(router.currentRoute.value.params.menuName)
      ? router.currentRoute.value.params.menuName[0]
      : router.currentRoute.value.params.menuName) || 'info',
  );

  const routerViewKey = computed(() => {
    const { menuName, name, space } = router.currentRoute.value.params;
    return `${menuName}-${name}-${space}`;
  });

  /** 当前菜单标题，默认展示在 container-header 中 */
  const headerTitle = computed(() => {
    const items = menuList.value.flatMap(item => ('children' in item ? item.children : [item]));
    const current = items.find(item => item.key === activeKey.value);
    return current && 'name' in current ? current.name : '';
  });

  watch(activeKey, key => {
    router.push({
      name: 'basicItem',
      params: {
        menuName: key as string,
      },
    });
  });

  // 进入空间设置时幂等加载接入点：菜单可见性依赖它，store 内部按空间去重
  watch(
    () => route.params.space as string,
    space => {
      if (space) usePolarisAccessPointStore().load(space);
    },
    { immediate: true },
  );
</script>

<style lang="postcss" scoped>
  /* space-page-header：仅承载导航标题，子页面的页签放置在内容区，不与其合并 */
  :deep(.container-header .space-page-header-title) {
    font-weight: 500;
  }
</style>
