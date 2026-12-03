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
  <div class="flex flex-col">
    <span
      v-if="!lastConnectivity"
      class="inline-flex items-center gap-[6px] text-[12px] text-[#979BA5]"
    >
      <!-- 状态图标由 StatusDotIcon 统一渲染：正常/异常走状态色圆点，其余走彩色 SVG -->
      <StatusDotIcon
        icon="warning-2"
        :size="12"
      />
      {{ $t('尚未检测') }}
    </span>
    <!-- 正常：第一行「正常」，第二行相对时间（悬停看完整时间） -->
    <template v-else-if="lastConnectivity.ok">
      <span class="inline-flex items-center gap-[2px] text-[12px] text-[#313238]">
        <StatusDotIcon
          icon="normal"
          :size="12"
        />
        {{ $t('正常') }}
      </span>
      <span
        v-if="relativeText"
        v-bk-tooltips="{ content: checkedAtText, placement: 'top' }"
        class="text-[12px] text-[#979BA5] w-fit"
      >
        {{ relativeText }}
      </span>
    </template>
    <!-- 失败：第一行「连接失败 重新检测」，第二行服务端返回的失败原因 -->
    <template v-else>
      <span class="inline-flex items-center gap-[8px] text-[12px] text-[#EA3636]">
        <span class="inline-flex items-center gap-[2px]">
          <StatusDotIcon
            icon="abnormal"
            :size="12"
          />
          {{ $t('连接失败') }}
        </span>
        <!-- 重新检测用文字按钮，悬停说明：只要处理网络或 Token，沿用已保存的信息再测一次 -->
        <Button
          v-bk-tooltips="$t('处理好网络或 Token 后，用已保存的地址和 Token 再连一次')"
          class="!p-0"
          :loading="testing"
          text
          theme="primary"
          @click.stop="handleRetest"
        >
          {{ $t('重新检测') }}
        </Button>
      </span>
      <!-- 原因行展示服务端原始信息；处理建议（含放通端口/检查 Token）收在悬停提示里 -->
      <span
        v-if="failureText"
        v-bk-tooltips="{ content: failureAdvice, placement: 'top', disabled: !failureAdvice }"
        class="min-w-0 text-[12px] text-[#979BA5] overflow-hidden text-ellipsis whitespace-nowrap"
        :title="failureText"
      >
        {{ failureText }}
      </span>
    </template>
  </div>
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue';

  import { Button, Message } from 'bkui-vue';
  import { useI18n } from 'vue-i18n';
  import { PolarisAccessPointsService } from '~/api/modules/v1';
  // 状态图标统一走 StatusDotIcon：正常/异常为状态色圆点，其余回落彩色 SVG
  import StatusDotIcon from '~/components/status-dot-icon.vue';
  import { formatRelativeTimeWithTooltip } from '~/composables/use-time';
  import { useSpaceStore } from '~/stores/space';

  import { getConnectivityAdvice } from '../utils';

  import type { AccessPointOutput } from '~/@types/v1/polaris-access-points';

  const props = defineProps<{
    accessPoint: AccessPointOutput;
  }>();

  const emit = defineEmits<{
    retested: [];
  }>();

  const { t } = useI18n();
  const spaceStore = useSpaceStore();
  const testing = ref(false);

  const lastConnectivity = computed(() => props.accessPoint.lastConnectivity || null);

  // 「x 天前检测」的相对时间与完整时间
  const timeInfo = computed(() =>
    formatRelativeTimeWithTooltip(lastConnectivity.value?.checkedAt, { alwaysRelative: true }),
  );
  const relativeText = computed(() =>
    timeInfo.value.text === '--' ? '' : t('{time}检测', { time: timeInfo.value.text }),
  );
  const checkedAtText = computed(() => timeInfo.value.tooltip);

  // 失败原因优先展示服务端原始信息，缺失时回退到按 reason 生成的文案
  const failureText = computed(() => {
    const info = lastConnectivity.value;
    if (!info || info.ok) return '';
    return info.message || getConnectivityAdvice(info.reason, info.message);
  });
  const failureAdvice = computed(() => {
    const info = lastConnectivity.value;
    if (!info || info.ok) return '';
    return getConnectivityAdvice(info.reason, info.message);
  });

  async function handleRetest() {
    if (testing.value || !props.accessPoint.id) return;
    testing.value = true;
    try {
      const result = await PolarisAccessPointsService.testPolarisAccessPointConnectivity(
        {
          clientHosts: props.accessPoint.clientHosts || [],
          consoleURL: props.accessPoint.consoleURL || '',
          id: props.accessPoint.id,
          workspaceID: spaceStore.currentSpace,
        },
        { interceptorErr: false },
      );
      if (result?.ok) {
        Message({ message: t('连通测试通过'), theme: 'success' });
      } else {
        Message({ message: getConnectivityAdvice(result?.reason, result?.message), theme: 'error' });
      }
      emit('retested');
    } catch (err) {
      console.error('北极星连通测试失败:', err);
      Message({ message: t('连通测试请求失败，请稍后重试'), theme: 'error' });
    } finally {
      testing.value = false;
    }
  }
</script>
