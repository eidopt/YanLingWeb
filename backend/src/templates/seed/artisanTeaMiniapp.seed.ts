import { CORE_COMPONENTS } from '@shared/agent/runtime';

import type { TemplateSeedException } from './templateSeed.data';

const IMAGE_BASE = '/template-assets/generated/artisan-tea-miniapp';

const TABBAR_ITEMS = ['首页', '点单', '取茶', '我的'];
const TABBAR_ICONS = ['首页', '点单', '时间', '我的'];
const TABBAR_INTERACTIONS = {
  onTabClick: {
    首页: { type: 'navigate', targetPageId: 'tea-home' },
    点单: { type: 'navigate', targetPageId: 'tea-menu' },
    取茶: { type: 'navigate', targetPageId: 'tea-orders' },
    我的: { type: 'navigate', targetPageId: 'tea-profile' },
  },
};

function makeTabbar(nodeId: string, active: string) {
  return {
    id: nodeId,
    alias: 'core.tabbar',
    slot: 'footer',
    layout: { mode: 'flow', order: 99, width: '100%' },
    props: {
      items: TABBAR_ITEMS,
      icons: TABBAR_ICONS,
      active,
    },
    interactions: TABBAR_INTERACTIONS,
  };
}

function makeMenuCard(params: {
  idPrefix: string;
  order: number;
  imageSrc: string;
  imageAlt: string;
  badgeText: string;
  badgeTone: 'hot' | 'new' | 'success' | 'info' | 'deal';
  title: string;
  subtitle: string;
  price: string;
}) {
  return {
    id: `${params.idPrefix}-card`,
    alias: 'core.panel',
    layout: { mode: 'flow', order: params.order, width: '100%' },
    props: {
      tone: 'default',
      gap: 0,
      style: {
        padding: '10px',
        borderRadius: '16px',
        background: '#FFFFFF',
        border: '1px solid #EBE6DC',
        boxShadow: '0 4px 14px rgba(28, 38, 33, 0.04)',
      },
    },
    children: [
      {
        id: `${params.idPrefix}-row`,
        alias: 'core.row',
        layout: { mode: 'flow', order: 1, width: '100%' },
        props: {
          gap: 12,
          align: 'center',
        },
        children: [
          {
            id: `${params.idPrefix}-image`,
            alias: 'core.image',
            layout: { mode: 'flow', order: 1, width: '82px', height: '82px' },
            props: {
              src: params.imageSrc,
              alt: params.imageAlt,
              objectFit: 'cover',
              style: {
                width: '82px',
                height: '82px',
                borderRadius: '12px',
                aspectRatio: '1 / 1',
              },
            },
          },
          {
            id: `${params.idPrefix}-info`,
            alias: 'core.stack',
            layout: { mode: 'flow', order: 2, width: '100%' },
            props: {
              gap: 4,
              style: { flex: '1 1 0', minWidth: 0 },
            },
            children: [
              {
                id: `${params.idPrefix}-title-row`,
                alias: 'core.row',
                layout: { mode: 'flow', order: 1, width: '100%' },
                props: { gap: 6, align: 'center', justify: 'space-between' },
                children: [
                  {
                    id: `${params.idPrefix}-title`,
                    alias: 'core.text',
                    layout: { mode: 'flow', order: 1 },
                    props: {
                      text: params.title,
                      variant: 'subheading',
                      style: {
                        fontSize: '14px',
                        fontWeight: 700,
                        color: '#1C2621',
                      },
                    },
                  },
                  {
                    id: `${params.idPrefix}-tag`,
                    alias: 'core.tag',
                    layout: { mode: 'flow', order: 2 },
                    props: {
                      label: params.badgeText,
                      tone: params.badgeTone,
                      style: { minHeight: '20px', padding: '0 7px', fontSize: '11px' },
                    },
                  },
                ],
              },
              {
                id: `${params.idPrefix}-desc`,
                alias: 'core.text',
                layout: { mode: 'flow', order: 2 },
                props: {
                  text: params.subtitle,
                  variant: 'caption',
                  style: { fontSize: '11px', color: '#6E7A73', lineHeight: '1.35' },
                },
              },
              {
                id: `${params.idPrefix}-price-row`,
                alias: 'core.row',
                layout: { mode: 'flow', order: 3, width: '100%' },
                props: {
                  gap: 8,
                  align: 'center',
                  justify: 'space-between',
                  style: { marginTop: '4px' },
                },
                children: [
                  {
                    id: `${params.idPrefix}-price`,
                    alias: 'core.text',
                    layout: { mode: 'flow', order: 1 },
                    props: {
                      text: params.price,
                      variant: 'price',
                      style: { fontSize: '16px', fontWeight: 800, color: '#1F5B48' },
                    },
                  },
                  {
                    id: `${params.idPrefix}-buy`,
                    alias: 'core.button',
                    layout: { mode: 'flow', order: 2 },
                    props: {
                      label: '直接下单',
                      variant: 'primary',
                      style: {
                        minHeight: '26px',
                        padding: '0 11px',
                        fontSize: '11px',
                        borderRadius: '999px',
                      },
                    },
                    interactions: {
                      onClick: { type: 'navigate', targetPageId: 'tea-orders' },
                    },
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  };
}

export const ARTISAN_TEA_MINIAPP_SEED: TemplateSeedException = {
  templateId: 'artisan-tea-miniapp',
  name: '青岚茶事 · 茶饮点单',
  tagline: '新中式现制茶饮小程序，展示到店自取、外送与取茶进度',
  description:
    '新中式现制茶饮点单小程序模板，内置首页新品推介、到店自取/外送双入口、横向图文点单菜单、超大取茶码进度卡与会员资产中心共 4 个完整联动页面。',
  accent: '#1F5B48',
  category: 'food-ordering',
  displayCategory: 'commerce',
  platformCategories: ['mini-program'],
  functionalCategories: ['food-ordering', 'commerce'],
  traits: ['archetype:fresh', 'hero:cover-story', '新中式茶饮', '四页联动', '实拍商品图'],
  tags: ['茶饮', '奶茶', '点单', '小程序', '外卖', '自取', '取茶码', '会员', '新中式'],
  cssVars: {
    '--accent': '#1F5B48',
    '--screen-width': '100%',
    '--surface': '#F7F5F0',
    '--surface-muted': '#EFECE4',
    '--text-heading-color': '#1C2621',
    '--text-subheading-color': '#2E3B34',
    '--text-body-color': '#4B5751',
    '--text-muted-color': '#7A8680',
    '--text-caption-color': '#85918B',
    '--panel-bg': '#FFFFFF',
    '--panel-border': '#E9E4DA',
    '--border-color': '#E9E4DA',
    '--btn-pill-bg': '#EBF3EE',
    '--btn-pill-color': '#1F5B48',
    '--tag-neutral-bg': '#F1EFEA',
    '--tag-neutral-color': '#55615A',
    '--tag-success-bg': '#E7F4EC',
    '--tag-success-color': '#1F5B48',
    '--tag-warning-bg': '#FDF3E3',
    '--tag-warning-color': '#B66A1E',
    '--tag-hot-bg': '#FDECE8',
    '--tag-hot-color': '#C24D36',
    '--tag-new-bg': '#E7F4EC',
    '--tag-new-color': '#1F5B48',
    '--tag-info-bg': '#EAF2F8',
    '--tag-info-color': '#2563EB',
    '--tag-deal-bg': '#1C2621',
    '--tag-deal-color': '#F5D598',
    '--tag-member-bg': '#223A30',
    '--tag-member-color': '#F3DCAC',
    '--radius-base': '10px',
  },
  visualAssets: [
    {
      id: 'tea-hero-banner-asset',
      nodeId: 'tea-home-hero-image',
      pageId: 'tea-home',
      role: 'hero',
      prompt: '新中式茉莉雪芽轻乳茶桌面实拍封面图',
      alt: '桂馥兰香伯牙雪芽主视觉',
      status: 'generated',
      provider: 'local',
      url: `${IMAGE_BASE}/hero-banner.jpg`,
    },
    {
      id: 'tea-jasmine-asset',
      nodeId: 'tea-menu-jasmine-image',
      pageId: 'tea-menu',
      role: 'card',
      prompt: '伯牙茉莉雪芽实拍商品图',
      alt: '伯牙茉莉雪芽',
      status: 'generated',
      provider: 'local',
      url: `${IMAGE_BASE}/tea-jasmine.jpg`,
    },
    {
      id: 'tea-osmanthus-asset',
      nodeId: 'tea-menu-osmanthus-image',
      pageId: 'tea-menu',
      role: 'card',
      prompt: '金桂焙香乌龙牛乳茶实拍商品图',
      alt: '金桂乌龙鲜奶茶',
      status: 'generated',
      provider: 'local',
      url: `${IMAGE_BASE}/tea-osmanthus.jpg`,
    },
    {
      id: 'tea-matcha-asset',
      nodeId: 'tea-menu-matcha-image',
      pageId: 'tea-menu',
      role: 'card',
      prompt: '宇治抹茶生椰拿铁实拍商品图',
      alt: '山野抹茶生椰',
      status: 'generated',
      provider: 'local',
      url: `${IMAGE_BASE}/tea-matcha.jpg`,
    },
    {
      id: 'tea-peach-asset',
      nodeId: 'tea-menu-peach-image',
      pageId: 'tea-menu',
      role: 'card',
      prompt: '白桃芝士清茶实拍商品图',
      alt: '白桃沁雪芝士茶',
      status: 'generated',
      provider: 'local',
      url: `${IMAGE_BASE}/tea-peach.jpg`,
    },
  ],
  componentTemplates: {},
  layoutDocument: {
    version: 2,
    themeId: 'artisan-tea-miniapp',
    themeName: '青岚茶事 · 茶饮点单',
    description: '新中式现制茶饮点单小程序模板',
    defaultPageId: 'tea-home',
    components: CORE_COMPONENTS,
    pages: [
      {
        id: 'tea-home',
        name: '首页',
        layout: {
          id: 'tea-home-screen',
          alias: 'core.screen',
          layout: { mode: 'flow', width: '100%' },
          props: {
            title: '青岚茶事',
            statusTime: '9:41',
            surface: 'mini-program',
            chrome: 'wechat',
          },
          children: [
            {
              id: 'tea-home-store-bar',
              alias: 'core.row',
              layout: { mode: 'flow', order: 1, width: '100%' },
              props: {
                gap: 8,
                align: 'center',
                justify: 'space-between',
                style: {
                  padding: '8px 12px',
                  borderRadius: '14px',
                  background: '#FFFFFF',
                  border: '1px solid #EBE6DC',
                },
              },
              children: [
                {
                  id: 'tea-home-store-left',
                  alias: 'core.stack',
                  layout: { mode: 'flow', order: 1 },
                  props: { gap: 2, style: { flex: '1 1 0', minWidth: 0 } },
                  children: [
                    {
                      id: 'tea-home-store-name',
                      alias: 'core.text',
                      layout: { mode: 'flow', order: 1 },
                      props: {
                        text: '万象天地旗舰店 · 距您 320 米',
                        variant: 'subheading',
                        style: { fontSize: '12px', fontWeight: 700, color: '#1C2621' },
                      },
                    },
                    {
                      id: 'tea-home-store-wait',
                      alias: 'core.text',
                      layout: { mode: 'flow', order: 2 },
                      props: {
                        text: '前方 2 杯制作中 · 预计 4 分钟可取',
                        variant: 'caption',
                        style: { fontSize: '11px', color: '#7A8680' },
                      },
                    },
                  ],
                },
                {
                  id: 'tea-home-store-status',
                  alias: 'core.tag',
                  layout: { mode: 'flow', order: 2 },
                  props: {
                    label: '营业中',
                    tone: 'success',
                    style: { minHeight: '22px', padding: '0 8px', fontSize: '11px' },
                  },
                },
              ],
            },
            {
              id: 'tea-home-hero-card',
              alias: 'core.panel',
              layout: { mode: 'flow', order: 2, width: '100%' },
              props: {
                tone: 'default',
                gap: 0,
                style: {
                  padding: '0',
                  borderRadius: '18px',
                  overflow: 'hidden',
                  background: '#FFFFFF',
                  border: '1px solid #EAE4D8',
                  boxShadow: '0 8px 22px rgba(28, 38, 33, 0.06)',
                },
              },
              children: [
                {
                  id: 'tea-home-hero-image',
                  alias: 'core.image',
                  layout: { mode: 'flow', order: 1, width: '100%' },
                  props: {
                    src: `${IMAGE_BASE}/hero-banner.jpg`,
                    alt: '春季限定桂馥兰香伯牙雪芽',
                    objectFit: 'cover',
                    style: {
                      borderRadius: '0',
                      aspectRatio: '2.45 / 1',
                    },
                  },
                },
                {
                  id: 'tea-home-hero-body',
                  alias: 'core.stack',
                  layout: { mode: 'flow', order: 2, width: '100%' },
                  props: {
                    gap: 6,
                    style: { padding: '12px 14px 14px' },
                  },
                  children: [
                    {
                      id: 'tea-home-hero-badge-row',
                      alias: 'core.row',
                      layout: { mode: 'flow', order: 1, width: '100%' },
                      props: { gap: 8, align: 'center', justify: 'space-between' },
                      children: [
                        {
                          id: 'tea-home-hero-tag',
                          alias: 'core.tag',
                          layout: { mode: 'flow', order: 1 },
                          props: {
                            label: '春季限定',
                            tone: 'new',
                            style: { minHeight: '22px', fontSize: '11px' },
                          },
                        },
                        {
                          id: 'tea-home-hero-meta',
                          alias: 'core.text',
                          layout: { mode: 'flow', order: 2 },
                          props: {
                            text: '双倍积分 · 第二杯半价',
                            variant: 'caption',
                            style: { fontSize: '11px', color: '#B66A1E', fontWeight: 600 },
                          },
                        },
                      ],
                    },
                    {
                      id: 'tea-home-hero-title',
                      alias: 'core.text',
                      layout: { mode: 'flow', order: 2 },
                      props: {
                        text: '横县七窨茉莉 · 伯牙雪芽',
                        variant: 'heading',
                        style: { fontSize: '17px', fontWeight: 800, color: '#1C2621' },
                      },
                    },
                    {
                      id: 'tea-home-hero-footer',
                      alias: 'core.row',
                      layout: { mode: 'flow', order: 3, width: '100%' },
                      props: { gap: 10, align: 'center', justify: 'space-between' },
                      children: [
                        {
                          id: 'tea-home-hero-desc',
                          alias: 'core.text',
                          layout: { mode: 'flow', order: 1 },
                          props: {
                            text: '高山云雾绿茶底，0植脂末轻牛乳',
                            variant: 'caption',
                            style: { fontSize: '12px', color: '#6E7A73', flex: '1 1 0' },
                          },
                        },
                        {
                          id: 'tea-home-hero-cta',
                          alias: 'core.button',
                          layout: { mode: 'flow', order: 2 },
                          props: {
                            label: '立即品鉴',
                            variant: 'primary',
                            style: {
                              minHeight: '32px',
                              padding: '0 14px',
                              fontSize: '12px',
                            },
                          },
                          interactions: {
                            onClick: { type: 'navigate', targetPageId: 'tea-menu' },
                          },
                        },
                      ],
                    },
                  ],
                },
              ],
            },
            {
              id: 'tea-home-mode-grid',
              alias: 'core.grid',
              layout: { mode: 'flow', order: 3, width: '100%' },
              props: { columns: 2, gap: 10 },
              children: [
                {
                  id: 'tea-home-pickup-card',
                  alias: 'core.panel',
                  layout: { mode: 'flow', order: 1 },
                  props: {
                    tone: 'accent',
                    gap: 4,
                    style: {
                      padding: '13px 12px',
                      borderRadius: '16px',
                      background: 'linear-gradient(135deg, #1F5B48 0%, #2C775E 100%)',
                      border: 'none',
                      boxShadow: '0 6px 16px rgba(31, 91, 72, 0.20)',
                    },
                  },
                  interactions: {
                    onClick: { type: 'navigate', targetPageId: 'tea-menu' },
                  },
                  children: [
                    {
                      id: 'tea-home-pickup-tag',
                      alias: 'core.tag',
                      layout: { mode: 'flow', order: 1 },
                      props: {
                        label: '推荐自取',
                        tone: 'member',
                        style: {
                          alignSelf: 'flex-start',
                          minHeight: '20px',
                          padding: '0 7px',
                          fontSize: '11px',
                          background: 'rgba(255,255,255,0.18)',
                          color: '#FFFFFF',
                        },
                      },
                    },
                    {
                      id: 'tea-home-pickup-title',
                      alias: 'core.text',
                      layout: { mode: 'flow', order: 2 },
                      props: {
                        text: '到店自取',
                        variant: 'heading',
                        style: {
                          fontSize: '16px',
                          fontWeight: 800,
                          color: '#FFFFFF',
                          marginTop: '2px',
                        },
                      },
                    },
                    {
                      id: 'tea-home-pickup-desc',
                      alias: 'core.text',
                      layout: { mode: 'flow', order: 3 },
                      props: {
                        text: '提前点单，免排队',
                        variant: 'caption',
                        style: { fontSize: '11px', color: 'rgba(255,255,255,0.85)' },
                      },
                    },
                  ],
                },
                {
                  id: 'tea-home-delivery-card',
                  alias: 'core.panel',
                  layout: { mode: 'flow', order: 2 },
                  props: {
                    tone: 'warm',
                    gap: 4,
                    style: {
                      padding: '13px 12px',
                      borderRadius: '16px',
                      background: 'linear-gradient(135deg, #FBF5EA 0%, #F4E6CE 100%)',
                      border: '1px solid #EBD8BA',
                      boxShadow: '0 4px 12px rgba(182, 106, 30, 0.08)',
                    },
                  },
                  interactions: {
                    onClick: { type: 'navigate', targetPageId: 'tea-menu' },
                  },
                  children: [
                    {
                      id: 'tea-home-delivery-tag',
                      alias: 'core.tag',
                      layout: { mode: 'flow', order: 1 },
                      props: {
                        label: '满38免配送费',
                        tone: 'warning',
                        style: {
                          alignSelf: 'flex-start',
                          minHeight: '20px',
                          padding: '0 7px',
                          fontSize: '11px',
                        },
                      },
                    },
                    {
                      id: 'tea-home-delivery-title',
                      alias: 'core.text',
                      layout: { mode: 'flow', order: 2 },
                      props: {
                        text: '安心外送',
                        variant: 'heading',
                        style: {
                          fontSize: '16px',
                          fontWeight: 800,
                          color: '#3E2B14',
                          marginTop: '2px',
                        },
                      },
                    },
                    {
                      id: 'tea-home-delivery-desc',
                      alias: 'core.text',
                      layout: { mode: 'flow', order: 3 },
                      props: {
                        text: '预计 30 分钟送达',
                        variant: 'caption',
                        style: { fontSize: '11px', color: '#846542' },
                      },
                    },
                  ],
                },
              ],
            },
            {
              id: 'tea-home-member-panel',
              alias: 'core.panel',
              layout: { mode: 'flow', order: 4, width: '100%' },
              props: {
                tone: 'default',
                gap: 8,
                style: {
                  padding: '12px 14px',
                  borderRadius: '16px',
                  background: '#FFFFFF',
                  border: '1px solid #EBE6DC',
                },
              },
              interactions: {
                onClick: { type: 'navigate', targetPageId: 'tea-profile' },
              },
              children: [
                {
                  id: 'tea-home-member-top',
                  alias: 'core.row',
                  layout: { mode: 'flow', order: 1, width: '100%' },
                  props: { gap: 8, align: 'center', justify: 'space-between' },
                  children: [
                    {
                      id: 'tea-home-member-title',
                      alias: 'core.text',
                      layout: { mode: 'flow', order: 1 },
                      props: {
                        text: '集杯享好礼 · 距免单仅差 3 杯',
                        variant: 'subheading',
                        style: { fontSize: '13px', fontWeight: 700, color: '#1C2621' },
                      },
                    },
                    {
                      id: 'tea-home-member-count',
                      alias: 'core.text',
                      layout: { mode: 'flow', order: 2 },
                      props: {
                        text: '7 / 10 杯',
                        variant: 'caption',
                        style: { fontSize: '12px', fontWeight: 700, color: '#1F5B48' },
                      },
                    },
                  ],
                },
                {
                  id: 'tea-home-member-progress',
                  alias: 'core.progress',
                  layout: { mode: 'flow', order: 2, width: '100%' },
                  props: { value: 70, max: 100, tone: 'accent' },
                },
                {
                  id: 'tea-home-member-bottom',
                  alias: 'core.row',
                  layout: { mode: 'flow', order: 3, width: '100%' },
                  props: { gap: 8, align: 'center', justify: 'space-between' },
                  children: [
                    {
                      id: 'tea-home-member-points',
                      alias: 'core.text',
                      layout: { mode: 'flow', order: 1 },
                      props: {
                        text: '可用 360 茶豆 · 3 张茶券待使用',
                        variant: 'caption',
                        style: { fontSize: '11px', color: '#7A8680' },
                      },
                    },
                    {
                      id: 'tea-home-member-link',
                      alias: 'core.button',
                      layout: { mode: 'flow', order: 2 },
                      props: {
                        label: '查看权益 ›',
                        variant: 'link',
                        style: { fontSize: '11px', fontWeight: 700 },
                      },
                      interactions: {
                        onClick: { type: 'navigate', targetPageId: 'tea-profile' },
                      },
                    },
                  ],
                },
              ],
            },
            {
              id: 'tea-home-recommend-header',
              alias: 'core.row',
              layout: { mode: 'flow', order: 5, width: '100%' },
              props: { gap: 8, align: 'center', justify: 'space-between' },
              children: [
                {
                  id: 'tea-home-recommend-title',
                  alias: 'core.text',
                  layout: { mode: 'flow', order: 1 },
                  props: {
                    text: '当季人气必点',
                    variant: 'heading',
                    style: { fontSize: '15px', fontWeight: 800, color: '#1C2621' },
                  },
                },
                {
                  id: 'tea-home-recommend-more',
                  alias: 'core.button',
                  layout: { mode: 'flow', order: 2 },
                  props: {
                    label: '全部茶饮 ›',
                    variant: 'link',
                    style: { fontSize: '12px', fontWeight: 600 },
                  },
                  interactions: {
                    onClick: { type: 'navigate', targetPageId: 'tea-menu' },
                  },
                },
              ],
            },
            {
              id: 'tea-home-recommend-grid',
              alias: 'core.grid',
              layout: { mode: 'flow', order: 6, width: '100%' },
              props: { columns: 2, gap: 10 },
              children: [
                {
                  id: 'tea-home-rec-1',
                  alias: 'core.panel',
                  layout: { mode: 'flow', order: 1 },
                  props: {
                    tone: 'default',
                    gap: 6,
                    style: {
                      padding: '10px',
                      borderRadius: '16px',
                      background: '#FFFFFF',
                      border: '1px solid #EBE6DC',
                    },
                  },
                  children: [
                    {
                      id: 'tea-home-rec-1-img',
                      alias: 'core.image',
                      layout: { mode: 'flow', order: 1, width: '100%' },
                      props: {
                        src: `${IMAGE_BASE}/tea-osmanthus.jpg`,
                        alt: '金桂乌龙鲜奶茶',
                        objectFit: 'cover',
                        style: { borderRadius: '12px', aspectRatio: '1 / 1' },
                      },
                    },
                    {
                      id: 'tea-home-rec-1-tag',
                      alias: 'core.tag',
                      layout: { mode: 'flow', order: 2 },
                      props: {
                        label: '镇店招牌',
                        tone: 'hot',
                        style: { alignSelf: 'flex-start', minHeight: '20px', fontSize: '11px' },
                      },
                    },
                    {
                      id: 'tea-home-rec-1-title',
                      alias: 'core.text',
                      layout: { mode: 'flow', order: 3 },
                      props: {
                        text: '金桂焙香乌龙',
                        variant: 'subheading',
                        style: { fontSize: '13px', fontWeight: 700, color: '#1C2621' },
                      },
                    },
                    {
                      id: 'tea-home-rec-1-bottom',
                      alias: 'core.row',
                      layout: { mode: 'flow', order: 4, width: '100%' },
                      props: { gap: 6, align: 'center', justify: 'space-between' },
                      children: [
                        {
                          id: 'tea-home-rec-1-price',
                          alias: 'core.text',
                          layout: { mode: 'flow', order: 1 },
                          props: { text: '¥19', variant: 'price', style: { fontSize: '15px' } },
                        },
                        {
                          id: 'tea-home-rec-1-btn',
                          alias: 'core.button',
                          layout: { mode: 'flow', order: 2 },
                          props: {
                            label: '点单',
                            variant: 'pill',
                            style: { minHeight: '24px', padding: '4px 10px', fontSize: '11px' },
                          },
                          interactions: {
                            onClick: { type: 'navigate', targetPageId: 'tea-menu' },
                          },
                        },
                      ],
                    },
                  ],
                },
                {
                  id: 'tea-home-rec-2',
                  alias: 'core.panel',
                  layout: { mode: 'flow', order: 2 },
                  props: {
                    tone: 'default',
                    gap: 6,
                    style: {
                      padding: '10px',
                      borderRadius: '16px',
                      background: '#FFFFFF',
                      border: '1px solid #EBE6DC',
                    },
                  },
                  children: [
                    {
                      id: 'tea-home-rec-2-img',
                      alias: 'core.image',
                      layout: { mode: 'flow', order: 1, width: '100%' },
                      props: {
                        src: `${IMAGE_BASE}/tea-matcha.jpg`,
                        alt: '山野抹茶生椰',
                        objectFit: 'cover',
                        style: { borderRadius: '12px', aspectRatio: '1 / 1' },
                      },
                    },
                    {
                      id: 'tea-home-rec-2-tag',
                      alias: 'core.tag',
                      layout: { mode: 'flow', order: 2 },
                      props: {
                        label: '低卡推荐',
                        tone: 'success',
                        style: { alignSelf: 'flex-start', minHeight: '20px', fontSize: '11px' },
                      },
                    },
                    {
                      id: 'tea-home-rec-2-title',
                      alias: 'core.text',
                      layout: { mode: 'flow', order: 3 },
                      props: {
                        text: '山野抹茶生椰',
                        variant: 'subheading',
                        style: { fontSize: '13px', fontWeight: 700, color: '#1C2621' },
                      },
                    },
                    {
                      id: 'tea-home-rec-2-bottom',
                      alias: 'core.row',
                      layout: { mode: 'flow', order: 4, width: '100%' },
                      props: { gap: 6, align: 'center', justify: 'space-between' },
                      children: [
                        {
                          id: 'tea-home-rec-2-price',
                          alias: 'core.text',
                          layout: { mode: 'flow', order: 1 },
                          props: { text: '¥20', variant: 'price', style: { fontSize: '15px' } },
                        },
                        {
                          id: 'tea-home-rec-2-btn',
                          alias: 'core.button',
                          layout: { mode: 'flow', order: 2 },
                          props: {
                            label: '点单',
                            variant: 'pill',
                            style: { minHeight: '24px', padding: '4px 10px', fontSize: '11px' },
                          },
                          interactions: {
                            onClick: { type: 'navigate', targetPageId: 'tea-menu' },
                          },
                        },
                      ],
                    },
                  ],
                },
              ],
            },
            makeTabbar('tea-home-tabbar', '首页'),
          ],
        },
      },
      {
        id: 'tea-menu',
        name: '点单',
        layout: {
          id: 'tea-menu-screen',
          alias: 'core.screen',
          layout: { mode: 'flow', width: '100%' },
          props: {
            title: '门店点单',
            statusTime: '9:41',
            surface: 'mini-program',
            chrome: 'wechat',
          },
          children: [
            {
              id: 'tea-menu-store-row',
              alias: 'core.row',
              layout: { mode: 'flow', order: 1, width: '100%' },
              props: {
                gap: 8,
                align: 'center',
                justify: 'space-between',
                style: {
                  padding: '8px 12px',
                  borderRadius: '14px',
                  background: '#FFFFFF',
                  border: '1px solid #EBE6DC',
                },
              },
              children: [
                {
                  id: 'tea-menu-store-text',
                  alias: 'core.text',
                  layout: { mode: 'flow', order: 1 },
                  props: {
                    text: '自取 · 万象天地旗舰店（预计4分钟）',
                    variant: 'subheading',
                    style: { fontSize: '12px', fontWeight: 700, color: '#1C2621', flex: '1 1 0' },
                  },
                },
                {
                  id: 'tea-menu-store-mode',
                  alias: 'core.tag',
                  layout: { mode: 'flow', order: 2 },
                  props: {
                    label: '自取免配',
                    tone: 'new',
                    style: { minHeight: '20px', fontSize: '11px' },
                  },
                },
              ],
            },
            {
              id: 'tea-menu-search',
              alias: 'core.search',
              layout: { mode: 'flow', order: 2, width: '100%' },
              props: {
                placeholder: '搜索茉莉雪芽、金桂乌龙、抹茶生椰...',
                style: { minHeight: '38px', fontSize: '12px' },
              },
            },
            {
              id: 'tea-menu-cats',
              alias: 'core.row',
              layout: { mode: 'flow', order: 3, width: '100%' },
              props: { gap: 6, wrap: true },
              children: [
                {
                  id: 'tea-menu-cat-hot',
                  alias: 'core.button',
                  layout: { mode: 'flow', order: 1 },
                  props: {
                    label: '人气必点',
                    variant: 'pill',
                    active: true,
                    style: { fontSize: '12px', padding: '5px 12px' },
                  },
                },
                {
                  id: 'tea-menu-cat-milk',
                  alias: 'core.button',
                  layout: { mode: 'flow', order: 2 },
                  props: {
                    label: '原叶鲜奶',
                    variant: 'pill',
                    style: { fontSize: '12px', padding: '5px 12px' },
                  },
                },
                {
                  id: 'tea-menu-cat-fruit',
                  alias: 'core.button',
                  layout: { mode: 'flow', order: 3 },
                  props: {
                    label: '鲜果芝士',
                    variant: 'pill',
                    style: { fontSize: '12px', padding: '5px 12px' },
                  },
                },
                {
                  id: 'tea-menu-cat-snack',
                  alias: 'core.button',
                  layout: { mode: 'flow', order: 4 },
                  props: {
                    label: '佐茶甜点',
                    variant: 'pill',
                    style: { fontSize: '12px', padding: '5px 12px' },
                  },
                },
              ],
            },
            makeMenuCard({
              idPrefix: 'tea-menu-jasmine',
              order: 4,
              imageSrc: `${IMAGE_BASE}/tea-jasmine.jpg`,
              imageAlt: '伯牙茉莉雪芽',
              badgeText: '月销千杯',
              badgeTone: 'hot',
              title: '伯牙茉莉雪芽',
              subtitle: '七窨茉莉毛尖 · 冰博克轻乳，清冽回甘',
              price: '¥18',
            }),
            makeMenuCard({
              idPrefix: 'tea-menu-osmanthus',
              order: 5,
              imageSrc: `${IMAGE_BASE}/tea-osmanthus.jpg`,
              imageAlt: '金桂乌龙鲜奶茶',
              badgeText: '人气新品',
              badgeTone: 'new',
              title: '金桂焙香乌龙',
              subtitle: '炭焙凤凰单丛 · 桂林金桂与燕麦轻乳',
              price: '¥19',
            }),
            makeMenuCard({
              idPrefix: 'tea-menu-matcha',
              order: 6,
              imageSrc: `${IMAGE_BASE}/tea-matcha.jpg`,
              imageAlt: '山野抹茶生椰',
              badgeText: '低负担',
              badgeTone: 'success',
              title: '山野抹茶生椰',
              subtitle: '一级春茶现刷抹茶 · 泰国现开生椰乳',
              price: '¥20',
            }),
            makeMenuCard({
              idPrefix: 'tea-menu-peach',
              order: 7,
              imageSrc: `${IMAGE_BASE}/tea-peach.jpg`,
              imageAlt: '白桃沁雪芝士茶',
              badgeText: '果肉丰富',
              badgeTone: 'info',
              title: '白桃沁雪芝士',
              subtitle: '当季水蜜桃手捣果肉 · 海盐轻芝士奶盖',
              price: '¥21',
            }),
            {
              id: 'tea-menu-checkout-bar',
              slot: 'footer',
              alias: 'core.row',
              layout: { mode: 'flow', order: 8, width: '100%' },
              props: {
                gap: 10,
                align: 'center',
                justify: 'space-between',
                style: {
                  padding: '10px 12px 10px 16px',
                  borderRadius: '999px',
                  background: '#1C2621',
                  boxShadow: '0 8px 20px rgba(28, 38, 33, 0.22)',
                },
              },
              children: [
                {
                  id: 'tea-menu-cart-info',
                  alias: 'core.stack',
                  layout: { mode: 'flow', order: 1 },
                  props: { gap: 1, style: { flex: '1 1 0' } },
                  children: [
                    {
                      id: 'tea-menu-cart-price',
                      alias: 'core.text',
                      layout: { mode: 'flow', order: 1 },
                      props: {
                        text: '已选 2 杯 · 合计 ¥37',
                        variant: 'subheading',
                        style: { fontSize: '13px', fontWeight: 700, color: '#FFFFFF' },
                      },
                    },
                    {
                      id: 'tea-menu-cart-tip',
                      alias: 'core.text',
                      layout: { mode: 'flow', order: 2 },
                      props: {
                        text: '会员再省 ¥5 · 立享免排队',
                        variant: 'caption',
                        style: { fontSize: '11px', color: '#BFD3C8' },
                      },
                    },
                  ],
                },
                {
                  id: 'tea-menu-checkout-btn',
                  alias: 'core.button',
                  layout: { mode: 'flow', order: 2 },
                  props: {
                    label: '去结算',
                    variant: 'primary',
                    style: {
                      minHeight: '34px',
                      padding: '0 16px',
                      fontSize: '12px',
                      background: '#2C775E',
                    },
                  },
                  interactions: {
                    onClick: { type: 'navigate', targetPageId: 'tea-orders' },
                  },
                },
              ],
            },
            makeTabbar('tea-menu-tabbar', '点单'),
          ],
        },
      },
      {
        id: 'tea-orders',
        name: '取茶',
        layout: {
          id: 'tea-orders-screen',
          alias: 'core.screen',
          layout: { mode: 'flow', width: '100%' },
          props: {
            title: '取茶进度',
            statusTime: '9:41',
            surface: 'mini-program',
            chrome: 'wechat',
          },
          children: [
            {
              id: 'tea-orders-active-card',
              alias: 'core.panel',
              layout: { mode: 'flow', order: 1, width: '100%' },
              props: {
                tone: 'default',
                gap: 10,
                style: {
                  padding: '0',
                  borderRadius: '18px',
                  overflow: 'hidden',
                  background: '#FFFFFF',
                  border: '1px solid #E9E4DA',
                  boxShadow: '0 8px 22px rgba(28, 38, 33, 0.06)',
                },
              },
              children: [
                {
                  id: 'tea-orders-code-banner',
                  alias: 'core.row',
                  layout: { mode: 'flow', order: 1, width: '100%' },
                  props: {
                    gap: 10,
                    align: 'center',
                    justify: 'space-between',
                    style: {
                      padding: '14px 16px',
                      background: 'linear-gradient(135deg, #1F5B48 0%, #2C775E 100%)',
                    },
                  },
                  children: [
                    {
                      id: 'tea-orders-code-left',
                      alias: 'core.stack',
                      layout: { mode: 'flow', order: 1 },
                      props: { gap: 2 },
                      children: [
                        {
                          id: 'tea-orders-code-label',
                          alias: 'core.text',
                          layout: { mode: 'flow', order: 1 },
                          props: {
                            text: '取茶码 · 到店自取',
                            variant: 'caption',
                            style: { fontSize: '11px', color: 'rgba(255,255,255,0.82)' },
                          },
                        },
                        {
                          id: 'tea-orders-code-num',
                          alias: 'core.text',
                          layout: { mode: 'flow', order: 2 },
                          props: {
                            text: '068',
                            variant: 'display',
                            style: { fontSize: '28px', fontWeight: 800, color: '#FFFFFF' },
                          },
                        },
                      ],
                    },
                    {
                      id: 'tea-orders-code-status',
                      alias: 'core.tag',
                      layout: { mode: 'flow', order: 2 },
                      props: {
                        label: '茶师现萃中',
                        tone: 'member',
                        style: {
                          background: 'rgba(255,255,255,0.18)',
                          color: '#FFFFFF',
                          fontSize: '11px',
                        },
                      },
                    },
                  ],
                },
                {
                  id: 'tea-orders-active-body',
                  alias: 'core.stack',
                  layout: { mode: 'flow', order: 2, width: '100%' },
                  props: { gap: 8, style: { padding: '12px 14px 14px' } },
                  children: [
                    {
                      id: 'tea-orders-progress-row',
                      alias: 'core.row',
                      layout: { mode: 'flow', order: 1, width: '100%' },
                      props: { gap: 8, align: 'center', justify: 'space-between' },
                      children: [
                        {
                          id: 'tea-orders-progress-tip',
                          alias: 'core.text',
                          layout: { mode: 'flow', order: 1 },
                          props: {
                            text: '预计 3 分钟后叫号 · 前方还剩 1 杯',
                            variant: 'subheading',
                            style: { fontSize: '12px', color: '#1C2621', fontWeight: 700 },
                          },
                        },
                        {
                          id: 'tea-orders-progress-pct',
                          alias: 'core.text',
                          layout: { mode: 'flow', order: 2 },
                          props: {
                            text: '已完成 70%',
                            variant: 'caption',
                            style: { fontSize: '11px', color: '#1F5B48', fontWeight: 700 },
                          },
                        },
                      ],
                    },
                    {
                      id: 'tea-orders-progress-bar',
                      alias: 'core.progress',
                      layout: { mode: 'flow', order: 2, width: '100%' },
                      props: { value: 72, max: 100, tone: 'accent' },
                    },
                    {
                      id: 'tea-orders-items-text',
                      alias: 'core.text',
                      layout: { mode: 'flow', order: 3 },
                      props: {
                        text: '伯牙茉莉雪芽（标准冰·少糖）+ 金桂焙香乌龙（热·不另加糖）',
                        variant: 'caption',
                        style: { fontSize: '11px', color: '#6E7A73' },
                      },
                    },
                    {
                      id: 'tea-orders-store-line',
                      alias: 'core.row',
                      layout: { mode: 'flow', order: 4, width: '100%' },
                      props: { gap: 8, align: 'center', justify: 'space-between' },
                      children: [
                        {
                          id: 'tea-orders-store-name',
                          alias: 'core.text',
                          layout: { mode: 'flow', order: 1 },
                          props: {
                            text: '万象天地旗舰店 一楼中庭',
                            variant: 'caption',
                            style: { fontSize: '11px', color: '#85918B' },
                          },
                        },
                        {
                          id: 'tea-orders-add-more',
                          alias: 'core.button',
                          layout: { mode: 'flow', order: 2 },
                          props: {
                            label: '加点一杯',
                            variant: 'pill',
                            style: { minHeight: '26px', padding: '4px 10px', fontSize: '11px' },
                          },
                          interactions: {
                            onClick: { type: 'navigate', targetPageId: 'tea-menu' },
                          },
                        },
                      ],
                    },
                  ],
                },
              ],
            },
            {
              id: 'tea-orders-filter-row',
              alias: 'core.row',
              layout: { mode: 'flow', order: 2, width: '100%' },
              props: { gap: 6 },
              children: [
                {
                  id: 'tea-orders-filter-all',
                  alias: 'core.button',
                  layout: { mode: 'flow', order: 1 },
                  props: {
                    label: '全部订单',
                    variant: 'pill',
                    active: true,
                    style: { fontSize: '12px', padding: '5px 12px' },
                  },
                },
                {
                  id: 'tea-orders-filter-active',
                  alias: 'core.button',
                  layout: { mode: 'flow', order: 2 },
                  props: {
                    label: '制作中',
                    variant: 'pill',
                    style: { fontSize: '12px', padding: '5px 12px' },
                  },
                },
                {
                  id: 'tea-orders-filter-done',
                  alias: 'core.button',
                  layout: { mode: 'flow', order: 3 },
                  props: {
                    label: '已完成',
                    variant: 'pill',
                    style: { fontSize: '12px', padding: '5px 12px' },
                  },
                },
              ],
            },
            {
              id: 'tea-orders-history-title',
              alias: 'core.text',
              layout: { mode: 'flow', order: 3 },
              props: {
                text: '历史点单记录',
                variant: 'heading',
                style: { fontSize: '14px', fontWeight: 700, color: '#1C2621' },
              },
            },
            {
              id: 'tea-orders-history-list',
              alias: 'core.list',
              layout: { mode: 'flow', order: 4, width: '100%' },
              props: { bordered: false, split: false },
              children: [
                {
                  id: 'tea-orders-history-1',
                  alias: 'core.list-item',
                  layout: { mode: 'flow', order: 1, width: '100%' },
                  props: {
                    title: '山野抹茶生椰（少冰·微糖）',
                    description: '昨日 14:22 · 万象天地旗舰店',
                    note: '实付 ¥20',
                    thumb: `${IMAGE_BASE}/tea-matcha.jpg`,
                    arrow: true,
                  },
                  interactions: {
                    onClick: { type: 'navigate', targetPageId: 'tea-menu' },
                  },
                },
                {
                  id: 'tea-orders-history-2',
                  alias: 'core.list-item',
                  layout: { mode: 'flow', order: 2, width: '100%' },
                  props: {
                    title: '白桃沁雪芝士 × 2',
                    description: '上周六 · 安心外送已完成',
                    note: '实付 ¥42',
                    thumb: `${IMAGE_BASE}/tea-peach.jpg`,
                    arrow: true,
                  },
                  interactions: {
                    onClick: { type: 'navigate', targetPageId: 'tea-menu' },
                  },
                },
              ],
            },
            makeTabbar('tea-orders-tabbar', '取茶'),
          ],
        },
      },
      {
        id: 'tea-profile',
        name: '我的',
        layout: {
          id: 'tea-profile-screen',
          alias: 'core.screen',
          layout: { mode: 'flow', width: '100%' },
          props: {
            title: '茶客中心',
            statusTime: '9:41',
            surface: 'mini-program',
            chrome: 'wechat',
          },
          children: [
            {
              id: 'tea-profile-member-card',
              alias: 'core.panel',
              layout: { mode: 'flow', order: 1, width: '100%' },
              props: {
                tone: 'accent',
                gap: 10,
                style: {
                  padding: '14px',
                  borderRadius: '18px',
                  background: 'linear-gradient(135deg, #193A2E 0%, #245C49 100%)',
                  border: 'none',
                  boxShadow: '0 8px 20px rgba(25, 58, 46, 0.24)',
                },
              },
              children: [
                {
                  id: 'tea-profile-user-row',
                  alias: 'core.row',
                  layout: { mode: 'flow', order: 1, width: '100%' },
                  props: { gap: 10, align: 'center' },
                  children: [
                    {
                      id: 'tea-profile-avatar',
                      alias: 'core.avatar',
                      layout: { mode: 'flow', order: 1 },
                      props: {
                        text: '林',
                        size: 'medium',
                        shape: 'circle',
                        style: {
                          width: '44px',
                          height: '44px',
                          background: '#EED4A2',
                          color: '#1C2621',
                          fontSize: '17px',
                        },
                      },
                    },
                    {
                      id: 'tea-profile-user-info',
                      alias: 'core.stack',
                      layout: { mode: 'flow', order: 2 },
                      props: { gap: 3, style: { flex: '1 1 0', minWidth: 0 } },
                      children: [
                        {
                          id: 'tea-profile-user-top',
                          alias: 'core.row',
                          layout: { mode: 'flow', order: 1 },
                          props: { gap: 8, align: 'center' },
                          children: [
                            {
                              id: 'tea-profile-user-name',
                              alias: 'core.text',
                              layout: { mode: 'flow', order: 1 },
                              props: {
                                text: '林清浅',
                                variant: 'heading',
                                style: { fontSize: '16px', fontWeight: 700, color: '#FFFFFF' },
                              },
                            },
                            {
                              id: 'tea-profile-level-tag',
                              alias: 'core.tag',
                              layout: { mode: 'flow', order: 2 },
                              props: {
                                label: '黄金茶客',
                                tone: 'member',
                                style: {
                                  minHeight: '20px',
                                  padding: '0 8px',
                                  fontSize: '11px',
                                  background: '#F3DCAC',
                                  color: '#2A1E08',
                                },
                              },
                            },
                          ],
                        },
                        {
                          id: 'tea-profile-user-sub',
                          alias: 'core.text',
                          layout: { mode: 'flow', order: 2 },
                          props: {
                            text: '再消费 140 成长值升级黑金会员，全年享 88 折',
                            variant: 'caption',
                            style: { fontSize: '11px', color: 'rgba(255,255,255,0.82)' },
                          },
                        },
                      ],
                    },
                  ],
                },
                {
                  id: 'tea-profile-level-progress',
                  alias: 'core.progress',
                  layout: { mode: 'flow', order: 2, width: '100%' },
                  props: { value: 78, max: 100, tone: 'warning' },
                },
              ],
            },
            {
              id: 'tea-profile-stats-panel',
              alias: 'core.panel',
              layout: { mode: 'flow', order: 2, width: '100%' },
              props: {
                tone: 'default',
                gap: 0,
                style: {
                  padding: '12px 10px',
                  borderRadius: '16px',
                  background: '#FFFFFF',
                  border: '1px solid #EBE6DC',
                },
              },
              children: [
                {
                  id: 'tea-profile-stats-grid',
                  alias: 'core.grid',
                  layout: { mode: 'flow', order: 1, width: '100%' },
                  props: { columns: 3, gap: 8 },
                  children: [
                    {
                      id: 'tea-profile-stat-points',
                      alias: 'core.statistic',
                      layout: { mode: 'flow', order: 1 },
                      props: {
                        title: '茶豆积分',
                        value: '360',
                        style: { alignItems: 'center', textAlign: 'center' },
                      },
                    },
                    {
                      id: 'tea-profile-stat-coupons',
                      alias: 'core.statistic',
                      layout: { mode: 'flow', order: 2 },
                      props: {
                        title: '可用茶券',
                        value: '3',
                        suffix: '张',
                        style: { alignItems: 'center', textAlign: 'center' },
                      },
                    },
                    {
                      id: 'tea-profile-stat-balance',
                      alias: 'core.statistic',
                      layout: { mode: 'flow', order: 3 },
                      props: {
                        title: '钱包余额',
                        prefix: '¥',
                        value: '128',
                        style: { alignItems: 'center', textAlign: 'center' },
                      },
                    },
                  ],
                },
              ],
            },
            {
              id: 'tea-profile-quick-grid',
              alias: 'core.grid',
              layout: { mode: 'flow', order: 3, width: '100%' },
              props: { columns: 4, gap: 8 },
              children: [
                {
                  id: 'tea-profile-q-coupon',
                  alias: 'core.button',
                  layout: { mode: 'flow', order: 1 },
                  props: {
                    label: '领券',
                    variant: 'pill',
                    style: { padding: '8px 4px', fontSize: '12px', borderRadius: '12px' },
                  },
                },
                {
                  id: 'tea-profile-q-stamp',
                  alias: 'core.button',
                  layout: { mode: 'flow', order: 2 },
                  props: {
                    label: '集杯',
                    variant: 'pill',
                    style: { padding: '8px 4px', fontSize: '12px', borderRadius: '12px' },
                  },
                },
                {
                  id: 'tea-profile-q-gift',
                  alias: 'core.button',
                  layout: { mode: 'flow', order: 3 },
                  props: {
                    label: '礼品卡',
                    variant: 'pill',
                    style: { padding: '8px 4px', fontSize: '12px', borderRadius: '12px' },
                  },
                },
                {
                  id: 'tea-profile-q-invite',
                  alias: 'core.button',
                  layout: { mode: 'flow', order: 4 },
                  props: {
                    label: '邀新礼',
                    variant: 'pill',
                    style: { padding: '8px 4px', fontSize: '12px', borderRadius: '12px' },
                  },
                },
              ],
            },
            {
              id: 'tea-profile-service-list',
              alias: 'core.list',
              layout: { mode: 'flow', order: 4, width: '100%' },
              props: { bordered: false, split: false },
              children: [
                {
                  id: 'tea-profile-svc-address',
                  alias: 'core.list-item',
                  layout: { mode: 'flow', order: 1, width: '100%' },
                  props: {
                    title: '常用收货地址',
                    description: '南山区高新南一道 · 默认地址已设置',
                    arrow: true,
                  },
                },
                {
                  id: 'tea-profile-svc-invoice',
                  alias: 'core.list-item',
                  layout: { mode: 'flow', order: 2, width: '100%' },
                  props: {
                    title: '电子发票与账单',
                    description: '支持订单合并开具电子普通发票',
                    arrow: true,
                  },
                },
                {
                  id: 'tea-profile-svc-stores',
                  alias: 'core.list-item',
                  layout: { mode: 'flow', order: 3, width: '100%' },
                  props: {
                    title: '附近门店查询',
                    description: '查看营业时段与现萃排队情况',
                    arrow: true,
                  },
                  interactions: {
                    onClick: { type: 'navigate', targetPageId: 'tea-menu' },
                  },
                },
                {
                  id: 'tea-profile-svc-support',
                  alias: 'core.list-item',
                  layout: { mode: 'flow', order: 4, width: '100%' },
                  props: {
                    title: '在线茶饮客服',
                    description: '每日营业时间即时响应，漏送错送极速补发',
                    arrow: true,
                  },
                },
              ],
            },
            makeTabbar('tea-profile-tabbar', '我的'),
          ],
        },
      },
    ],
  },
};
