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
    <div
      v-for="group in groups"
      :key="group.key"
      :class="['border border-[#DCDEE5] rounded-[2px]', group.muted ? 'bg-[#FAFBFD]' : '']"
    >
      <div
        class="flex items-center gap-[6px] px-[12px] py-[8px] cursor-pointer select-none hover:bg-[#F5F7FA]"
        @click="toggle(group.key)"
      >
        <span :class="['text-[10px] text-[#979BA5] transition-transform', isExpanded(group.key) ? 'rotate-90' : '']">
          ▶
        </span>
        <span class="text-[12px] font-700 text-[#313238]">{{ group.title }}</span>
        <span class="text-[12px] text-[#979BA5]">（{{ group.envs.length }}）</span>
        <span
          v-if="group.tip"
          class="text-[12px] text-[#F59500]"
        >
          {{ group.tip }}
        </span>
      </div>
      <div
        v-show="isExpanded(group.key)"
        class="px-[12px] pb-[12px]"
      >
        <EnvGroupSelector
          v-if="group.envs.length"
          :env-list="group.envs"
          :get-env-disabled-reason="(env: EnvOutput) => getDisabledReason(env, group)"
          :model-value="modelValue"
          :value-key="valueKey"
          @update:model-value="handleUpdate"
        />
        <div
          v-else
          class="text-[12px] text-[#979BA5]"
        >
          {{ $t('暂无数据') }}
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed, ref, watch } from 'vue';

  import { useI18n } from 'vue-i18n';
  import { usePolarisAccessPointStore, PLATFORM_ACCESS_POINT_ID } from '~/stores/polaris-access-point';

  import EnvGroupSelector from './env-group-selector.vue';
  import { isFederationEnv } from '~/composables/use-is-federation-env';

  import type { EnvOutput } from '~/@types/v1/env';

  interface Props {
    envList: EnvOutput[];
    /** 编辑已有配置时只能选择服务已注册接入点下的环境 */
    restrictAccessPointID?: string;
    /** 额外业务禁用原因 */
    getEnvDisabledReason?: (env: EnvOutput) => string | undefined;
    valueKey?: 'id' | 'name';
  }

  interface ScopeGroup {
    key: string;
    muted?: boolean;
    title: string;
    tip?: string;
    envs: EnvOutput[];
  }

  const props = withDefaults(defineProps<Props>(), {
    restrictAccessPointID: '',
    getEnvDisabledReason: undefined,
    valueKey: 'name',
  });

  const modelValue = defineModel<string[]>({ default: () => [] });

  const { t } = useI18n();
  const polarisStore = usePolarisAccessPointStore();

  const expandedMap = ref<Record<string, boolean>>({});

  /** 环境 ID → 接入点信息，来自环境列表自身的 polarisAccessPointID */
  function accessPointIDOf(env: EnvOutput) {
    return env.polarisAccessPointID || '';
  }

  /** 已选环境所属的接入点：多接入点互斥依据 */
  const selectedAccessPointID = computed(() => {
    const selected = new Set(modelValue.value || []);
    const hit = props.envList.find(env => {
      const value = props.valueKey === 'id' ? env.id : env.name;
      return value && selected.has(value);
    });
    return hit ? accessPointIDOf(hit) : '';
  });

  /** 按接入点分区：平台默认、各接入点、未绑定置底 */
  const groups = computed<ScopeGroup[]>(() => {
    const buckets = new Map<string, EnvOutput[]>();
    props.envList.forEach(env => {
      const id = accessPointIDOf(env) || '__unbound__';
      if (!buckets.has(id)) buckets.set(id, []);
      buckets.get(id)?.push(env);
    });

    const result: ScopeGroup[] = [];
    // 平台默认接入点
    if (buckets.has(PLATFORM_ACCESS_POINT_ID)) {
      result.push({
        envs: buckets.get(PLATFORM_ACCESS_POINT_ID) || [],
        key: PLATFORM_ACCESS_POINT_ID,
        title: t('平台默认北极星'),
      });
      buckets.delete(PLATFORM_ACCESS_POINT_ID);
    }
    // 各私有化接入点，按接入点列表顺序
    polarisStore.accessPoints.forEach(accessPoint => {
      if (!accessPoint.id || !buckets.has(accessPoint.id)) return;
      result.push({
        envs: buckets.get(accessPoint.id) || [],
        key: accessPoint.id,
        title: accessPoint.name || accessPoint.id,
      });
      buckets.delete(accessPoint.id);
    });
    // 未在接入点列表中的 ID（列表未加载完成等情况）兜底展示
    buckets.forEach((envs, id) => {
      if (id === '__unbound__') return;
      result.push({ envs, key: id, title: polarisStore.getAccessPointName(id) || id });
    });
    // 未绑定接入点的环境置底并说明原因
    if (buckets.has('__unbound__')) {
      result.push({
        envs: buckets.get('__unbound__') || [],
        key: '__unbound__',
        muted: true,
        tip: t('所在集群未绑定北极星接入点，无法使用北极星'),
        title: t('未绑定接入点'),
      });
    }
    return result;
  });

  /** 单接入点时与原展示一致，多接入点时全部展开 */
  watch(
    groups,
    list => {
      list.forEach(group => {
        if (expandedMap.value[group.key] === undefined) expandedMap.value[group.key] = true;
      });
    },
    { immediate: true },
  );

  function isExpanded(key: string) {
    return expandedMap.value[key] !== false;
  }

  function toggle(key: string) {
    expandedMap.value[key] = !isExpanded(key);
  }

  /** 环境禁用原因：联邦集群、未绑定接入点、跨接入点互斥、编辑态限制 */
  function getDisabledReason(env: EnvOutput, group: ScopeGroup) {
    if (isFederationEnv(env)) return t('暂不支持选择绑定联邦集群的环境');
    const extra = props.getEnvDisabledReason?.(env);
    if (extra) return extra;
    if (group.key === '__unbound__') return t('所在集群未绑定北极星接入点，无法使用北极星');
    const accessPointID = accessPointIDOf(env);
    if (props.restrictAccessPointID && accessPointID && accessPointID !== props.restrictAccessPointID) {
      return t('该环境连接的北极星接入点与服务注册的接入点不一致');
    }
    if (selectedAccessPointID.value && accessPointID && accessPointID !== selectedAccessPointID.value) {
      return t('一个配置只能使用同一个北极星接入点下的环境');
    }
    return undefined;
  }

  function handleUpdate(values: string[]) {
    modelValue.value = values;
  }
</script>
