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
  <Sideslider
    v-model:is-show="visible"
    :before-close="handleBeforeClose"
    quick-close
    render-directive="if"
    :width="740"
    @closed="handleClosed"
  >
    <template #header>
      <DividerHeader
        :show-divider="!!accessPoint?.name"
        :title="formTitle"
        :title-size="16"
      >
        <span class="truncate">{{ accessPoint?.name }}</span>
      </DividerHeader>
    </template>

    <div class="flex flex-col h-full">
      <Steps
        class="w-[480px] shrink-0 pt-[24px] mx-auto"
        :cur-step="curStep"
        line-type="solid"
        :steps="stepOptions"
      />
      <div class="flex-1 min-h-0">
        <!-- 第一步：填写接入信息 -->
        <AccessInfoForm
          v-if="step === 'info'"
          ref="accessInfoFormRef"
          :access-point="accessPoint"
          :is-edit="isEdit"
          @saved="handleSaved"
        />
        <!-- 第二步：安装组件 -->
        <InstallComponentsPanel
          v-else
          ref="installPanelRef"
          :access-point="accessPoint!"
          @finished="handleFinish"
        />
      </div>
    </div>

    <template #footer>
      <div
        v-if="step === 'info'"
        class="flex items-center gap-[8px]"
      >
        <Button
          :loading="accessInfoFormRef?.saving"
          theme="primary"
          @click="accessInfoFormRef?.submit()"
        >
          {{ $t('保存，下一步') }}
        </Button>
        <Button @click="handleClose">{{ $t('取消') }}</Button>
      </div>
      <div
        v-else
        class="flex items-center gap-[8px]"
      >
        <template v-if="installPanelRef?.hasClusters">
          <span class="text-[12px] text-[#979BA5] mr-auto">
            {{ $t('关闭侧栏不会中断安装，可在「集群绑定」中查看进度。') }}
          </span>
          <Button
            v-if="(installPanelRef?.pendingRows.length ?? 0) > 1"
            :loading="installPanelRef?.installing"
            @click="installPanelRef?.installAll()"
          >
            {{ $t('全部安装') }}
          </Button>
        </template>
        <Button
          v-else
          @click="step = 'info'"
        >
          {{ $t('上一步') }}
        </Button>
        <Button
          theme="primary"
          @click="handleFinish"
        >
          {{ $t('完成') }}
        </Button>
      </div>
    </template>
  </Sideslider>
</template>

<script setup lang="ts">
  import { computed, ref, watch } from 'vue';

  import { Button, InfoBox, Sideslider, Steps } from 'bkui-vue';
  import { useI18n } from 'vue-i18n';
  import DividerHeader from '~/components/divider-header.vue';
  import { usePolarisAccessPointStore } from '~/stores/polaris-access-point';

  import AccessInfoForm from './access-info-form.vue';
  import InstallComponentsPanel from './install-components-panel.vue';

  import type { AccessPointFormOptions } from '../utils';
  import type { AccessPointOutput } from '~/@types/v1/polaris-access-points';

  type Step = 'info' | 'install';

  const props = defineProps<{
    /** 打开时使用的接入点与场景，由父级在打开前写入 */
    options?: AccessPointFormOptions;
  }>();

  const emit = defineEmits<{
    /** 保存或安装完成，父级刷新列表 */
    finished: [];
  }>();

  // 显隐由父级双向绑定，打开时按 options 初始化内部状态
  const visible = defineModel<boolean>('isShow', { default: false });

  const { t } = useI18n();
  const polarisStore = usePolarisAccessPointStore();

  const step = ref<Step>('info');
  const mode = ref<AccessPointFormOptions['mode']>('create');
  const accessPoint = ref<AccessPointOutput | undefined>();

  const accessInfoFormRef = ref<InstanceType<typeof AccessInfoForm> | null>(null);
  const installPanelRef = ref<InstanceType<typeof InstallComponentsPanel> | null>(null);

  const isEdit = computed(() => mode.value === 'edit');
  const formTitle = computed(() => (isEdit.value ? t('编辑北极星接入点') : t('新建北极星接入点')));
  const curStep = computed(() => (step.value === 'info' ? 1 : 2));
  const stepOptions = computed(() => [{ title: t('填写接入信息') }, { title: t('安装组件') }]);

  watch(visible, value => {
    if (!value) return;
    mode.value = props.options?.mode ?? 'create';
    accessPoint.value = props.options?.accessPoint;
    step.value = mode.value === 'install' ? 'install' : 'info';
  });

  /** 关闭前确认：表单有改动时提示 */
  async function handleBeforeClose() {
    if (step.value === 'install') return true;
    if (!accessInfoFormRef.value?.isDirty()) return true;
    return new Promise<boolean>(resolve => {
      let settled = false;
      const finish = (value: boolean) => {
        if (settled) return;
        settled = true;
        resolve(value);
      };
      InfoBox({
        title: t('确认离开当前页？'),
        content: t('离开将会导致未保存信息丢失，确认离开？'),
        confirmText: t('离开'),
        cancelText: t('继续编辑'),
        headerAlign: 'center',
        footerAlign: 'center',
        onConfirm: () => finish(true),
        onCancel: () => finish(false),
        onClose: () => finish(false),
      });
    });
  }

  function handleClose() {
    visible.value = false;
  }

  async function handleClosed() {
    accessPoint.value = undefined;
    step.value = 'info';
    mode.value = 'create';
    // 关闭后同步一次列表，保证安装进度等状态最新
    await polarisStore.refresh();
  }

  function handleFinish() {
    emit('finished');
    visible.value = false;
  }

  /** 保存成功后进入安装组件步骤（接入点已有 ID） */
  function handleSaved(saved: AccessPointOutput) {
    accessPoint.value = saved;
    mode.value = 'edit';
    step.value = 'install';
    emit('finished');
  }
</script>
