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
  <Form
    ref="formRef"
    form-type="vertical"
    :model="innerFormData"
    :rules="formRules"
  >
    <Alert
      v-if="accessPointMissing"
      class="mb-[12px]"
      theme="warning"
      :title="$t('所在集群未绑定北极星接入点，无法生成安装参数，请先在空间设置中完成绑定。')"
    />
    <Alert
      v-else-if="staleAccessPoint"
      class="mb-[12px]"
      theme="warning"
      :title="
        $t('集群当前连接的接入点（{current}）与绑定关系（{bound}）不一致，安装后将按绑定关系重新下发参数。', {
          bound: accessPointName,
          current: currentAccessPointName,
        })
      "
    />

    <div class="flex items-start gap-[16px]">
      <Form.FormItem
        class="flex-1"
        :label="$t('命名空间')"
        property="namespace"
      >
        <Input
          v-model="innerFormData.namespace"
          disabled
          placeholder="bcs-system"
        />
      </Form.FormItem>
      <Form.FormItem
        class="flex-1"
        :label="$t('Chart 版本')"
        property="chartVersion"
        required
      >
        <Select
          v-model="innerFormData.chartVersion"
          filterable
          :list="chartVersionOptions"
          :placeholder="$t('请选择Chart版本')"
        />
      </Form.FormItem>
    </div>

    <!-- 安装参数（只读，由接入点生成） -->
    <Form.FormItem :label="$t('安装参数')">
      <div class="w-full bg-[#F5F7FA] rounded-[2px] px-[12px] py-[8px] flex flex-col gap-[4px] text-[12px]">
        <span class="text-[#4D4F56]">{{ $t('服务端地址') }}：{{ serverAddress || '--' }}</span>
        <span class="text-[#4D4F56]">{{ $t('OpenAPI 地址') }}：{{ openAPIAddress || '--' }}</span>
        <span class="text-[#4D4F56]">{{ $t('Token') }}：{{ hasToken ? $t('已配置') : $t('未配置') }}</span>
      </div>
    </Form.FormItem>
  </Form>
</template>

<script setup lang="ts">
  import { computed, reactive, ref, watch } from 'vue';

  import { Alert, Form, Input, Select } from 'bkui-vue';
  import { useI18n } from 'vue-i18n';
  import { ClusterAddonInfoOutput } from '~/@types/v1/cluster-addon';
  import { usePolarisAccessPointStore } from '~/stores/polaris-access-point';

  import { normalizeClientHosts, parseValuesYaml, toOpenAPIAddress, toSDKAddress } from '../../../basic/polaris-access-points/utils';

  interface FormDataOutput {
    chartVersion: string;
    namespace: string;
    values: Record<string, unknown>;
  }

  interface Props {
    addonInfo?: ClusterAddonInfoOutput | null;
    /** 期望 values 由父级按接入点生成后传入 */
    expectedValues?: Record<string, unknown>;
    formData?: FormDataOutput | null;
    isUpdate?: boolean;
  }

  const props = withDefaults(defineProps<Props>(), {
    addonInfo: null,
    expectedValues: undefined,
    formData: null,
    isUpdate: false,
  });

  const emit = defineEmits<{
    'update:formData': [value: FormDataOutput];
  }>();

  defineExpose({ validate });

  const { t } = useI18n();
  const polarisStore = usePolarisAccessPointStore();

  const formRef = ref();
  const innerFormData = reactive<FormDataOutput>({
    chartVersion: '',
    namespace: 'bcs-system',
    values: {},
  });

  const chartVersionOptions = computed(() =>
    (props.addonInfo?.chartInfo?.availableVersions || []).map(version => ({ label: version, value: version })),
  );

  const formRules = {
    chartVersion: [{ required: true, message: () => t('请选择Chart版本'), trigger: 'change' }],
  };

  /** 期望 values 中记录的接入点信息（由空间设置生成，不含 Token） */
  const expectedMeta = computed(() => {
    const values = (props.expectedValues || {}) as Record<string, unknown>;
    return {
      accessPointID: (values.accessPointID as string) || '',
      accessPointName: (values.accessPointName as string) || '',
      clientHosts: (values.clientHosts as string[]) || [],
      hasToken: !!values.hasToken,
    };
  });

  /** 已安装 values 中记录的实际连接接入点 */
  const installedAccessPointID = computed(() => {
    const values = parseValuesYaml(props.addonInfo?.installInfo?.currentValues);
    return (values.accessPointID as string) || '';
  });

  const accessPointMissing = computed(() => !expectedMeta.value.accessPointID);
  const staleAccessPoint = computed(
    () =>
      !!expectedMeta.value.accessPointID
      && !!installedAccessPointID.value
      && installedAccessPointID.value !== expectedMeta.value.accessPointID,
  );
  const currentAccessPointName = computed(
    () => polarisStore.getAccessPointName(installedAccessPointID.value) || installedAccessPointID.value,
  );
  const accessPointName = computed(() => expectedMeta.value.accessPointName);

  const serverAddress = computed(() => toSDKAddress(normalizeClientHosts(expectedMeta.value.clientHosts)[0] || ''));
  const openAPIAddress = computed(() => toOpenAPIAddress(normalizeClientHosts(expectedMeta.value.clientHosts)[0] || ''));
  const hasToken = computed(() => expectedMeta.value.hasToken);

  /** 期望 values：交给后端以 currentValues 为基线覆盖 */
  function buildValues(): Record<string, unknown> {
    if (!expectedMeta.value.accessPointID) return {};
    return {
      accessPointID: expectedMeta.value.accessPointID,
      args: [
        { name: 'serverAddress', value: serverAddress.value },
        { name: 'openAPI', value: openAPIAddress.value },
      ],
    };
  }

  watch(
    () => props.addonInfo,
    addonInfo => {
      if (addonInfo) {
        innerFormData.chartVersion = props.isUpdate
          ? addonInfo.installInfo?.currentChartVersion || ''
          : addonInfo.chartInfo?.defaultChartVersion || '';
        innerFormData.namespace = addonInfo.installInfo?.namespace || 'bcs-system';
      }
      innerFormData.values = buildValues();
      emitFormData();
    },
    { immediate: true },
  );

  watch(
    () => [innerFormData.chartVersion, innerFormData.namespace, expectedMeta.value.accessPointID],
    () => {
      innerFormData.values = buildValues();
      emitFormData();
    },
  );

  function emitFormData() {
    emit('update:formData', { ...innerFormData });
  }

  async function validate() {
    await formRef.value?.validate?.();
  }
</script>
