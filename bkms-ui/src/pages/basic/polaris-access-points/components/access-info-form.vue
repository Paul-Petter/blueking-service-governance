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
            {{ $t('接入前需要在腾讯云准备好北极星实例的访问地址、放通网络，并为 bkms 创建 Token。') }}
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
          class="mb-[16px]"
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
            />
          </Form.FormItem>

          <Form.FormItem
            class="mb-[0px]"
            :label="$t('控制台访问地址')"
            property="consoleURL"
            required
          >
            <Input
              v-model.trim="formModel.consoleURL"
              :placeholder="$t('实例信息中的「控制台访问地址」，如 10.0.0.1:8080')"
            />
            <div class="text-[12px] text-[#979BA5] mt-[4px] leading-[20px]">
              {{ $t('实例信息里的「控制台访问地址」。应用北极星配置里点击服务名时就跳转到这里') }}
            </div>
          </Form.FormItem>
        </ToggleCard>

        <ToggleCard
          class="mb-[16px]"
          :name="$t('连接信息')"
          type="normal"
        >
          <Form.FormItem
            :label="$t('客户端访问地址')"
            property="clientHosts"
            required
          >
            <TagInput
              v-model="formModel.clientHosts"
              allow-create
              clearable
              has-delete-icon
              :max-data="MAX_CLIENT_HOSTS"
              :paste-fn="handleClientHostsPaste"
              :placeholder="$t('输入地址后回车，可添加多个')"
            />
            <div class="text-[12px] text-[#979BA5] mt-[4px] leading-[20px]">
              {{
                $t('实例信息里的「客户端访问地址」，生产环境建议使用内网地址。跨域多可用区实例可以添加多个地域的地址')
              }}
            </div>
          </Form.FormItem>

          <Form.FormItem
            :label="$t('Token')"
            property="token"
            :required="!isEdit"
          >
            <div
              v-if="isEdit"
              class="flex flex-wrap items-center gap-x-[12px] gap-y-[4px] h-[32px] text-[12px] text-[#979BA5]"
            >
              <template v-if="accessPoint?.hasToken">
                <span class="text-[#4D4F56]">••••••</span>
                <span v-bk-tooltips="{ content: tokenUpdatedAt.tooltip, placement: 'top' }">
                  {{ tokenUpdatedAt.text }}{{ $t('更新') }}
                </span>
                <span>{{ $t('如需更换，请在列表中点击「更换 Token」') }}</span>
              </template>
              <span
                v-else
                class="text-[#979BA5]"
                >{{ $t('未配置') }}</span
              >
            </div>
            <Input
              v-else
              v-model.trim="formModel.token"
              :placeholder="$t('腾讯云北极星实例的 Token')"
              show-password
              type="password"
            />
          </Form.FormItem>

          <Button
            :loading="testing"
            outline
            theme="primary"
            @click="handleTest"
          >
            {{ $t('连接测试') }}
          </Button>

          <Alert
            v-if="testResult"
            class="mt-[8px]"
            show-icon
            :theme="testResult.ok ? 'success' : 'error'"
          >
            <template #title>
              <div class="leading-[20px]">
                <template v-if="testResult.ok">
                  <div v-if="testResult.version">
                    {{ $t('连接成功，北极星版本 {version}', { version: testResult.version }) }}
                  </div>
                  <div v-else>{{ $t('连接成功') }}</div>
                  <div
                    v-if="testResult.namespaces?.length"
                    class="mt-[4px]"
                  >
                    {{ $t('命名空间') }}：{{ testResult.namespaces.join('、') }}
                  </div>
                  <div class="mt-[4px]">
                    {{ testResult.consoleAuth ? $t('客户端鉴权已开启') : $t('客户端鉴权未开启') }}
                    <a
                      class="text-[#3A84FF] cursor-pointer"
                      href="https://cloud.tencent.com/document/product/1364/70436"
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      {{ $t('了解客户端鉴权') }}
                      <i class="bkms-icon bkms-icon-jump-link" />
                    </a>
                  </div>
                </template>
                <template v-else>
                  {{ getConnectivityAdvice(testResult.reason, testResult.message) }}
                </template>
              </div>
            </template>
          </Alert>
        </ToggleCard>

        <ToggleCard
          :name="$t('绑定集群')"
          type="normal"
        >
          <ClusterBindingPicker
            ref="pickerRef"
            v-model="formModel.clusterIDs"
            :access-point-id="accessPoint?.id"
            :clusters="clusters"
            :loading="clustersLoading"
          />
        </ToggleCard>
      </Form>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed, reactive, ref, watch } from 'vue';

  import { Alert, Button, Form, Input, Message, TagInput } from 'bkui-vue';
  import { useI18n } from 'vue-i18n';
  import { PolarisAccessPointsService } from '~/api/modules/v1';
  import ToggleCard from '~/components/toggle-card.vue';
  import { formatCoarseRelativeTime } from '~/composables/use-time';
  import { usePolarisAccessPointStore } from '~/stores/polaris-access-point';
  import { useSpaceStore } from '~/stores/space';

  import {
    getConnectivityAdvice,
    isAccessPointNameDuplicated,
    normalizeClientHost,
    normalizeClientHosts,
    normalizeConsoleURL,
  } from '../utils';
  import ClusterBindingPicker from './cluster-binding-picker.vue';

  import type {
    AccessPointOutput,
    ConnectivityTestOutput,
    PolarisClusterOutput,
  } from '~/@types/v1/polaris-access-points';

  /** 客户端地址数量上限（接口限制 1 ~ 10 个） */
  const MAX_CLIENT_HOSTS = 10;

  /** 连通测试结果；version 为服务端扩展字段 */
  type TestResult = ConnectivityTestOutput & { version?: string };

  const props = defineProps<{
    accessPoint?: AccessPointOutput;
    isEdit?: boolean;
  }>();

  const emit = defineEmits<{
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
  const testResult = ref<null | TestResult>(null);
  /** 连通测试通过时的入参签名，参数变化后需重新测试 */
  const testedSignature = ref('');
  /** 表单初始快照，用于判断是否有未保存改动 */
  const initialSnapshot = ref('');

  const formModel = reactive({
    clientHosts: [] as string[],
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
    name: [
      { required: true, message: t('请填写接入点名称'), trigger: 'blur' },
      {
        validator: (value: string) =>
          !isAccessPointNameDuplicated(polarisStore.accessPoints, value, props.accessPoint?.id),
        message: t('接入点名称已被使用，请更换'),
        trigger: 'blur',
      },
    ],
    // 编辑态 Token 只读展示、由「更换 Token」弹窗单独维护，无需在此校验
    token: [
      {
        validator: (value: string) => props.isEdit || !!value?.trim(),
        message: t('请填写 Token'),
        trigger: 'blur',
      },
    ],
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
  const tokenUpdatedAt = computed(() => formatCoarseRelativeTime(props.accessPoint?.updatedAt));

  /** TagInput 粘贴解析：支持逗号、分号、换行、空格分隔，并规范化地址 */
  function handleClientHostsPaste(value: string) {
    return value
      .split(/[,;\n\r\t ]+/)
      .map(normalizeClientHost)
      .filter(Boolean)
      .map(host => ({ id: host, name: host }));
  }

  async function handleSubmit() {
    if (saving.value) return;
    const valid = await formRef.value?.validate().catch(() => false);
    if (!valid) return;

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

  function resetForm() {
    const source = props.accessPoint;
    formModel.name = source?.name || '';
    formModel.consoleURL = source?.consoleURL || '';
    formModel.clientHosts = source?.clientHosts?.length ? [...source.clientHosts] : [];
    formModel.token = '';
    formModel.clusterIDs = [];
    testResult.value = null;
    testedSignature.value = '';
    initialSnapshot.value = JSON.stringify(formModel);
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
