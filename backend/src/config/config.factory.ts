export type ServerFlavors = 'development' | 'production' | 'test';
export type BackendDatabaseDriver = 'sqlite' | 'postgres';

export interface BackendOAuthProviderConfig {
  appId?: string;
  appSecret?: string;
  redirectUri?: string;
}

export interface ServerConfig {
  ai: {
    provider: 'openai' | 'openaiCompatible';
    model: string;
    models: {
      pro: string;
      lite?: string;
      image?: string;
    };
    apiKey?: string;
    baseUrl?: string;
    /**
     * Embedding（素材库语义检索）独立配置 —— 不跟随主 chat provider。
     * 默认走 OpenAI（库里现有向量就是 OpenAI text-embedding-3-small 1536 维算的），
     * 这样即使主 provider 切到 openai-compatible(DeepSeek 等) 也能用同源向量检索。
     * model 始终有默认值；apiKey/baseUrl 缺失时 computeEmbedding 安全降级（不崩、不命中）。
     */
    embedding: {
      model: string;
      apiKey?: string;
      baseUrl?: string;
    };
    /**
     * 生图（AI Images）独立配置 —— 不跟随主 chat provider。
     * 这样主模型切到 DeepSeek（AI_PROVIDER=openai-compatible）时，生图仍共用同一套
     * 独立生图 API（如 MiniMax / OpenAI Images / 其他兼容端点），不会错落回 DeepSeek。
     * 环境变量：AI_IMAGE_PROVIDER、AI_IMAGE_MODEL、
     * AI_IMAGE_API_KEY（兼容 AI_IMAGE_GENERATION 直接填 key）、
     * AI_IMAGE_BASE_URL（支持仅填前缀或完整生图 URL，兼容 AI_IMAGE_API_URL），
     * AI_IMAGE_TIMEOUT_MS、AI_IMAGE_MAX_RETRIES、AI_IMAGE_OUTPUT_FORMAT。
     */
    image: {
      provider?: string;
      model?: string;
      apiKey?: string;
      baseUrl?: string;
      /**
       * 对外访问生成图片的 URL 前缀（AI_IMAGE_PUBLIC_BASE_URL / TEMPLATE_ASSET_PUBLIC_BASE_URL）。
       * 不配则默认输出 `/template-assets/<relativeStorageKey>`（由前端 public/ 或 Next fallback
       * 代理到后端 `GET /api/template-assets/*`）；部署在独立域名或 CDN 时可设为 `https://.../template-assets`。
       */
      publicBaseUrl?: string;
      timeoutMs?: number;
      maxRetries?: number;
      outputFormat?: 'png' | 'jpeg' | 'webp';
    };
    /**
     * 是否允许调用 AI 生图（OpenAI Images API）。默认 true。
     * 关掉后（AI_IMAGE_GENERATION=off|false|0|no|placeholder）模板配图一律走占位符，
     * 后端启动导入 / --with-images 都不再现生图，避免长耗时与按张计费。
     * 注意：已存在的图（asset.url 合法 或 磁盘缓存命中）仍会复用，因为复用是免费的。
     */
    imageGenerationEnabled: boolean;
    /**
     * 是否默认在生成/保存模板时实际调用生图 API 物化图片（AI_MATERIALIZE_IMAGES）。
     * 未显式配置时：`production` 默认 `true`，`development` / `test` 默认 `false`（走占位符）。
     */
    materializeImages: boolean;
    /**
     * 编辑器 agent QueryLoop 的最大迭代次数。默认 16，下限 4（低于则取默认）。
     * 由 EDITOR_AGENT_MAX_ITERATIONS 配置。
     */
    editorAgentMaxIterations: number;

    // ── Provider capability overrides (for openai-compatible) ──

    /** AI_REASONING_MODE — reasoning_content 处理方式 */
    reasoningMode?: 'none' | 'passthrough' | 'required';
    /** AI_CACHE_STRATEGY — 缓存策略 */
    cacheStrategy?: 'response_id' | 'prefix' | 'cache_key' | 'cache_control' | 'none';
    /** AI_SUPPORTS_DEVELOPER_ROLE — 是否保留 developer 角色 */
    supportsDeveloperRole?: boolean;
    /** AI_SUPPORTS_FORCED_TOOL_CHOICE — 是否允许强制 tool_choice（如 thinking 模式禁用） */
    supportsForcedToolChoice?: boolean;
    /** AI_CONTEXT_WINDOW — 上下文窗口大小覆盖 */
    contextWindow?: number;
    /** AI_EXTRA_PARAMS — 注入到每次 API 请求的额外参数 (JSON) */
    extraRequestParams?: Record<string, unknown>;
  };
  templates: {
    jsonImport: {
      enabled: boolean;
      directory?: string;
      deleteAfterImport: boolean;
    };
  };
  corsOrigins: string[];
  database: {
    driver: BackendDatabaseDriver;
    path?: string;
    url?: string;
    host?: string;
    port?: number;
    username?: string;
    password?: string;
    name?: string;
    ssl: boolean;
    logging: boolean;
    synchronize: boolean;
  };
  jwt: {
    secret: string;
    expiresIn: string;
  };
  serverFlavor: ServerFlavors;
  enableAgentEvalEndpoint: boolean;
  /** Usernames that are treated as administrators even before isAdmin is persisted. */
  adminUsernames: string[];
  /** When true, Express trusts one proxy hop so rate limits use the client IP. */
  trustProxy: boolean;
  /** Swagger and the OpenAPI file write stay off in production unless this is true. */
  enableSwagger: boolean;
  oauth: {
    qq: BackendOAuthProviderConfig;
    wechat: BackendOAuthProviderConfig;
  };
  port: number;
}

export class ConfigValidationError extends Error {
  constructor(readonly issues: string[]) {
    super(`Invalid backend configuration:\n- ${issues.join('\n- ')}`);
    this.name = 'ConfigValidationError';
  }
}

type EnvSource = NodeJS.ProcessEnv;
type CliArgs = readonly string[];

const DEV_JWT_SECRET_FALLBACK = 'dev-insecure-stable-jwt-secret-change-me';
const TEST_JWT_SECRET_FALLBACK = 'test-insecure-stable-jwt-secret-change-me';
const DEFAULT_JWT_EXPIRES_IN = '7d';
const DEFAULT_PORT = 4000;
const SERVER_FLAVOR_ENV_NAME = 'SERVER_FLAVOR';

export class ConfigFactory {
  private static readonly warnedJwtSecretFallbacks = new Set<ServerFlavors>();

  static applyStartupFlavor(
    source: EnvSource = process.env,
    argv: CliArgs = process.argv.slice(2),
  ): ServerFlavors {
    const requested = this.readCliServerFlavor(argv) ?? source.SERVER_FLAVOR ?? source.NODE_ENV;
    const serverFlavor = this.normalizeServerFlavor(requested);
    if (!serverFlavor || (source.NODE_ENV === 'production' && serverFlavor !== 'production')) {
      throw new Error(
        'Set an explicit server flavor. Production cannot start in development or test mode.',
      );
    }
    source[SERVER_FLAVOR_ENV_NAME] = serverFlavor;
    source.NODE_ENV = serverFlavor;
    return serverFlavor;
  }

  static build(
    source: EnvSource = process.env,
    argv: CliArgs = process.argv.slice(2),
  ): ServerConfig {
    const serverFlavor = this.resolveServerFlavor(source, argv);

    // Build provider-specific env var mapping
    const VAR_PREFIX: Record<string, string> = {
      openai: 'OPENAI',
      openaiCompatible: 'DEEPSEEK',
    };
    const configuredProvider = this.read(source, serverFlavor, 'AI_PROVIDER');
    const aiProvider =
      configuredProvider === 'openaiCompatible' || configuredProvider === 'openai-compatible'
        ? 'openaiCompatible'
        : 'openai';
    const prefix = VAR_PREFIX[aiProvider];

    // Latest stable models. v4-pro has 1M context + prefix caching;
    // GPT-5.5 uses Responses API with stateful caching.
    const defaultModel = aiProvider === 'openaiCompatible' ? 'deepseek-flash' : 'gpt-5.5';
    const aiProModel =
      this.read(source, serverFlavor, 'AI_PRO_MODEL') ??
      this.read(source, serverFlavor, 'AI_MODEL') ??
      defaultModel;
    const aiLiteModel = this.read(source, serverFlavor, 'AI_LITE_MODEL');
    const aiImageModel = this.read(source, serverFlavor, 'AI_IMAGE_MODEL');
    // Never reuse chat credentials for an independently configured endpoint.
    const openaiBaseUrl = this.read(source, serverFlavor, 'OPENAI_BASE_URL');
    const openaiKey = this.read(source, serverFlavor, 'OPENAI_API_KEY');
    const aiEmbeddingModel =
      this.read(source, serverFlavor, 'AI_EMBEDDING_MODEL') ?? 'text-embedding-3-small';
    const embeddingEndpoint = this.read(source, serverFlavor, 'AI_EMBEDDING_BASE_URL');
    const aiEmbeddingBaseUrl = embeddingEndpoint ?? openaiBaseUrl;
    const aiEmbeddingApiKey =
      this.read(source, serverFlavor, 'AI_EMBEDDING_API_KEY') ??
      (embeddingEndpoint ? undefined : openaiKey);
    // 生图开关与独立生图配置：
    // - AI_IMAGE_GENERATION 为 off/false/0/no/placeholder/disabled 时关闭；
    // - 若 AI_IMAGE_GENERATION 直接填写 API Key（非布尔开关值），视为开启并用作生图 key；
    // - key/baseUrl 独立于主 chat provider，确保主模型切 DeepSeek 时仍共用同一独立生图 API。
    const aiImageGenRaw = this.read(source, serverFlavor, 'AI_IMAGE_GENERATION')?.trim();
    const imageGenDisabledValues = ['off', 'false', '0', 'no', 'placeholder', 'disabled'];
    const imageGenEnabledValues = ['on', 'true', '1', 'yes', 'enabled'];
    const aiImageGenLower = aiImageGenRaw?.toLowerCase();
    const imageGenerationEnabled =
      aiImageGenLower == null || !imageGenDisabledValues.includes(aiImageGenLower);
    const aiImageGenerationKey =
      aiImageGenRaw &&
      !imageGenDisabledValues.includes(aiImageGenRaw.toLowerCase()) &&
      !imageGenEnabledValues.includes(aiImageGenRaw.toLowerCase())
        ? aiImageGenRaw
        : undefined;
    const imageEndpoint =
      this.read(source, serverFlavor, 'AI_IMAGE_BASE_URL') ??
      this.read(source, serverFlavor, 'AI_IMAGE_API_URL');
    const aiImageProvider = this.read(source, serverFlavor, 'AI_IMAGE_PROVIDER');
    const aiImageApiKey =
      this.read(source, serverFlavor, 'AI_IMAGE_API_KEY') ??
      aiImageGenerationKey ??
      (imageEndpoint || aiImageProvider ? undefined : openaiKey);
    const aiImageBaseUrl = imageEndpoint ?? openaiBaseUrl;
    const aiImagePublicBaseUrl =
      this.read(source, serverFlavor, 'AI_IMAGE_PUBLIC_BASE_URL') ??
      this.read(source, serverFlavor, 'TEMPLATE_ASSET_PUBLIC_BASE_URL');
    const aiImageTimeoutMs = this.readNumber(source, serverFlavor, 'AI_IMAGE_TIMEOUT_MS');
    const aiImageMaxRetries = this.readNumber(source, serverFlavor, 'AI_IMAGE_MAX_RETRIES');
    const aiImageOutputFormat = this.readImageOutputFormat(source, serverFlavor);
    const materializeImages =
      this.readBoolean(source, serverFlavor, 'AI_MATERIALIZE_IMAGES') ??
      serverFlavor === 'production';
    // 编辑器 agent 最大迭代次数：默认 16，下限 4。
    const EDITOR_AGENT_MAX_ITERATIONS_DEFAULT = 16;
    const EDITOR_AGENT_MAX_ITERATIONS_MIN = 4;
    const editorAgentMaxRaw = Number(
      this.read(source, serverFlavor, 'EDITOR_AGENT_MAX_ITERATIONS'),
    );
    const editorAgentMaxIterations =
      Number.isFinite(editorAgentMaxRaw) && editorAgentMaxRaw >= EDITOR_AGENT_MAX_ITERATIONS_MIN
        ? Math.floor(editorAgentMaxRaw)
        : EDITOR_AGENT_MAX_ITERATIONS_DEFAULT;
    const databaseDriver = this.readDatabaseDriver(source, serverFlavor);

    const providerKey = this.read(source, serverFlavor, `${prefix}_API_KEY`);
    const providerUrl = this.read(source, serverFlavor, `${prefix}_BASE_URL`);
    const genericKey = this.read(source, serverFlavor, 'AI_API_KEY');
    const genericUrl = this.read(source, serverFlavor, 'AI_BASE_URL');
    if (providerKey && aiProvider === 'openaiCompatible' && !providerUrl) {
      throw new Error('DEEPSEEK_BASE_URL is required with DEEPSEEK_API_KEY.');
    }
    if (serverFlavor === 'production') {
      if (aiImageGenerationKey && !this.read(source, serverFlavor, 'AI_IMAGE_API_KEY')) {
        throw new Error(
          'Use AI_IMAGE_API_KEY for production credentials and AI_IMAGE_GENERATION as a toggle.',
        );
      }
      if (this.read(source, serverFlavor, 'AI_IMAGE_API_KEY') && !imageEndpoint) {
        throw new Error('Set AI_IMAGE_BASE_URL with AI_IMAGE_API_KEY.');
      }
      if (this.read(source, serverFlavor, 'AI_EMBEDDING_API_KEY') && !embeddingEndpoint) {
        throw new Error('Set AI_EMBEDDING_BASE_URL with AI_EMBEDDING_API_KEY.');
      }
    }
    if (!providerKey && genericKey && !genericUrl) {
      throw new Error('Set AI_BASE_URL with AI_API_KEY or use provider-specific settings.');
    }
    const config: ServerConfig = {
      ai: {
        provider: aiProvider,
        model: aiProModel,
        models: {
          pro: aiProModel,
          ...(aiLiteModel ? { lite: aiLiteModel } : {}),
          ...(aiImageModel ? { image: aiImageModel } : {}),
        },
        embedding: {
          model: aiEmbeddingModel,
          ...(aiEmbeddingApiKey ? { apiKey: aiEmbeddingApiKey } : {}),
          ...(aiEmbeddingBaseUrl ? { baseUrl: aiEmbeddingBaseUrl } : {}),
        },
        image: {
          ...(aiImageProvider ? { provider: aiImageProvider } : {}),
          ...(aiImageModel ? { model: aiImageModel } : {}),
          ...(aiImageApiKey ? { apiKey: aiImageApiKey } : {}),
          ...(aiImageBaseUrl ? { baseUrl: aiImageBaseUrl } : {}),
          ...(aiImagePublicBaseUrl ? { publicBaseUrl: aiImagePublicBaseUrl } : {}),
          ...(aiImageTimeoutMs !== undefined ? { timeoutMs: aiImageTimeoutMs } : {}),
          ...(aiImageMaxRetries !== undefined ? { maxRetries: aiImageMaxRetries } : {}),
          ...(aiImageOutputFormat ? { outputFormat: aiImageOutputFormat } : {}),
        },
        // Keep each chat key paired with its own provider URL.
        apiKey: providerKey ?? genericKey,
        baseUrl: providerKey ? providerUrl : genericUrl,
        imageGenerationEnabled,
        materializeImages,
        editorAgentMaxIterations,
        // ── Provider capability overrides (for openai-compatible) ──
        reasoningMode: this.readReasoningMode(source, serverFlavor),
        cacheStrategy: this.readCacheStrategy(source, serverFlavor),
        supportsDeveloperRole:
          this.readBoolean(source, serverFlavor, 'AI_SUPPORTS_DEVELOPER_ROLE') ?? false,
        supportsForcedToolChoice: this.readBoolean(
          source,
          serverFlavor,
          'AI_SUPPORTS_FORCED_TOOL_CHOICE',
        ),
        contextWindow: this.readNumber(source, serverFlavor, 'AI_CONTEXT_WINDOW'),
        extraRequestParams: this.readJsonRecord(source, serverFlavor, 'AI_EXTRA_PARAMS'),
      },
      templates: {
        jsonImport: {
          enabled: this.readBoolean(source, serverFlavor, 'TEMPLATE_JSON_IMPORT_ENABLED') ?? true,
          directory: this.read(source, serverFlavor, 'TEMPLATE_JSON_IMPORT_DIR'),
          deleteAfterImport:
            this.readBoolean(source, serverFlavor, 'TEMPLATE_JSON_DELETE_AFTER_IMPORT') ?? true,
        },
      },
      corsOrigins: this.readList(source, serverFlavor, 'CORS_ORIGINS'),
      database: {
        driver: databaseDriver,
        path:
          this.read(source, serverFlavor, 'DB_PATH') ??
          this.read(source, serverFlavor, 'DEFAULT_DB_PATH'),
        url:
          this.read(source, serverFlavor, 'DATABASE_URL') ??
          this.read(source, serverFlavor, 'DB_URL'),
        host: this.read(source, serverFlavor, 'DB_HOST'),
        port: this.readNumber(source, serverFlavor, 'DB_PORT'),
        username:
          this.read(source, serverFlavor, 'DB_USERNAME') ??
          this.read(source, serverFlavor, 'DB_USER'),
        password: this.read(source, serverFlavor, 'DB_PASSWORD'),
        name:
          this.read(source, serverFlavor, 'DB_NAME') ??
          this.read(source, serverFlavor, 'DATABASE_NAME'),
        ssl: this.readBoolean(source, serverFlavor, 'DB_SSL') ?? false,
        logging: serverFlavor !== 'production',
        synchronize:
          this.readBoolean(source, serverFlavor, 'DB_SYNCHRONIZE') ?? serverFlavor !== 'production',
      },
      jwt: {
        secret: this.resolveJwtSecret(source, serverFlavor),
        expiresIn: this.read(source, serverFlavor, 'JWT_EXPIRES_IN') ?? DEFAULT_JWT_EXPIRES_IN,
      },
      serverFlavor,
      enableAgentEvalEndpoint:
        serverFlavor !== 'production' ||
        this.read(source, serverFlavor, 'ENABLE_AGENT_EVAL_ENDPOINT') === 'true',
      adminUsernames: this.readList(source, serverFlavor, 'ADMIN_USERNAMES'),
      trustProxy: this.readBoolean(source, serverFlavor, 'TRUST_PROXY') ?? false,
      enableSwagger:
        serverFlavor !== 'production' ||
        this.read(source, serverFlavor, 'ENABLE_SWAGGER') === 'true',
      oauth: {
        qq: {
          appId: this.read(source, serverFlavor, 'QQ_APP_ID'),
          appSecret: this.read(source, serverFlavor, 'QQ_APP_SECRET'),
          redirectUri: this.read(source, serverFlavor, 'QQ_REDIRECT_URI'),
        },
        wechat: {
          appId: this.read(source, serverFlavor, 'WECHAT_APP_ID'),
          appSecret: this.read(source, serverFlavor, 'WECHAT_APP_SECRET'),
          redirectUri: this.read(source, serverFlavor, 'WECHAT_REDIRECT_URI'),
        },
      },
      port: this.readNumber(source, serverFlavor, 'PORT') ?? DEFAULT_PORT,
    };

    this.validate(config);
    return config;
  }

  static envFilePaths(serverFlavor: ServerFlavors): string[] {
    const aliases = this.envFileAliases(serverFlavor);
    return aliases.flatMap((alias) => [`.env.${alias}.local`, `.env.${alias}`]);
  }

  static validate(config: ServerConfig): void {
    const issues: string[] = [];

    if (!Number.isInteger(config.port) || config.port < 1 || config.port > 65535) {
      issues.push('PORT must be an integer between 1 and 65535.');
    }

    if (config.serverFlavor === 'production') {
      if (
        config.jwt.secret.length < 32 ||
        /change[-_ ]?me|replace[-_ ]?with|^(.)\1+$/i.test(config.jwt.secret)
      ) {
        issues.push('JWT_SECRET must be a random production secret of at least 32 characters.');
      }
      for (const endpoint of [config.ai, config.ai.image, config.ai.embedding]) {
        if (!endpoint.apiKey || !endpoint.baseUrl) {
          continue;
        }
        try {
          const url = new URL(endpoint.baseUrl);
          if (url.protocol === 'https:' && !url.username && !url.password) {
            continue;
          }
        } catch {
          // Do not include a potentially sensitive URL in the error.
        }
        issues.push('AI endpoints with credentials require HTTPS without embedded credentials.');
      }
      if (config.database.synchronize) {
        issues.push('DB_SYNCHRONIZE must be false in production; run migrations instead.');
      }

      if (config.corsOrigins.length === 0) {
        issues.push('CORS_ORIGINS must list at least one explicit origin in production.');
      }
    }

    this.validateDatabase(config, issues);
    // Electron 桌面端通过自定义协议（如 app://）加载渲染层时，其请求 Origin 不是
    // http(s)，需在 CORS 白名单中显式允许。
    const desktopOriginSchemes = ['app:'];
    for (const origin of config.corsOrigins) {
      if (origin === '*') {
        issues.push('CORS_ORIGINS must not contain wildcard "*".');
        continue;
      }
      try {
        const parsed = new URL(origin);
        if (['http:', 'https:'].includes(parsed.protocol)) {
          if (parsed.origin !== origin) {
            issues.push(`CORS origin "${origin}" must be an http(s) origin without a path.`);
          }
        } else if (desktopOriginSchemes.includes(parsed.protocol)) {
          // 自定义 scheme 的 URL.origin 恒为 "null"，故按结构校验：不允许 path/query/fragment。
          const hasPath = parsed.pathname !== '' && parsed.pathname !== '/';
          if (hasPath || parsed.search !== '' || parsed.hash !== '') {
            issues.push(
              `CORS origin "${origin}" must be a desktop (app://) origin without a path.`,
            );
          }
        } else {
          issues.push(
            `CORS origin "${origin}" must be an http(s) or desktop (app://) origin without a path.`,
          );
        }
      } catch {
        issues.push(`CORS origin "${origin}" is not a valid URL origin.`);
      }
    }

    this.validateOAuthProvider('QQ', config.oauth.qq, issues);
    this.validateOAuthProvider('WECHAT', config.oauth.wechat, issues);

    if (issues.length) {
      throw new ConfigValidationError(issues);
    }
  }

  private static resolveServerFlavor(source: EnvSource, argv: CliArgs): ServerFlavors {
    return (
      this.normalizeServerFlavor(this.readCliServerFlavor(argv)) ??
      this.normalizeServerFlavor(source[SERVER_FLAVOR_ENV_NAME]) ??
      this.normalizeServerFlavor(source.NODE_ENV) ??
      'development'
    );
  }

  private static readCliServerFlavor(argv: CliArgs): string | undefined {
    const flags = ['--flavor', '--env', '--server-flavor'];

    for (let index = 0; index < argv.length; index += 1) {
      const arg = argv[index];
      const matchedInlineFlag = flags.find((flag) => arg.startsWith(`${flag}=`));
      if (matchedInlineFlag) {
        return arg.slice(matchedInlineFlag.length + 1);
      }

      if (flags.includes(arg)) {
        return argv[index + 1];
      }
    }

    return undefined;
  }

  private static normalizeServerFlavor(value: string | undefined): ServerFlavors | undefined {
    const normalized = this.clean(value)?.toLowerCase();
    if (normalized === 'prod' || normalized === 'production') {
      return 'production';
    }
    if (normalized === 'dev' || normalized === 'development') {
      return 'development';
    }
    if (normalized === 'test') {
      return 'test';
    }
    return undefined;
  }

  private static read(source: EnvSource, nodeEnv: ServerFlavors, name: string): string | undefined {
    const scopedName = `${this.scopePrefix(nodeEnv)}_${name}`;
    const scopedValue = this.clean(source[scopedName]);
    if (scopedValue) {
      return scopedValue;
    }

    return this.clean(source[name]);
  }

  private static readList(source: EnvSource, nodeEnv: ServerFlavors, name: string): string[] {
    return (this.read(source, nodeEnv, name) ?? '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  }

  private static readNumber(
    source: EnvSource,
    nodeEnv: ServerFlavors,
    name: string,
  ): number | undefined {
    const value = this.read(source, nodeEnv, name);
    if (!value) {
      return undefined;
    }

    const numberValue = Number(value);
    if (!Number.isFinite(numberValue)) {
      throw new Error(`Invalid number environment variable ${name}: ${value}`);
    }
    return numberValue;
  }

  private static resolveJwtSecret(source: EnvSource, nodeEnv: ServerFlavors): string {
    const configured = this.read(source, nodeEnv, 'JWT_SECRET');
    if (configured) {
      return configured;
    }

    if (nodeEnv === 'production') {
      throw new Error(
        'Missing required JWT secret for production. Set JWT_SECRET or PROD_JWT_SECRET ' +
          'to a stable random value before starting the backend.',
      );
    }

    if (!this.warnedJwtSecretFallbacks.has(nodeEnv)) {
      this.warnedJwtSecretFallbacks.add(nodeEnv);
      console.warn(
        `[ConfigFactory] ${this.scopePrefix(nodeEnv)}_JWT_SECRET/JWT_SECRET is not set; ` +
          'using a fixed insecure development fallback. Configure a stable secret ' +
          'in .env.*.local to keep sessions valid across environments.',
      );
    }

    return nodeEnv === 'test' ? TEST_JWT_SECRET_FALLBACK : DEV_JWT_SECRET_FALLBACK;
  }

  private static readBoolean(
    source: EnvSource,
    nodeEnv: ServerFlavors,
    name: string,
  ): boolean | undefined {
    const value = this.read(source, nodeEnv, name);
    if (!value) {
      return undefined;
    }

    const normalized = value.toLowerCase();
    if (['1', 'true', 'yes', 'on'].includes(normalized)) {
      return true;
    }
    if (['0', 'false', 'no', 'off'].includes(normalized)) {
      return false;
    }

    throw new Error(`Invalid boolean environment variable ${name}: ${value}`);
  }

  private static readReasoningMode(
    source: EnvSource,
    nodeEnv: ServerFlavors,
  ): 'none' | 'passthrough' | 'required' | undefined {
    const value = this.read(source, nodeEnv, 'AI_REASONING_MODE');
    if (!value) {
      return undefined;
    }
    if (value === 'none' || value === 'passthrough' || value === 'required') {
      return value;
    }
    throw new Error(`Invalid AI_REASONING_MODE: ${value}`);
  }

  private static readCacheStrategy(
    source: EnvSource,
    nodeEnv: ServerFlavors,
  ): 'response_id' | 'prefix' | 'cache_key' | 'cache_control' | 'none' | undefined {
    const value = this.read(source, nodeEnv, 'AI_CACHE_STRATEGY');
    if (!value) {
      return undefined;
    }
    if (
      value === 'response_id' ||
      value === 'prefix' ||
      value === 'cache_key' ||
      value === 'cache_control' ||
      value === 'none'
    ) {
      return value;
    }
    throw new Error(`Invalid AI_CACHE_STRATEGY: ${value}`);
  }

  private static readImageOutputFormat(
    source: EnvSource,
    nodeEnv: ServerFlavors,
  ): 'png' | 'jpeg' | 'webp' | undefined {
    const value = this.read(source, nodeEnv, 'AI_IMAGE_OUTPUT_FORMAT')?.toLowerCase();
    if (!value) {
      return undefined;
    }
    if (value === 'png' || value === 'jpeg' || value === 'webp') {
      return value;
    }
    throw new Error(`Invalid AI_IMAGE_OUTPUT_FORMAT: ${value}`);
  }

  private static readJsonRecord(
    source: EnvSource,
    nodeEnv: ServerFlavors,
    name: string,
  ): Record<string, unknown> | undefined {
    const raw = this.read(source, nodeEnv, name);
    if (!raw) {
      return undefined;
    }
    try {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
      throw new Error(`${name} must be a JSON object.`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Invalid JSON environment variable ${name}: ${message}`);
    }
  }

  private static readDatabaseDriver(
    source: EnvSource,
    nodeEnv: ServerFlavors,
  ): BackendDatabaseDriver {
    const value =
      this.read(source, nodeEnv, 'DATABASE_DRIVER') ?? this.read(source, nodeEnv, 'DB_DRIVER');
    if (!value) {
      return 'sqlite';
    }

    const normalized = value.toLowerCase();
    if (normalized === 'sqlite' || normalized === 'postgres') {
      return normalized;
    }

    throw new Error(`Unsupported database driver: ${value}`);
  }

  private static scopePrefix(nodeEnv: ServerFlavors): 'DEV' | 'PROD' | 'TEST' {
    if (nodeEnv === 'production') {
      return 'PROD';
    }
    if (nodeEnv === 'test') {
      return 'TEST';
    }
    return 'DEV';
  }

  private static envFileAliases(serverFlavor: ServerFlavors): string[] {
    if (serverFlavor === 'production') {
      return ['prod', 'production'];
    }
    if (serverFlavor === 'test') {
      return ['test'];
    }
    return ['dev', 'development'];
  }

  private static clean(value: string | undefined): string | undefined {
    const cleaned = value?.trim();
    if (!cleaned) {
      return undefined;
    }
    return cleaned;
  }

  private static validateOAuthProvider(
    label: 'QQ' | 'WECHAT',
    provider: BackendOAuthProviderConfig,
    issues: string[],
  ): void {
    const values = [provider.appId, provider.appSecret, provider.redirectUri];
    const configuredCount = values.filter(Boolean).length;
    if (configuredCount > 0 && configuredCount < values.length) {
      issues.push(`${label} OAuth config must set app id, app secret, and redirect URI together.`);
    }
    if (provider.redirectUri) {
      try {
        const parsed = new URL(provider.redirectUri);
        if (!['http:', 'https:'].includes(parsed.protocol)) {
          issues.push(`${label} OAuth redirect URI must use http or https.`);
        }
      } catch {
        issues.push(`${label} OAuth redirect URI is not a valid URL.`);
      }
    }
  }

  private static validateDatabase(config: ServerConfig, issues: string[]): void {
    if (config.database.driver === 'sqlite') {
      return;
    }

    if (config.database.url) {
      return;
    }

    if (!config.database.host) {
      issues.push('DB_HOST is required when DATABASE_DRIVER=postgres and DATABASE_URL is not set.');
    }
    if (!config.database.name) {
      issues.push('DB_NAME is required when DATABASE_DRIVER=postgres and DATABASE_URL is not set.');
    }
    if (!config.database.username) {
      issues.push(
        'DB_USERNAME or DB_USER is required when DATABASE_DRIVER=postgres ' +
          'and DATABASE_URL is not set.',
      );
      return;
    }
  }
}
