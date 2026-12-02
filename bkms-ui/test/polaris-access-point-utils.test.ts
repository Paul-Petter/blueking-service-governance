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

import { describe, expect, it } from 'vitest';

import {
  buildClusterBindingRows,
  countPendingClusters,
  deriveOperatorStatus,
  filterClusterRows,
  formatClientHosts,
  getConnectivityAdvice,
  groupClustersForPicker,
  isAccessPointMenuVisible,
  isAccessPointNameDuplicated,
  isPolarisValuesMatched,
  mergePolarisOperatorValues,
  normalizeClientHost,
  normalizeClientHosts,
  normalizeConsoleURL,
  parseValuesYaml,
  toOpenAPIAddress,
} from '~/pages/basic/polaris-access-points/utils';

import type { ClusterAddonInfoOutput } from '~/@types/v1/cluster-addon';
import type { PolarisClusterOutput } from '~/@types/v1/polaris-access-points';

/** 构造插件信息，仅覆盖状态推导用到的字段 */
function createAddon(
  status: string,
  currentValues?: string,
  message?: string,
): ClusterAddonInfoOutput {
  return {
    clusterID: 'BCS-K8S-0001',
    installInfo: { currentValues, message, status } as ClusterAddonInfoOutput['installInfo'],
    name: 'bcs-polaris-operator',
  } as ClusterAddonInfoOutput;
}

function createCluster(overrides: Partial<PolarisClusterOutput> = {}): PolarisClusterOutput {
  return {
    accessPointID: 'ap-1',
    accessPointName: '自建接入点',
    clusterID: 'BCS-K8S-0001',
    clusterName: '测试集群',
    envs: [{ id: 'env-1', name: 'dev', isFeature: false }],
    inUse: false,
    ...overrides,
  };
}

describe('normalizeClientHost', () => {
  it('去掉协议', () => {
    expect(normalizeClientHost('http://10.0.0.1')).toBe('10.0.0.1');
    expect(normalizeClientHost('https://polaris.example.com')).toBe('polaris.example.com');
  });

  it('去掉端口与路径', () => {
    expect(normalizeClientHost('10.0.0.1:8091')).toBe('10.0.0.1');
    expect(normalizeClientHost('https://polaris.example.com:8090/path?x=1')).toBe('polaris.example.com');
  });

  it('保留 IPv6 地址', () => {
    expect(normalizeClientHost('[::1]:8090')).toBe('[::1]');
    expect(normalizeClientHost('http://[2001:db8::1]')).toBe('[2001:db8::1]');
  });

  it('空值返回空串', () => {
    expect(normalizeClientHost('')).toBe('');
    expect(normalizeClientHost('   ')).toBe('');
  });
});

describe('normalizeClientHosts / formatClientHosts', () => {
  it('去空去重并保持顺序', () => {
    const hosts = normalizeClientHosts(['a.com', ' a.com ', '', 'b.com:8090']);
    expect(hosts).toEqual(['a.com', 'b.com']);
  });

  it('多个地址用顿号分隔', () => {
    expect(formatClientHosts(['a.com', 'b.com'])).toBe('a.com、b.com');
  });
});

describe('normalizeConsoleURL', () => {
  it('未填协议时补 http://', () => {
    expect(normalizeConsoleURL('10.0.0.1:8080')).toBe('http://10.0.0.1:8080');
  });

  it('已有协议时不改动', () => {
    expect(normalizeConsoleURL('https://console.example.com')).toBe('https://console.example.com');
  });

  it('空值返回空串', () => {
    expect(normalizeConsoleURL('  ')).toBe('');
  });
});

describe('toOpenAPIAddress', () => {
  it('拼接固定 OpenAPI 端口', () => {
    expect(toOpenAPIAddress('a.com')).toBe('a.com:8090');
    expect(toOpenAPIAddress('')).toBe('');
  });
});

describe('getConnectivityAdvice', () => {
  it('网络不通时提示放通 8090 端口并给出出口 IP', () => {
    const advice = getConnectivityAdvice('networkUnreachable', '1.2.3.4');
    expect(advice).toContain('1.2.3.4');
    expect(advice).toContain('8090');
  });

  it('网络不通且无出口 IP 时给出通用建议', () => {
    expect(getConnectivityAdvice('networkUnreachable')).toContain('8090');
  });

  it('Token 无效时提示检查 Token', () => {
    expect(getConnectivityAdvice('tokenInvalid')).toContain('Token');
  });

  it('未知原因回退服务端 message', () => {
    expect(getConnectivityAdvice(undefined, '服务端异常')).toBe('服务端异常');
  });
});

describe('parseValuesYaml', () => {
  it('解析合法 YAML', () => {
    expect(parseValuesYaml('replicaCount: 2')).toEqual({ replicaCount: 2 });
  });

  it('空值与非法内容回退空对象', () => {
    expect(parseValuesYaml('')).toEqual({});
    expect(parseValuesYaml('{invalid: [')).toEqual({});
  });
});

describe('mergePolarisOperatorValues', () => {
  it('以 currentValues 为基础覆盖期望值', () => {
    const merged = mergePolarisOperatorValues('replicaCount: 2\nimage:\n  tag: v1', {
      image: { tag: 'v2' },
    });
    expect(merged).toEqual({ image: { tag: 'v2' }, replicaCount: 2 });
  });

  it('args 按 name 合并，未出现的追加', () => {
    const current = 'args:\n  - name: serverAddress\n    value: old\n  - name: extra\n    value: keep';
    const merged = mergePolarisOperatorValues(current, {
      args: [
        { name: 'serverAddress', value: 'new' },
        { name: 'openAPI', value: 'api:8090' },
      ],
    });
    expect(merged.args).toEqual([
      { name: 'serverAddress', value: 'new' },
      { name: 'extra', value: 'keep' },
      { name: 'openAPI', value: 'api:8090' },
    ]);
  });

  it('无 currentValues 时直接使用期望值', () => {
    expect(mergePolarisOperatorValues(undefined, { a: 1 })).toEqual({ a: 1 });
  });
});

describe('isPolarisValuesMatched', () => {
  it('期望值为空视为匹配', () => {
    expect(isPolarisValuesMatched(undefined, undefined)).toBe(true);
  });

  it('已安装值为空而期望非空时不匹配', () => {
    expect(isPolarisValuesMatched(undefined, { a: 1 })).toBe(false);
  });

  it('期望值是已安装值的子集时匹配', () => {
    expect(isPolarisValuesMatched({ a: { b: 1, c: 2 } }, { a: { b: 1 } })).toBe(true);
  });

  it('args 值变化时不匹配', () => {
    const current = { args: [{ name: 'serverAddress', value: 'old' }] };
    const expected = { args: [{ name: 'serverAddress', value: 'new' }] };
    expect(isPolarisValuesMatched(current, expected)).toBe(false);
  });
});

describe('deriveOperatorStatus', () => {
  it('无安装信息时为未安装', () => {
    expect(deriveOperatorStatus(undefined).state).toBe('notInstalled');
    expect(deriveOperatorStatus(createAddon('uninstalled')).state).toBe('notInstalled');
  });

  it('pending 状态视为安装中', () => {
    expect(deriveOperatorStatus(createAddon('pending-install')).state).toBe('installing');
    expect(deriveOperatorStatus(createAddon('pending-upgrade')).state).toBe('installing');
  });

  it('failed 返回失败原因', () => {
    const status = deriveOperatorStatus(createAddon('failed', undefined, '镜像拉取失败'));
    expect(status.state).toBe('failed');
    expect(status.message).toBe('镜像拉取失败');
  });

  it('已部署且 values 一致时就绪', () => {
    const addon = createAddon('deployed', 'args:\n  - name: serverAddress\n    value: a.com:8091');
    expect(deriveOperatorStatus(addon, { args: [{ name: 'serverAddress', value: 'a.com:8091' }] }).state).toBe('ready');
  });

  it('已部署但 values 变化时需要更新', () => {
    const addon = createAddon('deployed', 'args:\n  - name: serverAddress\n    value: old.com:8091');
    expect(deriveOperatorStatus(addon, { args: [{ name: 'serverAddress', value: 'new.com:8091' }] }).state).toBe(
      'needUpdate',
    );
  });

  it('无期望 values 时已部署视为就绪', () => {
    expect(deriveOperatorStatus(createAddon('deployed')).state).toBe('ready');
  });
});

describe('buildClusterBindingRows', () => {
  it('附加 operator 状态与是否有环境', () => {
    const rows = buildClusterBindingRows({
      addonMap: new Map([['BCS-K8S-0001', createAddon('deployed')]]),
      clusters: [createCluster(), createCluster({ accessPointID: '', clusterID: 'BCS-K8S-0002', envs: [] })],
      operatorValues: [
        { accessPointID: 'ap-1', accessPointName: '自建接入点', clusterID: 'BCS-K8S-0001', values: {} },
      ],
    });
    expect(rows).toHaveLength(2);
    expect(rows[0].operator.state).toBe('ready');
    expect(rows[0].hasEnv).toBe(true);
    expect(rows[1].operator.state).toBe('notInstalled');
    expect(rows[1].hasEnv).toBe(false);
  });
});

describe('filterClusterRows', () => {
  const rows = buildClusterBindingRows({
    clusters: [
      createCluster(),
      createCluster({ accessPointID: '', clusterID: 'BCS-K8S-0002', clusterName: '未绑定集群', envs: [] }),
    ],
  });

  it('按未绑定筛选', () => {
    const result = filterClusterRows(rows, 'unbound');
    expect(result.map(row => row.clusterID)).toEqual(['BCS-K8S-0002']);
  });

  it('按集群 ID 匹配', () => {
    expect(filterClusterRows(rows, 'all', 'BCS-K8S-0002').map(row => row.clusterID)).toEqual(['BCS-K8S-0002']);
  });

  it('按集群名称匹配', () => {
    expect(filterClusterRows(rows, 'all', '未绑定').map(row => row.clusterID)).toEqual(['BCS-K8S-0002']);
  });

  it('按环境名匹配', () => {
    const matched = filterClusterRows(rows, 'all', 'dev');
    expect(matched).toHaveLength(1);
    expect(matched[0].clusterID).toBe('BCS-K8S-0001');
  });

  it('无命中返回空列表', () => {
    expect(filterClusterRows(rows, 'all', 'no-such-cluster')).toHaveLength(0);
  });

  it('组件待处理筛选排除已就绪', () => {
    const result = filterClusterRows(rows, 'pending');
    expect(result).toHaveLength(2);
  });
});

describe('countPendingClusters', () => {
  it('未绑定接入点的集群不计入待处理', () => {
    const rows = buildClusterBindingRows({
      clusters: [createCluster(), createCluster({ accessPointID: '', clusterID: 'BCS-K8S-0002' })],
    });
    expect(countPendingClusters(rows)).toBe(1);
  });
});

describe('groupClustersForPicker', () => {
  it('按已绑定本接入点、未绑定、其他接入点分组', () => {
    const groups = groupClustersForPicker(
      [
        createCluster(),
        createCluster({ accessPointID: 'ap-2', clusterID: 'BCS-K8S-0002' }),
        createCluster({ accessPointID: '', clusterID: 'BCS-K8S-0003' }),
      ],
      'ap-1',
    );
    expect(groups.bound.map(item => item.clusterID)).toEqual(['BCS-K8S-0001']);
    expect(groups.other.map(item => item.clusterID)).toEqual(['BCS-K8S-0002']);
    expect(groups.unbound.map(item => item.clusterID)).toEqual(['BCS-K8S-0003']);
  });

  it('新建接入点（无 ID）时已绑定集群归入其他分组', () => {
    const groups = groupClustersForPicker([createCluster()]);
    expect(groups.other).toHaveLength(1);
    expect(groups.bound).toHaveLength(0);
  });
});

describe('isAccessPointMenuVisible', () => {
  it('功能开关或已有接入点时可见', () => {
    expect(isAccessPointMenuVisible(true, false)).toBe(true);
    expect(isAccessPointMenuVisible(false, true)).toBe(true);
    expect(isAccessPointMenuVisible(false, false)).toBe(false);
  });
});

describe('isAccessPointNameDuplicated', () => {
  const accessPoints = [{ id: 'ap-1', name: '接入点 A' }, { id: 'ap-2', name: '接入点 B' }] as never[];

  it('名称重复时返回 true', () => {
    expect(isAccessPointNameDuplicated(accessPoints, ' 接入点 A ')).toBe(true);
  });

  it('编辑自身时不视为重复', () => {
    expect(isAccessPointNameDuplicated(accessPoints, '接入点 A', 'ap-1')).toBe(false);
  });

  it('空名称不视为重复', () => {
    expect(isAccessPointNameDuplicated(accessPoints, '  ')).toBe(false);
  });
});
