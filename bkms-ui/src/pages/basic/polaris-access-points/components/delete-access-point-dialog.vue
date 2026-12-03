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
 - either express or implied. See the License for the specific language governing permissions
 - and limitations under the License.
 -
 - We undertake not to change the open source license (MIT license) applicable
 - to the current version of the project delivered to anyone in the future.
-->

<script setup lang="ts">
  import { computed, h, ref, watch } from 'vue';

  import { InfoBox, Message } from 'bkui-vue';
  import { useI18n } from 'vue-i18n';
  import { PolarisAccessPointsService } from '~/api/modules/v1';
  import SvgIcon from '~/components/svg-icon.vue';
  import { usePolarisAccessPointStore } from '~/stores/polaris-access-point';
  import { useSpaceStore } from '~/stores/space';

  import { getBoundClusters } from '../utils';

  import type { AccessPointOutput, PolarisClusterOutput } from '~/@types/v1/polaris-access-points';

  const props = defineProps<{
    /** 要删除的接入点 */
    accessPoint?: AccessPointOutput;
  }>();

  const emit = defineEmits<{
    deleted: [];
    edit: [accessPoint: AccessPointOutput];
  }>();

  // 显隐由父级双向绑定，打开时加载绑定集群决定弹窗形态
  const visible = defineModel<boolean>('isShow', { default: false });

  const { t } = useI18n();
  const spaceStore = useSpaceStore();
  const polarisStore = usePolarisAccessPointStore();

  const deleting = ref(false);
  const current = computed(() => props.accessPoint);
  const clusters = ref<PolarisClusterOutput[]>([]);

  /** 仍需先解绑的集群 */
  const boundClusters = computed(() => getBoundClusters(clusters.value, current.value?.id));

  watch(visible, async value => {
    if (!value) return;
    clusters.value = [];
    try {
      const list = await PolarisAccessPointsService.listPolarisClusters(
        { workspaceID: spaceStore.currentSpace },
        { interceptorErr: false },
      );
      clusters.value = list || [];
    } catch (err) {
      console.error('加载集群列表失败:', err);
    }
    if (!visible.value) return;
    if (boundClusters.value.length) showBoundInfoBox();
    else showDeleteInfoBox();
  });

  function close() {
    visible.value = false;
  }

  async function handleDelete() {
    if (!current.value?.id || boundClusters.value.length || deleting.value) return;
    deleting.value = true;
    try {
      await PolarisAccessPointsService.deletePolarisAccessPoint(
        { accessPointID: current.value.id, workspaceID: spaceStore.currentSpace },
        { interceptorErr: false },
      );
      await polarisStore.refresh();
      Message({ message: t('删除成功'), theme: 'success' });
      close();
      emit('deleted');
    } catch (err) {
      console.error('删除接入点失败:', err);
      Message({ message: t('删除失败，接入点可能仍被集群或北极星配置使用'), theme: 'error' });
    } finally {
      deleting.value = false;
    }
  }

  function renderWarningTitle(title: string) {
    return h('div', { class: 'polaris-delete-warning-title' }, [
      h(SvgIcon, {
        class: 'polaris-delete-warning-svg',
        height: 42,
        icon: 'bkms-icon-tishi',
        width: 42,
      }),
      h('div', { class: 'polaris-delete-warning-title-text' }, title),
    ]);
  }

  /** 仍绑定集群：阻断弹窗，引导去编辑解绑 */
  function showBoundInfoBox() {
    InfoBox({
      width: 520,
      extCls: 'polaris-delete-block-infobox',
      title: renderWarningTitle(t('接入点仍绑定着集群，暂不能删除')),
      content: h('div', { class: 'text-[14px] leading-[22px] text-[#4D4F56]' }, [
        h('div', { class: 'mb-[12px]' }, t('请先编辑该接入点，在「绑定集群」里取消勾选以下集群：')),
        h(
          'div',
          { class: 'border border-[#DCDEE5] rounded-[2px] divide-y divide-[#F0F1F5]' },
          boundClusters.value.map((cluster, index) =>
            h(
              'div',
              {
                key: cluster.clusterID,
                class: ['flex items-center px-[12px] py-[8px] text-[12px]', index % 2 === 1 ? 'bg-[#FAFBFD]' : ''],
              },
              `${cluster.clusterID} ${cluster.clusterName || ''}`,
            ),
          ),
        ),
      ]),
      headerAlign: 'center',
      contentAlign: 'left',
      footerAlign: 'center',
      confirmText: t('去编辑'),
      cancelText: t('取消'),
      onConfirm: () => {
        close();
        if (current.value) emit('edit', current.value);
      },
      onCancel: close,
      onClose: close,
    });
  }

  /** 无绑定集群：居中确认弹窗 */
  function showDeleteInfoBox() {
    InfoBox({
      width: 520,
      title: t('确认删除接入点「{name}」？', { name: current.value?.name || '' }),
      content: t('当前没有集群绑定接入点，删除后不影响已部署的应用。'),
      headerAlign: 'center',
      contentAlign: 'center',
      footerAlign: 'center',
      confirmButtonTheme: 'danger',
      confirmText: t('删除'),
      cancelText: t('取消'),
      onConfirm: () => handleDelete(),
      onCancel: close,
      onClose: close,
    });
  }
</script>

<style lang="postcss">
  .polaris-delete-block-infobox {
    .bk-infobox-title {
      margin-top: 0;
    }

    .polaris-delete-warning-title {
      display: flex;
      flex-direction: column;
      align-items: center;
    }

    .polaris-delete-warning-svg {
      color: #f5a623;
    }

    .polaris-delete-warning-title-text {
      margin-top: 16px;
    }
  }
</style>
