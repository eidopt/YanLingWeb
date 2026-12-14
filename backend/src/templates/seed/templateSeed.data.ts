import * as commerceMarket from '../../../../mock/commerce-market.json';
import * as serviceCenter from '../../../../mock/service-center.json';
import { ARTISAN_TEA_MINIAPP_SEED } from './artisanTeaMiniapp.seed';

export interface TemplateSeedException {
  templateId: string;
  ownerUserId?: string | null;
  sourceTemplateId?: string | null;
  isPublic?: boolean;
  name: string;
  tagline: string;
  description: string;
  accent: string;
  category: string;
  displayCategory?: string;
  platformCategories?: string[];
  functionalCategories?: string[];
  traits: string[];
  tags?: string[];
  cssVars: Record<string, string>;
  cssAnimations?: Record<string, string>;
  visualAssets?: unknown[];
  componentTemplates: Record<string, unknown>;
  layoutDocument: Record<string, unknown>;
}

// Keep the built-in fallback and the startup JSON import on the same layout.
export const TEMPLATE_SEED_DATA: TemplateSeedException[] = [
  ARTISAN_TEA_MINIAPP_SEED,
  commerceMarket,
  serviceCenter,
];
