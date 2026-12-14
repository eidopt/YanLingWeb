import { NotFoundException } from '@nestjs/common';

import type { TemplateReadRepository } from '../../templates/repositories/templateRead.repository';
import { EditorAiConversation } from '../entities/editorAiConversation.entity';
import type {
  CreateEditorConversationInput,
  EditorConversationRepository,
} from '../repositories/editorConversation.repository';
import { EditorConversationService } from './editorConversation.service';
import { ProviderLogCompactionService } from './providerLogCompaction.service';

class FakeEditorConversationRepository implements EditorConversationRepository {
  readonly conversations = new Map<string, EditorAiConversation>();
  removed: string[] = [];

  create(input: CreateEditorConversationInput): EditorAiConversation {
    return createConversation(input);
  }

  save(conversation: EditorAiConversation): Promise<EditorAiConversation> {
    conversation.updatedAt = new Date('2026-05-29T01:00:00.000Z');
    this.conversations.set(keyFor(conversation.ownerUserId, conversation.templateId), conversation);
    return Promise.resolve(conversation);
  }

  remove(conversation: EditorAiConversation): Promise<void> {
    this.removed.push(conversation.templateId);
    this.conversations.delete(keyFor(conversation.ownerUserId, conversation.templateId));
    return Promise.resolve();
  }

  findByOwnerAndTemplate(
    ownerUserId: string,
    templateId: string,
  ): Promise<EditorAiConversation | null> {
    return Promise.resolve(this.conversations.get(keyFor(ownerUserId, templateId)) ?? null);
  }
}

class FakeTemplateReadRepository implements TemplateReadRepository {
  readonly accessible = new Set<string>();

  searchPublicTemplates(): Promise<[]> {
    return Promise.resolve([]);
  }

  findDiversitySummaries(): Promise<[]> {
    return Promise.resolve([]);
  }

  findOwnedPublishSnapshot(): Promise<null> {
    return Promise.resolve(null);
  }

  findAccessibleIdentity(ownerUserId: string, templateId: string) {
    if (!this.accessible.has(keyFor(ownerUserId, templateId))) {
      return Promise.resolve(null);
    }
    return Promise.resolve({ templateId, sourceTemplateId: null });
  }
}

function keyFor(ownerUserId: string, templateId: string): string {
  return `${ownerUserId}:${templateId}`;
}

function createConversation(
  overrides: Partial<EditorAiConversation> & CreateEditorConversationInput,
): EditorAiConversation {
  const now = new Date('2026-05-29T00:00:00.000Z');
  const { ownerUserId, templateId, ...rest } = overrides;
  return Object.assign(new EditorAiConversation(), {
    id: `conversation-${templateId}`,
    ownerUserId,
    templateId,
    messages: [],
    providerMessages: [],
    providerSession: null,
    createdAt: now,
    updatedAt: now,
    ...rest,
  });
}

function createService() {
  const conversations = new FakeEditorConversationRepository();
  const templates = new FakeTemplateReadRepository();
  const compaction = new ProviderLogCompactionService();
  const service = new EditorConversationService(conversations, templates, compaction);
  templates.accessible.add(keyFor('user-1', 'template-1'));
  return { service, conversations, templates };
}

describe('EditorConversationService repository boundary', () => {
  it('extracts the template id from editor conversation ids', () => {
    expect(
      EditorConversationService.templateIdFromConversationId('editor-template-demo%2Fone'),
    ).toBe('demo/one');
    expect(EditorConversationService.templateIdFromConversationId('other-demo')).toBeNull();
  });

  it('saves normalized conversation messages through the repository port', async () => {
    const { service, conversations } = createService();
    const longContent = 'x'.repeat(40_010);

    await expect(
      service.saveEditorConversation('user-1', 'template-1', {
        messages: [
          { role: 'system', content: 'ignored' },
          { role: 'user', content: '  hello  ' },
          { role: 'assistant', content: longContent },
        ],
      }),
    ).resolves.toMatchObject({
      templateId: 'template-1',
      messages: [{ role: 'user', content: 'hello' }, { role: 'assistant' }],
      updatedAt: '2026-05-29T01:00:00.000Z',
    });

    const saved = conversations.conversations.get(keyFor('user-1', 'template-1'));
    expect(saved?.messages[1]?.content).toHaveLength('[Earlier content omitted]\n'.length + 40_000);
  });

  it('removes an existing conversation when normalized messages are empty', async () => {
    const { service, conversations } = createService();
    conversations.conversations.set(
      keyFor('user-1', 'template-1'),
      createConversation({
        ownerUserId: 'user-1',
        templateId: 'template-1',
        messages: [{ role: 'user', content: 'hello' }],
      }),
    );

    await expect(
      service.saveEditorConversation('user-1', 'template-1', { messages: [] }),
    ).resolves.toEqual({
      templateId: 'template-1',
      messages: [],
      undoStack: null,
      updatedAt: null,
    });
    expect(conversations.removed).toEqual(['template-1']);
  });

  it('persists and reloads provider sessions through the repository port', async () => {
    const { service } = createService();
    const conversationId = 'editor-template-template-1';

    await service.saveEditorProviderSession(
      'user-1',
      conversationId,
      'gpt-test',
      'openai',
      'response-1',
    );

    await expect(
      service.loadEditorProviderSession('user-1', conversationId, 'gpt-test', 'openai'),
    ).resolves.toMatchObject({
      provider: 'openai',
      model: 'gpt-test',
      conversationId,
      previousResponseId: 'response-1',
    });
    await expect(
      service.loadEditorProviderSession('user-1', conversationId, 'gpt-test', 'openaiCompatible'),
    ).resolves.toBeNull();
  });

  it('throws when a template is not accessible', async () => {
    const { service } = createService();

    await expect(service.getEditorConversation('user-1', 'missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  // PR-E: 跨 session cache 上下文持久化
  describe('cache context persistence (PR-E)', () => {
    it('loadLastPrefixHash returns null when no row exists', async () => {
      const { service } = createService();
      await expect(service.loadLastPrefixHash('user-1', 'template-1')).resolves.toBeNull();
    });

    it('loadLastPrefixHash returns null when the field is empty or malformed', async () => {
      const { service, conversations } = createService();
      // 没有字段
      conversations.conversations.set(
        keyFor('user-1', 'template-1'),
        createConversation({ ownerUserId: 'user-1', templateId: 'template-1' }),
      );
      await expect(service.loadLastPrefixHash('user-1', 'template-1')).resolves.toBeNull();

      // 长度不对
      conversations.conversations.set(
        keyFor('user-1', 'template-1'),
        createConversation({
          ownerUserId: 'user-1',
          templateId: 'template-1',
          lastPrefixHash: 'short',
        }),
      );
      await expect(service.loadLastPrefixHash('user-1', 'template-1')).resolves.toBeNull();
    });

    it('saveCacheContext writes lastPrefixHash and cacheContext with updatedAt', async () => {
      const { service, conversations } = createService();
      await service.saveCacheContext('user-1', 'template-1', 'a1b2c3d4e5f60718', {
        provider: 'openai',
        model: 'gpt-test',
        cacheStrategy: 'response_id',
        lastCompactionStrategy: null,
        lastCacheHitRate: 0.42,
      });
      const row = conversations.conversations.get(keyFor('user-1', 'template-1'));
      expect(row?.lastPrefixHash).toBe('a1b2c3d4e5f60718');
      expect(row?.cacheContext).toMatchObject({
        provider: 'openai',
        model: 'gpt-test',
        cacheStrategy: 'response_id',
        lastCompactionStrategy: null,
        lastCacheHitRate: 0.42,
      });
      expect(typeof row?.cacheContext?.updatedAt).toBe('string');
    });

    it('saveCacheContext round-trips through loadLastPrefixHash', async () => {
      const { service } = createService();
      await service.saveCacheContext('user-1', 'template-1', 'abcdef0123456789', {
        provider: 'openaiCompatible',
        model: 'deepseek-v3',
        cacheStrategy: 'prefix',
        lastCompactionStrategy: 'skip',
        lastCacheHitRate: null,
      });
      await expect(service.loadLastPrefixHash('user-1', 'template-1')).resolves.toBe(
        'abcdef0123456789',
      );
    });

    it('saveCacheContext rejects malformed prefixHash (no write)', async () => {
      const { service, conversations } = createService();
      await service.saveCacheContext('user-1', 'template-1', 'not-hex', {
        provider: 'openai',
        model: 'gpt-test',
        cacheStrategy: 'none',
        lastCompactionStrategy: null,
        lastCacheHitRate: null,
      });
      expect(conversations.conversations.has(keyFor('user-1', 'template-1'))).toBe(false);
    });

    it('saveCompactSummary persists trimmed summary within char cap', async () => {
      const { service, conversations } = createService();
      const longSummary = 'x'.repeat(10_000);
      await service.saveCompactSummary('user-1', 'template-1', longSummary);
      const row = conversations.conversations.get(keyFor('user-1', 'template-1'));
      expect(row?.compactSummary).toHaveLength(8_000);
    });

    it('saveCompactSummary stores null when called with empty string', async () => {
      const { service, conversations } = createService();
      await service.saveCompactSummary('user-1', 'template-1', '');
      const row = conversations.conversations.get(keyFor('user-1', 'template-1'));
      expect(row?.compactSummary).toBeNull();
    });

    // PR-E review: the new `prefixChanged` boolean in the cache_diagnostic
    // SSE payload is wired through `computePrefixChanged` — assert all three
    // branches directly so regressions in the inline logic get caught here
    // instead of only in end-to-end editor stream tests.
    describe('computePrefixChanged (PR-E review)', () => {
      it('returns false when no prior hash exists (first turn)', () => {
        expect(EditorConversationService.computePrefixChanged(null, 'a'.repeat(16))).toBe(false);
      });

      it('returns false when stored hash matches current hash (stable cache)', () => {
        const hash = 'a'.repeat(16);
        expect(EditorConversationService.computePrefixChanged(hash, hash)).toBe(false);
      });

      it('returns true when stored hash differs from current hash (prefix shifted)', () => {
        const stored = 'a'.repeat(16);
        const current = 'b'.repeat(16);
        expect(EditorConversationService.computePrefixChanged(stored, current)).toBe(true);
      });

      it('returns true for any non-equal hashes including CJK hex digits', () => {
        // hashJson produces lowercase hex; verify a one-character diff trips the boolean.
        expect(
          EditorConversationService.computePrefixChanged('a'.repeat(16), `${'a'.repeat(15)}b`),
        ).toBe(true);
      });
    });

    describe('consolidated loadEditorTurnState and saveEditorTurnState', () => {
      it('loads and saves turn state with single template and conversation lookups', async () => {
        const { service, conversations, templates } = createService();
        const findIdentitySpy = jest.spyOn(templates, 'findAccessibleIdentity');
        const findConvSpy = jest.spyOn(conversations, 'findByOwnerAndTemplate');
        const saveConvSpy = jest.spyOn(conversations, 'save');
        const conversationId = 'editor-template-template-1';

        await service.saveEditorTurnState('user-1', conversationId, {
          model: 'gpt-test',
          providerName: 'openai',
          providerMessages: [{ role: 'user', content: '改标题' }],
          previousResponseId: 'resp-1',
          cacheContext: {
            prefixHash: 'a1b2c3d4e5f60718',
            context: {
              provider: 'openai',
              model: 'gpt-test',
              cacheStrategy: 'response_id',
              lastCompactionStrategy: null,
              lastCacheHitRate: 0.75,
            },
          },
        });

        expect(findIdentitySpy).toHaveBeenCalledTimes(1);
        expect(findConvSpy).toHaveBeenCalledTimes(1);
        expect(saveConvSpy).toHaveBeenCalledTimes(1);

        findIdentitySpy.mockClear();
        findConvSpy.mockClear();

        const loaded = await service.loadEditorTurnState(
          'user-1',
          conversationId,
          'gpt-test',
          'openai',
        );

        expect(findIdentitySpy).toHaveBeenCalledTimes(1);
        expect(findConvSpy).toHaveBeenCalledTimes(1);
        expect(loaded.templateId).toBe('template-1');
        expect(loaded.providerLog).toEqual([{ role: 'user', content: '改标题' }]);
        expect(loaded.providerSession?.previousResponseId).toBe('resp-1');
        expect(loaded.lastPrefixHash).toBe('a1b2c3d4e5f60718');
      });
    });
  });
});
