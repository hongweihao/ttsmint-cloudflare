const english = {
  home: {
    eyebrow: 'Text to speech, refined', titleA: 'Free text to speech online', titleB: 'for natural voiceovers',
    points: ['Multilingual voices', 'Free guest access', 'MP3 & SRT/VTT'], input: 'Enter text', clear: 'Clear',
    content: 'Content to synthesize', placeholder: 'Type or paste the text you want to turn into speech…',
    chars: '{n} / 100,000 characters', voiceAndTone: 'Voice and delivery', rate: 'Speed', volume: 'Volume', pitch: 'Pitch',
    reset: 'Reset controls', subtitle: 'Generate subtitles', subtitleHint: 'Useful for video and accessibility', generate: 'Generate speech',
    tipsTitle: 'Make it sound natural',
    tipsLead: 'A few small choices can improve the result.', tips: ['Use punctuation to create pauses', 'Match the voice language to the text', 'Generate long documents in sections', 'Start with defaults, then change one control at a time'],
    apiTitle: 'Need self-hosted scale?', apiLead: 'Deploy the open-source Worker on Cloudflare for personal accounts, API, and MCP.', apiButton: 'Learn about self-hosting',
    why: 'Made for creative workflows', whyLead: 'Try our online speech generator without signing in, or deploy the open-source self-hosted edition on your own Cloudflare account.',
    features: [
      ['Try short scripts without an account', 'Generate and download up to 500 Unicode characters per try, with 2 attempts per shared network each day resetting at 00:00 UTC.'],
      ['Multilingual voice library', 'Browse English, Simplified Chinese, Japanese, Korean, Spanish, and dozens of additional locales.'],
      ['Fine delivery controls', 'Adjust speed, volume, and pitch independently before synthesizing your audio file.'],
      ['MP3 audio and timed subtitles', 'Download clean MP3 speech alongside matching SRT or WebVTT caption tracks from one script.'],
    ],
    sample: 'Welcome to TTSMint. Choose a voice you like and give every line a little more character.',
    sampleTitle: 'Listen to an English voice sample', sampleLabel: 'No account needed to listen',
    heroAccessNote: 'Listen to fixed voice samples or run text to speech online up to 500 Unicode characters without an account. Guests get 2 daily attempts per shared network.',
    generationNote: 'Guest text is limited to 500 Unicode characters per try and two attempts per shared network each day, including failed attempts. The limit resets at 00:00 UTC with a 30-second cooldown between tries. For higher limits, personal accounts, or API and MCP workflows:',
    generationNoteRepo: 'Deploy free self-hosted edition on GitHub',
    selfHostCta: 'Deploy free self-hosted edition on GitHub',
  },
  voice: { eyebrow: 'Voice library', title: 'Choose the right voice', search: 'Search by name, language, or region', refresh: 'Refresh', all: 'All', other: 'Other', count: '{n} voices', empty: 'No voices match your search.', local: 'Built-in voices', loaded: 'Full voice library synced', keyHint: 'Self-hosted instances support synced custom voice catalogs', loadError: 'Could not sync voices. Check your connection.', choose: 'Change voice', filters: { en: 'English', zh: 'Chinese', ja: 'Japanese', ko: 'Korean', es: 'Spanish' } },
  guide: {
    eyebrow: 'Quick start', cta: 'Start creating', api: 'Explore voices',
    steps: [
      ['01', 'Prepare your script for listening', 'Break dense paragraphs into clear sentences and use commas, periods, and line breaks where a narrator should pause. Keeping scripts under 500 Unicode characters lets you test your text to speech workflow immediately on the guest site.'],
      ['02', 'Match a voice and tune delivery', 'Select a voice whose language and regional locale match your script. Keep speed, volume, and pitch at defaults for your first pass, then adjust one control at a time so each step stays predictable.'],
      ['03', 'Generate and verify MP3 or captions', 'Listen to the generated MP3 in full to check dates, numbers, and proper names. If you enabled SRT or WebVTT captions, download both files together and inspect subtitle timing in your video editor before publishing.'],
    ],
    calloutTitle: 'Self-hosted automation', calloutLead: 'Deploy the open-source self-hosted package for longer scripts, personal login, and API access.',
    tipsTitle: 'Tips for a cleaner audio script',
    tips: [
      ['Use punctuation for pacing', 'Commas create brief breaths, periods mark full stops, and short lines keep generated pacing steady.'],
      ['Match regional voice tags', 'Check locale codes such as en-US, es-MX, or ko-KR so pronunciation expectations align with your audience.'],
      ['Adjust one parameter at a time', 'Start at 1.0x speed, 100% volume, and 0Hz pitch before nudging speed or pitch incrementally.'],
      ['Use synthetic speech responsibly', 'Hold rights to submitted text, never impersonate real individuals, and verify critical names by ear.'],
    ],
  },
  api: { eyebrow: 'Developer API', toc: 'On this page', overview: 'Overview', auth: 'Authentication', speech: 'Create speech', subtitles: 'Create subtitles', voices: 'List voices', errors: 'Errors', start: 'Try the synthesizer', overviewText: 'TTSMint exposes three same-origin HTTP endpoints.', authText: 'External API clients send Authorization: Bearer YOUR_API_KEY.', speechText: 'POST /v1/audio/speech returns an audio/mpeg stream.', subtitlesText: 'POST /v1/audio/speech_subtitles returns base64 MP3 and SRT/VTT.', voicesText: 'GET /v1/voices returns available voices.', errorsText: 'Errors use a consistent JSON shape and HTTP status.', params: 'Request parameters', param: 'Parameter', type: 'Type', required: 'Required', description: 'Description', rows: [['input', 'string', 'Yes', 'Text to synthesize, up to 100,000 characters.'], ['voice', 'string', 'No', 'Voice short name.'], ['speed', 'number', 'No', 'OpenAI-style speed from 0.25–4.0.'], ['rate', 'string', 'No', 'Native speed offset, such as +10%.'], ['volume', 'string', 'No', 'Volume offset, such as +0%.'], ['pitch', 'string', 'No', 'Pitch offset, such as +0Hz.']] },
  pricing: { eyebrow: 'Simple and clear', popular: 'Recommended', hosted: 'Hosted', self: 'Self-hosted', free: '$0', always: 'free', hostedLead: 'For occasional synthesis and quick experiments.', selfLead: 'For developers who want control of the runtime.', hostedFeatures: ['Complete web synthesizer', 'Multilingual voice library', 'MP3 and SRT/VTT', 'Fair-use limits'], selfFeatures: ['All source code', 'Your own domain and key', 'You manage Cloudflare resources', 'Infrastructure billed at actual usage'], use: 'Start using', deploy: 'Deployment guide', noteTitle: 'Why is there no “Pro” plan?', noteLead: 'The project currently has no paid accounts or billing system. We do not advertise features that do not exist.' },
  faq: {
    eyebrow: 'Help center', topicsLabel: 'FAQ topics', nextEyebrow: 'Ready to create?', nextTitle: 'Turn your next script into speech', nextLead: 'Browse the voice library or follow our workflow guide before generating.', start: 'Start creating', pricing: 'Compare plans',
    groups: [
      ['Getting started & guest limits', [
        ['Can I use TTSMint without signing in?', 'Yes. This text to speech FAQ confirms you can play fixed voice samples freely and generate or download short scripts up to 500 Unicode characters with zero registration. Guests receive two attempts per shared network each day, including failed attempts, with a 30-second cooldown and a daily reset at 00:00 UTC.'],
        ['Which languages and voices are supported?', 'TTSMint offers curated multilingual voices across English, Simplified Chinese, Japanese, Korean, Spanish, French, German, and dozens more locales. Pre-generated fixed previews are available for five core languages so you can compare tone before generating your own script. Always match the voice locale to your text language for natural pacing and pronunciation.'],
        ['What file formats and controls are included?', 'Every generation produces a downloadable MP3 voice track. Before generating, you can also enable synchronized subtitles to export an SRT or WebVTT file from the same script, and independently adjust speed (0.5x to 2.0x), volume (0% to 200%), and pitch (-50Hz to +50Hz).'],
      ]],
      ['Free experience & open-source self-hosting', [
        ['Why is there a 500-character guest limit on the website?', 'The official website runs as a free, no-sign-up public demo so visitors can test voice quality and subtitle timing right away. As covered in this text to speech FAQ, limiting guest synthesis to 500 Unicode characters and two daily attempts per shared network keeps the shared third-party speech channel responsive for everyone without requiring accounts or subscriptions.'],
        ['Does TTSMint sell paid plans or subscriptions on the website?', 'No. This text to speech FAQ clarifies that the official website does not sell paid plans, monthly subscriptions, or credit packs. You can try short scripts free on the homepage and dedicated tool pages, or deploy the open-source self-hosted package on your own Cloudflare Worker if you need higher custom quotas or multi-section narration.'],
        ['What does the open-source self-hosted edition offer?', 'The self-hosted edition lets you deploy TTSMint to your own Cloudflare Worker, D1 database, and R2 bucket. It provides local username-and-password accounts, configurable daily character quotas, an OpenAI-compatible speech endpoint, MCP Streamable HTTP tools, and ChatGPT OAuth connections under your own domain.'],
      ]],
      ['Privacy, API & responsible use', [
        ['Are my text and generated audio stored?', 'TTSMint has no user-facing audio library or generation history, and text or audio is not written to any public archive. On self-hosted deployments, the user-key reader at POST /v1/audio/speech may privately reuse a matching audio result for 300 seconds; that reuse window does not mean the stored object is physically deleted after 300 seconds. Text is sent to the speech service solely to synthesize your audio.'],
        ['How do guest rate limits protect privacy?', 'As noted in this text to speech FAQ, to enforce the two-attempt daily guest limit without accounts, TTSMint stores only an encrypted, daily-derived network identifier that is normally deleted automatically within 48 hours. We do not store raw IP addresses, submitted scripts, or generated audio files for guest rate limiting.'],
        ['Can I use TTSMint in projects or through an API?', 'You can use TTSMint for personal and creative projects if you hold the rights to your content and follow our Acceptable Use Policy. The hosted service relies on third-party speech channels and has no enterprise SLA. For programmatic API integration, deploy the open-source self-hosted edition and create a user API key under Settings → API access to call POST /v1/audio/speech (100-character rounding unit applies when quota accounting is active, with optional 300-second private cache reuse).'],
      ]],
    ],
      extra: {
        title: 'Official Free Experience vs. Self-Hosted Edition',
        lead: 'Use this text to speech FAQ comparison table to decide whether the free hosted tool—including [text to MP3](/text-to-mp3/), [speech with subtitles](/text-to-speech-with-subtitles/), and [French pronunciation audio](/french-pronunciation-audio/)—fits your short script, or whether deploying the [open-source self-hosted edition on GitHub](https://github.com/hongweihao/ttsmint-cloudflare) on your own Cloudflare account makes more sense (see [About](/about/)). You can also compare [Narakeet alternative workflows](/alternatives/narakeet/) and always review generated audio for dates, numbers, and proper names before publishing.',
        table: {
          headers: ['Capability', 'Official Hosted Site (ttsmint.com)', 'Open-Source Self-Hosted Worker'],
          rows: [
            ['Account & sign-in', 'No account or sign-in required', 'Local username/password accounts'],
            ['Text length limit', 'Up to 500 Unicode characters per try', 'Configurable (default 2,000+ chars via API/MCP)'],
            ['Daily allowance', '2 guest attempts / shared network / day (00:00 UTC)', 'Custom daily request and character quotas'],
            ['Output formats', 'MP3 audio + optional SRT or WebVTT captions', 'MP3 audio, SRT/VTT, OpenAI-style speech & MCP'],
            ['Service boundary', 'Best-effort public demo; no enterprise SLA', 'Runs on your own Cloudflare Workers, D1, and R2'],
          ],
        },
      },
  },
  contact: { eyebrow: 'Support', repo: 'GitHub repository', repoHint: 'View source and existing issues', issue: 'Open an issue', issueHint: 'Report a bug or suggest an improvement', formTitle: 'Create an issue draft', name: 'Name (optional)', type: 'Type', types: ['Bug report', 'Feature request', 'Documentation', 'Other'], subject: 'Title', message: 'Details', messageHint: 'Include reproduction steps and browser details. Never paste an API key.', submit: 'Open GitHub issue' },
};

const localized = {
  'zh-CN': {
    home: {
      eyebrow: '洗练的文本转语音', titleA: '免费在线文本转语音', titleB: '让文字自然发声',
      points: ['多语言自然音色', '免注册限额体验', 'MP3 与字幕导出'],
      input: '输入文本', clear: '清空', content: '要合成的内容', placeholder: '输入想转换为语音的文字…',
      chars: '{n} / 100,000 字符', voiceAndTone: '音色与表达', rate: '语速', volume: '音量', pitch: '音调',
      reset: '重置参数', subtitle: '生成字幕', subtitleHint: '适合视频与无障碍内容', generate: '生成语音',
      tipsTitle: '让语音更自然', tipsLead: '几个简单调整就能改善朗读效果。',
      tips: ['用标点创造自然停顿', '匹配文本与音色语言', '长文按段落分批测试', '从默认值开始逐项微调'],
      apiTitle: '需要更大额度？', apiLead: '可在自有 Cloudflare 部署开源自建版，支持个人账号与 API。', apiButton: '了解开源自建',
      why: '为高效创作流程而设计', whyLead: '官网免注册即可体验语音合成，也可按需部署开源自建版满足长期高频需求。',
      sampleTitle: '试听中文音色样例', sampleLabel: '试听无需账号',
      heroAccessNote: '无需账号即可试听音色，也可直接进行在线文本转语音，每次支持 500 个 Unicode 字符（每日同一共享网络 2 次）。',
      generationNote: '官网体验版免注册即可使用：每次最多 500 个 Unicode 字符，同一共享网络每天可尝试 2 次（含失败尝试），按 UTC 00:00 重置并间隔 30 秒。如需更大字符上限、个人账号或 API/MCP 能力：',
      generationNoteRepo: '在 GitHub 部署免费开源自建版',
      selfHostCta: '在 GitHub 部署免费开源自建版',
      features: [
        ['免注册免费体验短文本', '无需登录即可试听固定样本，并在线生成与下载最多 500 个 Unicode 字符的语音。'],
        ['覆盖多语言与地区音色', '提供简体中文、英语、日语、韩语、西班牙语等数十种语言音色，方便匹配口音。'],
        ['语速、音量与音调独立微调', '生成前可分别调节语速、音量与音调，快速找到适合旁白或阅读的听感。'],
        ['同步导出 MP3 与字幕', '一次提交即可输出 MP3 音频，并按需生成同源 SRT 或 WebVTT 时间轴字幕。'],
      ],
      sample: '欢迎使用 TTSMint。选择喜欢的声音，让每一段文字更有表现力。',
    },
    voice: { eyebrow: '音色库', title: '选择最合适的声音', search: '搜索名称、语言或地区', refresh: '刷新', all: '全部', other: '其他', count: '{n} 个音色', empty: '没有匹配的音色，试试其他关键词。', local: '内置音色', loaded: '已同步完整音色库', keyHint: '开源自建实例支持自定义音色库同步', loadError: '无法同步音色库，请检查连接。', choose: '更换音色', filters: { en: '英语', zh: '中文', ja: '日语', ko: '韩语', es: '西班牙语' } },
    guide: {
      eyebrow: '快速上手', cta: '开始生成语音', api: '浏览音色',
      steps: [
        ['01', '按朗读习惯整理文稿', '将冗长段落拆分成清晰短句，并用逗号、句号和换行明确停顿。遵循本篇文本转语音教程，将单次测试控制在 500 个 Unicode 字符内，即可免登录直接生成。'],
        ['02', '匹配语言并微调参数', '选择与文本语言、地区一致的音色。首次试听建议保持默认语速、音量和音调，再每次仅修改一个参数，这样更容易对比前后听感差异。'],
        ['03', '生成后核对音频与字幕', '完整播放导出的 MP3，重点听写日期、数字、英文缩写和专有名词的读音。如果同时生成了 SRT 或 WebVTT 字幕，请把音频和字幕成对导入剪辑软件复核时间轴。'],
      ],
      calloutTitle: '需要长期稳定与 API？', calloutLead: '开源自建版支持部署到你自己的 Cloudflare Workers。',
      tipsTitle: '提升朗读自然度的实用技巧',
      tips: [
        ['善用标点控制停顿', '逗号代表短促换气，句号代表完整停顿，分段换行能显著减少机械连读感。'],
        ['严格匹配地区语言标签', '确认文本语言与音色标签（如 zh-CN、en-US、ja-JP）一致，避免跨语种生硬读音。'],
        ['一次只调整一个控制项', '保持默认参数先出第一版，再小步微调语速或音调，避免同时改动多项导致失真。'],
        ['核查版权与合规边界', '仅提交你有权使用的文本，不冒充真实人物声音，发布前人工试听核对关键信息。'],
      ],
    },
    faq: {
      eyebrow: '帮助中心', topicsLabel: '语音合成常见问题主题', nextEyebrow: '准备好了吗？', nextTitle: '把下一份文稿变成清晰语音', nextLead: '先返回首页试听音色，或查看使用教程了解更多细节。', start: '立即免费体验', pricing: '查看使用指南',
      groups: [
        ['开始使用与免费体验限额', [
          ['不登录可以直接使用 TTSMint 吗？', '可以。关于语音合成常见问题中最受关注的一点：官网目前已全面支持免注册体验。你无需创建账号即可无限试听固定音色样本，也可以直接生成并下载不超过 500 个 Unicode 字符的短文本，同一共享网络每天可尝试 2 次（含失败尝试），按 UTC 00:00 重置，两次请求间隔 30 秒。'],
          ['目前支持哪些语言和音色？', '在这份语音合成常见问题解答中我们列出了完整支持范围：TTSMint 精选覆盖简体中文、英语、日语、韩语、西班牙语、法语等数十种语言和地区的多元音色，包含不同性别与成人/童声风格。其中核心五语提供固定试听样例，方便你在生成自己文稿前先对比音质与口音。'],
          ['可以下载哪些格式，支持哪些参数调节？', '每次生成都会输出标准的 MP3 音频文件；如果在提交前开启字幕开关，还可以同步导出对应文稿的 SRT 或 WebVTT 字幕文件。生成前支持独立调节语速（0.5×–2.0×）、音量（0%–200%）和音调（-50Hz–+50Hz）。'],
        ]],
        ['免费限额边界与开源自建方案', [
          ['为什么官网单次限制 500 字符、每天 2 次？', '这也是语音合成常见问题的核心之一。官网定位于“免登录免费轻量体验”，让每位访客都能零门槛验证音色和字幕工作流。设置 500 个 Unicode 字符和每共享网络每日 2 次的上限，可以在不售卖付费套餐的前提下防止滥用、保障公共语音通道的可用性。'],
          ['官网目前还提供付费会员或 Credits 充值吗？', '不提供。当前官网已取消付费订阅与 Credits 充值入口，所有公开体验均免登录免费提供。如果这里的语音合成常见问题仍未覆盖你的高频业务需求，你可以直接将 TTSMint 的开源自建包部署到自己的 Cloudflare 账户中长期使用。'],
          ['开源自建版与官网体验版有什么区别？', '围绕开发部署的语音合成常见问题主要集中在此：开源自建版允许你使用自己的 Cloudflare Workers、D1 数据库和 R2 存储桶运行完整服务，提供本地用户名密码登录、可自行配置的每日共享配额、兼容 OpenAI 风格的 POST /v1/audio/speech 接口、MCP 服务以及 ChatGPT OAuth 接入能力。'],
        ]],
        ['隐私、接口规范与使用边界', [
          ['提交的文本和生成的音频会被保存吗？', 'TTSMint 不提供可浏览的云端音频库或历史生成记录。文本仅用于实时调用语音引擎生成结果；在自建版接口中，用户 Key 的朗读接口可能在 300 秒内私下复用相同音频结果，但复用期不代表音频对象会在 300 秒后立即从存储中删除。'],
          ['游客限流会记录我的真实 IP 地址吗？', '不会。关于数据安全的语音合成常见问题在这里统一说明：为了在不登录的情况下执行每天 2 次的限额保护，系统仅保存按日加密派生的网络标识，通常会在 48 小时内自动清理。我们不会为游客限流保存原始 IP 地址、你提交的文稿正文或生成的音频文件。'],
          ['可以将生成结果用于项目或通过 API 调用吗？', '只要你对提交内容拥有合法权利并遵守《可接受使用政策》，就可以将生成的语音用于个人和创作项目。托管体验版依赖第三方语音通道，不提供企业级 SLA；如需通过 API 批量集成，请部署开源自建版并在“设置 → API 接入”创建用户 API Key 调用 POST /v1/audio/speech（开启配额统计时按每 100 字符向上取整计次，并支持 300 秒内私有缓存复用）。'],
        ]],
      ],
      extra: {
        title: '官网免费体验版 vs 开源自建版对比',
        lead: '通过这份语音合成常见问题对比表，你可以快速判断是直接使用官网免费体验（以及英文版 [Text to MP3](/text-to-mp3/) 与[语音字幕工具](/text-to-speech-with-subtitles/)），还是前往 [GitHub 开源自建仓库](https://github.com/hongweihao/ttsmint-cloudflare)或[关于页与开源自建指南（英文）](/about/)按需部署自建实例。',
        table: {
          headers: ['能力维度', '官网免费体验版 (ttsmint.com)', '开源自建版 (Cloudflare Workers)'],
          rows: [
            ['登录与账号', '免注册、免登录直接使用', '支持独立本地用户名/密码账号'],
            ['单次文本长度', '最高 500 个 Unicode 字符', '可自定义上限（默认 API/MCP 支持 2,000+ 字符）'],
            ['每日使用次数', '每共享网络每天 2 次（UTC 00:00 重置）', '由部署者自行配置每日请求与字符配额'],
            ['接口与集成', '网页端生成 MP3 与 SRT/WebVTT', '支持网页端、OpenAI 兼容 API、MCP 与 OAuth'],
            ['服务保障说明', '尽力而为的公开体验，无企业级 SLA', '运行在你自己的 Cloudflare 资源上自主可控'],
          ],
        },
      },
    },
    contact: { eyebrow: '支持', repo: 'GitHub 仓库', repoHint: '查看源码与现有问题', issue: '公开 Issue', issueHint: '报告 Bug 或提出建议', formTitle: '创建 Issue 草稿', name: '称呼（可选）', type: '类型', types: ['问题反馈', '功能建议', '文档问题', '其他'], subject: '标题', message: '详细说明', messageHint: '附上复现步骤和浏览器信息，请勿粘贴 API Key。', submit: '前往 GitHub 创建 Issue' },
  },
  ja: {
    home: {
      eyebrow: 'テキスト読み上げと AI 音声生成', titleA: 'テキスト読み上げを、', titleB: '自然な AI 音声に',
      points: ['多言語の声に対応', '登録不要で無料体験', 'MP3・SRT/VTT 出力'],
      input: 'テキスト入力', clear: 'クリア', content: '読み上げる内容', placeholder: 'テキスト読み上げで音声に変換したい文章を入力…',
      chars: '{n} / 100,000 文字', voiceAndTone: '音声と表現', rate: '速度', volume: '音量', pitch: 'ピッチ',
      reset: '設定をリセット', subtitle: '字幕を生成', subtitleHint: '動画とアクセシビリティに便利', generate: '音声を生成',
      tipsTitle: 'テキスト読み上げを自然にするコツ', tipsLead: '小さな調整で聞き取りやすさが大きく変わります。',
      tips: ['句読点で自然な間を作る', '文章の言語と地域の声を合わせる', '長文は段落ごとに分けて生成する', '既定値から一つずつ微調整する'],
      apiTitle: '独自環境で運用しますか？', apiLead: 'オープンソース版を Cloudflare Workers にセルフホストできます。', apiButton: '概要を見る',
      why: '制作フローに合わせたテキスト読み上げ', whyLead: '公式サイトでは登録不要の無料枠でテキスト読み上げをすぐ試せ、継続利用にはオープンソースのセルフホスト版も選べます。',
      sampleTitle: '日本語音声のサンプルを試聴', sampleLabel: '試聴にログイン不要',
      heroAccessNote: '音声サンプルの試聴に加え、500 Unicode 文字までの短文なら登録不要でテキスト読み上げと MP3・字幕ダウンロードを1日2回まで無料体験できます。',
      generationNote: '公式サイトのゲスト体験では、ログインなしで1回500 Unicode文字までのテキスト読み上げを実行できます（同一共有ネットワークで1日2回まで・失敗含む、UTC 00:00リセット、30秒間隔）。より長い原稿や API/MCP 連携が必要な場合：',
      generationNoteRepo: 'GitHub で無料のセルフホスト版をデプロイ',
      selfHostCta: 'GitHub で無料セルフホスト版をデプロイ',
      features: [
        ['登録不要でテキスト読み上げを体験', '固定サンプルは制限なく試聴でき、自分の原稿も500文字までログイン不要で生成・保存できます。'],
        ['多言語の音声ライブラリ', '日本語・英語・中国語・韓国語・スペイン語など多彩な地域の声を選択できます。'],
        ['速度・音量・ピッチを個別に調整', '生成前に話し方のコントロールを調整し、用途に合うトーンを確かめられます。'],
        ['MP3 音声と字幕を同時出力', '高品質な MP3 に加え、同じ原稿から SRT または WebVTT の字幕ファイルも作成できます。'],
      ],
      sample: 'TTSMint へようこそ。声を選んで、文章に表情を加えましょう。',
    },
    voice: { eyebrow: '音声ライブラリ', title: '最適な音声を選ぶ', search: '名前・言語・地域で検索', refresh: '更新', all: 'すべて', other: 'その他', count: '{n} 件の音声', empty: '一致する音声がありません。', local: '内蔵音声', loaded: '全音声を同期しました', keyHint: 'セルフホスト版では独自の音声カタログ構成にも対応します', loadError: '同期できません。接続を確認してください。', choose: '音声を変更', filters: { en: '英語', zh: '中国語', ja: '日本語', ko: '韓国語', es: 'スペイン語' } },
    guide: {
      eyebrow: 'クイックスタート', cta: '音声を作成してみる', api: '音声一覧を見る',
      steps: [
        ['01', '原稿を朗読向けに整える', '長い文を短く区切り、読点・句点・改行で息継ぎの位置を明確にします。この音声合成ガイドの手順では、500 Unicode 文字以内に収めることで登録不要のゲスト枠ですぐ試せます。'],
        ['02', '声の地域を合わせ設定を微調整', '文章の言語と地域の声（日本語なら ja-JP）を選びます。最初は速度・音量・ピッチを既定値のまま試し、音声合成ガイドのコツどおり1項目ずつ変えると違いが分かりやすくなります。'],
        ['03', '生成して音声と字幕を聴き直す', '出力した MP3 を最後まで再生し、日付・時刻・固有名詞の読み方を確認します。SRT または WebVTT を有効にした場合は、動画編集ソフトで両ファイルを並べてタイミングを確認してください。'],
      ],
      calloutTitle: '長文や API が必要な場合', calloutLead: 'オープンソースのセルフホスト版を自身の Cloudflare 環境へ展開できます。',
      tipsTitle: '音声合成ガイドで押さえておきたいポイント',
      tips: [
        ['句読点と改行で間を設計', '読点は短い間、句点は明確な区切りになります。棒読みを防ぐには短文分割が効果的です。'],
        ['言語と地域ラベルの一致', '日本語の原稿には ja-JP、英語には en-US など対象地域の声を選んで自然なイントネーションに近づけます。'],
        ['変更は常に1パラメータずつ', '速度・音量・ピッチを同時に動かさず、標準設定を基準に少しずつ調整して比較します。'],
        ['責任ある利用と権利確認', '送信する原稿の権利を保有し、実在の人物へのなりすましや誤認を招く用途には使わないでください。'],
      ],
    },
    faq: {
      eyebrow: 'ヘルプセンター', topicsLabel: '音声読み上げ FAQ トピック', nextEyebrow: '準備はできましたか？', nextTitle: '次の原稿を音声にしてみましょう', nextLead: 'トップページで試すか、音声合成ガイドで調整方法を確認できます。', start: '作成を始める', pricing: 'ガイドを見る',
      groups: [
        ['はじめに・無料体験枠', [
          ['ログインや登録なしで試せますか？', 'はい。この音声読み上げ FAQ で最初にお伝えしたい点として、公式サイトは登録不要で利用できます。固定の音声サンプルはいつでも試聴でき、ご自身の原稿も 500 Unicode 文字までならログインなしで MP3 や字幕を生成・ダウンロードできます。同一共有ネットワークで1日2回まで（失敗を含む）、UTC 00:00 にリセットされ、再試行には30秒の間隔が必要です。'],
          ['どの言語と音声に対応していますか？', '音声読み上げ FAQ でもよく参照される対応言語として、英語、簡体字中国語、日本語、韓国語、スペイン語をはじめ、数十の言語・地域に対応する厳選音声ライブラリを提供しています。主要5言語では事前の固定サンプルも聴き比べられるため、用途やトーンに合う声をすぐに見つけられます。'],
          ['出力形式と調整できる項目は何ですか？', '音声は汎用性の高い MP3 形式でダウンロードできます。さらに生成前に字幕オプションを有効にすれば、同じ原稿から SRT または WebVTT 字幕も同時作成できます。音声読み上げ FAQ の基本機能として、速度（0.5×〜2.0×）、音量（0%〜200%）、ピッチ（-50Hz〜+50Hz）を個別に調整可能です。'],
        ]],
        ['無料制限の理由・セルフホスト版', [
          ['なぜゲスト生成は 500 文字・1日2回までなのですか？', '音声読み上げ FAQ でもよくいただく質問ですが、公式サイトはアカウント作成や課金なしで誰でも手軽に品質を確かめられる無料体験窓口として運用しています。第三者音声チャネルの安定性を保ち不正利用を防ぐため、ゲスト枠は1回 500 文字・1日2回の上限を設けています。'],
          ['有料プランや Credits の購入はできますか？', 'いいえ。現在、公式サイトでは有料プランやサブスクリプション、Credits の販売を行っていません。この音声読み上げ FAQ でご案内している通り、短いテキストの確認はそのまま無料でお使いいただき、より大きな上限や専用環境が必要な場合はオープンソースのセルフホスト版をご活用ください。'],
          ['オープンソースのセルフホスト版では何ができますか？', '運用拡張に関する音声読み上げ FAQ の回答として、ご自身の Cloudflare Workers、D1 データベース、R2 バケットに TTSMint をデプロイできます。ローカルのユーザー名・パスワード認証、任意の上限設定、OpenAI 互換の音声 API（POST /v1/audio/speech）、MCP 連携、ChatGPT OAuth などを自分のドメインで管理できます。'],
        ]],
        ['プライバシー・API・利用範囲', [
          ['入力した文章や生成音声はサーバーに保存されますか？', 'TTSMint にはユーザーが閲覧できる音声ライブラリや生成履歴はありません。入力テキストは音声合成のためにのみ送信されます。セルフホスト版のユーザー Key による POST /v1/audio/speech では、同一音声結果を300秒間非公開キャッシュから再利用する場合がありますが、300秒後に保存オブジェクトが直ちに削除されることを意味しません。'],
          ['ゲスト利用制限のために生 IP アドレスは保存されますか？', 'いいえ。プライバシー保護に関する音声読み上げ FAQ の基準どおり、1日2回のゲスト制限を適用するため日次で暗号化派生したネットワーク識別子のみを一時保存し、通常48時間以内に自動削除します。生の IP アドレス、送信テキスト、生成音声を制限目的で保存することはありません。'],
          ['商用やプロジェクト、API から利用できますか？', '必要なコンテンツ権利を保有し利用規約を守る範囲で、個人およびクリエイティブなプロジェクトに利用できます。ホスト型体験版は第三者音声チャネルに依存するためエンタープライズ SLA はありません。音声読み上げ FAQ で確認される API（POST /v1/audio/speech）やプログラム連携が必要な場合は、セルフホスト版を展開して「設定 → API 接続」でユーザー API Key を発行してください（100文字単位のクォータ計算や300秒キャッシュ再利用に対応）。'],
        ]],
      ],
      extra: {
        title: '公式無料体験版とセルフホスト版の比較',
        lead: '音声読み上げ FAQ のまとめとして、公式サイトの無料体験と [GitHub セルフホスト版](https://github.com/hongweihao/ttsmint-cloudflare)の違いを比較表に整理しました。音声読み上げ FAQ の各項目とあわせて、制作規模や API 連携の有無に応じて最適な方式をお選びください。日本語の専用案内は[日本語読み上げツール（英語ページ）](/japanese-text-to-speech/)、字幕出力は[字幕付き音声ツール（英語ページ）](/text-to-speech-with-subtitles/)も参照できます。',
        table: {
          headers: ['比較項目', '公式無料体験サイト (ttsmint.com)', 'オープンソース・セルフホスト版'],
          rows: [
            ['アカウント登録', '不要（ブラウザですぐ利用可能）', 'ローカル認証（ユーザー名＋パスワード）'],
            ['1回の文字数上限', '最大 500 Unicode 文字', '環境変数で自由に設定可能（API/MCP は 2,000 文字〜）'],
            ['1日の利用上限', '共有ネットワークごとに1日2回（UTC 00:00 リセット）', '管理者がリクエスト数・文字数上限を設定'],
            ['出力・連携機能', 'Web から MP3 と SRT / WebVTT を生成', 'Web + OpenAI 互換 API + MCP + ChatGPT OAuth'],
            ['SLA・運用責任', 'ベストエフォート提供（エンタープライズ SLA なし）', '自身の Cloudflare 環境で完全管理'],
          ],
        },
      },
    },
  },
  ko: {
    home: {
      eyebrow: '텍스트 음성 변환과 무료 TTS 미리듣기', titleA: '텍스트 음성 변환으로', titleB: '자연스러운 목소리를',
      points: ['다국어 음성 지원', '가입 없는 무료 체험', 'MP3 및 SRT/VTT'],
      input: '텍스트 입력', clear: '지우기', content: '변환할 내용', placeholder: '텍스트 음성 변환에 사용할 원고를 입력하세요…',
      chars: '{n} / 100,000자', voiceAndTone: '음성 및 표현', rate: '속도', volume: '볼륨', pitch: '피치',
      reset: '설정 초기화', subtitle: '자막 생성', subtitleHint: '영상과 접근성에 유용', generate: '음성 생성',
      tipsTitle: '자연스러운 음성 만들기', tipsLead: '작은 문장 다듬기로 듣기 편한 결과를 얻을 수 있습니다.',
      tips: ['구두점으로 자연스러운 쉼표 만들기', '원고 언어와 같은 지역의 음성 고르기', '긴 문서는 단락별로 나누어 테스트하기', '기본값에서 한 번에 하나씩만 조절하기'],
      apiTitle: '더 큰 한도가 필요하신가요?', apiLead: '오픈소스 셀프 호스팅 버전을 직접 배포할 수 있습니다.', apiButton: '소개 보기',
      why: '창작 작업 흐름에 맞춘 텍스트 음성 변환', whyLead: '공식 웹사이트에서는 로그인 없이 무료 한도 내에서 바로 테스트할 수 있고, 더 많은 작업에는 오픈소스 셀프 호스팅 에디션을 배포할 수 있습니다.',
      sampleTitle: '한국어 음성 샘플 듣기', sampleLabel: '로그인 없이 미리 듣기',
      heroAccessNote: '고정 샘플을 제한 없이 듣고, 최대 500 Unicode자의 짧은 텍스트도 계정 없이 무료 텍스트 음성 변환으로 생성·다운로드할 수 있습니다 (하루 2회).',
      generationNote: '공식 체험판에서는 로그인 없이 한 번에 최대 500 Unicode자까지 텍스트 음성 변환을 무료로 이용할 수 있으며, 실패한 시도를 포함해 같은 공유 네트워크에서 하루 2회까지 가능합니다(UTC 00:00 초기화, 30초 간격). 더 긴 원고나 API·MCP 연동이 필요하다면:',
      generationNoteRepo: 'GitHub에서 무료 셀프 호스팅 버전 배포',
      selfHostCta: 'GitHub에서 무료 셀프 호스팅 에디션 배포',
      features: [
        ['가입 없이 바로 체험하는 짧은 텍스트 생성', '고정 음성 샘플 비교는 물론, 500자 이하 짧은 원고를 로그인 없이 MP3와 자막으로 내려받을 수 있습니다.'],
        ['다국어 및 지역별 음성', '한국어(ko-KR), 영어, 일본어, 중국어, 스페인어 등 다양한 언어 음성을 제공합니다.'],
        ['세밀한 속도·볼륨·피치 조절', '생성 전에 속도, 볼륨, 피치를 개별 조절해 나레이션 톤을 쉽게 맞출 수 있습니다.'],
        ['MP3 오디오 및 자막 동시 생성', '동일한 원고에서 MP3 음성과 SRT 또는 WebVTT 자막 파일을 한 번에 만들 수 있습니다.'],
      ],
      sample: 'TTSMint에 오신 것을 환영합니다. 음성을 골라 문장에 개성을 더해 보세요.',
    },
    voice: { eyebrow: '음성 라이브러리', title: '알맞은 음성 선택', search: '이름, 언어 또는 지역 검색', refresh: '새로고침', all: '전체', other: '기타', count: '음성 {n}개', empty: '검색 결과가 없습니다.', local: '기본 음성', loaded: '전체 음성 동기화 완료', keyHint: '셀프 호스팅 인스턴스에서 전체 음성 목록을 자유롭게 관리할 수 있습니다', loadError: '동기화할 수 없습니다. 연결을 확인하세요.', choose: '음성 변경', filters: { en: '영어', zh: '중국어', ja: '일본어', ko: '한국어', es: '스페인어' } },
    guide: {
      eyebrow: '빠른 시작', cta: '만들기 시작', api: '음성 목록 보기',
      steps: [
        ['01', '한국어 샘플 먼저 듣기', '같은 문장을 읽는 세 가지 한국어 음성 샘플을 먼저 비교하세요. 이 한국어 TTS 가이드는 샘플 비교로 목소리 톤을 고르는 것부터 시작합니다.'],
        ['02', '500자 이하 짧은 원고 입력', '최대 500 Unicode자의 짧은 텍스트는 로그인 없이 생성할 수 있습니다. 공유 네트워크에서 하루 2회(실패한 시도 포함) 시도할 수 있으며 UTC 00:00에 초기화됩니다.'],
        ['03', 'ko-KR 음성과 기본값 선택', '원고 언어에 맞는 ko-KR 음성을 고르고 속도·볼륨·피치는 기본값으로 시작해 짧게 생성해 들어보세요.'],
        ['04', '자막 형식을 생성 전 선택', '영상용 자막이 필요하면 생성 버튼을 누르기 전에 자막 옵션을 켜고 SRT 또는 WebVTT를 선택하세요.'],
        ['05', '듣고 수정한 파일 다시 받기', '한국어 TTS 가이드의 핵심은 날짜·숫자·고유명사를 직접 귀로 검수하고, 원고를 수정하면 MP3와 자막을 한 쌍으로 다시 생성하는 것입니다.'],
      ],
      calloutTitle: '더 많은 한도와 API가 필요할 때', calloutLead: '오픈소스 셀프 호스팅 패키지를 내 Cloudflare Workers에 배포하세요.',
      tipsTitle: '한국어 TTS 가이드 실전 팁',
      tips: [
        ['구두점으로 호흡 맞추기', '쉼표와 마침표, 줄바꿈을 적절히 배치하면 문장 끊김과 어색한 억양을 줄일 수 있습니다.'],
        ['텍스트와 음성 지역 일치', '한국어 문장에는 ko-KR 음성을 선택하고, 영어 문구가 섞인 경우 직접 들어 발음을 확인하세요.'],
        ['한 번에 한 가지 설정만 변경', '속도, 볼륨, 피치를 동시에 크게 바꾸지 말고 기본값에서 조금씩 조절하며 비교하세요.'],
        ['책임 있는 생성과 저작권 확인', '사용 권리가 있는 텍스트만 입력하고, 실존 인물 사칭이나 기만 목적의 합성은 피하세요.'],
      ],
      support: {
        title: '문제 해결 및 지원 요청',
        steps: [
          '다시 시도하기 전에 작성 중인 원고와 이미 생성한 파일을 먼저 보관하세요. 페이지를 새로고침하면 저장하지 않은 내용이 사라질 수 있습니다.',
          '선택한 음성이 텍스트 언어와 맞는지 살펴보고, 표시된 오류와 설정도 기록하세요. 자막이 필요하면 SRT 또는 WebVTT 옵션이 켜져 있는지 확인하세요.',
          '연속으로 버튼을 누르지 말고 기존 결과 플레이어와 다운로드 파일부터 확인하세요. 결과가 없고 요청이 실패한 것을 확인한 뒤 필요하면 한 번 더 시도하세요.',
          '문제가 계속되면 발생한 시간과 시간대, 페이지, 브라우저, 오류 메시지와 관련 설정을 GitHub Issues에 남겨 주세요. 원고, 오디오, 비밀번호, API Key, 인증 코드 또는 결제 정보는 공개 이슈에 올리지 마세요.',
        ],
        termsLead: '이용 조건은 영문 약관에서 확인할 수 있습니다.',
      },
    },
    faq: {
      eyebrow: '도움말 센터', topicsLabel: 'TTS 자주 묻는 질문 주제', nextEyebrow: '준비되셨나요?', nextTitle: '다음 원고를 음성으로 만들어 보세요', nextLead: '한국어 음성을 바로 생성하거나 가이드에서 세부 절차를 확인할 수 있습니다.', start: '만들기 시작', pricing: '가이드 보기',
      groups: [
        ['시작하기 및 무료 체험', [
          ['로그인 없이 바로 사용해 볼 수 있나요?', '예. TTS 자주 묻는 질문 중 가장 먼저 안내해 드리는 내용으로, 공식 사이트에서는 계정 없이 같은 문장을 읽는 세 가지 한국어 음성 샘플을 비교할 수 있습니다. 또한 500 Unicode자 이하의 짧은 텍스트를 로그인 없이 생성하고 MP3·자막으로 다운로드할 수 있으며, 실패한 시도를 포함해 같은 공유 네트워크에서 하루 2회까지(UTC 00:00 초기화, 30초 대기) 무료로 제공됩니다.'],
          ['날짜, 숫자, 브랜드 발음은 어떻게 확인하나요?', 'TTS 자주 묻는 질문에서 자주 확인하시는 발음 검수 팁입니다. 날짜(예: 2026년 10월 15일), 시각, 수량, TTSMint나 MP3 같은 브랜드·약어와 이름은 짧은 원고를 먼저 생성해 실제 오디오를 의도한 읽기와 대조해야 합니다. 필요하면 말할 원고의 표기를 조정해 다시 생성하고, 자막 문구가 원고와 같다는 이유만으로 발음이 정확하다고 단정하지 마세요.'],
          ['어떤 파일 형식과 설정을 사용할 수 있나요?', '생성된 음성은 MP3 파일로 받을 수 있으며, 생성 전 자막 옵션을 켜고 SRT 또는 WebVTT를 선택해 함께 내려받을 수 있습니다. 속도(0.5×~2.0×), 볼륨(0%~200%), 피치(-50Hz~+50Hz)를 생성 전에 조절할 수 있고 기본값에서 한 항목씩 바꾸는 것이 좋습니다. 수정한 대본은 반드시 음성·자막 한 쌍으로 다시 내려받으세요.'],
        ]],
        ['무료 한도 정책 및 셀프 호스팅', [
          ['왜 웹사이트는 500자와 하루 2회로 제한되나요?', 'TTS 자주 묻는 질문에서 많이 궁금해하시는 부분입니다. 공식 사이트는 누구나 가입 절차 없이 음성 품질과 자막 흐름을 빠르게 검증할 수 있는 무료 체험 공간입니다. 타사 음성 합성 채널의 안정성을 유지하고 과도한 자동 요청을 막기 위해 비로그인 게스트 기준을 500자 및 하루 2회로 운영하고 있습니다.'],
          ['유료 요금제나 Credits 결제를 지원하나요?', '아니요. 현재 공식 사이트에는 유료 요금제, 월간 구독 또는 Credits 충전 기능이 없습니다. 모든 공개 체험 기능은 로그인 없이 무료 한도 내에서 제공되며, 더 큰 한도나 팀·개인 계정이 필요한 사용자는 오픈소스 셀프 호스팅 버전을 직접 배포하여 사용할 수 있습니다.'],
          ['오픈소스 셀프 호스팅 에디션에서는 무엇이 달라지나요?', '셀프 호스팅 관련 TTS 자주 묻는 질문에 대한 답변입니다. 셀프 호스팅 버전을 자신의 Cloudflare Workers, D1, R2 환경에 배포하면 로컬 사용자 이름·비밀번호 계정, 맞춤형 일일 요청 및 문자 한도 설정, OpenAI 호환 음성 API, MCP Streamable HTTP 도구 및 ChatGPT OAuth 연동을 자신의 도메인에서 직접 운영할 수 있습니다.'],
        ]],
        ['개인정보, API 및 이용 범위', [
          ['텍스트와 생성된 음성은 저장되나요?', 'TTSMint는 사용자가 둘러볼 수 있는 오디오 라이브러리나 생성 기록을 제공하지 않습니다. 셀프 호스팅 환경에서 사용자 Key로 POST /v1/audio/speech 음성 API를 호출하면 같은 결과를 300초 동안 비공개 캐시에서 재사용할 수 있지만, 이 재사용 기간이 끝난 뒤 저장 객체가 즉시 삭제된다는 뜻은 아닙니다. 텍스트는 음성 생성을 위해서만 전송됩니다.'],
          ['방문자 일일 한도 체크 시 원본 IP를 보관하나요?', '아니요. 개인정보 보호 관련 TTS 자주 묻는 질문 기준에 따라 게스트 한도를 적용하기 위해 일별로 암호화해 파생한 네트워크 식별자만 보관하며 일반적으로 48시간 이내에 자동 삭제됩니다. 이 제한을 위해 원시 IP 주소, 제출한 텍스트 또는 생성된 오디오는 저장하지 않습니다.'],
          ['프로젝트나 API에 사용할 수 있나요?', '콘텐츠에 필요한 권리를 보유하고 허용 이용 정책을 준수하는 경우 개인 및 창작 프로젝트에 사용할 수 있습니다. 호스팅 체험 서비스는 타사 음성 채널에 의존하며 엔터프라이즈 SLA를 제공하지 않습니다. API(POST /v1/audio/speech) 연동이 필요하면 오픈소스 셀프 호스팅 버전을 배포한 뒤 설정 → API 연결에서 사용자 API Key를 발급해 사용하세요(할당량 계산 시 100자 단위 올림 및 300초 캐시 재사용 지원).'],
        ]],
      ],
      extra: {
        title: '공식 무료 체험판 vs 오픈소스 셀프 호스팅 비교',
        lead: 'TTS 자주 묻는 질문 핵심 내용을 한눈에 비교해 내 작업 규모와 목적에 가장 알맞은 방식을 선택하세요. 공식 웹이나 [한국어 전용 도구 페이지(영문)](/korean-text-to-speech/)에서 짧은 대본과 발음을 먼저 점검한 뒤, 자막 작업은 [음성·자막 도구(영문)](/text-to-speech-with-subtitles/)로 이어가고 장기 API·MCP 연동이나 자체 일일 한도가 필요할 때 [GitHub 오픈소스 셀프 호스팅 에디션](https://github.com/hongweihao/ttsmint-cloudflare)으로 전환하는 흐름을 권장합니다. 중요한 날짜, 숫자, 브랜드명이나 고유명사는 배포 전 생성된 오디오를 끝까지 직접 재생해 정확히 검증하세요.',
        table: {
          headers: ['구분 항목', '공식 무료 체험 사이트 (ttsmint.com)', '오픈소스 셀프 호스팅 에디션'],
          rows: [
            ['계정 및 로그인', '회원가입·로그인 없이 즉시 체험', '로컬 아이디·비밀번호 계정 지원'],
            ['입력 글자 수', '1회 최대 500 Unicode자', '배포자가 한도 직접 설정 (기본 API/MCP 2,000자 이상)'],
            ['일일 사용 횟수', '공유 네트워크당 하루 2회 (UTC 00:00 초기화)', '인스턴스별 일일 요청·문자 한도 자유 구성'],
            ['출력 및 연동', '웹에서 MP3, SRT, WebVTT 다운로드', '웹 + OpenAI 호환 API + MCP + ChatGPT OAuth'],
            ['서비스 범위', '무료 체험용 제공 (엔터프라이즈 SLA 없음)', '본인의 Cloudflare Workers·D1·R2에서 직접 제어'],
          ],
        },
      },
      support: {
        title: '문제가 계속되면',
        steps: [
          '다시 시도하기 전에 작성 중인 원고와 이미 생성한 파일을 보관하세요. 새로고침하면 저장하지 않은 내용이 사라질 수 있습니다.',
          '텍스트 언어와 선택한 음성을 확인하고 표시된 오류와 설정을 기록하세요. 자막이 필요하면 SRT 또는 WebVTT가 선택되어 있는지도 살펴보세요.',
          '연속으로 버튼을 누르지 말고 기존 플레이어와 다운로드 파일부터 확인하세요. 결과가 없고 요청이 실패한 것을 확인한 뒤 필요하면 한 번 더 시도하세요.',
          'GitHub Issues로 문의할 때는 발생 시간과 시간대, 페이지, 브라우저, 오류 메시지와 관련 설정만 적으세요. 원고·오디오·비밀번호·API Key·인증 코드·결제 정보는 공개 이슈에 포함하지 마세요.',
        ],
        termsLead: '이용 조건은 영문 약관에서 확인할 수 있습니다.',
      },
    },
    contact: { eyebrow: '지원', repo: 'GitHub 저장소', repoHint: '소스와 이슈 보기', issue: '이슈 열기', issueHint: '버그나 제안 보내기', formTitle: '이슈 초안 만들기', name: '이름(선택)', type: '종류', types: ['버그', '기능 제안', '문서', '기타'], subject: '제목', message: '상세 내용', messageHint: '재현 단계와 브라우저 정보를 적고 API Key는 붙이지 마세요.', submit: 'GitHub 이슈 열기' },
  },
  es: {
    home: {
      eyebrow: 'Texto a voz y generador de voz', titleA: 'Convierte texto a voz', titleB: 'con control natural',
      points: ['Voces multilingües', 'Prueba gratuita sin registro', 'MP3 y subtítulos SRT/VTT'],
      input: 'Introducir texto', clear: 'Borrar', content: 'Contenido para sintetizar', placeholder: 'Escribe o pega el texto que quieres convertir a voz…',
      chars: '{n} / 100.000 caracteres', voiceAndTone: 'Voz y expresión', rate: 'Velocidad', volume: 'Volumen', pitch: 'Tono',
      reset: 'Restablecer controles', subtitle: 'Generar subtítulos', subtitleHint: 'Útil para vídeo y accesibilidad', generate: 'Generar voz',
      tipsTitle: 'Haz que suene natural', tipsLead: 'Unos pequeños ajustes mejoran la lectura.',
      tips: ['Usa puntuación para crear pausas', 'Combina el idioma del texto y la voz', 'Divide textos largos en bloques cortos', 'Empieza con los valores por defecto'],
      apiTitle: '¿Necesitas más capacidad?', apiLead: 'Despliega la edición de código abierto en tu propio Cloudflare Worker.', apiButton: 'Ver detalles',
      why: 'Diseñado para flujos creativos de texto a voz', whyLead: 'Prueba nuestro conversor de texto a voz gratis sin crear cuenta, o instala la versión autoalojada de código abierto para proyectos continuos.',
      sampleTitle: 'Escucha una muestra de voz en español', sampleLabel: 'Escuchar no requiere cuenta',
      heroAccessNote: 'Escucha muestras fijas y convierte texto a voz gratis hasta 500 caracteres Unicode sin cuenta, con 2 intentos diarios por red compartida.',
      generationNote: 'Los visitantes pueden probar texto a voz sin cuenta hasta 500 caracteres Unicode por intento y 2 intentos diarios por red compartida (incluidos los fallidos), con reinicio a las 00:00 UTC y 30 segundos de espera. Para mayor límite, cuentas locales o API/MCP:',
      generationNoteRepo: 'Despliega la edición autoalojada gratis en GitHub',
      selfHostCta: 'Despliega la edición autoalojada gratis en GitHub',
      features: [
        ['Muestras y textos breves sin cuenta', 'Escucha voces de referencia y genera audio de hasta 500 caracteres sin registrarte.'],
        ['Voces multilingües por región', 'Elige entre español (es-ES y es-MX), inglés, japonés, coreano, chino y más idiomas.'],
        ['Controles independientes de entrega', 'Ajusta velocidad, volumen y tono antes de generar para adaptar el ritmo de tu locución.'],
        ['Descarga MP3 y subtítulos SRT/VTT', 'Obtén el audio MP3 junto con subtítulos sincronizados en el formato que necesite tu editor.'],
      ],
      sample: 'Bienvenido a TTSMint. Elige una voz y da más carácter a cada línea.',
    },
    voice: { eyebrow: 'Biblioteca de voces', title: 'Elige la voz adecuada', search: 'Buscar por nombre, idioma o región', refresh: 'Actualizar', all: 'Todas', other: 'Otros', count: '{n} voces', empty: 'No hay voces que coincidan.', local: 'Voces incluidas', loaded: 'Biblioteca completa sincronizada', keyHint: 'Las instancias autoalojadas permiten gestionar tu catálogo completo', loadError: 'No se pudo sincronizar. Comprueba la conexión.', choose: 'Cambiar voz', filters: { en: 'Inglés', zh: 'Chino', ja: 'Japonés', ko: 'Coreano', es: 'Español' } },
    guide: {
      eyebrow: 'Inicio rápido', cta: 'Empezar a crear', api: 'Explorar voces',
      steps: [
        ['01', 'Prepara el guion para ser escuchado', 'Divide párrafos largos en oraciones breves y marca pausas con comas, puntos y saltos de línea. Siguiendo esta guía de síntesis de voz, mantén tus borradores dentro de 500 caracteres Unicode para probarlos sin iniciar sesión.'],
        ['02', 'Elige idioma, región y ajusta un control cada vez', 'Selecciona una voz que coincida con la variante de tu texto, como es-ES o es-MX. Empieza con velocidad, volumen y tono predeterminados y modifica un único parámetro por prueba según esta guía de síntesis de voz.'],
        ['03', 'Genera, escucha y revisa MP3 con subtítulos', 'Reproduce el MP3 completo para comprobar fechas, cifras, acentos y nombres propios. Si activaste SRT o WebVTT, descarga ambos archivos y revísalos juntos en tu editor de vídeo antes de publicar.'],
      ],
      calloutTitle: '¿Flujos continuos o API?', calloutLead: 'Despliega la edición autoalojada de código abierto en Cloudflare Workers.',
      tipsTitle: 'Consejos clave de esta guía de síntesis de voz',
      tips: [
        ['Marca pausas con puntuación clara', 'Las comas introducen pausas breves y los puntos detienen la frase para mejorar la naturalidad.'],
        ['Alinea la variante regional', 'Verifica la etiqueta regional de la voz para evitar pronunciaciones inesperadas en nombres y cifras.'],
        ['Ajusta una sola variable por vez', 'Mantener el resto en valores estándar facilita comparar si el ritmo o el tono mejoraron.'],
        ['Uso responsable y derechos', 'Usa únicamente textos sobre los que tengas derechos y evita suplantar voces de personas reales.'],
      ],
    },
    faq: {
      eyebrow: 'Centro de ayuda', topicsLabel: 'Temas frecuentes', nextEyebrow: '¿Todo listo?', nextTitle: 'Convierte tu próximo guion en audio', nextLead: 'Vuelve al generador o consulta la guía paso a paso antes de empezar.', start: 'Empezar a crear', pricing: 'Ver la guía',
      groups: [
        ['Primeros pasos y prueba gratuita', [
          ['¿Puedo probar TTSMint sin iniciar sesión?', 'Sí. En estas preguntas sobre voz sintética confirmamos que puedes escuchar muestras fijas libremente y generar textos breves de hasta 500 caracteres Unicode sin crear cuenta. Hay 2 intentos diarios por red compartida (incluidos los fallidos), con espera de 30 segundos y reinicio a las 00:00 UTC.'],
          ['¿Qué idiomas y voces están disponibles?', 'Tal como detallamos en estas preguntas sobre voz sintética, TTSMint incluye voces seleccionadas para inglés, español (es-ES y es-MX), japonés, coreano, chino simplificado y decenas de idiomas adicionales. Las muestras fijas en cinco idiomas principales permiten comparar timbre, acento y ritmo antes de gastar un intento diario.'],
          ['¿Qué formatos y controles puedo descargar y ajustar?', 'El audio generado se descarga siempre como archivo MP3 compatible con cualquier editor. Si activas los subtítulos antes de generar, también obtendrás un archivo SRT o WebVTT del mismo guion, además de poder ajustar velocidad (0.5×–2.0×), volumen (0%–200%) y tono (-50Hz–+50Hz) antes de sintetizar.'],
        ]],
        ['Límites gratuitos y edición autoalojada', [
          ['¿Por qué existe un límite de 500 caracteres y 2 intentos diarios?', 'Es una de las preguntas sobre voz sintética más habituales. La web oficial funciona como entorno público de prueba sin registro para validar voces y subtítulos al instante. Limitar cada solicitud a 500 caracteres Unicode y dos intentos al día protege la estabilidad del canal de voz compartido sin pedir tarjeta ni cuenta.'],
          ['¿TTSMint vende suscripciones o paquetes de Credits en la web?', 'No. Actualmente la web oficial no ofrece planes de pago, suscripciones mensuales ni recargas de Credits. Como aclaramos en estas preguntas sobre voz sintética, para pruebas puntuales dispones del modo gratuito sin registro, y para volúmenes mayores puedes desplegar el código abierto en tu propia cuenta de Cloudflare.'],
          ['¿Qué incluye la edición autoalojada de código abierto?', 'Otra duda clave en nuestras preguntas sobre voz sintética es qué aporta el código abierto: la edición autoalojada te permite ejecutar TTSMint en tu propio Cloudflare Worker con base de datos D1 y almacenamiento R2, añadiendo cuentas locales con usuario y contraseña, cuotas diarias configurables, endpoint compatible con OpenAI, herramientas MCP y conexión OAuth con ChatGPT.'],
        ]],
        ['Privacidad, API y uso responsable', [
          ['¿Se guardan mi texto y el audio generado?', 'TTSMint no ofrece una biblioteca ni historial de generaciones visible para el usuario. En despliegues autoalojados, el lector con clave de usuario en POST /v1/audio/speech puede reutilizar en privado un resultado de audio coincidente durante 300 segundos; ese plazo de reutilización no significa que el objeto guardado se elimine físicamente a los 300 segundos. El texto se envía únicamente para sintetizar el resultado solicitado.'],
          ['¿Qué datos se guardan para el límite de visitantes?', 'Para resolver las preguntas sobre voz sintética relacionadas con privacidad: al aplicar los 2 intentos diarios sin registro, TTSMint conserva solo un identificador de red cifrado y derivado por día, que normalmente se elimina de forma automática en un plazo de 48 horas. No guardamos direcciones IP sin procesar, textos enviados ni audios generados.'],
          ['¿Puedo usarlo en proyectos o mediante una API?', 'Puedes usar TTSMint en proyectos personales y creativos si tienes los derechos necesarios sobre el contenido y cumples la Política de uso aceptable. El servicio alojado depende de canales de voz de terceros y no ofrece un SLA empresarial. Para usar la API POST /v1/audio/speech con tu propia clave, despliega la edición autoalojada y crea una API Key de usuario en Configuración → Acceso por API (con cálculo por bloques de 100 caracteres cuando la cuota está activa y caché privada opcional de 300 segundos).'],
        ]],
      ],
      extra: {
        title: 'Web gratuita oficial vs. Edición autoalojada',
        lead: 'Consulta este resumen de preguntas sobre voz sintética para elegir entre la prueba rápida en línea—incluidas la [herramienta de español (en inglés)](/spanish-text-to-speech/) y [voz con subtítulos (en inglés)](/text-to-speech-with-subtitles/)—y tu propio despliegue en [GitHub (ttsmint-cloudflare)](https://github.com/hongweihao/ttsmint-cloudflare). Verifica siempre la pronunciación de fechas, cifras y nombres propios antes de publicar tu archivo final.',
        table: {
          headers: ['Característica', 'Web gratuita oficial (ttsmint.com)', 'Edición autoalojada (Código abierto)'],
          rows: [
            ['Acceso y registro', 'Sin registro ni inicio de sesión', 'Cuentas locales con usuario y contraseña'],
            ['Longitud por envío', 'Hasta 500 caracteres Unicode', 'Configurable (2.000+ caracteres en API/MCP)'],
            ['Cuota diaria', '2 intentos diarios por red (reinicio 00:00 UTC)', 'Cuotas diarias de solicitudes y caracteres a tu medida'],
            ['Formatos e integraciones', 'MP3 + subtítulos SRT o WebVTT en web', 'Web + API compatible OpenAI + MCP + OAuth'],
            ['Disponibilidad', 'Demostración pública sin SLA empresarial', 'Control total sobre tu cuenta de Cloudflare'],
          ],
        },
      },
    },
    contact: { eyebrow: 'Soporte', repo: 'Repositorio de GitHub', repoHint: 'Ver código y problemas', issue: 'Abrir un issue', issueHint: 'Informar de un error o sugerencia', formTitle: 'Crear borrador de issue', name: 'Nombre (opcional)', type: 'Tipo', types: ['Error', 'Función', 'Documentación', 'Otro'], subject: 'Título', message: 'Detalles', messageHint: 'Incluye pasos para reproducirlo; nunca pegues una API Key.', submit: 'Abrir issue en GitHub' },
  },
};

const fallback = english;
export function uiFor(locale) {
  const copy = localized[locale] || fallback;
  return {
    home: { ...fallback.home, ...(copy.home || {}) },
    voice: { ...fallback.voice, ...(copy.voice || {}), filters: { ...fallback.voice.filters, ...(copy.voice?.filters || {}) } },
    guide: { ...fallback.guide, ...(copy.guide || {}) },
    api: { ...fallback.api, ...(copy.api || {}) },
    pricing: { ...fallback.pricing, ...(copy.pricing || {}) },
    faq: { ...fallback.faq, ...(copy.faq || {}) },
    contact: { ...fallback.contact, ...(copy.contact || {}) },
  };
}
