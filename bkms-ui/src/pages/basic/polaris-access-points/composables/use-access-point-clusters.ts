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

import { ref } from 'vue';

import { ClusterAddonService, PolarisAccessPointsService } from '~/api/modules/v1';
import { useSpaceStore } from '~/stores/space';

import { buildClusterBindingRows, POLARIS_OPERATOR_ADDON_NAME } from '../utils';

import type { ClusterAddonInfoOutput } from '~/@types/v1/cluster-addon';
import type { PolarisClusterOutput, PolarisOperatorValuesOutput } from '~/@types/v1/polaris-access-points';
import type { ClusterBindingRow } from '../utils';

/** 同时进行的集群插件查询上限，避免集群多时瞬间打满连接 */
const QUERY_CONCURRENCY = 4;

/**
 * 北极星集群绑定视图。
 * 集群绑定页签与接入点页签的展开信息都依赖「集群列表 + 期望 values + 按集群的插件信息」，
 * 这里统一加载并做实例级缓存，避免两个页签重复请求。
 */
export function useAccessPointClusters() {
  const spaceStore = useSpaceStore();

  /** 集群视图原始数据（接口返回，未附加状态） */
  const clusters = ref<PolarisClusterOutput[]>([]);
  /** 期望 values（按集群） */
  const operatorValues = ref<PolarisOperatorValuesOutput[]>([]);
  /** 按集群的 bcs-polaris-operator 插件信息 */
  const addonMap = ref<Map<string, ClusterAddonInfoOutput | undefined>>(new Map());
  /** 换算后的表格行 */
  const clusterRows = ref<ClusterBindingRow[]>([]);
  const loadingClusters = ref(false);

  let loadSequence = 0;
  let pendingLoad: null | Promise<void> = null;

  /** 分批并发执行任务，逐批填充 addonMap */
  async function loadAddons(workspaceID: string, clusterIDs: string[]) {
    const next = new Map<string, ClusterAddonInfoOutput | undefined>();
    for (let index = 0; index < clusterIDs.length; index += QUERY_CONCURRENCY) {
      const batch = clusterIDs.slice(index, index + QUERY_CONCURRENCY);
      const results = await Promise.all(
        batch.map(clusterID =>
          ClusterAddonService.listClusterAddons({ clusterID, workspaceID }, { interceptorErr: false })
            .then(res => res?.addons?.find(addon => addon.name === POLARIS_OPERATOR_ADDON_NAME))
            .catch(err => {
              console.error(`查询集群 ${clusterID} 的北极星组件失败:`, err);
              return undefined;
            }),
        ),
      );
      batch.forEach((clusterID, i) => next.set(clusterID, results[i]));
    }
    return next;
  }

  /**
   * 加载集群绑定视图。
   * @param options.force 跳过进行中的请求复用，强制重新拉取
   */
  async function loadClusterRows(options: { force?: boolean } = {}) {
    const workspaceID = spaceStore.currentSpace;
    if (!workspaceID) {
      reset();
      return;
    }
    if (pendingLoad && !options.force) return pendingLoad;

    const sequence = ++loadSequence;
    loadingClusters.value = true;
    pendingLoad = (async () => {
      try {
        // 期望 values 仅用于推导「需要更新」，失败时降级为空，不能连带丢失集群列表
        const [clusterList, valuesOutput] = await Promise.all([
          PolarisAccessPointsService.listPolarisClusters({ workspaceID }, { interceptorErr: false }),
          PolarisAccessPointsService.listPolarisOperatorValues({ workspaceID }, { interceptorErr: false }).catch(
            err => {
              console.error('加载北极星组件期望参数失败:', err);
              return undefined;
            },
          ),
        ]);
        if (sequence !== loadSequence) return;

        const nextClusters = clusterList || [];
        const nextValues = valuesOutput?.clusters || [];
        // 只查询已绑定接入点的集群：未绑定的集群不可能安装北极星组件
        const boundClusterIDs = nextClusters
          .filter(cluster => !!cluster.accessPointID && !!cluster.clusterID)
          .map(cluster => cluster.clusterID as string);
        const nextAddonMap = await loadAddons(
          workspaceID,
          Array.from(new Set(boundClusterIDs)),
        );
        if (sequence !== loadSequence) return;

        clusters.value = nextClusters;
        operatorValues.value = nextValues;
        addonMap.value = nextAddonMap;
        clusterRows.value = buildClusterBindingRows({
          addonMap: nextAddonMap,
          clusters: nextClusters,
          operatorValues: nextValues,
        });
      } catch (err) {
        console.error('加载北极星集群绑定视图失败:', err);
        if (sequence === loadSequence) {
          clusters.value = [];
          operatorValues.value = [];
          addonMap.value = new Map();
          clusterRows.value = [];
        }
      } finally {
        if (sequence === loadSequence) {
          loadingClusters.value = false;
          pendingLoad = null;
        }
      }
    })();

    return pendingLoad;
  }

  /** 重新拉取集群视图，并返回结果供调用方判断（绑定成功后刷新） */
  async function reload() {
    return loadClusterRows({ force: true });
  }

  function reset() {
    ++loadSequence;
    pendingLoad = null;
    clusters.value = [];
    operatorValues.value = [];
    addonMap.value = new Map();
    clusterRows.value = [];
    loadingClusters.value = false;
  }

  return {
    addonMap,
    clusterRows,
    clusters,
    loadingClusters,
    operatorValues,
    loadClusterRows,
    reload,
    reset,
  };
}
