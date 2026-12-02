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
  <div class="flex flex-col h-full">
    <div class="flex-1 min-h-0 overflow-y-auto px-[24px] pt-[20px] pb-[16px] flex flex-col gap-[24px]">
      <!-- 接入前准备 -->
      <Alert theme="info">
        <template #title>
          <div class="leading-[20px]">
            {{ $t('接入前请确认已购买腾讯云北极星实例，并准备好实例的控制台访问地址、客户端访问地址与 Token。') }}
            <a
              class="text-[#3A84FF] ml-[4px]"
              href="https://bk.tencent.com/docs/"
              rel="noopener noreferrer"
              target="_blank"
            >
              {{ $t('查看接入文档') }}
              <i class="bkms-icon bkms-icon-jump-link text-[14px]"></i>
            </a>
          </div>
        </template>
      </Alert>

      <Form
        ref="formRef"
        form-type="vertical"
        :model="formModel"
        :rules="formRules"
      >
        <ToggleCard
          class="mb-[24px]"
          :name="$t('基本信息')"
          type="normal"
        >
          <Form.FormItem
            :label="$t('名称')"
            property="name"
            required
          >
            <Input
              v-model.trim="formModel.name"
              :maxlength="64"
              :placeholder="$t('请输入接入点名称，空间内唯一')"
              @blur="validateNameDuplicate"
            />
            <div
              v-if="nameDuplicated"
              class="text-[12px] text-[#EA3636] mt-[4px]"
            >
              {{ $t('接入点名称已被使用，请更换') }}
            </div>
          </Form.FormItem>

          <Form.FormItem
            :label="$t('控制台访问地址')"
            property="consoleURL"
            required
          >
            <Input
              v-model.trim="formModel.consoleURL"
              :placeholder="$t('实例信息中的「控制台访问地址」，如 10.0.0.1:8080')"
            />
            <div class="text-[12px] text-[#979BA5] mt-[4px]">
              {{ $t('实例信息里的「控制台访问地址」。应用北极星配置里点击服务名时就跳转到这里') }}
            </div>
          </Form.FormItem>
        </ToggleCard>

        <Form.FormItem
          :label="$t('客户端访问地址')"
          property="clientHosts"
          required
        >
          <div class="flex flex-col gap-[8px]">
            <div
              v-for="(_, index) in formModel.clientHosts"
              :key="index"
              class="flex items-center gap-[8px] max-w-[560px]"
            >
              <Input
                v-model.trim="formModel.clientHosts[index]"
                :placeholder="$t('IP 或域名，可粘贴带协议或端口的地址')"
              />
              <Button
                v-if="formModel.clientHosts.length > 1"
                text
                theme="danger"
                @click="removeClientHost(index)"
              >
                {{ $t('移除') }}
              </Button>
            </div>
            <Button
              v-if="formModel.clientHosts.length < MAX_CLIENT_HOSTS"
              class="w-fit"
              text
              theme="primary"
              @click="addClientHost"
            >
              + {{ $t('添加地址') }}
            </Button>
            <div class="text-[12px] text-[#979BA5]">
              {{ $t('端口固定：OpenAPI 8090，SDK 8091，无需填写。') }}
            </div>
          </div>
        </Form.FormItem>

        <!-- Token：新建必填，编辑仅展示更新时间并通过「更换 Token」修改 -->
        <Form.FormItem
          v-if="!isEdit"
          :label="$t('Token')"
          property="token"
          required
        >
          <Input
            v-model.trim="formModel.token"
            class="max-w-[560px]"
            :placeholder="$t('腾讯云北极星实例的 Token')"
            show-password
            type="password"
          />
        </Form.FormItem>
        <Form.FormItem
          v-else
          :label="$t('Token')"
        >
          <div class="flex items-center gap-[12px] text-[12px]">
            <span class="text-[#313238]">
              {{ accessPoint?.hasToken ? $t('已配置') : $t('未配置') }}
            </span>
            <span
              class="text-[#3A84FF] cursor-pointer"
              @click="$emit('replace-token')"
            >
              {{ $t('更换 Token') }}
            </span>
          </div>
        </Form.FormItem>
      </Form>

      <!-- 连通测试 -->
      <div class="flex flex-col gap-[8px]">
        <div class="flex items-center gap-[8px]">
          <span class="text-[12px] font-700 text-[#313238]"
            >{{ $t('连通测试') }}<span class="text-[#EA3636]"> *</span></span
          >
          <Button
            :loading="testing"
            @click="handleTest"
          >
            {{ $t('测试连通性') }}
          </Button>
          <span class="text-[12px] text-[#979BA5]">{{ $t('保存前必须通过连通测试') }}</span>
        </div>
        <Alert
          v-if="testResult"
          :theme="testResult.ok ? 'success' : 'error'"
        >
          <template #title>
            <div class="leading-[20px]">
              <template v-if="testResult.ok">
                {{ $t('连通测试通过') }}
                <span class="ml-[8px]">
                  {{
                    testResult.consoleAuth
                      ? $t('服务端已开启客户端鉴权')
                      : $t('服务端未开启客户端鉴权，引入已有服务时无需填写服务 Token')
                  }}
                </span>
              </template>
              <template v-else>
                {{ getConnectivityAdvice(testResult.reason, testResult.message) }}
              </template>
            </div>
          </template>
        </Alert>
      </div>

      <!-- 绑定集群 -->
      <ClusterBindingPicker
        ref="pickerRef"
        v-model="formModel.clusterIDs"
        :access-point-id="accessPoint?.id"
        :clusters="clusters"
        :loading="clustersLoading"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed, reactive, ref, watch } from 'vue';

  import { Alert, Button, Form, Input, Message } from 'bkui-vue';
  import { useI18n } from 'vue-i18n';
  import { PolarisAccessPointsService } from '~/api/modules/v1';
  import ToggleCard from '~/components/toggle-card.vue';
  import { usePolarisAccessPointStore } from '~/stores/polaris-access-point';
  import { useSpaceStore } from '~/stores/space';

  import ClusterBindingPicker from './cluster-binding-picker.vue';
  import {
    getConnectivityAdvice,
    isAccessPointNameDuplicated,
    normalizeClientHosts,
    normalizeConsoleURL,
  } from '../utils';

  import type {
    AccessPointOutput,
    ConnectivityTestOutput,
    PolarisClusterOutput,
  } from '~/@types/v1/polaris-access-points';

  /** 客户端地址数量上限（接口限制 1 ~ 10 个） */
  const MAX_CLIENT_HOSTS = 10;

  const props = defineProps<{
    accessPoint?: AccessPointOutput;
    isEdit?: boolean;
  }>();

  const emit = defineEmits<{
    'replace-token': [];
    saved: [accessPoint: AccessPointOutput];
  }>();

  const { t } = useI18n();
  const spaceStore = useSpaceStore();
  const polarisStore = usePolarisAccessPointStore();

  const formRef = ref();
  const pickerRef = ref<InstanceType<typeof ClusterBindingPicker> | null>(null);

  const clusters = ref<PolarisClusterOutput[]>([]);
  const clustersLoading = ref(false);
  const testing = ref(false);
  const saving = ref(false);
  const nameDuplicated = ref(false);
  const testResult = ref<ConnectivityTestOutput | null>(null);
  /** 连通测试通过时的入参签名，参数变化后需重新测试 */
  const testedSignature = ref('');
  /** 表单初始快照，用于判断是否有未保存改动 */
  const initialSnapshot = ref('');

  const formModel = reactive({
    clientHosts: [''],
    clusterIDs: [] as string[],
    consoleURL: '',
    name: '',
    token: '',
  });

  const formRules = {
    clientHosts: [
      {
        validator: (value: string[]) => {
          const hosts = normalizeClientHosts(value);
          if (!hosts.length) return false;
          return true;
        },
        message: t('请填写至少一个客户端访问地址'),
        trigger: 'blur',
      },
    ],
    consoleURL: [
      { required: true, message: t('请填写控制台访问地址'), trigger: 'blur' },
      {
        validator: (value: string) => /^[\w.-]+(:\d+)?\/?$|^https?:\/\//.test(normalizeConsoleURL(value)),
        message: t('请填写合法的 IP:端口 或域名'),
        trigger: 'blur',
      },
    ],
    name: [{ required: true, message: t('请填写接入点名称'), trigger: 'blur' }],
    token: [{ required: true, message: t('请填写 Token'), trigger: 'blur' }],
  };

  /** 当前填写内容的签名，用于判断连通测试结果是否仍然有效 */
  const testSignature = computed(() =>
    JSON.stringify({
      clientHosts: normalizeClientHosts(formModel.clientHosts),
      consoleURL: normalizeConsoleURL(formModel.consoleURL),
      token: props.isEdit ? '' : formModel.token,
    }),
  );

  const isDirty = computed(() => JSON.stringify(formModel) !== initialSnapshot.value);
  const hasValidTest = computed(() => !!testResult.value?.ok && testedSignature.value === testSignature.value);

  function resetForm() {
    const source = props.accessPoint;
    formModel.name = source?.name || '';
    formModel.consoleURL = source?.consoleURL || '';
    formModel.clientHosts = source?.clientHosts?.length ? [...source.clientHosts] : [''];
    formModel.token = '';
    formModel.clusterIDs = [];
    testResult.value = null;
    testedSignature.value = '';
    nameDuplicated.value = false;
    initialSnapshot.value = JSON.stringify(formModel);
  }

  async function loadClusters() {
    const workspaceID = spaceStore.currentSpace;
    if (!workspaceID) return;
    clustersLoading.value = true;
    try {
      const list = await PolarisAccessPointsService.listPolarisClusters({ workspaceID }, { interceptorErr: false });
      clusters.value = list || [];
      // 编辑时回填当前绑定的集群
      if (props.isEdit && props.accessPoint?.id) {
        formModel.clusterIDs = clusters.value
          .filter(cluster => cluster.accessPointID === props.accessPoint?.id && cluster.clusterID)
          .map(cluster => cluster.clusterID as string);
      }
      initialSnapshot.value = JSON.stringify(formModel);
    } catch (err) {
      console.error('加载集群列表失败:', err);
      clusters.value = [];
    } finally {
      clustersLoading.value = false;
    }
  }

  function addClientHost() {
    if (formModel.clientHosts.length >= MAX_CLIENT_HOSTS) return;
    formModel.clientHosts.push('');
  }

  function removeClientHost(index: number) {
    formModel.clientHosts.splice(index, 1);
  }

  function validateNameDuplicate() {
    nameDuplicated.value = isAccessPointNameDuplicated(
      polarisStore.accessPoints,
      formModel.name,
      props.accessPoint?.id,
    );
    return !nameDuplicated.value;
  }

  /** 执行连通测试；编辑态未填新 Token 时由服务端使用已保存的 Token */
  async function handleTest() {
    if (testing.value) return;
    const hosts = normalizeClientHosts(formModel.clientHosts);
    if (!hosts.length || !formModel.consoleURL) {
      Message({ message: t('请先填写控制台访问地址与客户端访问地址'), theme: 'warning' });
      return;
    }
    testing.value = true;
    const signature = testSignature.value;
    try {
      const result = await PolarisAccessPointsService.testPolarisAccessPointConnectivity(
        {
          clientHosts: hosts,
          consoleURL: normalizeConsoleURL(formModel.consoleURL),
          id: props.accessPoint?.id,
          // 编辑态未填写新 Token 时不传 token 字段，服务端使用已保存的 Token
          ...(props.isEdit && !formModel.token ? {} : { token: formModel.token }),
          workspaceID: spaceStore.currentSpace,
        },
        { interceptorErr: false },
      );
      testResult.value = result || null;
      testedSignature.value = signature;
    } catch (err) {
      console.error('北极星连通测试失败:', err);
      testResult.value = { message: t('连通测试请求失败，请稍后重试'), ok: false };
      testedSignature.value = signature;
    } finally {
      testing.value = false;
    }
  }

  async function handleSubmit() {
    if (saving.value) return;
    const valid = await formRef.value?.validate().catch(() => false);
    if (!valid) return;
    if (!validateNameDuplicate()) return;

    const hosts = normalizeClientHosts(formModel.clientHosts);
    if (!hosts.length) {
      Message({ message: t('请填写至少一个客户端访问地址'), theme: 'warning' });
      return;
    }
    // 保存前必须通过连通测试（地址或 Token 变化后需重新测试）
    if (!hasValidTest.value) {
      Message({ message: t('请先通过连通测试再保存'), theme: 'warning' });
      return;
    }

    const workspaceID = spaceStore.currentSpace;
    saving.value = true;
    try {
      const payload = {
        clientHosts: hosts,
        consoleURL: normalizeConsoleURL(formModel.consoleURL),
        name: formModel.name,
        workspaceID,
      };
      let saved: AccessPointOutput | undefined;
      if (props.isEdit && props.accessPoint?.id) {
        saved = await PolarisAccessPointsService.updatePolarisAccessPoint(
          {
            accessPointID: props.accessPoint.id,
            ...payload,
            ...(formModel.token ? { token: formModel.token } : {}),
          },
          { interceptorErr: false },
        );
      } else {
        saved = await PolarisAccessPointsService.createPolarisAccessPoint(
          { ...payload, token: formModel.token },
          { interceptorErr: false },
        );
      }
      if (!saved?.id) throw new Error('missing access point id');

      // 保存接入点后同步集群绑定（全量替换）
      await PolarisAccessPointsService.replacePolarisAccessPointClusters(
        { accessPointID: saved.id, clusterIDs: formModel.clusterIDs, workspaceID },
        { interceptorErr: false },
      );
      await polarisStore.refresh();
      Message({ message: t('保存成功'), theme: 'success' });
      emit('saved', saved);
    } catch (err) {
      console.error('保存北极星接入点失败:', err);
      Message({ message: t('保存失败，请检查填写内容后重试'), theme: 'error' });
    } finally {
      saving.value = false;
    }
  }

  watch(
    () => props.accessPoint?.id,
    () => {
      resetForm();
    },
    { immediate: true },
  );

  watch(
    () => props.isEdit,
    () => resetForm(),
  );

  resetForm();
  loadClusters();

  defineExpose({
    isDirty: () => isDirty.value,
    saving,
    submit: handleSubmit,
    test: handleTest,
    clusterSelection: pickerRef,
  });
</script>
