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

import yaml from 'js-yaml';

import type { ClusterAddonInfoOutput } from '~/@types/v1/cluster-addon';
import type {
  AccessPointOutput,
  FailureReason,
  PolarisClusterOutput,
  PolarisOperatorValuesOutput,
} from '~/@types/v1/polaris-access-points';

/** 北极星组件在集群插件中的名称 */
export const POLARIS_OPERATOR_ADDON_NAME = 'bcs-polaris-operator';

/** 北极星 OpenAPI 固定端口（控制台访问地址用） */
export const POLARIS_OPEN_API_PORT = '8090';
/** 北极星 SDK 固定端口 */
export const POLARIS_SDK_PORT = '8091';

/** 集群绑定页签筛选值 */
export type ClusterBindingFilter = 'all' | 'unbound' | 'pending';

/** bcs-polaris-operator 的展示状态 */
export type PolarisOperatorState = 'ready' | 'installing' | 'failed' | 'needUpdate' | 'notInstalled';

export interface PolarisOperatorStatus {
  /** 失败原因等附加说明 */
  message?: string;
  state: PolarisOperatorState;
}

/** 接入点侧栏的打开场景 */
export type AccessPointFormMode = 'create' | 'edit' | 'install';

/** 接入点侧栏打开时的入参（新建/编辑/安装组件共用同一侧栏） */
export interface AccessPointFormOptions {
  accessPoint?: AccessPointOutput;
  mode: AccessPointFormMode;
}

/** 安装中的插件状态（含 pending-install / pending-upgrade / pending-rollback / uninstalling） */
const INSTALLING_STATUSES = new Set(['pending-install', 'pending-upgrade', 'pending-rollback', 'uninstalling']);

/** 集群绑定视图：在接口数据上附加推导出的 operator 状态 */
export interface ClusterBindingRow {
  accessPointID?: string;
  accessPointName?: string;
  clusterID: string;
  clusterName: string;
  clusterStatus?: string;
  envs: NonNullable<PolarisClusterOutput['envs']>;
  inUse: boolean;
  /** 集群上是否有环境（含特性环境） */
  hasEnv: boolean;
  operator: PolarisOperatorStatus;
  /** 接入点地址变更后组件参数与期望不一致，需要重新下发 */
  valuesStale: boolean;
}

/**
 * 规范化客户端访问地址：去掉协议与端口，只保留 IP 或域名。
 * 需求要求界面上不出现端口（北星端口固定），粘贴带协议/端口的地址时自动清洗。
 */
export function normalizeClientHost(raw: string): string {
  if (!raw) return '';
  let host = raw.trim();
  if (!host) return '';
  // 去掉协议
  host = host.replace(/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//, '');
  // 去掉路径、查询串与 hash
  host = host.split('/')[0].split('?')[0].split('#')[0];
  // 去掉 userinfo
  host = host.replace(/^.*@/, '');
  if (host.startsWith('[')) {
    // IPv6：[::1]:8090
    const end = host.indexOf(']');
    return end > 0 ? host.slice(0, end + 1) : host;
  }
  // 去掉端口
  host = host.replace(/:\d+$/, '');
  return host;
}

/** 批量规范化客户端地址：去空、去重，保留原始顺序 */
export function normalizeClientHosts(hosts: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  hosts.forEach(item => {
    const host = normalizeClientHost(item);
    if (!host || seen.has(host)) return;
    seen.add(host);
    result.push(host);
  });
  return result;
}

/** 控制台地址保存时自动补协议（缺省 http://） */
export function normalizeConsoleURL(raw: string): string {
  const value = (raw || '').trim();
  if (!value) return '';
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(value)) return value;
  return `http://${value}`;
}

/** 客户端访问地址拼接固定端口，用于安装参数展示 */
export function toOpenAPIAddress(host: string): string {
  return host ? `${host}:${POLARIS_OPEN_API_PORT}` : '';
}

/** 客户端访问地址拼接 SDK 端口 */
export function toSDKAddress(host: string): string {
  return host ? `${host}:${POLARIS_SDK_PORT}` : '';
}

/** 客户端地址列表的展示文本：多个用顿号分隔 */
export function formatClientHosts(hosts: string[] = []): string {
  return normalizeClientHosts(hosts).join('、');
}

/**
 * 连通测试失败原因对应的处理建议。
 * 网络不通时服务端给出平台出口 IP（message 中），需提示放通 8090 端口。
 */
export function getConnectivityAdvice(reason?: FailureReason, message?: string): string {
  if (reason === 'networkUnreachable') {
    return message
      ? `网络不可达，请检查网络连通性并将平台出口 IP ${message} 的 8090 端口放通`
      : '网络不可达，请检查网络连通性并放通平台出口 IP 的 8090 端口';
  }
  if (reason === 'tokenInvalid') {
    return 'Token 无效，请确认腾讯云北极星实例的 Token 是否正确';
  }
  return message || '连通测试未通过，请检查接入地址与 Token';
}

/**
 * 判断已安装 values 是否与期望 values 一致。
 * 期望 values 只覆盖北极星相关键，因此逐键深度比对，忽略已安装 values 里的其它配置。
 */
export function isPolarisValuesMatched(
  currentValues: Record<string, unknown> | undefined,
  expectedValues: Record<string, unknown> | undefined,
): boolean {
  if (!expectedValues) return true;
  if (!currentValues) return false;
  return Object.keys(expectedValues).every(key => isSubset(expectedValues[key], currentValues[key]));
}

/** 递归判断 expected 是否为 actual 的子集（args 数组按 name 匹配） */
function isSubset(expected: unknown, actual: unknown): boolean {
  if (expected === null || expected === undefined) return true;
  if (Array.isArray(expected)) {
    if (!Array.isArray(actual)) return false;
    return expected.every(item => {
      const matched = actual.some(actualItem => isSubset(item, actualItem));
      return matched;
    });
  }
  if (typeof expected === 'object') {
    if (typeof actual !== 'object' || actual === null) return false;
    return Object.keys(expected as Record<string, unknown>).every(key =>
      isSubset((expected as Record<string, unknown>)[key], (actual as Record<string, unknown>)[key]),
    );
  }
  return String(expected) === String(actual);
}

/** 解析 YAML 形式的 values，解析失败按空对象处理 */
export function parseValuesYaml(raw?: string): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed = yaml.load(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch (err) {
    console.error('解析插件 values 失败:', err);
    return {};
  }
}

/**
 * 生成集群插件展示用的 values：currentValues(YAML) 为基础覆盖期望 values。
 * 与后端约定一致——安装/更新时以已安装 values 为基线，仅覆盖北极星相关键。
 */
export function mergePolarisOperatorValues(
  currentValues?: string,
  expectedValues?: Record<string, unknown>,
): Record<string, unknown> {
  const base = parseValuesYaml(currentValues);
  return mergeDeep(base, expectedValues || {});
}

/** 深度合并：对象递归合并，args 数组按 name 合并，其余数组整体覆盖 */
function mergeDeep(
  base: Record<string, unknown>,
  patch: Record<string, unknown>,
): Record<string, unknown> {
  const result: Record<string, unknown> = { ...base };
  Object.entries(patch).forEach(([key, patchValue]) => {
    const baseValue = result[key];
    if (isPlainObject(patchValue) && isPlainObject(baseValue)) {
      result[key] = mergeDeep(baseValue as Record<string, unknown>, patchValue as Record<string, unknown>);
      return;
    }
    if (Array.isArray(patchValue) && key === 'args' && Array.isArray(baseValue)) {
      result[key] = mergeArgs(baseValue as Record<string, unknown>[], patchValue as Record<string, unknown>[]);
      return;
    }
    result[key] = patchValue;
  });
  return result;
}

/** args 按 name 合并：同名的覆盖，未出现的追加 */
function mergeArgs(
  baseArgs: Record<string, unknown>[],
  patchArgs: Record<string, unknown>[],
): Record<string, unknown>[] {
  const result = [...baseArgs];
  patchArgs.forEach(patchItem => {
    const name = patchItem?.name;
    const index = name ? result.findIndex(item => item?.name === name) : -1;
    if (index >= 0) {
      result[index] = { ...result[index], ...patchItem };
    } else {
      result.push(patchItem);
    }
  });
  return result;
}

function isPlainObject(value: unknown): boolean {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * 由集群插件的安装状态与 values 比对推导 bcs-polaris-operator 的状态：
 * - 未安装 / 已卸载 → notInstalled
 * - 安装中（pending-*） → installing
 * - 安装失败 → failed
 * - 已安装但 values 与期望不一致（接入点地址变化）→ needUpdate
 * - 已安装且一致 → ready
 */
export function deriveOperatorStatus(
  addon?: ClusterAddonInfoOutput,
  expectedValues?: Record<string, unknown>,
): PolarisOperatorStatus {
  const installInfo = addon?.installInfo;
  const status = installInfo?.status;
  if (!status || status === 'uninstalled') return { state: 'notInstalled' };
  if (INSTALLING_STATUSES.has(status)) return { state: 'installing' };
  if (status === 'failed') return { message: installInfo?.message, state: 'failed' };
  if (status === 'deployed') {
    // 未提供期望 values（尚未绑定接入点）时无法判断是否过期
    if (!expectedValues) return { state: 'ready' };
    const matched = isPolarisValuesMatched(parseValuesYaml(installInfo?.currentValues), expectedValues);
    return matched ? { state: 'ready' } : { state: 'needUpdate' };
  }
  return { state: 'notInstalled' };
}

/** operator 状态文案 key（i18n） */
export const OPERATOR_STATE_LABEL: Record<PolarisOperatorState, string> = {
  ready: '已就绪',
  installing: '安装中',
  failed: '安装失败',
  needUpdate: '需要更新',
  notInstalled: '未安装',
};

/** operator 状态对应的文本颜色 class */
export const OPERATOR_STATE_CLASS: Record<PolarisOperatorState, string> = {
  ready: 'text-[#2DCB56]',
  installing: 'text-[#3A84FF]',
  failed: 'text-[#EA3636]',
  needUpdate: 'text-[#F59500]',
  notInstalled: 'text-[#979BA5]',
};

/** 状态点颜色 class */
export const OPERATOR_STATE_DOT_CLASS: Record<PolarisOperatorState, string> = {
  ready: 'bg-[#2DCB56]',
  installing: 'bg-[#3A84FF]',
  failed: 'bg-[#EA3636]',
  needUpdate: 'bg-[#F59500]',
  notInstalled: 'bg-[#C4C6CC]',
};

/** 状态图标名（StatusDotIcon/ColorIcon 内部自动补 bkms-icon- 前缀） */
export const OPERATOR_STATE_ICON: Record<PolarisOperatorState, string> = {
  ready: 'normal',
  installing: 'warning-2',
  failed: 'abnormal',
  needUpdate: 'warning-2',
  notInstalled: 'warning-2',
};

/**
 * 合并集群绑定视图数据：把 polaris-clusters 视图、期望 values、按集群的插件信息组装为表格行。
 */
export function buildClusterBindingRows(options: {
  addonMap?: Map<string, ClusterAddonInfoOutput | undefined>;
  clusters: PolarisClusterOutput[];
  operatorValues?: PolarisOperatorValuesOutput[];
}): ClusterBindingRow[] {
  const { clusters, operatorValues = [], addonMap } = options;
  const valuesMap = new Map<string, Record<string, unknown> | undefined>();
  operatorValues.forEach(item => {
    if (item.clusterID) valuesMap.set(item.clusterID, item.values);
  });

  return clusters.map(cluster => {
    const clusterID = cluster.clusterID || '';
    const envs = cluster.envs || [];
    const expectedValues = valuesMap.get(clusterID);
    const addon = addonMap?.get(clusterID);
    const operator = deriveOperatorStatus(addon, cluster.accessPointID ? expectedValues : undefined);
    return {
      accessPointID: cluster.accessPointID,
      accessPointName: cluster.accessPointName,
      clusterID,
      clusterName: cluster.clusterName || clusterID,
      clusterStatus: cluster.clusterStatus,
      envs,
      hasEnv: envs.length > 0,
      inUse: !!cluster.inUse,
      operator,
      valuesStale: operator.state === 'needUpdate',
    };
  });
}

/** 集群绑定页签筛选 */
export function filterClusterRows(
  rows: ClusterBindingRow[],
  filter: ClusterBindingFilter,
  keyword = '',
): ClusterBindingRow[] {
  const kw = keyword.trim().toLowerCase();
  return rows.filter(row => {
    if (filter === 'unbound' && row.accessPointID) return false;
    if (filter === 'pending' && row.operator.state === 'ready') return false;
    if (!kw) return true;
    return (
      row.clusterID.toLowerCase().includes(kw) ||
      row.clusterName.toLowerCase().includes(kw) ||
      row.envs.some(env => (env.name || '').toLowerCase().includes(kw))
    );
  });
}

/** 组件待处理数量：非 ready 即待处理（未绑定接入点的集群不计入） */
export function countPendingClusters(rows: ClusterBindingRow[]): number {
  return rows.filter(row => !!row.accessPointID && row.operator.state !== 'ready').length;
}

/** 按 ID 取集群名称映射 */
export function buildClusterNameMap(clusters: PolarisClusterOutput[]): Map<string, string> {
  const map = new Map<string, string>();
  clusters.forEach(cluster => {
    if (cluster.clusterID) map.set(cluster.clusterID, cluster.clusterName || cluster.clusterID);
  });
  return map;
}

/** 绑定集群分组：已绑定本接入点 / 未绑定 / 已绑定其他接入点 */
export type ClusterPickerGroup = 'bound' | 'unbound' | 'other';

export interface ClusterPickerGroupResult {
  bound: PolarisClusterOutput[];
  other: PolarisClusterOutput[];
  unbound: PolarisClusterOutput[];
}

export function groupClustersForPicker(
  clusters: PolarisClusterOutput[],
  accessPointID?: string,
): ClusterPickerGroupResult {
  const result: ClusterPickerGroupResult = { bound: [], other: [], unbound: [] };
  clusters.forEach(cluster => {
    if (!cluster.accessPointID) {
      result.unbound.push(cluster);
    } else if (accessPointID && cluster.accessPointID === accessPointID) {
      result.bound.push(cluster);
    } else {
      result.other.push(cluster);
    }
  });
  return result;
}

/**
 * 接入点页签可见性：会话期间曾出现自建接入点即保持可见，
 * 避免删除最后一个接入点后菜单与页面同时消失导致无法新建。
 */
export function isAccessPointMenuVisible(hasFeature: boolean, hasAccessPoints: boolean): boolean {
  return !!hasFeature || !!hasAccessPoints;
}

/** 接入点名称是否重复（编辑时排除自身） */
export function isAccessPointNameDuplicated(
  accessPoints: AccessPointOutput[],
  name: string,
  excludeID?: string,
): boolean {
  const target = (name || '').trim();
  if (!target) return false;
  return accessPoints.some(item => item.id !== excludeID && (item.name || '').trim() === target);
}

/** 接入点仍绑定的集群（删除接入点前需要先解绑） */
export function getBoundClusters(
  clusters: PolarisClusterOutput[],
  accessPointID?: string,
): PolarisClusterOutput[] {
  if (!accessPointID) return [];
  return clusters.filter(cluster => cluster.accessPointID === accessPointID);
}
