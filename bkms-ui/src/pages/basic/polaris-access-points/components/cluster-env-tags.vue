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
  <OverflowTags
    :gap="link ? 8 : 4"
    :tags="envLabels"
  >
    <template #default="{ item, index }">
      <!-- 环境可点击，跳转到对应环境详情；link 模式渲染为蓝色文字链接，默认渲染为浅色标签 -->
      <Tag
        v-if="!link"
        class="!bg-[#F0F5FF] !border-[#F0F5FF] !text-[#3A84FF] cursor-pointer hover:!bg-[#E1ECFF]"
        size="small"
        @click.stop="emit('select', envs[index])"
      >
        {{ item }}
      </Tag>
      <span
        v-else
        class="text-[12px] text-[#3A84FF] cursor-pointer hover:text-[#699DF4] w-fit"
        @click.stop="emit('select', envs[index])"
      >
        {{ item }}
      </span>
    </template>
  </OverflowTags>
</template>

<script setup lang="ts">
  import { computed } from 'vue';

  import { Tag } from 'bkui-vue';
  import OverflowTags from '~/components/overflow-tags.vue';

  import type { PolarisClusterEnvOutput } from '~/@types/v1/polaris-access-points';

  const props = defineProps<{
    /** link 模式渲染为蓝色文字链接（接入点绑定集群浮层），默认渲染为浅色标签 */
    envs: PolarisClusterEnvOutput[];
    link?: boolean;
  }>();

  const emit = defineEmits<{
    select: [env: PolarisClusterEnvOutput];
  }>();

  // 特性环境加后缀区分，避免与同名正式环境混淆
  const envLabels = computed(() => props.envs.map(env => (env.isFeature ? `${env.name}(特性)` : env.name || '')));
</script>
