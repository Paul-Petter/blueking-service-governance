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
  <div
    v-bk-tooltips="{ content: hint, disabled: !hint, placement: 'bottom' }"
    :class="[
      'flex items-center gap-[8px] py-[6px] min-w-0',
      disabled ? 'opacity-60' : '',
      hint ? 'cursor-not-allowed' : '',
    ]"
  >
    <Checkbox
      :disabled="disabled"
      :label="label"
      :model-value="checked"
      @change="(value: boolean) => emit('update:checked', !!value)"
    />
    <div class="flex items-center gap-[8px] min-w-0 flex-1">
      <span class="text-[12px] text-[#313238] truncate">{{ cluster.clusterName || cluster.clusterID }}</span>
      <span class="text-[12px] text-[#979BA5] shrink-0">{{ cluster.clusterID }}</span>
      <ClusterEnvTags
        v-if="cluster.envs?.length"
        class="max-w-[280px]"
        :envs="cluster.envs"
      />
      <Tag
        v-if="tag"
        class="shrink-0"
        size="small"
      >
        {{ tag }}
      </Tag>
    </div>
    <span
      v-if="suffix"
      class="text-[12px] text-[#979BA5] shrink-0"
    >
      {{ suffix }}
    </span>
  </div>
</template>

<script setup lang="ts">
  import { Checkbox, Tag } from 'bkui-vue';

  import ClusterEnvTags from './cluster-env-tags.vue';

  import type { PolarisClusterOutput } from '~/@types/v1/polaris-access-points';

  withDefaults(
    defineProps<{
      checked?: boolean;
      /** 已绑定其他接入点：勾选框始终不选中但仍展示 */
      checkedVisible?: boolean;
      cluster: PolarisClusterOutput;
      disabled?: boolean;
      hint?: string;
      /** CheckboxGroup 中该选项对应的值 */
      label?: string;
      suffix?: string;
      tag?: string;
    }>(),
    {
      checked: false,
      disabled: false,
      hint: '',
      label: '',
      suffix: '',
      tag: '',
      checkedVisible: false,
    },
  );

  const emit = defineEmits<{
    'update:checked': [value: boolean];
  }>();
</script>
