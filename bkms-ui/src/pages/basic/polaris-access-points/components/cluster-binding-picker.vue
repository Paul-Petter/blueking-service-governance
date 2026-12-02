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
  <div class="flex flex-col gap-[8px]">
    <div class="flex items-center gap-[4px]">
      <span class="text-[12px] font-700 text-[#313238]">{{ $t('绑定集群') }}</span>
      <span class="text-[12px] text-[#979BA5]">
        {{ $t('集群上现有和以后新建的环境都会使用该接入点') }}
      </span>
    </div>

    <Loading :loading="loading">
      <div class="border border-[#DCDEE5] rounded-[2px] divide-y divide-[#F0F1F5]">
        <!-- 已绑定本接入点 -->
        <GroupBlock
          v-if="groups.bound.length"
          v-model:expanded="expanded.bound"
          :count="groups.bound.length"
          :name="$t('已绑定本接入点')"
        >
          <ClusterCheckbox
            v-for="cluster in groups.bound"
            :key="cluster.clusterID"
            :checked="modelValue.includes(cluster.clusterID || '')"
            :cluster="cluster"
            :disabled="cluster.inUse && unchecking(cluster)"
            :hint="cluster.inUse && unchecking(cluster) ? inUseHint : ''"
            :tag="unchecking(cluster) ? $t('保存后解绑') : ''"
            @update:checked="value => toggle(cluster, value)"
          />
        </GroupBlock>

        <!-- 未绑定 -->
        <GroupBlock
          v-model:expanded="expanded.unbound"
          :count="groups.unbound.length"
          :name="$t('未绑定')"
        >
          <ClusterCheckbox
            v-for="cluster in groups.unbound"
            :key="cluster.clusterID"
            :checked="modelValue.includes(cluster.clusterID || '')"
            :cluster="cluster"
            :tag="modelValue.includes(cluster.clusterID || '') ? $t('保存后绑定') : ''"
            @update:checked="value => toggle(cluster, value)"
          />
        </GroupBlock>

        <!-- 已绑定其他接入点：默认收起且不可勾选 -->
        <GroupBlock
          v-if="groups.other.length"
          v-model:expanded="expanded.other"
          :count="groups.other.length"
          :name="$t('已绑定其他接入点')"
        >
          <div class="px-[12px] pb-[8px] text-[12px] text-[#979BA5]">
            {{ $t('已绑定其他接入点的集群不能同时绑定本接入点，如需改为使用本接入点请先在「集群绑定」中更换。') }}
          </div>
          <ClusterCheckbox
            v-for="cluster in groups.other"
            :key="cluster.clusterID"
            checked-visible
            :checked="false"
            :cluster="cluster"
            disabled
            :hint="cluster.accessPointName ? $t('已绑定：{name}', { name: cluster.accessPointName }) : ''"
          />
        </GroupBlock>

        <div
          v-if="!loading && !hasClusters"
          class="px-[12px] py-[16px] text-[12px] text-[#979BA5]"
        >
          {{ $t('空间下暂无可绑定的集群，请确认 BCS 项目中已有非共享集群。') }}
        </div>
      </div>
    </Loading>
  </div>
</template>

<script setup lang="ts">
  import { computed, reactive } from 'vue';

  import { Loading } from 'bkui-vue';
  import { useI18n } from 'vue-i18n';

  import ClusterCheckbox from './cluster-checkbox.vue';
  import GroupBlock from './group-block.vue';
  import { groupClustersForPicker } from '../utils';

  import type { PolarisClusterOutput } from '~/@types/v1/polaris-access-points';

  const props = defineProps<{
    accessPointId?: string;
    clusters: PolarisClusterOutput[];
    loading?: boolean;
  }>();

  const modelValue = defineModel<string[]>({ default: () => [] });

  const { t } = useI18n();
  const inUseHint = computed(() => t('集群上的环境正被北极星配置使用，不能解除绑定'));

  const expanded = reactive({
    bound: true,
    other: false,
    unbound: true,
  });

  const groups = computed(() => groupClustersForPicker(props.clusters, props.accessPointId));
  const hasClusters = computed(() => props.clusters.length > 0);

  /** 编辑态下该集群当前是否勾选（用于判断是否为「保存后解绑」） */
  function unchecking(cluster: PolarisClusterOutput) {
    return !!props.accessPointId && cluster.accessPointID === props.accessPointId;
  }

  function toggle(cluster: PolarisClusterOutput, checked: boolean) {
    const clusterID = cluster.clusterID;
    if (!clusterID) return;
    const next = new Set(modelValue.value);
    if (checked) next.add(clusterID);
    else next.delete(clusterID);
    modelValue.value = [...next];
  }

  // 供父级快速判断是否存在禁用解绑
  const blockedClusterIDs = computed(() =>
    groups.value.bound.filter(cluster => cluster.inUse).map(cluster => cluster.clusterID),
  );

  defineExpose({ blockedClusterIDs });
</script>
