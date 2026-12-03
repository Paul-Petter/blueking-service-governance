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
  <div>
    <div
      :class="['flex items-center gap-[6px] mb-[8px] select-none', collapsible ? 'cursor-pointer' : '']"
      @click="collapsible && (expanded = !expanded)"
    >
      <span
        v-if="collapsible"
        :class="['inline-flex text-[10px] text-[#979BA5] transition-transform', expanded ? 'rotate-90' : '']"
      >
        ▶
      </span>
      <span class="text-[12px] font-700 text-[#313238]">{{ name }}</span>
      <span class="text-[12px] text-[#979BA5]">{{ count }}</span>
      <span
        v-if="tip"
        class="text-[12px] text-[#979BA5]"
      >
        {{ tip }}
      </span>
    </div>
    <div
      v-show="expanded"
      class="border border-[#DCDEE5] rounded-[2px] divide-y divide-[#F0F1F5]"
    >
      <slot></slot>
    </div>
  </div>
</template>

<script setup lang="ts">
  withDefaults(
    defineProps<{
      collapsible?: boolean;
      count: number;
      name: string;
      tip?: string;
    }>(),
    { collapsible: false, tip: '' },
  );

  const expanded = defineModel<boolean>('expanded', { default: true });
</script>
