/*
 * TencentBlueKing is pleased to support the open source community by making
 * 蓝鲸智云 - 服务治理 (BlueKing Service Governance) available.
 * Copyright (C) Tencent. All rights reserved.
 * Licensed under the MIT License (the "License"); you may not use this file except
 * in compliance with the License. You may obtain a copy of the License at
 *
 *  http://opensource.org/licenses/MIT
 *
 * Unless required by applicable law or agreed to in writing, software distributed under
 * the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND,
 * either express or implied. See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * We undertake not to change the open source license (MIT license) applicable
 * to the current version of the project delivered to anyone in the future.
 */

import { computed, onBeforeUnmount, ref } from 'vue';

import { ClusterAddonService, PolarisAccessPointsService } from '~/api/modules/v1';
import { useSpaceStore } from '~/stores/space';

import { deriveOperatorStatus, mergePolarisOperatorValues, POLARIS_OPERATOR_ADDON_NAME } from '../utils';

import type { ClusterAddonInfoOutput } from '~/@types/v1/cluster-addon';
import type { PolarisOperatorValuesOutput } from '~/@types/v1/polaris-access-points';
import type { PolarisOperatorStatus } from '../utils';

/** 安装中状态的轮询间隔 */
const POLL_INTERVAL = 3000;
/** 轮询上限，避免异常任务长期占用（安装超时由后端状态体现） */
const POLL_MAX_DURATION = 5 * 60 * 1000;

/** 单个集群的安装行 */
export interface InstallClusterRow {
  /** 可选 Chart 版本 */
  availableVersions: string[];
  /** 集群 ID */
  clusterID: string;
  /** 集群名称 */
  clusterName: string;
  /** 已安装的 Chart 版本 */
  currentChartVersion?: string;
  /** 实际连接的接入点 ID（与绑定不一致时提示需要更新） */
  currentAccessPointID?: string;
  /** 已安装的 values（YAML） */
  currentValues?: string;
  /** 期望 values（由接入点推导，不含 Token） */
  expectedValues?: Record<string, unknown>;
  /** 已安装的命名空间 */
  installedNamespace?: string;
  /** 插件信息是否加载完成 */
  loaded: boolean;
  /** 命名空间（只读） */
  namespace: string;
  /** 选中的 Chart 版本 */
  selectedVersion: string;
  /** operator 状态 */
  status: PolarisOperatorStatus;
}

/**
 * 安装 / 更新 bcs-polaris-operator。
 * 安装参数由「已安装 values + 接入点推导的期望 values」合并得到，与后端约定一致。
 */
export function useAccessPointInstall() {
  const spaceStore = useSpaceStore();

  const rows = ref<InstallClusterRow[]>([]);
  const loading = ref(false);
  /** 正在安装的集群 ID 集合，用于按钮 loading 与轮询判定 */
  const installingClusterIDs = ref<Set<string>>(new Set());

  let pollTimer: ReturnType<typeof setTimeout> | null = null;
  let pollStartedAt = 0;
  let disposed = false;
  let requestSequence = 0;

  /** 期望 values 里包含的接入点 → 集群映射 */
  const expectedValuesMap = computed(() => {
    const map = new Map<string, Record<string, unknown> | undefined>();
    rows.value.forEach(row => {
      map.set(row.clusterID, row.expectedValues);
    });
    return map;
  });

  const hasInstalling = computed(() => rows.value.some(row => row.status.state === 'installing'));

  /** 有需要安装或更新的集群 */
  const pendingRows = computed(() =>
    rows.value.filter(row => ['notInstalled', 'failed', 'needUpdate'].includes(row.status.state)),
  );

  function toRow(
    clusterID: string,
    clusterName: string,
    addon: ClusterAddonInfoOutput | undefined,
    expectedValues: Record<string, unknown> | undefined,
    currentAccessPointID?: string,
  ): InstallClusterRow {
    const installInfo = addon?.installInfo;
    const availableVersions = addon?.chartInfo?.availableVersions || [];
    return {
      availableVersions,
      clusterID,
      clusterName,
      currentAccessPointID,
      currentChartVersion: installInfo?.currentChartVersion,
      currentValues: installInfo?.currentValues,
      expectedValues,
      installedNamespace: installInfo?.namespace,
      loaded: !!addon,
      namespace: installInfo?.namespace || 'bcs-system',
      selectedVersion: installInfo?.currentChartVersion || addon?.chartInfo?.defaultChartVersion || '',
      status: deriveOperatorStatus(addon, expectedValues),
    };
  }

  /** 按集群加载插件信息与期望 values */
  async function loadClusterAddons(
    clusters: { clusterID: string; clusterName: string }[],
    accessPointID?: string,
  ) {
    const workspaceID = spaceStore.currentSpace;
    if (!workspaceID) return;
    const sequence = ++requestSequence;
    loading.value = true;
    try {
      const valuesOutput = await PolarisAccessPointsService.listPolarisOperatorValues(
        { accessPointID, workspaceID },
        { interceptorErr: false },
      ).catch(() => null as null | { clusters?: PolarisOperatorValuesOutput[] });
      if (sequence !== requestSequence) return;

      const valuesMap = new Map<string, PolarisOperatorValuesOutput>();
      (valuesOutput?.clusters || []).forEach(item => {
        if (item.clusterID) valuesMap.set(item.clusterID, item);
      });

      const addons = await Promise.all(
        clusters.map(cluster =>
          ClusterAddonService.listClusterAddons({ clusterID: cluster.clusterID, workspaceID }, { interceptorErr: false })
            .then(res => res?.addons?.find(addon => addon.name === POLARIS_OPERATOR_ADDON_NAME))
            .catch(err => {
              console.error(`查询集群 ${cluster.clusterID} 的北极星组件失败:`, err);
              return undefined;
            }),
        ),
      );
      if (sequence !== requestSequence) return;

      rows.value = clusters.map((cluster, index) => {
        const values = valuesMap.get(cluster.clusterID);
        const row = toRow(
          cluster.clusterID,
          cluster.clusterName,
          addons[index],
          values?.values,
          values?.accessPointID,
        );
        // 组件已安装但实际连接的接入点与绑定不一致：视为需要更新
        if (
          row.status.state === 'ready'
          && accessPointID
          && row.currentAccessPointID
          && row.currentAccessPointID !== accessPointID
        ) {
          row.status = { state: 'needUpdate' };
        } else if (row.status.state === 'ready' && accessPointID && !row.currentAccessPointID) {
          row.status = { state: 'needUpdate' };
        }
        return row;
      });
      syncInstalling();
      schedulePolling();
    } catch (err) {
      console.error('加载北极星组件信息失败:', err);
      if (sequence === requestSequence) rows.value = [];
    } finally {
      if (sequence === requestSequence) loading.value = false;
    }
  }

  function syncInstalling() {
    installingClusterIDs.value = new Set(
      rows.value.filter(row => row.status.state === 'installing').map(row => row.clusterID),
    );
  }

  /** 安装/更新单个集群 */
  async function upsertCluster(row: InstallClusterRow) {
    const workspaceID = spaceStore.currentSpace;
    if (!workspaceID) return false;
    const chartVersion = row.selectedVersion;
    if (!chartVersion) return false;

    installingClusterIDs.value = new Set([...installingClusterIDs.value, row.clusterID]);
    // 参数：已安装 values 为基线，覆盖接入点推导的期望 values
    const values = mergePolarisOperatorValues(row.currentValues, row.expectedValues);
    try {
      await ClusterAddonService.upsertClusterAddon(
        {
          addonName: POLARIS_OPERATOR_ADDON_NAME,
          chartVersion,
          clusterID: row.clusterID,
          namespace: row.namespace,
          values,
          workspaceID,
        },
        { interceptorErr: false },
      );
      row.status = { state: 'installing' };
      row.currentChartVersion = chartVersion;
      schedulePolling();
      return true;
    } catch (err) {
      console.error('安装北极星组件失败:', err);
      installingClusterIDs.value = new Set(
        [...installingClusterIDs.value].filter(id => id !== row.clusterID),
      );
      return false;
    }
  }

  /** 全部安装：串行下发，避免同时触发多个 Helm 安装 */
  async function installAll() {
    const targets = pendingRows.value.slice();
    for (const row of targets) {
      await upsertCluster(row);
    }
    return targets.length;
  }

  /** 安装中状态才轮询，超过上限自动停止 */
  function schedulePolling() {
    clearPolling();
    if (disposed || !rows.value.some(row => row.status.state === 'installing')) return;
    pollStartedAt = pollStartedAt || Date.now();
    if (Date.now() - pollStartedAt > POLL_MAX_DURATION) return;
    pollTimer = setTimeout(() => {
      refreshStatuses();
    }, POLL_INTERVAL);
  }

  /** 只刷新状态，不重建行（保留用户已选的 Chart 版本） */
  async function refreshStatuses() {
    const workspaceID = spaceStore.currentSpace;
    if (!workspaceID || disposed) return;
    const targets = rows.value.filter(row => row.status.state === 'installing');
    if (!targets.length) {
      syncInstalling();
      return;
    }
    await Promise.all(
      targets.map(async row => {
        const addon = await ClusterAddonService.listClusterAddons(
          { clusterID: row.clusterID, workspaceID },
          { interceptorErr: false },
        )
          .then(res => res?.addons?.find(item => item.name === POLARIS_OPERATOR_ADDON_NAME))
          .catch(err => {
            console.error(`刷新集群 ${row.clusterID} 北极星组件状态失败:`, err);
            return undefined;
          });
        if (disposed) return;
        row.status = deriveOperatorStatus(addon, row.expectedValues);
        row.currentChartVersion = addon?.installInfo?.currentChartVersion;
        row.currentValues = addon?.installInfo?.currentValues;
        row.installedNamespace = addon?.installInfo?.namespace;
      }),
    );
    syncInstalling();
    schedulePolling();
  }

  function clearPolling() {
    if (pollTimer) {
      clearTimeout(pollTimer);
      pollTimer = null;
    }
  }

  function reset() {
    ++requestSequence;
    clearPolling();
    pollStartedAt = 0;
    rows.value = [];
    installingClusterIDs.value = new Set();
    loading.value = false;
  }

  onBeforeUnmount(() => {
    disposed = true;
    clearPolling();
  });

  return {
    expectedValuesMap,
    hasInstalling,
    installingClusterIDs,
    loading,
    pendingRows,
    rows,
    installAll,
    loadClusterAddons,
    refreshStatuses,
    reset,
    upsertCluster,
  };
}
