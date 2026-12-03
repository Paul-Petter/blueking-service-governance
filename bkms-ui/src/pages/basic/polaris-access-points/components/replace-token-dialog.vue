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
  <Dialog
    v-model:is-show="visible"
    render-directive="if"
    :title="$t('更换 Token')"
    :width="520"
  >
    <div class="flex flex-col gap-[16px]">
      <div class="px-[16px] py-[12px] bg-[#F5F7FA] text-[12px] leading-[20px] text-[#4D4F56]">
        <div>{{ $t('接入点：{name}', { name: current?.name || '' }) }}</div>
        <div>{{ $t('OpenAPI 地址: {address}', { address: openApiAddress }) }}</div>
      </div>
      <Form
        ref="formRef"
        form-type="vertical"
        :model="formModel"
      >
        <Form.FormItem
          class="mb-[0px]"
          :label="$t('新 Token')"
          property="token"
          required
        >
          <Input
            v-model.trim="formModel.token"
            :placeholder="$t('请输入新的 Token')"
            show-password
            type="password"
          />
        </Form.FormItem>
      </Form>
      <div class="text-[12px] leading-[20px] text-[#979BA5] mt-[-4px]">
        {{
          $t(
            '保存前会用新 Token 做一次连通测试。保存后平台立即改用新 Token，旧 Token 请在北极星控制台确认无调用后再停用。',
          )
        }}
      </div>
      <Alert
        v-if="testResult"
        :theme="testResult.ok ? 'success' : 'error'"
        :title="testResult.ok ? $t('连通测试通过') : getConnectivityAdvice(testResult.reason, testResult.message)"
      />
    </div>
    <template #footer>
      <div class="flex justify-end gap-[8px]">
        <Button
          :loading="saving"
          theme="primary"
          @click="handleSubmit"
        >
          {{ $t('确定') }}
        </Button>
        <Button @click="visible = false">{{ $t('取消') }}</Button>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
  import { computed, reactive, ref, watch } from 'vue';

  import { Alert, Button, Dialog, Form, Input, Message } from 'bkui-vue';
  import { useI18n } from 'vue-i18n';
  import { PolarisAccessPointsService } from '~/api/modules/v1';
  import { usePolarisAccessPointStore } from '~/stores/polaris-access-point';
  import { useSpaceStore } from '~/stores/space';

  import { getConnectivityAdvice, POLARIS_OPEN_API_PORT } from '../utils';

  import type { AccessPointOutput, ConnectivityTestOutput } from '~/@types/v1/polaris-access-points';

  const props = defineProps<{
    /** 要更换 Token 的接入点 */
    accessPoint?: AccessPointOutput;
  }>();

  const emit = defineEmits<{
    confirmed: [];
  }>();

  // 显隐由父级双向绑定，每次打开重置表单与测试结果
  const visible = defineModel<boolean>('isShow', { default: false });

  const { t } = useI18n();
  const spaceStore = useSpaceStore();
  const polarisStore = usePolarisAccessPointStore();

  const saving = ref(false);
  const current = computed(() => props.accessPoint);
  const openApiAddress = computed(() => {
    const host = current.value?.clientHosts?.[0];
    if (!host) return '';
    const hostname = host
      .replace(/^https?:\/\//i, '')
      .split('/')[0]
      .replace(/:\d+$/, '');
    return `http://${hostname}:${POLARIS_OPEN_API_PORT}`;
  });
  const testResult = ref<ConnectivityTestOutput | null>(null);
  const formModel = reactive({ token: '' });

  watch(visible, value => {
    if (!value) return;
    formModel.token = '';
    testResult.value = null;
  });

  async function handleSubmit() {
    if (!current.value?.id) return;
    if (!formModel.token) {
      Message({ message: t('请输入新的 Token'), theme: 'warning' });
      return;
    }
    const workspaceID = spaceStore.currentSpace;
    saving.value = true;
    try {
      // 先用新 Token 做连通测试，通过后才替换
      const result = await PolarisAccessPointsService.testPolarisAccessPointConnectivity(
        {
          clientHosts: current.value.clientHosts || [],
          consoleURL: current.value.consoleURL || '',
          id: current.value.id,
          token: formModel.token,
          workspaceID,
        },
        { interceptorErr: false },
      );
      testResult.value = result || null;
      if (!result?.ok) return;

      await PolarisAccessPointsService.updatePolarisAccessPoint(
        { accessPointID: current.value.id, token: formModel.token, workspaceID },
        { interceptorErr: false },
      );
      await polarisStore.refresh();
      Message({ message: t('Token 已更新'), theme: 'success' });
      visible.value = false;
      emit('confirmed');
    } catch (err) {
      console.error('更换 Token 失败:', err);
      Message({ message: t('更换 Token 失败，请稍后重试'), theme: 'error' });
    } finally {
      saving.value = false;
    }
  }
</script>
