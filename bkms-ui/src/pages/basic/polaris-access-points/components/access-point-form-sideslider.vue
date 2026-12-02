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
    :width="960"
    quick-close
    render-directive="if"
    @closed="handleClosed"
  >
    <template #header>
      <div class="flex items-center gap-[12px]">
        <span>{{ step === 'install' ? $t('安装组件') : isEdit ? $t('编辑接入点') : $t('新建接入点') }}</span>
        <span
          v-if="isEdit || step === 'install'"
          class="text-[14px] text-[#979BA5]"
        >
          {{ accessPoint?.name }}
        </span>
        <!-- 步骤指示 -->
        <div class="ml-auto flex items-center gap-[8px] text-[12px]">
          <span :class="['step', step === 'info' ? 'step-active' : 'step-done']">
            <span class="step-index">1</span>{{ $t('填写接入信息') }}
          </span>
          <span class="text-[#C4C6CC]">→</span>
          <span :class="['step', step === 'install' ? 'step-active' : '']">
            <span class="step-index">2</span>{{ $t('安装组件') }}
          </span>
        </div>
      </div>
    </template>

    <!-- 第一步：填写接入信息 -->
    <AccessInfoForm
      v-if="step === 'info'"
      ref="accessInfoFormRef"
      :access-point="accessPoint"
      :is-edit="isEdit"
      @saved="handleSaved"
      @back="handleClose"
    />
    <!-- 第二步：安装组件 -->
    <InstallComponentsPanel
      v-else
      ref="installPanelRef"
      :access-point="accessPoint!"
      @finished="handleFinish"
    />
  </Sideslider>
</template>

<script setup lang="ts">
  import { computed, ref, watch } from 'vue';

  import { InfoBox, Sideslider } from 'bkui-vue';
  import { useI18n } from 'vue-i18n';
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

  watch(visible, value => {
    if (!value) return;
    mode.value = props.options?.mode ?? 'create';
    accessPoint.value = props.options?.accessPoint;
    step.value = mode.value === 'install' ? 'install' : 'info';
  });

  function handleClose() {
    visible.value = false;
  }

  /** 保存成功后进入安装组件步骤（接入点已有 ID） */
  function handleSaved(saved: AccessPointOutput) {
    accessPoint.value = saved;
    mode.value = 'edit';
    step.value = 'install';
    emit('finished');
  }

  function handleFinish() {
    emit('finished');
    visible.value = false;
  }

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

  async function handleClosed() {
    accessPoint.value = undefined;
    step.value = 'info';
    mode.value = 'create';
    // 关闭后同步一次列表，保证安装进度等状态最新
    await polarisStore.refresh();
  }
</script>

<style lang="postcss" scoped>
  .step {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: #979ba5;

    .step-index {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 16px;
      height: 16px;
      font-size: 10px;
      border-radius: 50%;
      background: #eaebf0;
      color: #979ba5;
    }
  }

  .step-active {
    color: #3a84ff;

    .step-index {
      background: #3a84ff;
      color: #fff;
    }
  }

  .step-done {
    color: #313238;

    .step-index {
      background: #2dcb56;
      color: #fff;
    }
  }
</style>
