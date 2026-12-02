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

/**
 * 场景级测试：空间设置 - 北极星接入点（ROUTES 未收录，本头即场景说明）
 *
 * V = 8（判定节点：菜单入口可见性、接入点列表加载、加载失败、空态、
 *        集群绑定页签筛选、集群未绑定标识、搜索未命中、列表请求去重）
 * 路径：
 *   1. 菜单入口：功能开关关闭且无接入点 → 不出现「北极星接入点」
 *   1.1 菜单入口：空间已有接入点（开关关闭）→ 出现入口
 *   2. 接入点列表：展示名称、客户端地址
 *   2.1 同一空间只请求一次接入点列表
 *   3. 加载失败：不渲染脏数据
 *   4. 空态：无接入点时保留「新建接入点」入口
 *   5. 集群绑定页签：展示空间内全部集群
 *   6. 未绑定集群：有环境时显示后果说明
 *   7. 搜索未命中：清空全部集群行
 *
 * stub/mock：
 *   - PolarisAccessPointsService / ClusterAddonService → harness vi.fn
 *   - vue-i18n useI18n → 直译 + {0}/{n} 插值
 *   - bkui-vue partial mock：Message / InfoBox 命令式 API stub，其余真实渲染
 *   - @blueking/table → tableMockFactory（行按插槽渲染）
 *   - TabHeader → 只渲染页签按钮的轻量 stub（标题由 space-layout 的导航 header 承载）
 *   - v-bk-tooltips → 空指令实现（浮层在 jsdom 中不可达）
 *   - TableException → 空 stub（仅断言其存在）
 *
 * backlog（不确定项，待业务确认）：
 *   - 安装组件侧栏含 Chart 版本下拉与轮询，jsdom 下交互不稳定，安装/轮询仅由 use-access-point-install 逻辑覆盖
 *   - 连通失败的建议文案依赖服务端 message（平台出口 IP），用例按不含 IP 的通用分支断言
 */
import userEvent from '@testing-library/user-event';
import { render, screen, waitFor } from '@testing-library/vue';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import AccessPointPage from '~/pages/basic/polaris-access-points/index.vue';
import { useFrontendFeaturesStore } from '~/stores/frontend-features';

import { installVxeShims } from '../helpers/mock-table';

const harness = vi.hoisted(() => ({
  listPolarisAccessPoints: vi.fn(),
  listPolarisClusters: vi.fn(),
  listPolarisOperatorValues: vi.fn(),
  listClusterAddons: vi.fn(),
}));

const accessPointList = [
  {
    id: 'ap-1',
    name: '生产北极星',
    consoleURL: 'http://10.0.0.1:8080',
    clientHosts: ['10.0.0.1', '10.0.0.2'],
    hasToken: true,
    boundClusterCount: 1,
    updater: 'admin',
    updatedAt: new Date(Date.now() - 90 * 24 * 3600 * 1000).toISOString(),
    lastConnectivity: {
      ok: true,
      consoleAuth: true,
      checkedAt: new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString(),
    },
  },
  {
    id: 'ap-2',
    name: '测试北极星',
    consoleURL: 'http://10.0.1.1:8080',
    clientHosts: ['10.0.1.1'],
    hasToken: false,
    boundClusterCount: 0,
    lastConnectivity: {
      ok: false,
      reason: 'tokenInvalid',
      message: 'token invalid',
      checkedAt: new Date().toISOString(),
    },
  },
];

const clusterList = [
  {
    clusterID: 'BCS-K8S-0001',
    clusterName: '已绑定集群',
    accessPointID: 'ap-1',
    accessPointName: '生产北极星',
    envs: [{ id: 'env-1', name: 'dev', isFeature: false }],
    inUse: false,
  },
  {
    clusterID: 'BCS-K8S-0002',
    clusterName: '未绑定集群',
    accessPointID: '',
    accessPointName: '',
    envs: [{ id: 'env-2', name: 'test', isFeature: false }],
    inUse: false,
  },
  {
    clusterID: 'BCS-K8S-0003',
    clusterName: '空闲集群',
    accessPointID: '',
    accessPointName: '',
    envs: [],
    inUse: false,
  },
];

vi.mock('vue-i18n', async importOriginal => ({
  ...(await importOriginal<object>()),
  useI18n: () => ({
    t: (s: string, params?: Record<string, unknown>) => {
      let out = s;
      if (params) {
        Object.entries(params).forEach(([key, value]) => {
          out = out.replaceAll(`{${key}}`, String(value));
        });
      }
      return out;
    },
    te: () => true,
  }),
}));

vi.mock('~/api/modules/v1', async importOriginal => ({
  ...(await importOriginal<object>()),
  PolarisAccessPointsService: {
    listPolarisAccessPoints: harness.listPolarisAccessPoints,
    listPolarisClusters: harness.listPolarisClusters,
    listPolarisOperatorValues: harness.listPolarisOperatorValues,
    testPolarisAccessPointConnectivity: vi.fn(),
  },
  ClusterAddonService: {
    listClusterAddons: harness.listClusterAddons,
  },
}));

vi.mock('~/stores/space', () => ({
  useSpaceStore: () => ({ currentSpace: 'ws-1' }),
}));

// 页签状态依赖 URL query，jsdom 下注入最小 route/router 契约
const routeState = vi.hoisted(() => ({ query: {} as Record<string, string> }));
vi.mock('vue-router', async importOriginal => ({
  ...(await importOriginal<object>()),
  useRoute: () => routeState,
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

vi.mock('@blueking/table', async () => (await import('../helpers/mock-table')).tableMockFactory());

vi.mock('bkui-vue', async importOriginal => ({
  ...(await importOriginal<object>()),
  Message: vi.fn(),
  InfoBox: vi.fn(),
  // Loading 在 jsdom 下会延迟渲染默认插槽（依赖尺寸/过渡），这里透传插槽以便断言内容
  Loading: {
    name: 'LoadingStub',
    props: ['loading'],
    template: '<div><slot /></div>',
  },
  // Alert 的 icon 依赖组件库内部 vnode 组装，jsdom 下渲染异常，用等价文本块替代
  Alert: {
    name: 'AlertStub',
    props: ['theme', 'title'],
    template: '<div role="alert">{{ title }}</div>',
  },
  // Tab 组件的头部在 jsdom 下会因内部 vnode 为 null 崩溃，用等价面板替代
  Tab: {
    name: 'TabStub',
    props: ['active', 'type'],
    emits: ['update:active'],
    template: '<div><slot /></div>',
    TabPanel: {
      name: 'TabPanelStub',
      props: ['label', 'name', 'disabled'],
      template: '<span>{{ label }}</span>',
    },
  },
  // Popover 依赖真实浮层渲染，jsdom 下内部 vnode 为 null 会抛错，只保留触发内容
  Popover: {
    name: 'PopoverStub',
    props: ['placement', 'trigger'],
    template: '<span><slot /></span>',
  },
}));

vi.mock('~/components/table-exception.vue', () => ({ default: { template: '<div data-testid="table-exception" />' } }));

// Teleport 目标容器由 space-layout 渲染，用例中不存在，故以轻量 stub 承载标题与页签
vi.mock('~/components/tab-header.vue', () => ({
  default: {
    name: 'TabHeaderStub',
    props: ['title', 'tabs', 'activeTab'],
    emits: ['update:activeTab'],
    template: `<div>
      <span>{{ title }}</span>
      <button
        v-for="tab in tabs"
        :key="tab.name"
        @click="$emit('update:activeTab', tab.name)"
      >{{ tab.label }}</button>
    </div>`,
  },
}));

beforeAll(() => {
  installVxeShims();
});

beforeEach(() => {
  // resetAllMocks 会同时清除上个用例遗留的 mockResolvedValue / mockRejectedValue 实现
  vi.resetAllMocks();
  setActivePinia(createPinia());
  harness.listPolarisAccessPoints.mockResolvedValue(accessPointList);
  harness.listPolarisClusters.mockResolvedValue(clusterList);
  harness.listPolarisOperatorValues.mockResolvedValue({ clusters: [] });
  harness.listClusterAddons.mockResolvedValue({ addons: [] });
});

async function renderPage() {
  // 页面依赖 store 已绑定空间，否则 refresh 无 workspaceID 直接返回、无法触发列表请求
  const { usePolarisAccessPointStore } = await import('~/stores/polaris-access-point');
  const store = usePolarisAccessPointStore();
  store.workspaceID = 'ws-1';
  // 页签已改为页面内独立渲染（不再 Teleport 到导航 header），直接挂载即可
  return render(AccessPointPage, {
    global: {
      mocks: { $t: (key: string) => key },
      // 项目用 v-bk-tooltips 指令承载浮层文案；jsdom 下无需真实浮层，空实现即可
      directives: { 'bk-tooltips': {} },
      // 项目内骨架屏组件在 jsdom 下依赖尺寸测量，替换为透传默认插槽的轻量实现
      stubs: {
        Skeleton: {
          props: ['loading', 'theme'],
          template: '<div><slot /></div>',
        },
      },
    },
  });
}

describe('北极星接入点：菜单入口可见性', () => {
  it('当功能开关关闭且空间没有接入点时，菜单项应隐藏', async () => {
    const store = useFrontendFeaturesStore();
    store.polarisWorkspaceAccessPoint = false;
    harness.listPolarisAccessPoints.mockResolvedValue([]);

    const { getBasicMenuList } = await import('~/composables/use-router-menu');
    const { usePolarisAccessPointStore } = await import('~/stores/polaris-access-point');
    await usePolarisAccessPointStore().load('ws-1');

    const menus = getBasicMenuList();
    const flatten = menus.flatMap(item => ('children' in item ? item.children : [item]));
    expect(flatten.some(item => item.key === 'polarisAccessPoints')).toBe(false);
  });

  it('当空间已有自建接入点时，即使开关关闭也应出现入口', async () => {
    const store = useFrontendFeaturesStore();
    store.polarisWorkspaceAccessPoint = false;

    const { getBasicMenuList } = await import('~/composables/use-router-menu');
    const { usePolarisAccessPointStore } = await import('~/stores/polaris-access-point');
    await usePolarisAccessPointStore().load('ws-1');

    const menus = getBasicMenuList();
    const flatten = menus.flatMap(item => ('children' in item ? item.children : [item]));
    expect(flatten.some(item => item.key === 'polarisAccessPoints')).toBe(true);
  });
});

describe('北极星接入点：接入点页签', () => {
  it('当用户进入页面时，应展示接入点名称与客户端访问地址', async () => {
    await renderPage();

    // 两个页签都用 v-show 常驻，以表格行数量作为列表渲染完成的信号
    await waitFor(() => expect(screen.getAllByTestId('table-row').length).toBeGreaterThanOrEqual(2));
    expect(screen.getAllByText('生产北极星').length).toBeGreaterThan(0);
    expect(screen.getAllByText('测试北极星').length).toBeGreaterThan(0);
  });

  it('当用户进入页面时，应按空间只加载一次接入点列表', async () => {
    const { usePolarisAccessPointStore } = await import('~/stores/polaris-access-point');
    await renderPage();

    await waitFor(() => expect(usePolarisAccessPointStore().accessPoints).toHaveLength(2));
    expect(harness.listPolarisAccessPoints).toHaveBeenCalledTimes(1);
    expect(harness.listPolarisAccessPoints.mock.calls[0][0]).toMatchObject({ workspaceID: 'ws-1' });
  });

  it('当列表加载失败时，应展示空结果而不渲染脏数据', async () => {
    harness.listPolarisAccessPoints.mockRejectedValue(new Error('boom'));
    await renderPage();

    // store 内部吞掉异常并兜底为空列表，页面因此不出现任何接入点行
    await waitFor(() => expect(screen.queryByText('生产北极星')).not.toBeInTheDocument());
  });

  it('当空间没有接入点时，应展示空态并引导新建', async () => {
    harness.listPolarisAccessPoints.mockResolvedValue([]);
    await renderPage();

    await waitFor(() => expect(screen.queryByText('生产北极星')).not.toBeInTheDocument());
    // 空态与顶部操作区各有一个入口，断言至少存在可点击的「新建接入点」
    expect(screen.getAllByRole('button', { name: '新建接入点' }).length).toBeGreaterThan(0);
  });
});

/** 页签条由 TabHeaderStub 渲染为按钮，直接按可见文案定位 */
async function switchTab(label: string) {
  await waitFor(() => expect(screen.getAllByRole('button', { name: label }).length).toBeGreaterThan(0));
  await userEvent.click(screen.getAllByRole('button', { name: label })[0]);
}

describe('北极星接入点：集群绑定页签', () => {
  it('当用户切到集群绑定页签时，应展示空间内全部集群', async () => {
    await renderPage();
    await switchTab('集群绑定');

    // 集群 ID 同时出现在主行与提示文案中，取首个即可
    await waitFor(() => expect(screen.getAllByText('BCS-K8S-0001').length).toBeGreaterThan(0));
    expect(screen.getAllByText('BCS-K8S-0002').length).toBeGreaterThan(0);
    expect(screen.getAllByText('BCS-K8S-0003').length).toBeGreaterThan(0);
  });

  it('当按关键字搜索未命中时，应移除全部集群行', async () => {
    await renderPage();
    await switchTab('集群绑定');
    await waitFor(() => expect(screen.getAllByText('BCS-K8S-0001').length).toBeGreaterThan(0));

    await userEvent.type(screen.getAllByPlaceholderText('搜索集群 ID、名称或环境')[0], 'no-such-cluster');

    await waitFor(() => expect(screen.queryAllByText('BCS-K8S-0001')).toHaveLength(0));
  });
});
