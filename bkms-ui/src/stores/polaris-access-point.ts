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

import { computed, ref } from 'vue';

import { defineStore } from 'pinia';
import { PolarisAccessPointsService } from '~/api/modules/v1';

import type { AccessPointOutput } from '~/@types/v1/polaris-access-points';

/** 平台默认北极星接入点 ID：未开启空间自建接入点时所有集群固定连接它 */
export const PLATFORM_ACCESS_POINT_ID = 'platform';

/**
 * 空间私有化北极星接入点 store。
 * 菜单入口、环境列表/详情、应用北极星配置都依赖「空间是否有自建接入点」，
 * 这里按 workspace 做一次加载并缓存，避免各页面重复请求。
 */
export const usePolarisAccessPointStore = defineStore('polaris-access-point', () => {
  /** 当前已加载的空间 ID */
  const workspaceID = ref('');
  const accessPoints = ref<AccessPointOutput[]>([]);
  const loading = ref(false);
  const loaded = ref(false);
  /** 请求序列号：空间切换或主动刷新时递增，用于丢弃迟到的响应 */
  let requestSequence = 0;
  let pendingRequest: null | Promise<AccessPointOutput[]> = null;

  /** 空间内是否已有自建接入点（决定「北极星接入点」菜单是否出现） */
  const hasAccessPoints = computed(() => accessPoints.value.length > 0);

  /** 接入点 ID → 接入点，供环境、配置页做名称回显 */
  const accessPointMap = computed(() => {
    const map = new Map<string, AccessPointOutput>();
    accessPoints.value.forEach(item => {
      if (item.id) map.set(item.id, item);
    });
    return map;
  });

  /**
   * 按空间加载接入点列表。
   * 同一空间重复调用会复用进行中的请求；force 为 true 时强制重新拉取。
   */
  async function load(space: string, options: { force?: boolean } = {}) {
    if (!space) {
      reset();
      return [];
    }
    if (space === workspaceID.value && loaded.value && !options.force) return accessPoints.value;
    if (space === workspaceID.value && pendingRequest && !options.force) return pendingRequest;

    if (space !== workspaceID.value) {
      // 空间切换：先清空旧数据，避免旧空间的接入点影响新空间的菜单与名称回显
      workspaceID.value = space;
      accessPoints.value = [];
      loaded.value = false;
    }

    const sequence = ++requestSequence;
    loading.value = true;
    pendingRequest = PolarisAccessPointsService.listPolarisAccessPoints(
      { workspaceID: space },
      { interceptorErr: false },
    )
      .then(list => {
        if (sequence !== requestSequence) return accessPoints.value;
        accessPoints.value = list || [];
        loaded.value = true;
        return accessPoints.value;
      })
      .catch(err => {
        // 加载失败不阻塞页面：菜单按功能开关决定是否出现
        console.error('获取北极星接入点列表失败:', err);
        if (sequence === requestSequence) {
          accessPoints.value = [];
          loaded.value = true;
        }
        return accessPoints.value;
      })
      .finally(() => {
        if (sequence === requestSequence) {
          loading.value = false;
          pendingRequest = null;
        }
      });

    return pendingRequest;
  }

  /** 接入点变更后刷新缓存（新建、编辑、删除、绑定集群都会影响列表） */
  async function refresh() {
    if (!workspaceID.value) return accessPoints.value;
    return load(workspaceID.value, { force: true });
  }

  /** 按 ID 取接入点名称：平台默认接入点显式标注，未绑定返回空串 */
  function getAccessPointName(id?: string) {
    if (!id) return '';
    if (id === PLATFORM_ACCESS_POINT_ID) return '平台默认';
    return accessPointMap.value.get(id)?.name || id;
  }

  function reset() {
    ++requestSequence;
    workspaceID.value = '';
    accessPoints.value = [];
    loading.value = false;
    loaded.value = false;
    pendingRequest = null;
  }

  return {
    workspaceID,
    accessPoints,
    loading,
    loaded,
    hasAccessPoints,
    accessPointMap,
    load,
    refresh,
    getAccessPointName,
    reset,
  };
});
