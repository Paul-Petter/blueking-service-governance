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
  <div class="text-[12px] leading-[20px] text-[#979BA5] mb-[12px]">
    {{
      $t('集群上现有和以后新建的环境都会连接到这套北极星，应用的北极星配置也能选这些环境。一个集群只能绑定一个接入点。')
    }}
  </div>

  <Loading :loading="loading">
    <div class="flex flex-col gap-[16px]">
      <!-- 已绑定本接入点 -->
      <GroupBlock
        v-if="groups.bound.length"
        v-model:expanded="expanded.bound"
        :count="groups.bound.length"
        :name="$t('已绑定本接入点')"
      >
        <div class="px-[12px]">
          <Checkbox.Group v-model="modelValue">
            <ClusterCheckbox
              v-for="cluster in groups.bound"
              :key="cluster.clusterID"
              :cluster="cluster"
              :disabled="!!(cluster.inUse && unchecking(cluster))"
              :hint="cluster.inUse && unchecking(cluster) ? inUseHint : ''"
              :label="cluster.clusterID || ''"
              :tag="unchecking(cluster) ? $t('保存后解绑') : ''"
            />
          </Checkbox.Group>
        </div>
      </GroupBlock>

      <!-- 未绑定 -->
      <GroupBlock
        v-model:expanded="expanded.unbound"
        :count="groups.unbound.length"
        :name="$t('未绑定')"
      >
        <div
          v-if="!loading && !hasClusters"
          class="px-[12px] py-[16px] text-[12px] text-[#979BA5]"
        >
          {{ $t('空间下暂无可绑定的集群，请确认 BCS 项目中已有非共享集群。') }}
        </div>
        <div
          v-else
          class="px-[12px]"
        >
          <Checkbox.Group v-model="modelValue">
            <ClusterCheckbox
              v-for="cluster in groups.unbound"
              :key="cluster.clusterID"
              :cluster="cluster"
              :label="cluster.clusterID || ''"
              :tag="modelValue.includes(cluster.clusterID || '') ? $t('保存后绑定') : ''"
            />
          </Checkbox.Group>
        </div>
      </GroupBlock>

      <!-- 已绑定其他接入点：默认收起且不可勾选 -->
      <ToggleCard
        v-if="groups.other.length"
        v-model="expanded.other"
        content-class="!mt-[8px] !pt-0"
        header-class="!px-0 !py-[4px]"
        normal-bg-color="#FFFFFF"
        type="normal"
      >
        <template #title>
          <span class="text-[12px] font-700 text-[#313238]">{{ $t('已绑定其他接入点') }}</span>
          <span class="ml-[6px] text-[12px] text-[#979BA5]">{{ groups.other.length }}</span>
          <span class="ml-[12px] text-[12px] text-[#979BA5]">{{ $t('需要先在对应接入点里解绑') }}</span>
        </template>
        <div class="border border-[#DCDEE5] rounded-[2px] divide-y divide-[#F0F1F5] px-[12px]">
          <ClusterCheckbox
            v-for="cluster in groups.other"
            :key="cluster.clusterID"
            :cluster="cluster"
            disabled
            :hint="
              cluster.accessPointName
                ? $t('已绑定「{name}」，需要先在该接入点里取消勾选', { name: cluster.accessPointName })
                : ''
            "
            :suffix="cluster.accessPointName || ''"
          />
        </div>
      </ToggleCard>
    </div>
  </Loading>
</template>

<script setup lang="ts">
  import { computed, reactive } from 'vue';

  import { Checkbox, Loading } from 'bkui-vue';
  import { useI18n } from 'vue-i18n';
  import ToggleCard from '~/components/toggle-card.vue';

  import { groupClustersForPicker } from '../utils';
  import ClusterCheckbox from './cluster-checkbox.vue';
  import GroupBlock from './group-block.vue';

  import type { PolarisClusterOutput } from '~/@types/v1/polaris-access-points';

  const props = defineProps<{
    accessPointId?: string;
    clusters: PolarisClusterOutput[];
    loading?: boolean;
  }>();

  const modelValue = defineModel<string[]>({ default: () => [] });

  const { t } = useI18n();
  const inUseHint = computed(() =>
    t('集群上的环境正被北极星配置使用，不能取消绑定。请先在应用里把这些环境从北极星配置的可用环境中移除。'),
  );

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

  // 供父级快速判断是否存在禁用解绑
  const blockedClusterIDs = computed(() =>
    groups.value.bound.filter(cluster => cluster.inUse).map(cluster => cluster.clusterID),
  );

  defineExpose({ blockedClusterIDs });
</script>
