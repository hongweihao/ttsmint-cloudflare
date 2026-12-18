/**
 * MCP 密钥卡片使用的文案。模块保持无依赖，让浏览器控制器和 Astro
 * 组件可以使用同一份源文件。
 */

export const MCP_LOCALES = Object.freeze(['en', 'zh-CN', 'ja', 'ko', 'es']);
export const DEFAULT_MCP_LOCALE = 'en';
export const MCP_DEFAULT_LOCALE = DEFAULT_MCP_LOCALE;
export const MCP_API_KEY_PLACEHOLDER = 'YOUR_API_KEY';

const COPY = {
  en: {
    title: 'Generate speech with MCP',
    lead: 'Connect an AI client to generate MP3 audio and subtitles with the same Credits as the web app.',
    keysTitle: 'API keys', keysLead: 'One key works with both MCP and the OpenAI-compatible speech API.',
    readerTitle: 'API access',
    readerLead: 'Generate MP3 audio with the OpenAI-compatible speech API.',
    readerUrlLabel: 'Speech endpoint', readerModelLabel: 'Model', readerVoiceLabel: 'TTSMint voice',
    readerCopyUrl: 'Copy URL', readerCopyModel: 'Copy model', readerCopyVoice: 'Copy voice ID',
    readerCopyTemplate: 'Copy curl command', readerCopyOnce: 'Copy curl command with this key',
    readerTemplateHint: 'Replace YOUR_API_KEY with your API key, then run the command to save speech.mp3.',
    readerSameText: 'the same key, exact text, and audio settings',
    readerBilling: 'Generated pre-read audio consumes Credits even if you skip it. Each request rounds up to a 100-character unit, multiplied by the voice rate. Only the same key, exact text, and audio settings reuse a ready result for a fixed 5 minutes without another charge; a hit does not extend the window. Changing text or settings, or generating after expiry, may charge again. Revoking the key blocks further access.',
    readerCopySuccess: 'Copied.',
    readerVoiceUnavailable: 'The voice list is temporarily unavailable. The default voice is shown.',
    loading: 'Loading MCP keys…',
    signIn: 'Sign in to manage MCP keys.',
    nameLabel: 'Key name',
    namePlaceholder: 'e.g. My desktop client',
    create: 'Create API key',
    creating: 'Creating API key…',
    limitHint: 'Up to 10 active keys. The full key is shown only once after creation.',
    secretLabel: 'Copy this key now and save it in your client',
    copyKey: 'Copy key',
    hideSecret: 'I saved it; hide the key',
    keyListLabel: 'My MCP keys',
    unnamedKey: 'MCP key',
    keyCount: (count) => `You have ${count} active MCP key${count === 1 ? '' : 's'}.`,
    keyLimit: 'You have reached the limit of 10 active keys. Revoke an older key first.',
    keyEmpty: 'You have not created an MCP key yet.',
    createdAt: 'Created',
    lastUsedAt: 'Last used',
    neverUsed: 'Never used',
    revoke: 'Revoke',
    revoking: 'Revoking…',
    revokeAria: (name) => `Revoke MCP key ${name}`,
    instructionsTitle: 'Connect an MCP client',
    endpointLabel: 'MCP server URL',
    copyEndpoint: 'Copy server URL',
    endpointAria: 'Copy the MCP server URL',
    configTitle: 'Generic client configuration',
    configHint: 'The copied JSON contains a placeholder only. Replace it with your API key in the client on your device.',
    copyConfig: 'Copy generic JSON config',
    configAria: 'Copy generic MCP JSON configuration',
    copyAgent: 'Copy setup instructions for an agent',
    agentAria: 'Copy MCP setup instructions for an AI agent',
    copyFallbackLabel: 'Text to copy manually',
    copyKeySuccess: 'API key copied.',
    copyEndpointSuccess: 'MCP server URL copied.',
    copyConfigSuccess: 'Generic JSON configuration copied.',
    copyAgentSuccess: 'Agent setup instructions copied.',
    copyKeyFallback: 'Could not copy the key automatically. Select the key and copy it manually.',
    copyFallback: 'Could not copy automatically. The text is selected below; copy it manually.',
    copyEmpty: 'There is nothing to copy yet.',
    retry: 'Retry',
    stepAdd: 'Add a remote MCP server in your client and choose Streamable HTTP.',
    stepServer: 'Use this server URL:',
    stepAuth: 'Add the request header',
    stepTools: 'After connecting, call list_voices to choose a voice, generate_speech to create speech, and list_recent_generations to find recent downloads.',
    usage: 'Each request accepts up to 5,000 characters. generate_speech consumes Credits per call; list_voices and list_recent_generations do not consume Credits. When available, delivery=download returns an MP3 or subtitle link that expires after 24 hours.',
    clientRequirements: 'Your client must support custom Authorization headers and audio results. Revoking a key invalidates later requests immediately.',
    placeholderNote: `Replace ${MCP_API_KEY_PLACEHOLDER} with your key locally in the client. Never paste an API key into shared configuration or an agent prompt.`,
    errors: {
      generic: 'MCP key management is temporarily unavailable. Please try again later.',
      unauthorized: 'Your session has expired. Sign in again to manage MCP keys.',
      sessionRequired: 'Sign in to manage MCP keys.',
      invalidParam: 'Enter a key name between 1 and 64 characters.',
      keyLimit: 'You have reached the limit of 10 active keys. Revoke an older key first.',
      keyNotFound: 'This key was not found or has already been revoked.',
      accountDisabled: 'Your account is disabled and cannot manage MCP keys.',
      unavailable: 'MCP key management is temporarily unavailable. Please try again later.',
      notFound: 'The MCP key operation was not found. Please try again.',
      method: 'This MCP key operation is not supported. Please try again.',
    },
    statuses: {
      created: 'API key created. Copy it now; the full key will not be shown again.',
      revoked: 'API key revoked. Later requests using it will fail.',
      creating: 'Creating API key…',
      revoking: 'Revoking API key…',
    },
    keySummary: ({ name, prefix, created, lastUsed }) => `${name} · ${prefix}… · ${createdAtLabel('en')} ${created} · ${lastUsedAtLabel('en')} ${lastUsed}`,
  },
  'zh-CN': {
    title: '通过 MCP 生成语音',
    lead: '连接 AI 客户端，生成 MP3 音频和字幕，与网页共用 Credits。',
    keysTitle: 'API 密钥', keysLead: '同一密钥可用于 MCP 和兼容 OpenAI 的语音接口。',
    readerTitle: 'API 接入',
    readerLead: '通过兼容 OpenAI 的语音 API 生成 MP3。',
    readerUrlLabel: '语音生成地址', readerModelLabel: '模型', readerVoiceLabel: 'TTSMint 音色',
    readerCopyUrl: '复制 URL', readerCopyModel: '复制模型', readerCopyVoice: '复制音色 ID',
    readerCopyTemplate: '复制 curl 命令', readerCopyOnce: '复制含此密钥的 curl 命令',
    readerTemplateHint: '将 YOUR_API_KEY 换成你的 API 密钥，运行命令后会生成 speech.mp3。',
    readerSameText: '同一密钥、相同文本和音频配置',
    readerBilling: '预读音频一旦合成就会消耗 Credits，即使随后跳过。每次请求按 100 字符向上进位，再乘以音色倍率。只有同一密钥、相同文本和音频配置可在结果 ready 后固定 5 分钟内复用，不重复扣费；命中不续期。更改文本或配置、过期后重新生成可能再次扣费。撤销密钥会阻止后续访问。',
    readerCopySuccess: '已复制。',
    readerVoiceUnavailable: '音色列表暂不可用，当前显示默认音色。',
    loading: '正在加载 MCP 密钥…',
    signIn: '请登录后管理 MCP 密钥。',
    nameLabel: '密钥名称',
    namePlaceholder: '例如：我的桌面客户端',
    create: '创建 API 密钥',
    creating: '正在创建 API 密钥…',
    limitHint: '最多 10 个有效密钥。完整密钥仅在创建后显示一次。',
    secretLabel: '请立即复制并保存在客户端',
    copyKey: '复制密钥',
    hideSecret: '我已保存，隐藏密钥',
    keyListLabel: '我的 MCP 密钥',
    unnamedKey: 'MCP 密钥',
    keyCount: (count) => `你有 ${count} 个有效 MCP 密钥。`,
    keyLimit: '已达到 10 个有效密钥上限，请先撤销旧密钥。',
    keyEmpty: '你还没有创建 MCP 密钥。',
    createdAt: '创建于',
    lastUsedAt: '最近使用',
    neverUsed: '尚未使用',
    revoke: '撤销',
    revoking: '正在撤销…',
    revokeAria: (name) => `撤销 MCP 密钥 ${name}`,
    instructionsTitle: '连接 MCP 客户端',
    endpointLabel: 'MCP 服务器 URL',
    copyEndpoint: '复制服务器 URL',
    endpointAria: '复制 MCP 服务器 URL',
    configTitle: '通用客户端配置',
    configHint: '复制的 JSON 只包含占位符。请在设备上的客户端内替换为你的 API 密钥。',
    copyConfig: '复制通用 JSON 配置',
    configAria: '复制通用 MCP JSON 配置',
    copyAgent: '复制配置说明给Agent',
    agentAria: '复制给 AI Agent 的 MCP 配置说明',
    copyFallbackLabel: '需要手动复制的文本',
    copyKeySuccess: 'API 密钥已复制。',
    copyEndpointSuccess: 'MCP 服务器 URL 已复制。',
    copyConfigSuccess: '通用 JSON 配置已复制。',
    copyAgentSuccess: 'Agent 配置说明已复制。',
    copyKeyFallback: '无法自动复制密钥，请选中密钥后手动复制。',
    copyFallback: '无法自动复制，下面的文本已选中，请手动复制。',
    copyEmpty: '当前没有可复制的内容。',
    retry: '重试',
    stepAdd: '在客户端添加远程 MCP 服务器，并选择 Streamable HTTP。',
    stepServer: '使用此服务器 URL：',
    stepAuth: '添加请求头',
    stepTools: '连接后，调用 list_voices 选择音色，调用 generate_speech 生成语音，调用 list_recent_generations 查找最近的下载结果。',
    usage: '每次请求最多接收 5000 个字符。generate_speech 每次调用都会消耗 Credits；list_voices 和 list_recent_generations 不消耗 Credits。可用时，delivery=download 会返回 24 小时后过期的 MP3 或字幕下载链接。',
    clientRequirements: '客户端需要支持自定义 Authorization 请求头和音频结果。撤销密钥后，后续请求会立即失效。',
    placeholderNote: `请在客户端本地将 ${MCP_API_KEY_PLACEHOLDER} 替换为你的密钥。不要把 API 密钥粘贴到共享配置或 Agent 提示中。`,
    errors: {
      generic: 'MCP 密钥管理暂时不可用，请稍后重试。',
      unauthorized: '登录状态已过期，请重新登录后管理 MCP 密钥。',
      sessionRequired: '请登录后管理 MCP 密钥。',
      invalidParam: '请输入 1 至 64 个字符的密钥名称。',
      keyLimit: '已达到 10 个有效密钥上限，请先撤销旧密钥。',
      keyNotFound: '密钥不存在或已经撤销。',
      accountDisabled: '你的账号已停用，无法管理 MCP 密钥。',
      unavailable: 'MCP 密钥管理暂时不可用，请稍后重试。',
      notFound: '找不到此 MCP 密钥操作，请重试。',
      method: '不支持此 MCP 密钥操作，请重试。',
    },
    statuses: {
      created: 'API 密钥已创建，请立即复制；完整密钥不会再次显示。',
      revoked: 'API 密钥已撤销，之后使用它的请求会失败。',
      creating: '正在创建 API 密钥…',
      revoking: '正在撤销 API 密钥…',
    },
    keySummary: ({ name, prefix, created, lastUsed }) => `${name} · ${prefix}… · 创建于 ${created} · 最近使用 ${lastUsed}`,
  },
  ja: {
    title: 'MCP で音声を生成',
    lead: 'AI クライアントを接続し、ウェブアプリと同じ Credits で MP3 音声と字幕を生成します。',
    keysTitle: 'API キー', keysLead: '同じキーを MCP と OpenAI 互換の音声 API の両方で使えます。',
    readerTitle: 'API 接続',
    readerLead: 'OpenAI 互換の音声 API で MP3 を生成します。',
    readerUrlLabel: '音声生成の URL', readerModelLabel: 'モデル', readerVoiceLabel: 'TTSMint 音声',
    readerCopyUrl: 'URL をコピー', readerCopyModel: 'モデルをコピー', readerCopyVoice: '音声 ID をコピー',
    readerCopyTemplate: 'curl コマンドをコピー', readerCopyOnce: 'このキー付きの curl コマンドをコピー',
    readerTemplateHint: 'YOUR_API_KEY を自分の API キーに置き換えて実行すると、speech.mp3 が保存されます。',
    readerSameText: '同じキー、同一のテキスト、同じ音声設定',
    readerBilling: '先読み音声は再生せず飛ばしても生成された時点で Credits を消費します。各リクエストは 100 文字単位に切り上げ、音声倍率を掛けます。同じキー、同一のテキスト、同じ音声設定の場合のみ、ready から固定 5 分間は追加料金なしで再利用でき、ヒットしても期限は延長されません。テキストや設定の変更、期限後の再生成は再課金される場合があります。キーの失効後はアクセスできません。',
    readerCopySuccess: 'コピーしました。',
    readerVoiceUnavailable: '音声一覧を取得できません。既定の音声を表示しています。',
    loading: 'MCP キーを読み込み中…',
    signIn: 'MCP キーを管理するにはログインしてください。',
    nameLabel: 'キー名',
    namePlaceholder: '例：デスクトップクライアント',
    create: 'API キーを作成',
    creating: 'API キーを作成中…',
    limitHint: '有効なキーは最大 10 個です。完全なキーは作成後に一度だけ表示されます。',
    secretLabel: '今すぐコピーしてクライアントに保存してください',
    copyKey: 'キーをコピー',
    hideSecret: '保存しました。キーを隠す',
    keyListLabel: 'マイ MCP キー',
    unnamedKey: 'MCP キー',
    keyCount: (count) => `有効な MCP キーは ${count} 個です。`,
    keyLimit: '有効なキーが 10 個の上限に達しました。先に古いキーを取り消してください。',
    keyEmpty: 'MCP キーはまだ作成されていません。',
    createdAt: '作成日',
    lastUsedAt: '最終使用',
    neverUsed: '未使用',
    revoke: '取り消す',
    revoking: '取り消し中…',
    revokeAria: (name) => `MCP キー「${name}」を取り消す`,
    instructionsTitle: 'MCP クライアントを接続',
    endpointLabel: 'MCP サーバー URL',
    copyEndpoint: 'サーバー URL をコピー',
    endpointAria: 'MCP サーバー URL をコピー',
    configTitle: '汎用クライアント設定',
    configHint: 'コピーされる JSON にはプレースホルダーだけが含まれます。端末のクライアントで API キーに置き換えてください。',
    copyConfig: 'JSON 設定をコピー',
    configAria: '汎用 MCP JSON 設定をコピー',
    copyAgent: 'Agent 用の設定手順をコピー',
    agentAria: 'AI Agent 用の MCP 設定手順をコピー',
    copyFallbackLabel: '手動でコピーするテキスト',
    copyKeySuccess: 'API キーをコピーしました。',
    copyEndpointSuccess: 'MCP サーバー URL をコピーしました。',
    copyConfigSuccess: '汎用 JSON 設定をコピーしました。',
    copyAgentSuccess: 'Agent 用の設定手順をコピーしました。',
    copyKeyFallback: 'キーを自動でコピーできませんでした。キーを選択して手動でコピーしてください。',
    copyFallback: '自動コピーできませんでした。下のテキストを選択して手動でコピーしてください。',
    copyEmpty: 'コピーできる内容がありません。',
    retry: '再試行',
    stepAdd: 'クライアントでリモート MCP サーバーを追加し、Streamable HTTP を選択します。',
    stepServer: 'このサーバー URL を使用します：',
    stepAuth: 'リクエストヘッダーを追加します',
    stepTools: '接続後、list_voices で音声を選び、generate_speech で音声を生成し、list_recent_generations で最近のダウンロードを確認します。',
    usage: '1 回のリクエストは最大 5,000 文字です。generate_speech は呼び出しごとに Credits を消費します。list_voices と list_recent_generations は Credits を消費しません。利用可能な場合、delivery=download は 24 時間で期限切れになる MP3 または字幕リンクを返します。',
    clientRequirements: 'クライアントはカスタム Authorization ヘッダーと音声結果に対応している必要があります。キーを取り消すと、それ以降のリクエストは直ちに無効になります。',
    placeholderNote: `クライアント内で ${MCP_API_KEY_PLACEHOLDER} をキーにローカルで置き換えてください。API キーを共有設定や Agent プロンプトに貼り付けないでください。`,
    errors: {
      generic: 'MCP キー管理を一時的に利用できません。しばらくしてから再試行してください。',
      unauthorized: 'セッションの有効期限が切れました。もう一度ログインしてください。',
      sessionRequired: 'MCP キーを管理するにはログインしてください。',
      invalidParam: '1～64 文字のキー名を入力してください。',
      keyLimit: '有効なキーが 10 個の上限に達しました。先に古いキーを取り消してください。',
      keyNotFound: 'キーが見つからないか、すでに取り消されています。',
      accountDisabled: 'アカウントが無効になっているため、MCP キーを管理できません。',
      unavailable: 'MCP キー管理を一時的に利用できません。しばらくしてから再試行してください。',
      notFound: 'MCP キー操作が見つかりません。もう一度お試しください。',
      method: 'この MCP キー操作には対応していません。もう一度お試しください。',
    },
    statuses: {
      created: 'API キーを作成しました。今すぐコピーしてください。完全なキーは再表示されません。',
      revoked: 'API キーを取り消しました。以降このキーを使うリクエストは失敗します。',
      creating: 'API キーを作成中…',
      revoking: 'API キーを取り消し中…',
    },
    keySummary: ({ name, prefix, created, lastUsed }) => `${name} · ${prefix}… · 作成日 ${created} · 最終使用 ${lastUsed}`,
  },
  ko: {
    title: 'MCP로 음성 생성',
    lead: 'AI 클라이언트를 연결하고 웹 앱과 같은 Credits로 MP3 오디오와 자막을 생성하세요.',
    keysTitle: 'API 키', keysLead: '같은 키를 MCP와 OpenAI 호환 음성 API에 사용할 수 있습니다.',
    readerTitle: 'API 연결',
    readerLead: 'OpenAI 호환 음성 API로 MP3를 생성합니다.',
    readerUrlLabel: '음성 생성 URL', readerModelLabel: '모델', readerVoiceLabel: 'TTSMint 음성',
    readerCopyUrl: 'URL 복사', readerCopyModel: '모델 복사', readerCopyVoice: '음성 ID 복사',
    readerCopyTemplate: 'curl 명령 복사', readerCopyOnce: '이 키가 포함된 curl 명령 복사',
    readerTemplateHint: 'YOUR_API_KEY를 자신의 API 키로 바꾸고 실행하면 speech.mp3가 저장됩니다.',
    readerSameText: '동일한 키, 같은 텍스트와 음성 설정',
    readerBilling: '미리 읽기 음성은 건너뛰어도 생성되면 Credits가 청구됩니다. 요청마다 100자 단위로 올림한 뒤 음성 배율을 곱합니다. 동일한 키, 같은 텍스트와 음성 설정인 경우에만 ready 이후 고정 5분 동안 추가 청구 없이 재사용되며 사용해도 만료 시간이 연장되지 않습니다. 텍스트나 설정 변경 또는 만료 후 재생성은 다시 청구될 수 있습니다. 키를 취소하면 이후 접근할 수 없습니다.',
    readerCopySuccess: '복사했습니다.',
    readerVoiceUnavailable: '음성 목록을 사용할 수 없습니다. 기본 음성을 표시합니다.',
    loading: 'MCP 키를 불러오는 중…',
    signIn: 'MCP 키를 관리하려면 로그인하세요.',
    nameLabel: '키 이름',
    namePlaceholder: '예: 내 데스크톱 클라이언트',
    create: 'API 키 만들기',
    creating: 'API 키를 만드는 중…',
    limitHint: '활성 키는 최대 10개입니다. 전체 키는 생성 후 한 번만 표시됩니다.',
    secretLabel: '지금 키를 복사해 클라이언트에 저장하세요',
    copyKey: '키 복사',
    hideSecret: '저장했습니다. 키 숨기기',
    keyListLabel: '내 MCP 키',
    unnamedKey: 'MCP 키',
    keyCount: (count) => `활성 MCP 키 ${count}개가 있습니다.`,
    keyLimit: '활성 키가 10개 한도에 도달했습니다. 먼저 이전 키를 취소하세요.',
    keyEmpty: '아직 MCP 키를 만들지 않았습니다.',
    createdAt: '생성일',
    lastUsedAt: '최근 사용',
    neverUsed: '사용하지 않음',
    revoke: '취소',
    revoking: '취소하는 중…',
    revokeAria: (name) => `MCP 키 ${name} 취소`,
    instructionsTitle: 'MCP 클라이언트 연결',
    endpointLabel: 'MCP 서버 URL',
    copyEndpoint: '서버 URL 복사',
    endpointAria: 'MCP 서버 URL 복사',
    configTitle: '일반 클라이언트 구성',
    configHint: '복사되는 JSON에는 자리표시자만 포함됩니다. 기기의 클라이언트에서 API 키로 바꾸세요.',
    copyConfig: 'JSON 구성 복사',
    configAria: '일반 MCP JSON 구성 복사',
    copyAgent: 'Agent용 설정 안내 복사',
    agentAria: 'AI Agent용 MCP 설정 안내 복사',
    copyFallbackLabel: '수동으로 복사할 텍스트',
    copyKeySuccess: 'API 키를 복사했습니다.',
    copyEndpointSuccess: 'MCP 서버 URL을 복사했습니다.',
    copyConfigSuccess: '일반 JSON 구성을 복사했습니다.',
    copyAgentSuccess: 'Agent 설정 안내를 복사했습니다.',
    copyKeyFallback: '키를 자동으로 복사하지 못했습니다. 키를 선택해 수동으로 복사하세요.',
    copyFallback: '자동으로 복사하지 못했습니다. 아래 텍스트를 선택해 수동으로 복사하세요.',
    copyEmpty: '복사할 내용이 없습니다.',
    retry: '다시 시도',
    stepAdd: '클라이언트에서 원격 MCP 서버를 추가하고 Streamable HTTP를 선택하세요.',
    stepServer: '이 서버 URL을 사용하세요:',
    stepAuth: '요청 헤더 추가',
    stepTools: '연결 후 list_voices로 음성을 선택하고, generate_speech로 음성을 만들며, list_recent_generations로 최근 다운로드를 찾으세요.',
    usage: '한 요청에 최대 5,000자를 사용할 수 있습니다. generate_speech는 호출마다 Credits를 사용하며 list_voices와 list_recent_generations는 Credits를 사용하지 않습니다. 이용 가능한 경우 delivery=download는 24시간 후 만료되는 MP3 또는 자막 다운로드 링크를 반환합니다.',
    clientRequirements: '클라이언트는 사용자 지정 Authorization 헤더와 오디오 결과를 지원해야 합니다. 키를 취소하면 이후 요청이 즉시 무효화됩니다.',
    placeholderNote: `클라이언트에서 ${MCP_API_KEY_PLACEHOLDER}를 키로 로컬에서 바꾸세요. API 키를 공유 구성이나 Agent 프롬프트에 붙여 넣지 마세요.`,
    errors: {
      generic: 'MCP 키 관리를 잠시 사용할 수 없습니다. 나중에 다시 시도하세요.',
      unauthorized: '세션이 만료되었습니다. 다시 로그인하세요.',
      sessionRequired: 'MCP 키를 관리하려면 로그인하세요.',
      invalidParam: '1~64자의 키 이름을 입력하세요.',
      keyLimit: '활성 키가 10개 한도에 도달했습니다. 먼저 이전 키를 취소하세요.',
      keyNotFound: '키를 찾을 수 없거나 이미 취소되었습니다.',
      accountDisabled: '계정이 비활성화되어 MCP 키를 관리할 수 없습니다.',
      unavailable: 'MCP 키 관리를 잠시 사용할 수 없습니다. 나중에 다시 시도하세요.',
      notFound: 'MCP 키 작업을 찾을 수 없습니다. 다시 시도하세요.',
      method: '지원되지 않는 MCP 키 작업입니다. 다시 시도하세요.',
    },
    statuses: {
      created: 'API 키를 만들었습니다. 지금 복사하세요. 전체 키는 다시 표시되지 않습니다.',
      revoked: 'API 키를 취소했습니다. 이후 이 키를 사용한 요청은 실패합니다.',
      creating: 'API 키를 만드는 중…',
      revoking: 'API 키를 취소하는 중…',
    },
    keySummary: ({ name, prefix, created, lastUsed }) => `${name} · ${prefix}… · 생성일 ${created} · 최근 사용 ${lastUsed}`,
  },
  es: {
    title: 'Genera voz con MCP',
    lead: 'Conecta un cliente de IA para generar audio MP3 y subtítulos con los mismos créditos que la web.',
    keysTitle: 'Claves API', keysLead: 'La misma clave sirve para MCP y la API de voz compatible con OpenAI.',
    readerTitle: 'Acceso por API',
    readerLead: 'Genera audio MP3 con la API de voz compatible con OpenAI.',
    readerUrlLabel: 'URL de generación de voz', readerModelLabel: 'Modelo', readerVoiceLabel: 'Voz de TTSMint',
    readerCopyUrl: 'Copiar URL', readerCopyModel: 'Copiar modelo', readerCopyVoice: 'Copiar ID de voz',
    readerCopyTemplate: 'Copiar comando curl', readerCopyOnce: 'Copiar comando curl con esta clave',
    readerTemplateHint: 'Sustituye YOUR_API_KEY por tu clave API y ejecuta el comando para guardar speech.mp3.',
    readerSameText: 'la misma clave, el mismo texto exacto y la misma configuración de audio',
    readerBilling: 'El audio generado por precarga consume Credits aunque luego lo saltes. Cada solicitud se redondea al alza en unidades de 100 caracteres y se multiplica por la tarifa de la voz. Solo la misma clave, el mismo texto exacto y la misma configuración de audio reutilizan el resultado ready durante 5 minutos fijos sin otro cargo; cada acceso no amplía el plazo. Cambiar el texto o la configuración, o regenerar tras caducar, puede cobrar otra vez. Revocar la clave bloquea el acceso posterior.',
    readerCopySuccess: 'Copiado.',
    readerVoiceUnavailable: 'La lista de voces no está disponible. Se muestra la voz predeterminada.',
    loading: 'Cargando claves MCP…',
    signIn: 'Inicia sesión para gestionar las claves MCP.',
    nameLabel: 'Nombre de la clave',
    namePlaceholder: 'p. ej., Mi cliente de escritorio',
    create: 'Crear clave API',
    creating: 'Creando clave API…',
    limitHint: 'Hasta 10 claves activas. La clave completa solo se muestra una vez después de crearla.',
    secretLabel: 'Copia esta clave ahora y guárdala en tu cliente',
    copyKey: 'Copiar clave',
    hideSecret: 'Ya la guardé; ocultar clave',
    keyListLabel: 'Mis claves MCP',
    unnamedKey: 'clave MCP',
    keyCount: (count) => `Tienes ${count} clave${count === 1 ? '' : 's'} MCP activa${count === 1 ? '' : 's'}.`,
    keyLimit: 'Has alcanzado el límite de 10 claves activas. Revoca una clave anterior primero.',
    keyEmpty: 'Todavía no has creado ninguna clave MCP.',
    createdAt: 'Creada',
    lastUsedAt: 'Último uso',
    neverUsed: 'Sin uso',
    revoke: 'Revocar',
    revoking: 'Revocando…',
    revokeAria: (name) => `Revocar clave MCP ${name}`,
    instructionsTitle: 'Conecta un cliente MCP',
    endpointLabel: 'URL del servidor MCP',
    copyEndpoint: 'Copiar URL del servidor',
    endpointAria: 'Copiar la URL del servidor MCP',
    configTitle: 'Configuración genérica del cliente',
    configHint: 'El JSON copiado solo contiene un marcador. Sustitúyelo por tu clave API en el cliente de tu dispositivo.',
    copyConfig: 'Copiar configuración JSON',
    configAria: 'Copiar configuración JSON genérica de MCP',
    copyAgent: 'Copiar instrucciones para un agente',
    agentAria: 'Copiar instrucciones de configuración MCP para un agente de IA',
    copyFallbackLabel: 'Texto para copiar manualmente',
    copyKeySuccess: 'Clave API copiada.',
    copyEndpointSuccess: 'URL del servidor MCP copiada.',
    copyConfigSuccess: 'Configuración JSON genérica copiada.',
    copyAgentSuccess: 'Instrucciones para el agente copiadas.',
    copyKeyFallback: 'No se pudo copiar la clave automáticamente. Selecciónala y cópiala manualmente.',
    copyFallback: 'No se pudo copiar automáticamente. El texto está seleccionado abajo; cópialo manualmente.',
    copyEmpty: 'No hay nada que copiar todavía.',
    retry: 'Reintentar',
    stepAdd: 'Añade un servidor MCP remoto en tu cliente y elige Streamable HTTP.',
    stepServer: 'Usa esta URL del servidor:',
    stepAuth: 'Añade la cabecera de solicitud',
    stepTools: 'Después de conectarte, usa list_voices para elegir una voz, generate_speech para crear audio y list_recent_generations para buscar descargas recientes.',
    usage: 'Cada solicitud admite hasta 5.000 caracteres. generate_speech consume créditos en cada llamada; list_voices y list_recent_generations no consumen créditos. Cuando esté disponible, delivery=download devuelve un enlace de MP3 o subtítulos que caduca a las 24 horas.',
    clientRequirements: 'El cliente debe admitir cabeceras Authorization personalizadas y resultados de audio. Revocar una clave invalida de inmediato las solicitudes posteriores.',
    placeholderNote: `Sustituye ${MCP_API_KEY_PLACEHOLDER} por tu clave localmente en el cliente. Nunca pegues una clave API en una configuración compartida ni en un prompt de agente.`,
    errors: {
      generic: 'La gestión de claves MCP no está disponible temporalmente. Inténtalo de nuevo más tarde.',
      unauthorized: 'Tu sesión ha caducado. Vuelve a iniciar sesión para gestionar las claves MCP.',
      sessionRequired: 'Inicia sesión para gestionar las claves MCP.',
      invalidParam: 'Introduce un nombre de clave de entre 1 y 64 caracteres.',
      keyLimit: 'Has alcanzado el límite de 10 claves activas. Revoca una clave anterior primero.',
      keyNotFound: 'No se encontró la clave o ya fue revocada.',
      accountDisabled: 'Tu cuenta está desactivada y no puede gestionar claves MCP.',
      unavailable: 'La gestión de claves MCP no está disponible temporalmente. Inténtalo de nuevo más tarde.',
      notFound: 'No se encontró la operación de clave MCP. Inténtalo de nuevo.',
      method: 'Esta operación de clave MCP no es compatible. Inténtalo de nuevo.',
    },
    statuses: {
      created: 'Clave API creada. Cópiala ahora; la clave completa no volverá a mostrarse.',
      revoked: 'Clave API revocada. Las solicitudes posteriores que la usen fallarán.',
      creating: 'Creando clave API…',
      revoking: 'Revocando clave API…',
    },
    keySummary: ({ name, prefix, created, lastUsed }) => `${name} · ${prefix}… · Creada ${created} · Último uso ${lastUsed}`,
  },
};

function createdAtLabel(locale) {
  return COPY[locale]?.createdAt || COPY.en.createdAt;
}

function lastUsedAtLabel(locale) {
  return COPY[locale]?.lastUsedAt || COPY.en.lastUsedAt;
}

export function normalizeMcpLocale(value) {
  return MCP_LOCALES.includes(value) ? value : DEFAULT_MCP_LOCALE;
}

export function getMcpCopy(locale) {
  return COPY[normalizeMcpLocale(locale)];
}

export function mcpCopyFor(locale, selfHosted = false) {
  const copy = getMcpCopy(locale);
  if (!selfHosted) return copy;
  if (normalizeMcpLocale(locale) === 'en') {
    return {
      ...copy,
      lead: 'Connect an AI client to generate MP3 audio and subtitles.',
      usage: 'Speech generation uses your free allowance. Listing voices and recent results uses no allowance. Download links are valid for 24 hours.',
      readerBilling: 'API requests share your free allowance with the website and ChatGPT.',
    };
  }
  return {
    ...copy,
    lead: '连接 AI 客户端生成 MP3 和字幕，与网页、其他 API Key 和 ChatGPT 连接共用账号额度。',
    usage: '生成语音时使用实例的免费额度。查询音色和历史结果无需生成额度。下载链接有效 24 小时。',
    readerBilling: 'API 生成与网页、ChatGPT 共用账号的免费额度。',
  };
}

function dateValue(value) {
  if (value instanceof Date) return value;
  if (typeof value === 'number' && Number.isFinite(value)) return new Date(value < 10 ** 12 ? value * 1000 : value);
  if (typeof value === 'string' && value.trim()) {
    const numeric = Number(value);
    if (Number.isFinite(numeric)) return new Date(numeric < 10 ** 12 ? numeric * 1000 : numeric);
    return new Date(value);
  }
  return null;
}

export function formatMcpDate(value, locale, withTime = false) {
  const date = dateValue(value);
  if (!date || Number.isNaN(date.getTime())) return '—';
  try {
    const options = withTime
      ? { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }
      : { year: 'numeric', month: 'short', day: 'numeric' };
    return new Intl.DateTimeFormat(normalizeMcpLocale(locale), options).format(date);
  } catch {
    return '—';
  }
}

export function formatMcpKeySummary(key, locale) {
  const safeLocale = normalizeMcpLocale(locale);
  const copy = getMcpCopy(safeLocale);
  const name = typeof key?.name === 'string' && key.name.trim() ? key.name.trim() : copy.unnamedKey;
  const prefix = typeof key?.prefix === 'string' && key.prefix ? key.prefix : '—';
  const created = formatMcpDate(key?.createdAt, safeLocale);
  const lastUsed = key?.lastUsedAt ? formatMcpDate(key.lastUsedAt, safeLocale, true) : copy.neverUsed;
  return copy.keySummary({ name, prefix, created, lastUsed });
}

const ERROR_KEYS = {
  UNAUTHORIZED: 'unauthorized',
  UNAUTHENTICATED: 'unauthorized',
  SESSION_REQUIRED: 'sessionRequired',
  INVALID_PARAM: 'invalidParam',
  MCP_KEY_LIMIT: 'keyLimit',
  KEY_NOT_FOUND: 'keyNotFound',
  ACCOUNT_DISABLED: 'accountDisabled',
  MCP_UNAVAILABLE: 'unavailable',
  NOT_FOUND: 'notFound',
  METHOD_NOT_ALLOWED: 'method',
  AUTH_REQUEST_INVALID: 'unavailable',
};

export function mcpErrorMessage(code, locale) {
  const copy = getMcpCopy(locale);
  const normalized = typeof code === 'string' ? code.toUpperCase() : '';
  const key = Object.prototype.hasOwnProperty.call(ERROR_KEYS, normalized) ? ERROR_KEYS[normalized] : 'generic';
  return copy.errors[key];
}

export function mcpEndpoint(origin) {
  const base = typeof origin === 'string' && origin.trim() ? origin.replace(/\/$/, '') : '';
  return base ? `${base}/mcp` : '/mcp';
}

export const READER_MODEL = 'ttsmint-tts-1';

export function readerSpeechEndpoint(origin) {
  const base = typeof origin === 'string' && origin.trim() ? origin.replace(/\/+$/, '') : '';
  return base ? `${base}/v1/audio/speech` : '/v1/audio/speech';
}

export function buildSpeechCurl(endpoint, voiceId, newKey) {
  const key = typeof newKey === 'string' && /^tmcp_[A-Za-z0-9_-]{43}$/.test(newKey) ? newKey : MCP_API_KEY_PLACEHOLDER;
  const body = JSON.stringify({ model: READER_MODEL, voice: voiceId || 'v_a7140b65', input: 'Hello from TTSMint.' });
  const shellArg = value => `'${value.replaceAll("'", "'\"'\"'")}'`;
  return [
    `curl --fail --show-error ${shellArg(endpoint)}`,
    `  --header ${shellArg(`Authorization: Bearer ${key}`)}`,
    "  --header 'Content-Type: application/json'",
    `  --data ${shellArg(body)}`,
    '  --output speech.mp3',
  ].join(' \\' + '\n');
}

export function buildMcpConfig(endpoint) {
  return JSON.stringify({
    mcpServers: {
      ttsmint: {
        url: typeof endpoint === 'string' && endpoint.trim() ? endpoint.trim() : '/mcp',
        headers: { Authorization: `Bearer ${MCP_API_KEY_PLACEHOLDER}` },
      },
    },
  }, null, 2);
}

export function buildMcpAgentInstructions(endpoint, locale, selfHosted = false) {
  const copy = mcpCopyFor(locale, selfHosted);
  const server = typeof endpoint === 'string' && endpoint.trim() ? endpoint.trim() : '/mcp';
  return [
    copy.stepAdd,
    `${copy.stepServer} ${server}`,
    `${copy.stepAuth}: Authorization: Bearer ${MCP_API_KEY_PLACEHOLDER}`,
    copy.placeholderNote,
    copy.stepTools,
    copy.usage,
    copy.clientRequirements,
  ].join('\n');
}
