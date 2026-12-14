'use client';

import {
  type CreateWithAiResult,
  SearchService,
  type SearchTemplatesResult,
  type TemplateSummary,
} from '../services/SearchService';
import { useCallback, useMemo } from 'react';
import { searchResultsStateActions, useSearchResultsSnapshot } from 'state/searchResultsState';
import { Box, Button, Inline, Input, Stack, Tag, Text } from 'ui/base';

interface SearchResultsProps {
  token?: string | null;
  onSelectTemplate?: (templateId: string) => void;
  onCreateWithAi?: (query: string) => void;
}

export function SearchResults({ token, onSelectTemplate, onCreateWithAi }: SearchResultsProps) {
  const state = useSearchResultsSnapshot();
  const service = useMemo(() => new SearchService(() => token ?? null), [token]);

  const handleSearch = useCallback(async () => {
    const trimmed = state.query.trim();
    if (!trimmed) {
      return;
    }

    searchResultsStateActions.setLoading();

    try {
      const result = await service.submit(trimmed);

      if (service.isSearchResult(result)) {
        searchResultsStateActions.setResults(result);
      } else if (service.isCreateResult(result)) {
        searchResultsStateActions.setCreated(result);
        onCreateWithAi?.(result.query);
      }
    } catch (err) {
      searchResultsStateActions.setError(err instanceof Error ? err.message : '搜索失败');
    }
  }, [state.query, service, onCreateWithAi]);

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent) => {
      if (event.key === 'Enter') {
        void handleSearch();
      }
    },
    [handleSearch],
  );

  return (
    <Box className="search-container">
      <Inline wrap={false} gap="sm" className="search-input-wrap">
        <Input
          type="text"
          className="search-input"
          aria-label="搜索模板"
          placeholder="搜索模板，或直接描述你想要的应用..."
          value={state.query}
          onChange={(event) => searchResultsStateActions.setQuery(event.target.value)}
          onKeyDown={handleKeyDown}
        />
        <Button type="button" className="search-button" onClick={handleSearch} disabled={state.status === 'loading'}>
          {state.status === 'loading' ? '搜索中...' : '搜索'}
        </Button>
      </Inline>

      {state.status === 'results' && <SearchResultsList results={state.results} onSelect={onSelectTemplate} />}

      {state.status === 'created' && <CreateResultCard result={state.result} />}

      {state.status === 'error' && (
        <Text variant="danger" role="alert">
          {state.message}
        </Text>
      )}
    </Box>
  );
}

function SearchResultsList({
  results,
  onSelect,
}: {
  results: SearchTemplatesResult;
  onSelect?: (templateId: string) => void;
}) {
  if (results.total === 0) {
    return (
      <Box className="search-empty">
        <Text>未找到匹配的模板。</Text>
        <Text variant="muted" size="sm">
          试试换个关键词，或直接描述你想要生成的应用。
        </Text>
      </Box>
    );
  }

  return (
    <Box className="search-results">
      <Box className="search-results-header">
        <Text as="span">共找到 {results.total} 个模板</Text>
      </Box>
      <Stack className="search-results-list" gap="sm">
        {results.results.map((template: TemplateSummary) => (
          <TemplateCard key={template.templateId} template={template} onClick={() => onSelect?.(template.templateId)} />
        ))}
      </Stack>
    </Box>
  );
}

function TemplateCard({ template, onClick }: { template: TemplateSummary; onClick?: () => void }) {
  return (
    <Button
      variant="embedded"
      type="button"
      className="template-card"
      onClick={onClick}
      style={{
        borderInlineStart: '3px solid ' + template.accent,
        padding: 'var(--app-space-3)',
        textAlign: 'left',
        background: 'var(--app-surface-1)',
        borderRadius: 'var(--app-radius-md)',
      }}
    >
      <Stack as="span" gap="sm">
        <Inline as="span" justify="space-between">
          <Text as="span" weight="bold">
            {template.name}
          </Text>
          <Tag tone="primary">{template.category}</Tag>
        </Inline>
        <Text as="span" variant="secondary" size="sm">
          {template.tagline}
        </Text>
        <Inline as="span" gap="xs">
          {template.tags.slice(0, 3).map((tag: string) => (
            <Tag key={tag} size="sm">
              {tag}
            </Tag>
          ))}
        </Inline>
      </Stack>
    </Button>
  );
}

function CreateResultCard({ result }: { result: CreateWithAiResult }) {
  return (
    <Box className="create-result">
      <Box className="create-result-header">
        <Text as="span" className="create-result-icon">
          已就绪
        </Text>
        <Text as="span">正在打开编辑器，AI 将为你生成模板。</Text>
      </Box>
      <Text className="create-result-desc">基于你的描述“{result.query}”</Text>
    </Box>
  );
}
