'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Palette,
  Layers,
  History,
  Save,
  Send,
  RotateCcw,
  ArrowUp,
  ArrowDown,
  Eye,
  EyeOff,
  Trash2,
  Plus,
  CheckCircle2,
  AlertCircle,
  Smartphone,
  Monitor,
} from 'lucide-react';
import { fetchWithAuth } from '@/lib/api';
import {
  ContentBlockRenderer,
  THEME_PRESET_STYLES,
} from '@/components/ContentBlockRenderer';
import { emitTenantThemeUpdated } from '@/lib/tenant-theme';
import type {
  SitePageDraftDto,
  ContentBlockDto,
  ContentBlockType,
  ContentVersionDto,
  ThemePresetCode,
} from '@restaurant-saas/contracts';

const BLOCK_TYPE_LABELS: Record<ContentBlockType, string> = {
  HERO_BANNER: 'Hero banner',
  PROMO_BANNER: 'Promo banner',
  OFFER_SPOTLIGHT: 'Offer spotlight',
  INFO_STRIP: 'Hours & info strip',
  STORY_SECTION: 'Story section',
  LINK_LIST: 'Link list',
};

const ACCENT_SWATCHES = [
  { label: 'Ember', hex: '#C84B1F' },
  { label: 'Saffron', hex: '#B45309' },
  { label: 'Forest', hex: '#166534' },
  { label: 'Slate Blue', hex: '#1D4ED8' },
  { label: 'Ocean', hex: '#0F766E' },
  { label: 'Plum', hex: '#7C2D50' },
  { label: 'Terracotta', hex: '#9A3412' },
  { label: 'Charcoal', hex: '#161513' },
];

function createDefaultBlock(type: ContentBlockType, sortOrder: number): ContentBlockDto {
  const id = `${type.toLowerCase()}_${Date.now().toString(36)}`;
  switch (type) {
    case 'HERO_BANNER':
      return {
        id,
        blockType: type,
        schemaVersion: 1,
        sortOrder,
        isVisible: true,
        props: {
          headline: 'Seasonal kitchen & wood-fired plates',
          subheadline: 'Crafted fresh daily with locally sourced ingredients',
          ctaLabel: 'Browse menu',
          ctaHref: '#menu-catalog',
        },
      };
    case 'PROMO_BANNER':
      return {
        id,
        blockType: type,
        schemaVersion: 1,
        sortOrder,
        isVisible: true,
        props: {
          badge: 'Special',
          title: 'Weekday lunch combo',
          description: 'Complimentary beverage with any main course before 3 PM',
          offerCode: 'LUNCH20',
        },
      };
    case 'OFFER_SPOTLIGHT':
      return {
        id,
        blockType: type,
        schemaVersion: 1,
        sortOrder,
        isVisible: true,
        props: {
          heading: 'Active restaurant offers',
          highlightText: 'Eligible offers apply automatically at checkout',
          validUntilText: 'Valid this week',
          showActiveOffers: true,
        },
      };
    case 'INFO_STRIP':
      return {
        id,
        blockType: type,
        schemaVersion: 1,
        sortOrder,
        isVisible: true,
        props: {
          hoursText: 'Open daily · 11:00 AM – 11:00 PM',
          addressText: '100 Feet Road, Indiranagar',
          phoneText: '+91 80 4123 4567',
          serviceNote: 'Dine-in QR ordering',
        },
      };
    case 'STORY_SECTION':
      return {
        id,
        blockType: type,
        schemaVersion: 1,
        sortOrder,
        isVisible: true,
        props: {
          title: 'Our kitchen',
          body: 'We roast our spices in-house every morning and slow-simmer our stocks for 12 hours.',
        },
      };
    case 'LINK_LIST':
      return {
        id,
        blockType: type,
        schemaVersion: 1,
        sortOrder,
        isVisible: true,
        props: {
          heading: 'Quick links',
          links: [{ label: 'Jump to menu', url: '#menu-catalog' }],
        },
      };
  }
}

export default function OwnerContentBuilderPage() {
  const [activeTab, setActiveTab] = useState<'editor' | 'theme' | 'versions'>('editor');
  const [previewMode, setPreviewMode] = useState<'desktop' | 'mobile'>('desktop');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [page, setPage] = useState<SitePageDraftDto | null>(null);
  const [themePreset, setThemePreset] = useState<ThemePresetCode>('WARM_LINEN');
  const [accentColor, setAccentColor] = useState('#C84B1F');
  const [tagline, setTagline] = useState('');
  const [blocks, setBlocks] = useState<ContentBlockDto[]>([]);
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [changeSummary, setChangeSummary] = useState('');
  const [versions, setVersions] = useState<ContentVersionDto[]>([]);

  const showToast = (msg: string) => {
    setSuccessMessage(msg);
    setTimeout(() => setSuccessMessage(null), 4000);
  };

  const loadPageAndVersions = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await fetchWithAuth<SitePageDraftDto>('/v1/owner/site/pages?slug=home');
      setPage(data);
      setThemePreset(data.themePreset);
      setAccentColor(data.accentColor);
      setTagline(data.tagline || '');
      setBlocks(data.blocks || []);
      if (data.blocks?.length > 0 && !selectedBlockId) {
        setSelectedBlockId(data.blocks[0].id);
      }
      const verList = await fetchWithAuth<ContentVersionDto[]>(
        `/v1/owner/site/pages/${data.id}/versions`
      );
      setVersions(verList || []);
    } catch (err: any) {
      setError(err?.message || 'Failed to load storefront content builder');
    } finally {
      setLoading(false);
    }
  }, [selectedBlockId]);

  useEffect(() => {
    loadPageAndVersions();
  }, [loadPageAndVersions]);

  const selectedBlock = useMemo(
    () => blocks.find((b) => b.id === selectedBlockId) || null,
    [blocks, selectedBlockId]
  );

  const handleSaveDraft = async () => {
    if (!page) return;
    try {
      setSaving(true);
      setError(null);
      const updated = await fetchWithAuth<SitePageDraftDto>(
        `/v1/owner/site/pages/${page.id}/draft`,
        {
          method: 'PUT',
          body: JSON.stringify({
            title: page.title,
            themePreset,
            accentColor,
            tagline,
            blocks: blocks.map((b, i) => ({ ...b, sortOrder: i })),
          }),
        }
      );
      setPage(updated);
      setBlocks(updated.blocks);
      emitTenantThemeUpdated(updated.tenantId, themePreset, accentColor);
      showToast('Draft saved');
    } catch (err: any) {
      setError(err?.message || 'Failed to save draft');
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    if (!page) return;
    try {
      setPublishing(true);
      setError(null);
      await fetchWithAuth<SitePageDraftDto>(`/v1/owner/site/pages/${page.id}/draft`, {
        method: 'PUT',
        body: JSON.stringify({
          title: page.title,
          themePreset,
          accentColor,
          tagline,
          blocks: blocks.map((b, i) => ({ ...b, sortOrder: i })),
        }),
      });
      const ver = await fetchWithAuth<ContentVersionDto>(
        `/v1/owner/site/pages/${page.id}/publish`,
        {
          method: 'POST',
          body: JSON.stringify({
            changeSummary: changeSummary.trim() || 'Published storefront update',
          }),
        }
      );
      setChangeSummary('');
      emitTenantThemeUpdated(page.tenantId, themePreset, accentColor);
      showToast(`Published version v${ver.versionNumber}`);
      await loadPageAndVersions();
    } catch (err: any) {
      setError(err?.message || 'Failed to publish storefront');
    } finally {
      setPublishing(false);
    }
  };

  const handleRollback = async (versionId: string, versionNumber: number) => {
    if (!page) return;
    try {
      setPublishing(true);
      setError(null);
      await fetchWithAuth(`/v1/owner/site/pages/${page.id}/rollback`, {
        method: 'POST',
        body: JSON.stringify({ versionId }),
      });
      showToast(`Rolled back to v${versionNumber}`);
      await loadPageAndVersions();
      setActiveTab('editor');
    } catch (err: any) {
      setError(err?.message || 'Failed to rollback version');
    } finally {
      setPublishing(false);
    }
  };

  const addBlock = (type: ContentBlockType) => {
    const newBlock = createDefaultBlock(type, blocks.length);
    setBlocks((prev) => [...prev, newBlock]);
    setSelectedBlockId(newBlock.id);
  };

  const moveBlock = (index: number, direction: -1 | 1) => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= blocks.length) return;
    setBlocks((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(nextIndex, 0, item);
      return copy.map((b, i) => ({ ...b, sortOrder: i }));
    });
  };

  const toggleVisibility = (id: string) => {
    setBlocks((prev) =>
      prev.map((b) => (b.id === id ? { ...b, isVisible: !b.isVisible } : b))
    );
  };

  const removeBlock = (id: string) => {
    setBlocks((prev) => prev.filter((b) => b.id !== id));
    if (selectedBlockId === id) {
      setSelectedBlockId(null);
    }
  };

  const updateSelectedProp = (key: string, value: unknown) => {
    if (!selectedBlockId) return;
    setBlocks((prev) =>
      prev.map((b) =>
        b.id === selectedBlockId
          ? { ...b, props: { ...(b.props as Record<string, unknown>), [key]: value } }
          : b
      )
    );
  };

  if (loading && !page) {
    return (
      <div className="rounded-xl border border-[#E5E1D8] bg-white p-10 text-center text-sm text-[#7A756D]">
        Loading storefront content builder...
      </div>
    );
  }

  const activeTheme = THEME_PRESET_STYLES[themePreset] || THEME_PRESET_STYLES.WARM_LINEN;

  return (
    <div className="min-w-0 space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[#E5E1D8] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-medium text-[#161513]">Storefront builder</h1>
          <p className="mt-1 text-sm text-[#524F49]">
            Configure theme template, promo banners, and offer blocks without code
            {page?.publishedVersionNumber ? (
              <span className="ml-2 font-mono-code text-xs tabular-nums text-[#7A756D]">
                · Live v{page.publishedVersionNumber}
              </span>
            ) : (
              <span className="ml-2 text-xs text-[#7A756D]">· Draft only</span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSaveDraft}
            disabled={saving || publishing}
            className="flex h-9 items-center gap-2 rounded-lg border border-[#E5E1D8] bg-white px-3.5 text-xs font-medium text-[#161513] transition-colors hover:bg-[#EFECE6] disabled:opacity-50"
          >
            <Save className="h-4 w-4 text-[#524F49]" strokeWidth={1.5} />
            {saving ? 'Saving...' : 'Save draft'}
          </button>

          <button
            type="button"
            onClick={handlePublish}
            disabled={saving || publishing}
            className="flex h-9 items-center gap-2 rounded-lg bg-[#C84B1F] px-4 text-xs font-medium text-white transition-colors hover:bg-[#B03F17] disabled:opacity-50"
          >
            <Send className="h-4 w-4" strokeWidth={1.5} />
            {publishing ? 'Publishing...' : 'Publish live'}
          </button>
        </div>
      </div>

      {/* Feedback */}
      {successMessage && (
        <div className="flex items-center gap-2.5 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 text-sm text-[#166534]">
          <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.5} />
          <span>{successMessage}</span>
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]">
          <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.5} />
          <span>{error}</span>
        </div>
      )}

      {/* Sub-Tabs */}
      <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[#E5E1D8] bg-[#EFECE6] p-1 text-xs font-medium">
        <button
          type="button"
          onClick={() => setActiveTab('editor')}
          className={`flex items-center gap-2 rounded-md px-3 py-1.5 transition-colors ${
            activeTab === 'editor'
              ? 'bg-white text-[#161513]'
              : 'text-[#524F49] hover:text-[#161513]'
          }`}
        >
          <Layers className="h-4 w-4 text-[#7A756D]" strokeWidth={1.5} />
          Blocks &amp; preview
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('theme')}
          className={`flex items-center gap-2 rounded-md px-3 py-1.5 transition-colors ${
            activeTab === 'theme'
              ? 'bg-white text-[#161513]'
              : 'text-[#524F49] hover:text-[#161513]'
          }`}
        >
          <Palette className="h-4 w-4 text-[#7A756D]" strokeWidth={1.5} />
          Theme &amp; branding
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('versions')}
          className={`flex items-center gap-2 rounded-md px-3 py-1.5 transition-colors ${
            activeTab === 'versions'
              ? 'bg-white text-[#161513]'
              : 'text-[#524F49] hover:text-[#161513]'
          }`}
        >
          <History className="h-4 w-4 text-[#7A756D]" strokeWidth={1.5} />
          Version history ({versions.length})
        </button>
      </div>

      {/* Tab 1: Blocks & Live Preview */}
      {activeTab === 'editor' && (
        <div className="grid min-w-0 grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Left: Block Stack & Property Editor */}
          <div className="min-w-0 space-y-4 xl:col-span-5">
            <div className="space-y-3 rounded-xl border border-[#E5E1D8] bg-white p-4">
              <div className="flex items-center justify-between border-b border-[#E5E1D8] pb-3">
                <h2 className="text-sm font-medium text-[#161513]">Content blocks</h2>
                <span className="font-mono-code text-xs tabular-nums text-[#7A756D]">
                  {blocks.length} / 25
                </span>
              </div>

              {/* Add Block Buttons */}
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(BLOCK_TYPE_LABELS) as ContentBlockType[]).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => addBlock(type)}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-[#E5E1D8] bg-[#F7F6F2] px-2.5 text-xs font-medium text-[#161513] transition-colors hover:bg-[#EFECE6]"
                  >
                    <Plus className="h-3.5 w-3.5 text-[#7A756D]" strokeWidth={1.5} />
                    {BLOCK_TYPE_LABELS[type]}
                  </button>
                ))}
              </div>

              {/* Block List */}
              <div className="space-y-2 pt-1">
                {blocks.map((blk, idx) => {
                  const isSelected = blk.id === selectedBlockId;
                  return (
                    <div
                      key={blk.id}
                      onClick={() => setSelectedBlockId(blk.id)}
                      className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border p-3 transition-colors ${
                        isSelected
                          ? 'border-[#C84B1F] bg-[#EFECE6]'
                          : 'border-[#E5E1D8] bg-white hover:bg-[#F7F6F2]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[#161513]">
                          {BLOCK_TYPE_LABELS[blk.blockType] || blk.blockType}
                        </div>
                        <div className="truncate text-[11px] text-[#7A756D]">
                          {String(
                            (blk.props as any).headline ||
                              (blk.props as any).title ||
                              (blk.props as any).heading ||
                              (blk.props as any).hoursText ||
                              blk.id
                          )}
                        </div>
                      </div>

                      <div
                        className="flex items-center gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => moveBlock(idx, -1)}
                          disabled={idx === 0}
                          aria-label="Move up"
                          className="flex h-7 w-7 items-center justify-center rounded-md text-[#524F49] hover:bg-white disabled:opacity-30"
                        >
                          <ArrowUp className="h-3.5 w-3.5" strokeWidth={1.5} />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveBlock(idx, 1)}
                          disabled={idx === blocks.length - 1}
                          aria-label="Move down"
                          className="flex h-7 w-7 items-center justify-center rounded-md text-[#524F49] hover:bg-white disabled:opacity-30"
                        >
                          <ArrowDown className="h-3.5 w-3.5" strokeWidth={1.5} />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleVisibility(blk.id)}
                          aria-label="Toggle visibility"
                          className="flex h-7 w-7 items-center justify-center rounded-md text-[#524F49] hover:bg-white"
                        >
                          {blk.isVisible ? (
                            <Eye className="h-3.5 w-3.5" strokeWidth={1.5} />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5 text-[#7A756D]" strokeWidth={1.5} />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => removeBlock(blk.id)}
                          aria-label="Remove block"
                          className="flex h-7 w-7 items-center justify-center rounded-md text-[#7A756D] hover:bg-[#FEF2F2] hover:text-[#991B1B]"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Selected Block Property Editor */}
            {selectedBlock && (
              <div className="space-y-3 rounded-xl border border-[#E5E1D8] bg-white p-4">
                <div className="border-b border-[#E5E1D8] pb-2.5">
                  <h3 className="text-sm font-medium text-[#161513]">
                    Edit {BLOCK_TYPE_LABELS[selectedBlock.blockType]}
                  </h3>
                </div>

                {selectedBlock.blockType === 'HERO_BANNER' && (
                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="mb-1 block font-medium text-[#524F49]">Headline *</label>
                      <input
                        type="text"
                        value={(selectedBlock.props as any).headline || ''}
                        onChange={(e) => updateSelectedProp('headline', e.target.value)}
                        className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-medium text-[#524F49]">Subheadline</label>
                      <input
                        type="text"
                        value={(selectedBlock.props as any).subheadline || ''}
                        onChange={(e) => updateSelectedProp('subheadline', e.target.value)}
                        className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513]"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block font-medium text-[#524F49]">Button label</label>
                        <input
                          type="text"
                          value={(selectedBlock.props as any).ctaLabel || ''}
                          onChange={(e) => updateSelectedProp('ctaLabel', e.target.value)}
                          className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513]"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block font-medium text-[#524F49]">Button link</label>
                        <input
                          type="text"
                          value={(selectedBlock.props as any).ctaHref || ''}
                          onChange={(e) => updateSelectedProp('ctaHref', e.target.value)}
                          className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513]"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {selectedBlock.blockType === 'PROMO_BANNER' && (
                  <div className="space-y-3 text-xs">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block font-medium text-[#524F49]">Badge</label>
                        <input
                          type="text"
                          value={(selectedBlock.props as any).badge || ''}
                          onChange={(e) => updateSelectedProp('badge', e.target.value)}
                          className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513]"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block font-medium text-[#524F49]">Offer code</label>
                        <input
                          type="text"
                          value={(selectedBlock.props as any).offerCode || ''}
                          onChange={(e) => updateSelectedProp('offerCode', e.target.value)}
                          className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 font-mono-code text-sm text-[#161513]"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="mb-1 block font-medium text-[#524F49]">Title *</label>
                      <input
                        type="text"
                        value={(selectedBlock.props as any).title || ''}
                        onChange={(e) => updateSelectedProp('title', e.target.value)}
                        className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-medium text-[#524F49]">Description</label>
                      <input
                        type="text"
                        value={(selectedBlock.props as any).description || ''}
                        onChange={(e) => updateSelectedProp('description', e.target.value)}
                        className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513]"
                      />
                    </div>
                  </div>
                )}

                {selectedBlock.blockType === 'OFFER_SPOTLIGHT' && (
                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="mb-1 block font-medium text-[#524F49]">Heading *</label>
                      <input
                        type="text"
                        value={(selectedBlock.props as any).heading || ''}
                        onChange={(e) => updateSelectedProp('heading', e.target.value)}
                        className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-medium text-[#524F49]">Highlight text</label>
                      <input
                        type="text"
                        value={(selectedBlock.props as any).highlightText || ''}
                        onChange={(e) => updateSelectedProp('highlightText', e.target.value)}
                        className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-medium text-[#524F49]">Validity note</label>
                      <input
                        type="text"
                        value={(selectedBlock.props as any).validUntilText || ''}
                        onChange={(e) => updateSelectedProp('validUntilText', e.target.value)}
                        className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513]"
                      />
                    </div>
                  </div>
                )}

                {selectedBlock.blockType === 'INFO_STRIP' && (
                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="mb-1 block font-medium text-[#524F49]">Opening hours</label>
                      <input
                        type="text"
                        value={(selectedBlock.props as any).hoursText || ''}
                        onChange={(e) => updateSelectedProp('hoursText', e.target.value)}
                        className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-medium text-[#524F49]">Address</label>
                      <input
                        type="text"
                        value={(selectedBlock.props as any).addressText || ''}
                        onChange={(e) => updateSelectedProp('addressText', e.target.value)}
                        className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513]"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block font-medium text-[#524F49]">Phone</label>
                        <input
                          type="text"
                          value={(selectedBlock.props as any).phoneText || ''}
                          onChange={(e) => updateSelectedProp('phoneText', e.target.value)}
                          className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513]"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block font-medium text-[#524F49]">Service note</label>
                        <input
                          type="text"
                          value={(selectedBlock.props as any).serviceNote || ''}
                          onChange={(e) => updateSelectedProp('serviceNote', e.target.value)}
                          className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513]"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {selectedBlock.blockType === 'STORY_SECTION' && (
                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="mb-1 block font-medium text-[#524F49]">Title *</label>
                      <input
                        type="text"
                        value={(selectedBlock.props as any).title || ''}
                        onChange={(e) => updateSelectedProp('title', e.target.value)}
                        className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-medium text-[#524F49]">Body *</label>
                      <textarea
                        rows={3}
                        value={(selectedBlock.props as any).body || ''}
                        onChange={(e) => updateSelectedProp('body', e.target.value)}
                        className="w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] p-3 text-sm text-[#161513]"
                      />
                    </div>
                  </div>
                )}

                {selectedBlock.blockType === 'LINK_LIST' && (
                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="mb-1 block font-medium text-[#524F49]">Heading *</label>
                      <input
                        type="text"
                        value={(selectedBlock.props as any).heading || ''}
                        onChange={(e) => updateSelectedProp('heading', e.target.value)}
                        className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513]"
                      />
                    </div>
                    <div className="text-[11px] text-[#7A756D]">
                      First link label &amp; URL:
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder="Label"
                        value={(selectedBlock.props as any).links?.[0]?.label || ''}
                        onChange={(e) => {
                          const links = [...((selectedBlock.props as any).links || [])];
                          links[0] = { ...(links[0] || { url: '/' }), label: e.target.value };
                          updateSelectedProp('links', links);
                        }}
                        className="h-9 rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513]"
                      />
                      <input
                        type="text"
                        placeholder="https://... or /path"
                        value={(selectedBlock.props as any).links?.[0]?.url || ''}
                        onChange={(e) => {
                          const links = [...((selectedBlock.props as any).links || [])];
                          links[0] = { ...(links[0] || { label: 'Link' }), url: e.target.value };
                          updateSelectedProp('links', links);
                        }}
                        className="h-9 rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513]"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right: Live Storefront Preview */}
          <div className="min-w-0 space-y-3 xl:col-span-7">
            <div className="flex items-center justify-between rounded-xl border border-[#E5E1D8] bg-white px-4 py-2.5">
              <div className="flex items-center gap-2 text-xs font-medium text-[#524F49]">
                <span>Live preview</span>
                <span className="text-[#7A756D]">· {activeTheme.name}</span>
              </div>

              <div className="flex items-center gap-1 rounded-lg border border-[#E5E1D8] bg-[#EFECE6] p-0.5">
                <button
                  type="button"
                  onClick={() => setPreviewMode('desktop')}
                  aria-label="Desktop preview"
                  className={`flex h-7 w-8 items-center justify-center rounded-md ${
                    previewMode === 'desktop' ? 'bg-white text-[#161513]' : 'text-[#7A756D]'
                  }`}
                >
                  <Monitor className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('mobile')}
                  aria-label="Mobile preview"
                  className={`flex h-7 w-8 items-center justify-center rounded-md ${
                    previewMode === 'mobile' ? 'bg-white text-[#161513]' : 'text-[#7A756D]'
                  }`}
                >
                  <Smartphone className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>
              </div>
            </div>

            <div
              style={{ backgroundColor: activeTheme.pageBg, borderColor: activeTheme.border }}
              className="rounded-xl border p-4"
            >
              <div
                className={`mx-auto transition-colors ${
                  previewMode === 'mobile' ? 'max-w-sm' : 'w-full'
                }`}
              >
                <ContentBlockRenderer
                  themePreset={themePreset}
                  accentColor={accentColor}
                  blocks={blocks}
                  compact={previewMode === 'mobile'}
                />
              </div>
            </div>

            {/* Publish Note */}
            <div className="flex flex-col gap-2 rounded-xl border border-[#E5E1D8] bg-white p-4 sm:flex-row sm:items-center">
              <input
                type="text"
                placeholder="Optional release note (e.g. Added weekend brunch banner)"
                value={changeSummary}
                onChange={(e) => setChangeSummary(e.target.value)}
                className="h-9 flex-1 rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-xs text-[#161513] focus:border-[#C84B1F] focus:outline-none"
              />
              <button
                type="button"
                onClick={handlePublish}
                disabled={publishing}
                className="h-9 rounded-lg bg-[#C84B1F] px-4 text-xs font-medium text-white transition-colors hover:bg-[#B03F17]"
              >
                Publish version
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Theme & Branding */}
      {activeTab === 'theme' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 rounded-xl border border-[#E5E1D8] bg-white p-5 lg:col-span-7">
            <h2 className="text-base font-medium text-[#161513]">Theme template</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {(Object.keys(THEME_PRESET_STYLES) as ThemePresetCode[]).map((code) => {
                const preset = THEME_PRESET_STYLES[code];
                const selected = themePreset === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setThemePreset(code)}
                    className={`rounded-xl border p-4 text-left transition-colors ${
                      selected
                        ? 'border-[#C84B1F] bg-[#EFECE6]'
                        : 'border-[#E5E1D8] bg-white hover:bg-[#F7F6F2]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-[#161513]">{preset.name}</span>
                      <div className="flex items-center gap-1">
                        <span
                          className="h-4 w-4 rounded border border-[#E5E1D8]"
                          style={{ backgroundColor: preset.pageBg }}
                        />
                        <span
                          className="h-4 w-4 rounded border border-[#E5E1D8]"
                          style={{ backgroundColor: preset.cardBg }}
                        />
                      </div>
                    </div>
                    <p className="mt-1 text-xs text-[#7A756D]">{preset.description}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-4 rounded-xl border border-[#E5E1D8] bg-white p-5 lg:col-span-5">
            <h2 className="text-base font-medium text-[#161513]">Accent &amp; tagline</h2>

            <div>
              <label className="mb-2 block text-xs font-medium text-[#524F49]">
                Accent color
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {ACCENT_SWATCHES.map((sw) => (
                  <button
                    key={sw.hex}
                    type="button"
                    onClick={() => setAccentColor(sw.hex)}
                    className={`flex h-9 items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors ${
                      accentColor.toUpperCase() === sw.hex
                        ? 'border-[#161513] bg-[#EFECE6] text-[#161513]'
                        : 'border-[#E5E1D8] bg-white text-[#524F49]'
                    }`}
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full"
                      style={{ backgroundColor: sw.hex }}
                    />
                    {sw.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#524F49]">
                Storefront tagline
              </label>
              <input
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="Freshly prepared to order"
                className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-sm text-[#161513] focus:border-[#C84B1F] focus:outline-none"
              />
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Version History & Rollback */}
      {activeTab === 'versions' && (
        <div className="rounded-xl border border-[#E5E1D8] bg-white">
          <div className="border-b border-[#E5E1D8] px-5 py-3.5">
            <h2 className="text-sm font-medium text-[#161513]">Published versions</h2>
            <p className="mt-0.5 text-xs text-[#7A756D]">
              Inspect snapshots and roll back to any previous published state
            </p>
          </div>

          {versions.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#7A756D]">
              No published versions yet. Click Publish live to create v1.
            </div>
          ) : (
            <div className="divide-y divide-[#E5E1D8]">
              {versions.map((v) => (
                <div
                  key={v.id}
                  className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-code text-sm font-medium tabular-nums text-[#161513]">
                        v{v.versionNumber}
                      </span>
                      {v.isCurrentPublished && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-2 py-0.5 text-[11px] font-medium text-[#166534]">
                          Live
                        </span>
                      )}
                      <span className="text-xs text-[#524F49]">
                        {THEME_PRESET_STYLES[v.themePreset]?.name || v.themePreset}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-[#7A756D]">
                      {v.changeSummary || 'Published update'} ·{' '}
                      {new Date(v.publishedAt).toLocaleString()} ·{' '}
                      <span className="tabular-nums">{v.blocksSnapshot.length}</span> blocks
                    </div>
                  </div>

                  {!v.isCurrentPublished && (
                    <button
                      type="button"
                      onClick={() => handleRollback(v.id, v.versionNumber)}
                      disabled={publishing}
                      className="flex h-8 items-center gap-1.5 rounded-lg border border-[#E5E1D8] bg-[#F7F6F2] px-3 text-xs font-medium text-[#161513] transition-colors hover:bg-[#EFECE6]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
                      Restore v{v.versionNumber}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
