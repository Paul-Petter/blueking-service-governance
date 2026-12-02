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
    :title="row?.accessPointID ? $t('更换北极星接入点') : $t('绑定北极星接入点')"
    :width="560"
    render-directive="if"
  >
    <div class="flex flex-col gap-[12px]">
      <div class="flex items-center gap-[8px] text-[12px]">
        <span class="text-[#979BA5]">{{ $t('集群') }}</span>
        <span class="text-[#313238]">{{ row?.clusterName }}</span>
        <span class="text-[#979BA5]">{{ row?.clusterID }}</span>
      </div>
      <Alert
        v-if="row?.inUse"
        theme="warning"
        :title="$t('集群上有环境正被北极星配置使用，不能更换或解绑接入点，请先解除相关配置。')"
      />
      <Form
        form-type="vertical"
        :model="formModel"
      >
        <Form.FormItem
          :label="$t('北极星接入点')"
          property="accessPointID"
          required
        >
          <Select
            v-model="formModel.accessPointID"
            :disabled="row?.inUse"
            :placeholder="$t('请选择接入点')"
          >
            <Select.Option
              v-for="item in accessPoints"
              :key="item.id"
              :id="item.id || ''"
              :name="item.name || ''"
            />
          </Select>
        </Form.FormItem>
      </Form>
      <div class="text-[12px] text-[#979BA5]">
        {{ $t('绑定后需要为集群安装 bcs-polaris-operator 组件，集群上的环境才能使用北极星。') }}
      </div>
    </div>
    <template #footer>
      <div class="flex justify-end gap-[8px]">
        <Button @click="visible = false">{{ $t('取消') }}</Button>
        <Button
          :disabled="!formModel.accessPointID || row?.inUse"
          :loading="saving"
          theme="primary"
          @click="handleSubmit"
        >
          {{ $t('确定') }}
        </Button>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
  import { computed, reactive, ref } from 'vue';

  import { Alert, Button, Dialog, Form, Message, Select } from 'bkui-vue';
  import { useI18n } from 'vue-i18n';
  import { PolarisAccessPointsService } from '~/api/modules/v1';
  import { usePolarisAccessPointStore } from '~/stores/polaris-access-point';
  import { useSpaceStore } from '~/stores/space';

  import type { ClusterBindingRow } from '../utils';

  const emit = defineEmits<{
    /** 绑定或更换成功，回传集群 ID 与接入点 ID */
    bound: [clusterID: string, accessPointID: string];
  }>();

  const { t } = useI18n();
  const spaceStore = useSpaceStore();
  const polarisStore = usePolarisAccessPointStore();

  const visible = ref(false);
  const saving = ref(false);
  const row = ref<ClusterBindingRow>();
  const formModel = reactive({ accessPointID: '' });

  const accessPoints = computed(() => polarisStore.accessPoints);

  function open(target: ClusterBindingRow) {
    row.value = target;
    formModel.accessPointID = target.accessPointID || '';
    visible.value = true;
  }

  async function handleSubmit() {
    if (!row.value || !formModel.accessPointID) return;
    saving.value = true;
    try {
      await PolarisAccessPointsService.bindPolarisCluster(
        {
          accessPointID: formModel.accessPointID,
          clusterID: row.value.clusterID,
          workspaceID: spaceStore.currentSpace,
        },
        { interceptorErr: false },
      );
      await polarisStore.refresh();
      Message({ message: t('绑定成功'), theme: 'success' });
      visible.value = false;
      emit('bound', row.value.clusterID, formModel.accessPointID);
    } catch (err) {
      console.error('绑定北极星接入点失败:', err);
      // 后端在集群被北极星配置使用时返回 POLARIS_CLUSTER_IN_USE
      Message({
        message: t('绑定失败：集群上有环境正被北极星配置使用，请先解除相关配置'),
        theme: 'error',
      });
    } finally {
      saving.value = false;
    }
  }

  defineExpose({ open });
</script>
