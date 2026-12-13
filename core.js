/* NextChapter showcase: shared rules.
 * Used by the weekly job refresh (scripts/fetch-jobs.mjs, in Node) and by the page (in the visitor's browser).
 * Everything here is plain rules: no AI, no network calls.
 */
(function (root) {
  'use strict';

  /* ---------- text ---------- */

  function matchText(s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[‘’`´]/g, "'").toLowerCase()
      .replace(/[‐-―_.\-]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  var RX = {};
  function has(text, term) {
    var rx = RX[term];
    if (!rx) {
      var e = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      rx = RX[term] = new RegExp('(?:^|[^a-z0-9+#])' + e + '(?=$|[^a-z0-9+#])');
    }
    return rx.test(text);
  }

  var TITLE_SHORT = [[/\bsr\b/g, 'senior'], [/\bjr\b/g, 'junior'], [/\bmgr\b/g, 'manager'], [/\bmktg\b/g, 'marketing'],
    [/\bdir\b/g, 'director'], [/\bassoc\b/g, 'associate'], [/\bexec\b/g, 'executive'], [/\bmgmt\b/g, 'management'],
    [/\bcomms\b/g, 'communications'], [/\bbiz\b/g, 'business'], [/\bops\b/g, 'operations'], [/\basst\b/g, 'assistant'],
    [/ & /g, ' and ']];
  function titleText(title) {
    var t = matchText(String(title || '')
      .replace(/\((?:m|f|w|d|x|all genders?|gn)(?:\s*\/\s*(?:m|f|w|d|x|i))*\)/gi, ' ')
      .replace(/[(\[|,-]\s*(?:remote|hybrid|on-?site|work from home|wfh)\s*[)\]]?\s*$/i, ' '));
    TITLE_SHORT.forEach(function (r) { t = t.replace(r[0], r[1]); });
    return t.replace(/\s+/g, ' ').trim();
  }

  /* ---------- fields ---------- */

  var FIELDS = ['Data science', 'Analytics', 'Marketing', 'Strategy', 'Writing', 'Full stack', 'Finance'];
  var ADJACENT = {
    'Data science': ['Analytics', 'Full stack'],
    'Analytics': ['Data science', 'Finance', 'Strategy', 'Marketing'],
    'Marketing': ['Writing', 'Strategy', 'Analytics'],
    'Strategy': ['Finance', 'Analytics', 'Marketing'],
    'Writing': ['Marketing'],
    'Full stack': ['Data science'],
    'Finance': ['Strategy', 'Analytics']
  };
  // Checked in this order, on the job title. [field, must match, must not match]
  var FIELD_RULES = [
    ['Writing', /\b(writer|copywriter|copywriting|editor|editorial|content designer|ux writer|technical writer|proofreader|journalist|reporter|ghostwriter|content writer)\b/,
      /\b(video|photo|film|image|code|graphic|graphics) editor\b|\bmanaging editor of engineering\b/],
    ['Finance', /\b(fp ?& ?a|fp and a|financial (analyst|planning|reporting|controller|accountant|operations)|finance (manager|analyst|lead|associate|specialist|business partner|director|operations|team)|accountant|accounting|controller|comptroller|treasury|treasurer|tax|auditor|internal audit|strategic finance|investor relations|corporate finance|revenue accounting|billing analyst|payroll|credit analyst|investment (analyst|associate)|equity research|chartered accountant)\b/,
      /\b(engineer|developer|data scien\w*)\b/],
    ['Data science', /\b(data scien\w*|machine learning|ml engineer|ml ops|mlops|applied scien\w*|research scien\w*|ai engineer|ai\/ml|ml\/ai|nlp|computer vision|deep learning|decision scien\w*|ai research\w*|ai scientist|llm)\b/,
      /\b(sales|account executive|recruiter|marketing)\b/],
    ['Analytics', /\b(data analyst|business analyst|analytics|analyst|business intelligence|bi (analyst|developer|engineer)|insights|data visuali[sz]ation)\b/,
      /\b(security|soc|threat|cyber|malware|support|it|systems?|qa|test|risk|compliance|fraud|legal|hr|people|sales|credit|investment|equity|financial|kyc|aml|network)\b/],
    ['Strategy', /\b(strategy|strategic|strategist|bizops|business operations|biz ops|corporate development|corp dev|chief of staff|management consult\w*|business planning|transformation)\b/,
      /\b(content strateg\w*|brand strateg\w*|social media strateg\w*|seo strateg\w*|creative strateg\w*|media strateg\w*|engineer|developer|account|sales|customer success|partnership\w*|partner|alliances?|security|cloud|data strateg\w*)\b/],
    ['Marketing', /\b(marketing|marketer|growth manager|growth lead|growth marketing|seo|sem|ppc|paid (media|social|search)|performance marketing|brand (manager|strategist|lead|marketing|director|designer)|demand gen\w*|lifecycle|crm (manager|marketing|lead|specialist)|social media|community manager|communications (manager|lead|specialist)|pr manager|public relations|content strateg\w*|product marketing|campaign|influencer|email marketing|go to market|brand strateg\w*)\b/,
      /\b(engineer|developer|sales development|account executive|analyst|scientist|designer)\b/],
    ['Full stack', /\b(full ?stack|fullstack|front ?end|frontend|back ?end|backend|web (developer|engineer)|software (engineer|developer)|application developer|product engineer|sde|swe|react (developer|engineer)|node(js)? (developer|engineer)|javascript (developer|engineer)|typescript (developer|engineer)|python (developer|engineer)|ruby (developer|engineer)|java (developer|engineer)|php developer)\b/,
      /\b(test|qa|sdet|embedded|firmware|hardware|mobile|ios|android|devops|site reliability|sre|security|network|data engineer\w*|machine learning|ml|support|sales|solutions|field|manager|director|head|vp|game|graphics|kernel|infrastructure|platform reliability|compiler)\b/]
  ];

  function fieldOf(title) {
    var t = titleText(title);
    for (var i = 0; i < FIELD_RULES.length; i++) {
      var r = FIELD_RULES[i];
      if (r[1].test(t) && !r[2].test(t)) return r[0];
    }
    return '';
  }
  function isFullStackTitle(title) { return /\b(full ?stack|fullstack)\b/.test(titleText(title)); }

  /* ---------- seniority: 1 entry … 5 VP ---------- */

  var LEVEL_NAMES = { 1: 'Entry', 2: 'Mid', 3: 'Senior', 4: 'Head / Director', 5: 'VP / C-level' };
  function levelOf(title) {
    var t = titleText(title);
    if (/\bchief of staff\b/.test(t)) return 3;
    if (/\b(chief|cxo|cmo|coo|ceo|cfo|cto|vp|vice president|svp|evp|president|managing director)\b/.test(t)) return 5;
    if (/\b(associate director|assistant director)\b/.test(t)) return 3;
    if (/\b(director|head of|head|general manager)\b/.test(t)) return 4;
    if (/\b(senior|staff|principal|lead|team lead|iii|iv)\b/.test(t)) return 3;
    if (/\b(junior|associate|assistant|coordinator|intern|trainee|graduate|entry level|apprentice)\b/.test(t)) return 1;
    if (/\bexecutive\b/.test(t) && !/\b(account executive|executive (assistant|director))\b/.test(t)) return 1;
    if (/\b(i)$/.test(t)) return 1;
    return 2;
  }

  /* ---------- years the ad asks for ---------- */

  function yearsAsked(text) {
    var t = String(text || '').toLowerCase().replace(/[–—]/g, '-');
    var m = t.match(/(\d{1,2})\s*(?:-|to)\s*(\d{1,2})\s*\+?\s*(?:years|yrs|year)\b/);
    if (m) {
      var lo = parseInt(m[1], 10), hi = parseInt(m[2], 10);
      if (hi >= lo && hi <= 40) return { lo: lo, hi: hi };
    }
    m = t.match(/(?:minimum|min\.?|at least|over)\s*(?:of\s*)?(\d{1,2})\s*\+?\s*(?:years|yrs)/) || t.match(/(\d{1,2})\s*\+\s*(?:years|yrs)/) ||
      t.match(/(\d{1,2})\s*(?:years|yrs)(?:'|’)?\s*(?:of\s+)?(?:\w+\s+){0,3}?experience/);
    if (m) { var n = parseInt(m[1], 10); if (n <= 40) return { lo: n, hi: null }; }
    return null;
  }

  /* ---------- languages and visa ---------- */

  var LANGS = ['german', 'french', 'dutch', 'arabic', 'spanish', 'italian', 'japanese', 'mandarin', 'chinese', 'portuguese', 'swedish',
    'danish', 'norwegian', 'polish', 'korean', 'turkish', 'finnish', 'czech', 'hebrew', 'russian'];
  var CV_LANGS = ['english', 'hindi', 'bengali', 'marathi', 'tamil', 'telugu', 'kannada', 'malayalam', 'gujarati', 'punjabi', 'urdu', 'odia'].concat(LANGS);
  function languagesAsked(text) {
    var b = matchText(text), out = [];
    var re = new RegExp('\\b(?:fluent|fluency|native|business level|business fluent|proficient|proficiency|excellent|professional working proficiency)\\b[^.;]{0,24}?\\b(' + LANGS.join('|') + ')\\b|\\b(' + LANGS.join('|') + ')\\b\\s*(?:\\(|:)?\\s*(?:c1|c2|b2|native|fluent|is a must|required)', 'g');
    var m;
    while ((m = re.exec(b))) { var l = m[1] || m[2]; if (out.indexOf(l) < 0) out.push(l); }
    return out;
  }
  var VISA_RE = /\b(visa sponsorship|sponsor (a |your )?visa|visa (support|provided|assistance)|relocation (support|package|assistance|bonus)|we sponsor|will sponsor|sponsorship available)\b/;
  var NO_VISA_RE = /\b(no visa sponsorship|not (able|able to) sponsor|unable to sponsor|cannot sponsor|can not sponsor|does not sponsor|do not (offer|provide) (visa )?sponsorship|without (the need for )?(visa )?sponsorship)\b/;

  /* ---------- places ---------- */

  var COUNTRIES = [
    ['India', 'India', 'india|bengaluru|bangalore|mumbai|bombay|delhi|new delhi|ncr|gurgaon|gurugram|noida|pune|hyderabad|chennai|kolkata|ahmedabad|jaipur|chandigarh|kochi|cochin|indore|coimbatore|lucknow|thane|navi mumbai|mohali|trivandrum|thiruvananthapuram|vadodara|surat|nagpur|bhubaneswar|goa'],
    ['UAE', 'Gulf', 'uae|united arab emirates|dubai|abu dhabi|sharjah'],
    ['Saudi Arabia', 'Gulf', 'saudi|saudi arabia|ksa|riyadh|jeddah|dammam|khobar'],
    ['Qatar', 'Gulf', 'qatar|doha'],
    ['UK', 'UK & Europe', 'uk|united kingdom|england|scotland|wales|great britain|london|manchester|birmingham|leeds|glasgow|edinburgh|bristol|cambridge|oxford|belfast'],
    ['Ireland', 'UK & Europe', 'ireland|dublin|cork|galway'],
    ['Germany', 'UK & Europe', 'germany|deutschland|berlin|munich|munchen|hamburg|frankfurt|cologne|koln|stuttgart|dusseldorf|leipzig'],
    ['Netherlands', 'UK & Europe', 'netherlands|holland|amsterdam|rotterdam|utrecht|the hague|eindhoven'],
    ['France', 'UK & Europe', 'france|paris|lyon|marseille|toulouse'],
    ['Spain', 'UK & Europe', 'spain|madrid|barcelona|valencia|malaga'],
    ['Portugal', 'UK & Europe', 'portugal|lisbon|lisboa|porto'],
    ['Italy', 'UK & Europe', 'italy|milan|milano|rome|roma|turin'],
    ['Switzerland', 'UK & Europe', 'switzerland|zurich|geneva|basel|lausanne'],
    ['Sweden', 'UK & Europe', 'sweden|stockholm|gothenburg|malmo'],
    ['Denmark', 'UK & Europe', 'denmark|copenhagen'],
    ['Norway', 'UK & Europe', 'norway|oslo'],
    ['Finland', 'UK & Europe', 'finland|helsinki'],
    ['Poland', 'UK & Europe', 'poland|warsaw|krakow|wroclaw'],
    ['Belgium', 'UK & Europe', 'belgium|brussels|antwerp'],
    ['Austria', 'UK & Europe', 'austria|vienna|wien'],
    ['Czechia', 'UK & Europe', 'czech|czechia|prague'],
    ['Greece', 'UK & Europe', 'greece|athens'],
    ['Romania', 'UK & Europe', 'romania|bucharest'],
    ['Estonia', 'UK & Europe', 'estonia|tallinn'],
    ['Singapore', 'APAC', 'singapore'],
    ['Australia', 'APAC', 'australia|sydney|melbourne|brisbane|perth|adelaide|canberra'],
    ['New Zealand', 'APAC', 'new zealand|auckland|wellington'],
    ['Hong Kong', 'APAC', 'hong kong'],
    ['Malaysia', 'APAC', 'malaysia|kuala lumpur'],
    ['Japan', 'APAC', 'japan|tokyo|osaka'],
    ['Philippines', 'APAC', 'philippines|manila'],
    ['Indonesia', 'APAC', 'indonesia|jakarta|bali'],
    ['South Korea', 'APAC', 'south korea|korea|seoul'],
    ['Sri Lanka', 'APAC', 'sri lanka|colombo'],
    ['USA', 'US & Canada', 'usa|us|u s|united states|america|new york|nyc|san francisco|bay area|california|seattle|boston|chicago|austin|texas|los angeles|denver|atlanta|miami|washington dc|new jersey|philadelphia|dallas|houston|san diego|san jose|portland|phoenix|minneapolis|palo alto|mountain view|menlo park|sunnyvale|brooklyn'],
    ['Canada', 'US & Canada', 'canada|toronto|vancouver|montreal|ontario|calgary|ottawa|quebec'],
    ['Mexico', 'Latin America', 'mexico|mexico city|guadalajara'],
    ['Brazil', 'Latin America', 'brazil|sao paulo|rio de janeiro'],
    ['Argentina', 'Latin America', 'argentina|buenos aires'],
    ['Colombia', 'Latin America', 'colombia|bogota|medellin'],
    ['South Africa', 'Africa', 'south africa|johannesburg|cape town'],
    ['Nigeria', 'Africa', 'nigeria|lagos'],
    ['Kenya', 'Africa', 'kenya|nairobi'],
    ['Egypt', 'Africa', 'egypt|cairo'],
    ['Israel', 'Middle East', 'israel|tel aviv'],
    ['Turkey', 'Middle East', 'turkey|istanbul'],
    ['Pakistan', 'APAC', 'pakistan|karachi|lahore'],
    ['Bangladesh', 'APAC', 'bangladesh|dhaka']
  ].map(function (c) { return { name: c[0], region: c[1], re: new RegExp('(?:^|[^a-z0-9])(?:' + c[2] + ')(?=$|[^a-z0-9])') }; });
  var COUNTRY_REGION = {};
  COUNTRIES.forEach(function (c) { COUNTRY_REGION[c.name] = c.region; });
  var US_STATE_RE = /,\s*(AL|AZ|CA|CO|CT|DC|FL|GA|IL|IN|MA|MD|MI|MN|MO|NC|NJ|NV|NY|OH|OR|PA|TN|TX|UT|VA|WA|WI)\b/;
  var AREA_RULES = [
    ['Gulf', /(?:^|[^a-z])(gcc|middle east|mena)(?=$|[^a-z])/],
    ['UK & Europe', /(?:^|[^a-z])(europe|emea|eu|european union|cet|cest)(?=$|[^a-z])/],
    ['APAC', /(?:^|[^a-z])(apac|asia pacific|asia|south east asia|southeast asia|ist)(?=$|[^a-z])/],
    ['US & Canada', /(?:^|[^a-z])(north america|americas|est|pst|us time ?zones?)(?=$|[^a-z])/],
    ['Latin America', /(?:^|[^a-z])(latam|latin america|south america)(?=$|[^a-z])/]
  ];
  // Which areas a country belongs to, for "remote within X" ads
  function inArea(country, area) {
    var r = COUNTRY_REGION[country];
    if (r === area) return true;
    if (area === 'APAC' && r === 'India') return true;
    if (area === 'US & Canada' && r === 'Latin America') return false;
    if (area === 'UK & Europe' && (country === 'Israel' || country === 'Turkey')) return false;
    return false;
  }

  function countriesIn(raw) {
    var text = matchText(raw), hits = [];
    COUNTRIES.forEach(function (c) { var m = text.match(c.re); if (m) hits.push({ name: c.name, at: m.index }); });
    if (US_STATE_RE.test(String(raw || '')) && !hits.some(function (h) { return h.name === 'USA'; })) hits.push({ name: 'USA', at: 999 });
    hits.sort(function (a, b) { return a.at - b.at; });
    return hits.map(function (h) { return h.name; });
  }

  /** Where a job can be done from. {remote, countries, areas, region, world, unclear} */
  function placeOf(j) {
    var tl = matchText(j.title);
    var restr = j.remoteRegion || '';
    var only = tl.match(/\b(us|usa|uk|eu|canada|europe|emea|latam) (based|only|residents?)\b/);
    var remote = !!j.remote || /\b(remote|work from home|wfh|anywhere|worldwide|distributed)\b/.test(matchText(j.location));
    if (only && remote && !restr) restr = { us: 'USA', usa: 'USA', uk: 'UK', eu: 'Europe', europe: 'Europe', emea: 'EMEA', canada: 'Canada', latam: 'LATAM' }[only[1]];
    var src = remote ? (restr || j.location) : j.location;
    var countries = countriesIn(src);
    var t = matchText(src), areas = [];
    AREA_RULES.forEach(function (r) { if (r[1].test(t)) areas.push(r[0]); });
    var world = remote && /\b(anywhere|worldwide|global|international|any location|all countries)\b/.test(matchText(restr || j.location));
    var unclear = false;
    if (remote && world) { countries = []; areas = []; }
    else if (remote && !countries.length && !areas.length) {
      // "Remote" alone: look for a hint in the ad, else leave it unclear
      var hint = String(j.description || '').match(/\b(?:must (?:be|reside|live) (?:based )?in|based in|located in|eligible to work in|authori[sz]ed to work in|residents? of)(?: the)? (US|USA|United States|UK|United Kingdom|Canada|India|Europe|EU|Germany|Australia)\b/i);
      if (hint) { countries = countriesIn(hint[1]); if (/europe|eu/i.test(hint[1])) areas = ['UK & Europe']; }
      else unclear = true;
    }
    var region = countries.length ? COUNTRY_REGION[countries[0]] : (areas[0] || (remote ? 'Remote' : ''));
    return { remote: remote, countries: countries, areas: areas, region: region, world: world, unclear: unclear };
  }

  /* ---------- skills ---------- */
  // [shown as, fields it belongs to, other ways it is written]
  var D = 'Data science', A = 'Analytics', M = 'Marketing', S = 'Strategy', W = 'Writing', F = 'Full stack', N = 'Finance';
  var SKILLS = [
    ['Python', [D, A, F], 'python'], ['R', [D, A]], ['SQL', [D, A, S, N], 'sql', 'mysql query', 't sql', 'pl/sql'],
    ['Machine learning', [D], 'machine learning', 'ml models', 'ml model'], ['Deep learning', [D], 'deep learning', 'neural networks'],
    ['Statistics', [D, A], 'statistics', 'statistical', 'statistical modeling', 'statistical modelling', 'hypothesis testing'],
    ['pandas', [D, A], 'pandas'], ['NumPy', [D], 'numpy'], ['scikit-learn', [D], 'scikit learn', 'sklearn'],
    ['TensorFlow', [D], 'tensorflow'], ['PyTorch', [D], 'pytorch'], ['NLP', [D], 'nlp', 'natural language processing'],
    ['Computer vision', [D], 'computer vision'], ['LLMs', [D, F], 'llm', 'llms', 'large language model', 'large language models'],
    ['Generative AI', [D, F, W, M], 'generative ai', 'genai', 'gen ai'], ['Spark', [D, A], 'spark', 'pyspark', 'apache spark'],
    ['Databricks', [D, A], 'databricks'], ['MLOps', [D], 'mlops', 'ml ops'], ['A/B testing', [D, A, M], 'a/b testing', 'a b testing', 'ab testing', 'a/b tests', 'split testing', 'experimentation'],
    ['Forecasting', [D, A, N], 'forecasting', 'forecasts'], ['Time series', [D], 'time series'],
    ['Recommendation systems', [D], 'recommendation systems', 'recommender systems', 'recommendation engines'],
    ['Feature engineering', [D], 'feature engineering'], ['Airflow', [D, A], 'airflow'], ['BigQuery', [D, A], 'bigquery'],
    ['Snowflake', [D, A], 'snowflake'], ['AWS', [D, F], 'aws', 'amazon web services'], ['GCP', [D, F], 'gcp', 'google cloud'],
    ['Azure', [D, F], 'azure'], ['Docker', [D, F], 'docker'], ['Kubernetes', [F], 'kubernetes', 'k8s'], ['Causal inference', [D, A], 'causal inference'],
    ['RAG', [D, F], 'rag', 'retrieval augmented generation'],
    ['Excel', [A, S, N], 'excel', 'advanced excel', 'spreadsheets', 'google sheets'], ['Tableau', [A, D, N], 'tableau'],
    ['Power BI', [A, N], 'power bi', 'powerbi'], ['Looker', [A], 'looker'], ['Looker Studio', [A, M], 'looker studio', 'data studio'],
    ['Dashboards', [A, M, N], 'dashboards', 'dashboard', 'dashboarding'], ['Data visualization', [A, D], 'data visualization', 'data visualisation', 'data viz'],
    ['Google Analytics', [A, M], 'google analytics', 'ga4'], ['dbt', [A, D], 'dbt'], ['ETL', [A, D], 'etl', 'elt', 'data pipelines', 'data pipeline'],
    ['Data modeling', [A, D], 'data modeling', 'data modelling'], ['KPIs', [A, S, M], 'kpis', 'kpi'],
    ['Stakeholder management', [A, S, M, N], 'stakeholder management', 'stakeholders', 'stakeholder'],
    ['Product analytics', [A], 'product analytics'], ['Mixpanel', [A], 'mixpanel'], ['Amplitude', [A], 'amplitude'],
    ['Reporting', [A, N], 'reporting', 'reports'], ['Business intelligence', [A], 'business intelligence'], ['Cohort analysis', [A], 'cohort analysis', 'cohorts'],
    ['Segmentation', [A, M], 'segmentation'],
    ['SEO', [M, W], 'seo', 'search engine optimization', 'search engine optimisation'], ['SEM', [M], 'sem', 'search engine marketing'],
    ['PPC', [M], 'ppc', 'pay per click'], ['Google Ads', [M], 'google ads', 'adwords'], ['Meta Ads', [M], 'meta ads', 'facebook ads', 'instagram ads'],
    ['Paid social', [M], 'paid social'], ['Performance marketing', [M], 'performance marketing'], ['Content marketing', [M, W], 'content marketing'],
    ['Email marketing', [M], 'email marketing', 'email campaigns'], ['Lifecycle marketing', [M], 'lifecycle marketing', 'lifecycle', 'retention marketing'],
    ['CRM', [M], 'crm'], ['HubSpot', [M], 'hubspot'], ['Salesforce', [M], 'salesforce'], ['Marketo', [M], 'marketo'], ['Braze', [M], 'braze'],
    ['Klaviyo', [M], 'klaviyo'], ['Marketing automation', [M], 'marketing automation'], ['Attribution', [M, A], 'attribution'],
    ['Brand strategy', [M], 'brand strategy', 'branding', 'brand management', 'brand building'], ['Positioning and messaging', [M], 'positioning', 'messaging'],
    ['Go-to-market', [M, S], 'go to market', 'gtm'], ['Product marketing', [M], 'product marketing'], ['Demand generation', [M], 'demand generation', 'demand gen'],
    ['Lead generation', [M], 'lead generation', 'lead gen'], ['ABM', [M], 'abm', 'account based marketing'], ['Social media', [M, W], 'social media'],
    ['Influencer marketing', [M], 'influencer marketing', 'influencers', 'creator partnerships'], ['CRO', [M], 'conversion rate optimization', 'conversion rate optimisation', 'cro'],
    ['Budget management', [M, S], 'budget management', 'managing budgets', 'marketing budget'], ['Market research', [M, S], 'market research'],
    ['Campaign management', [M], 'campaign management', 'campaigns'], ['Community building', [M], 'community building', 'community management'],
    ['Public relations', [M, W], 'public relations', 'media relations'],
    ['Business strategy', [S], 'business strategy', 'strategic planning', 'corporate strategy'], ['Market sizing', [S], 'market sizing', 'tam'],
    ['Business cases', [S, N], 'business case', 'business cases'], ['Financial modeling', [N, S], 'financial modeling', 'financial modelling', 'financial models'],
    ['OKRs', [S], 'okrs', 'okr'], ['Operating models', [S], 'operating model', 'operating models'], ['Consulting', [S], 'consulting', 'management consulting'],
    ['Competitive analysis', [S, M], 'competitive analysis', 'competitive landscape', 'competitive intelligence'], ['Pricing', [S, M], 'pricing'],
    ['Process improvement', [S], 'process improvement', 'process optimization', 'operational excellence'],
    ['Project management', [S], 'project management', 'program management', 'programme management'],
    ['Presentations', [S], 'presentations', 'powerpoint', 'executive presentations', 'slides'], ['Cross-functional', [S, M, A], 'cross functional', 'cross functionally'],
    ['P&L', [S, N], 'p&l', 'profit and loss'], ['Due diligence', [S, N], 'due diligence'], ['M&A', [S, N], 'm&a', 'mergers and acquisitions'],
    ['Corporate development', [S], 'corporate development'], ['Business operations', [S], 'business operations', 'bizops'], ['Problem solving', [S], 'problem solving'],
    ['Copywriting', [W, M], 'copywriting', 'copywriter', 'copy writing'], ['Content writing', [W], 'content writing', 'content writer', 'writing content'],
    ['Editing', [W], 'editing', 'editor', 'editorial'], ['Proofreading', [W], 'proofreading', 'proofread'], ['Technical writing', [W], 'technical writing', 'technical writer'],
    ['Documentation', [W, F], 'documentation', 'developer docs'], ['UX writing', [W], 'ux writing', 'ux writer', 'microcopy'],
    ['Content strategy', [W, M], 'content strategy'], ['Storytelling', [W, M], 'storytelling', 'story telling'], ['Journalism', [W], 'journalism', 'journalist'],
    ['Style guides', [W], 'style guide', 'style guides', 'ap style', 'chicago manual'], ['CMS', [W, M], 'cms', 'content management system'],
    ['WordPress', [W, M], 'wordpress'], ['Markdown', [W], 'markdown'], ['API documentation', [W], 'api documentation', 'api docs'],
    ['Content design', [W], 'content design', 'content designer'], ['Newsletters', [W, M], 'newsletters', 'newsletter'], ['Ghostwriting', [W], 'ghostwriting', 'ghostwriter'],
    ['Brand voice', [W, M], 'brand voice', 'tone of voice'], ['Long-form writing', [W], 'long form', 'longform'], ['Blogging', [W, M], 'blog', 'blogs', 'blogging'],
    ['Scriptwriting', [W], 'scriptwriting', 'script writing', 'scripts for video'],
    ['JavaScript', [F], 'javascript', 'js', 'es6'], ['TypeScript', [F], 'typescript'], ['React', [F], 'react', 'react js', 'reactjs'],
    ['Next.js', [F], 'next js', 'nextjs'], ['Node.js', [F], 'node js', 'nodejs', 'node'], ['Express', [F], 'express js', 'expressjs'],
    ['Django', [F], 'django'], ['Flask', [F], 'flask'], ['FastAPI', [F], 'fastapi'], ['Java', [F], 'java'], ['Spring Boot', [F], 'spring boot'],
    ['Go', [F], 'golang'], ['Ruby on Rails', [F], 'ruby on rails', 'rails', 'ruby'], ['PHP', [F], 'php', 'laravel'], ['HTML', [F], 'html', 'html5'],
    ['CSS', [F], 'css', 'css3', 'tailwind', 'sass', 'scss'], ['REST APIs', [F], 'rest api', 'rest apis', 'restful', 'restful apis'], ['GraphQL', [F], 'graphql'],
    ['PostgreSQL', [F, A], 'postgresql', 'postgres'], ['MySQL', [F], 'mysql'], ['MongoDB', [F], 'mongodb', 'mongo'], ['Redis', [F], 'redis'],
    ['CI/CD', [F], 'ci/cd', 'ci cd', 'continuous integration', 'continuous delivery', 'continuous deployment'], ['Git', [F], 'git', 'github'],
    ['Microservices', [F], 'microservices', 'micro services'], ['Testing', [F], 'unit testing', 'unit tests', 'integration testing', 'jest', 'cypress', 'playwright', 'test automation', 'tdd'],
    ['Vue', [F], 'vue', 'vue js', 'vuejs'], ['Angular', [F], 'angular'], ['System design', [F], 'system design', 'distributed systems'],
    ['FP&A', [N], 'fp&a', 'financial planning and analysis', 'financial planning & analysis'], ['Budgeting', [N, S], 'budgeting', 'budgets'],
    ['Accounting', [N], 'accounting'], ['GAAP', [N], 'gaap', 'us gaap'], ['IFRS', [N], 'ifrs', 'ind as'], ['Reconciliation', [N], 'reconciliation', 'reconciliations'],
    ['Month-end close', [N], 'month end close', 'month end', 'close process', 'financial close'], ['Audit', [N], 'audit', 'auditing', 'audits'],
    ['Tax', [N], 'tax', 'taxation', 'gst'], ['Treasury', [N], 'treasury', 'cash management'], ['Cash flow', [N], 'cash flow', 'cash flows'],
    ['Variance analysis', [N], 'variance analysis', 'variances'], ['ERP', [N], 'erp'], ['NetSuite', [N], 'netsuite'], ['SAP', [N], 'sap'],
    ['Oracle', [N], 'oracle financials', 'oracle erp', 'oracle fusion'], ['CPA', [N], 'cpa'], ['Chartered accountant', [N], 'chartered accountant', 'icai'],
    ['ACCA', [N], 'acca'], ['CFA', [N], 'cfa'], ['Valuation', [N, S], 'valuation', 'valuations'], ['Revenue recognition', [N], 'revenue recognition', 'asc 606'],
    ['Financial reporting', [N], 'financial reporting', 'financial statements'], ['Investor relations', [N], 'investor relations'], ['AP/AR', [N], 'accounts payable', 'accounts receivable']
  ].map(function (s) {
    var aliases = s.slice(2).length ? s.slice(2) : [s[0].toLowerCase()];
    return { name: s[0], fields: s[1], aliases: aliases.map(matchText) };
  });
  var R_RE = /(?:^|[\s,(;\/])r(?=$|[\s,);\/])(?!\s*&)/;
  var SKILL_BY_NAME = {};
  SKILLS.forEach(function (s) { SKILL_BY_NAME[s.name.toLowerCase()] = s; });

  function skillsIn(text) {
    var t = ' ' + matchText(text) + ' ';
    return SKILLS.filter(function (s) {
      if (s.name === 'R') return R_RE.test(t) && /\b(rstudio|r programming|tidyverse|ggplot|python|statistics|sql)\b/.test(t);
      return s.aliases.some(function (a) { return has(t, a); });
    }).map(function (s) { return s.name; });
  }
  function fieldSkills(field) { return SKILLS.filter(function (s) { return s.fields.indexOf(field) > -1; }).map(function (s) { return s.name; }); }

  /* ---------- reading a CV ---------- */

  function cvYears(text) {
    var t = String(text || '').toLowerCase().replace(/[–—]/g, '-');
    var m, best = 0;
    var re = /(\d{1,2})(?:\.\d)?\s*\+?\s*(?:years|yrs)(?:'|’)?(?:\s+of)?\s+(?:[a-z&,-]+\s+){0,4}?(?:experience|exp\b)/g;
    while ((m = re.exec(t))) { var n = parseInt(m[1], 10); if (n <= 45 && n > best) best = n; }
    if (best) return best;
    var now = new Date().getFullYear(), spans = [];
    var rr = /\b((?:19|20)\d{2})\s*(?:-|to)\s*(?:[a-z]{3,9}\.?\s+|\d{1,2}\/)?((?:19|20)\d{2}|present|current|now|till date|today|ongoing)\b/g;
    while ((m = rr.exec(t))) {
      var ls = t.lastIndexOf('\n', m.index) + 1, le = t.indexOf('\n', m.index);
      var line = t.slice(Math.max(ls, m.index - 120), le < 0 ? t.length : Math.min(le, m.index + 80));
      if (/\b(b\.? ?tech|b\.?e\.?|bachelor|master|mba|pgdm|degree|university|college|school|b\.? ?sc|m\.? ?sc|ph\.? ?d|diploma|class xii|class x|hsc|ssc|b\.? ?com|m\.? ?com|bba|bca|mca|institute)\b/.test(line)) continue;
      var a = parseInt(m[1], 10), b = /\d/.test(m[2]) ? parseInt(m[2], 10) : now;
      if (b >= a && a >= now - 50 && b <= now) spans.push([a, b]);
    }
    if (!spans.length) return null;
    var start = Math.min.apply(null, spans.map(function (x) { return x[0]; }));
    var end = Math.max.apply(null, spans.map(function (x) { return x[1]; }));
    return Math.max(0, Math.min(45, end - start));
  }

  var TITLE_CUES = {
    'Data science': /\b(data scientist|machine learning engineer|ml engineer|applied scientist|ai engineer|research scientist)\b/g,
    'Analytics': /\b(data analyst|business analyst|analytics (manager|lead|engineer)|bi (analyst|developer)|product analyst|insights (analyst|manager))\b/g,
    'Marketing': /\b(marketing (manager|executive|lead|specialist|associate|head)|growth marketer|seo (specialist|manager|executive)|performance marketer|brand manager|product marketing manager|digital marketer|social media manager)\b/g,
    'Strategy': /\b(strategy (manager|consultant|associate|lead)|management consultant|business operations|chief of staff|strategy and operations|corporate development|consultant)\b/g,
    'Writing': /\b(copywriter|content writer|technical writer|editor|journalist|ux writer|content designer|writer)\b/g,
    'Full stack': /\b(full ?stack developer|full ?stack engineer|software engineer|software developer|web developer|frontend developer|front end developer|backend developer|back end developer|sde)\b/g,
    'Finance': /\b(financial analyst|fp&a|accountant|finance manager|chartered accountant|controller|auditor|finance analyst|investment analyst)\b/g
  };

  /** A first guess at a profile from CV text. The visitor checks every answer before it is used. */
  function readCv(text) {
    var raw = String(text || '');
    var t = matchText(raw);
    var skills = skillsIn(raw);
    var scores = FIELDS.map(function (f) {
      var fs = fieldSkills(f).filter(function (s) { return skills.indexOf(s) > -1; }).length;
      var cue = (t.match(TITLE_CUES[f]) || []).length;
      return { f: f, s: fs * 1.0 + Math.min(cue, 4) * 3 };
    }).sort(function (a, b) { return b.s - a.s; });
    var years = cvYears(raw);
    var head = raw.slice(0, 700);
    var country = countriesIn(head)[0] || '';
    if (!country) {
      var all = countriesIn(raw.slice(0, 4000));
      country = all[0] || '';
    }
    var langs = CV_LANGS.filter(function (l) { return has(t, l); });
    if (langs.indexOf('english') < 0) langs.unshift('english');
    var level = years === null ? 2 : years < 2 ? 1 : years < 5 ? 2 : 3;
    if (years !== null && years >= 9 && /\b(head of|director|vice president|vp)\b/.test(matchText(raw.slice(0, 2500)))) level = 4;
    return {
      field: scores[0].s > 0 ? scores[0].f : '', field2: scores[1].s >= 3 && scores[1].s >= scores[0].s * 0.5 ? scores[1].f : '',
      years: years, level: level, skills: skills, country: country, languages: langs, chars: raw.length
    };
  }

  /* ---------- sample candidates (before a visitor adds a CV) ---------- */

  var SAMPLE_SKILLS = {
    'Data science': ['Python', 'SQL', 'Machine learning', 'Statistics', 'pandas', 'scikit-learn', 'A/B testing', 'Deep learning', 'AWS', 'Data visualization'],
    'Analytics': ['SQL', 'Excel', 'Tableau', 'Power BI', 'Python', 'Dashboards', 'Data visualization', 'Stakeholder management', 'Google Analytics', 'Reporting', 'KPIs', 'A/B testing'],
    'Marketing': ['SEO', 'Google Ads', 'Meta Ads', 'Performance marketing', 'Content marketing', 'Email marketing', 'CRM', 'HubSpot', 'Google Analytics', 'Social media', 'Campaign management', 'A/B testing', 'Market research'],
    'Strategy': ['Business strategy', 'Market research', 'Competitive analysis', 'Business cases', 'Financial modeling', 'Excel', 'Presentations', 'Stakeholder management', 'Project management', 'Cross-functional', 'Process improvement', 'OKRs'],
    'Writing': ['Copywriting', 'Content writing', 'Editing', 'Proofreading', 'SEO', 'Content strategy', 'Storytelling', 'WordPress', 'Social media', 'Style guides', 'Newsletters', 'Blogging'],
    'Full stack': ['JavaScript', 'TypeScript', 'React', 'Node.js', 'HTML', 'CSS', 'REST APIs', 'PostgreSQL', 'MongoDB', 'Git', 'Docker', 'AWS', 'Testing', 'Python'],
    'Finance': ['Financial modeling', 'FP&A', 'Budgeting', 'Forecasting', 'Excel', 'Accounting', 'Variance analysis', 'Financial reporting', 'Reconciliation', 'Month-end close', 'SAP', 'Power BI', 'P&L']
  };
  function sampleProfile(field) {
    return { sample: true, field: field, field2: '', years: 5, level: 2, skills: SAMPLE_SKILLS[field] || [], country: 'India', relocate: 'yes', languages: ['english', 'hindi'] };
  }

  /* ---------- the chance of hearing back, and the match score ---------- */

  var BANDS = ['Strong', 'Good', 'Stretch', 'Long shot'];
  var HEADLINE = { 'Data science': 'Data scientist', 'Analytics': 'Data analyst', 'Marketing': 'Marketer',
    'Strategy': 'Strategy and operations professional', 'Writing': 'Writer and editor', 'Full stack': 'Full-stack developer', 'Finance': 'Finance professional' };
  function listWords(a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }
  function yrsText(lo, hi) { return hi ? lo + '-' + hi + ' years' : lo + '+ years'; }

  function score(job, p) {
    var pros = [], cons = [], pts = 40, cap = '';
    var contractish = /Contract|Freelance|Part-time/.test(job.type || '');
    // level
    var gap = job.level - p.level;
    if (gap <= -2) { pts -= 8; cons.push('More junior than your level, so it may underpay'); }
    else if (gap === 0) { pts += 8; pros.push('Right level for you'); }
    else if (gap === 1) { pts += 4; pros.push('One step up, a realistic move'); }
    else if (gap === 2) { pts -= contractish ? 10 : 20; cons.push((LEVEL_NAMES[job.level] || 'Senior') + ' role, two levels above you: you would need to show you have worked at that level'); }
    else if (gap >= 3) { pts -= 25; cons.push('Well above your current level'); }
    // years asked
    if (job.yrsLo != null && p.years != null) {
      var lo = job.yrsLo, hi = job.yrsHi == null ? lo + 6 : job.yrsHi;
      if (p.years >= lo && p.years <= hi + 2) { pts += 10; pros.push('They ask for ' + yrsText(lo, job.yrsHi) + '; you have ' + p.years); }
      else if (lo > p.years + 2) { pts -= 18; cons.push('They ask for ' + yrsText(lo, job.yrsHi) + '; you have ' + p.years); }
      else if (lo > p.years) { pts += 2; pros.push('They ask for ' + yrsText(lo, job.yrsHi) + '; you have ' + p.years + ', close enough to apply'); }
      else if (hi < p.years - 4) { pts -= 8; cons.push('Aimed at ' + yrsText(lo, job.yrsHi) + '; you may be overqualified'); }
    }
    // field
    var rel = job.field === p.field ? 'own' : (p.field2 && job.field === p.field2) ? 'second' : ((ADJACENT[p.field] || []).indexOf(job.field) > -1 ? 'near' : 'other');
    if (rel === 'own') { pts += 10; pros.push('In your main field'); }
    else if (rel === 'second') { pts += 6; pros.push('In your second field'); }
    else if (rel === 'near') { pts += 2; }
    else { pts -= 12; cons.push('Outside your main field (' + (p.field || 'not set') + ')'); }
    // skills
    var mine = {};
    (p.skills || []).forEach(function (s) { mine[s.toLowerCase()] = 1; });
    var asked = job.skills || [];
    var have = asked.filter(function (s) { return mine[s.toLowerCase()]; });
    var miss = asked.filter(function (s) { return !mine[s.toLowerCase()]; });
    var cov = asked.length ? have.length / asked.length : 0;
    if (asked.length >= 5) {
      if (cov >= 0.7) { pts += 10; pros.push('Your skills cover ' + have.length + ' of the ' + asked.length + ' they list'); }
      else if (cov >= 0.5) { pts += 4; }
      else if (cov < 0.3) { pts -= 10; cons.push('You show only ' + have.length + ' of the ' + asked.length + ' skills they list'); }
    } else if (asked.length >= 3) {
      if (cov >= 0.67) pts += 4; else if (cov < 0.34) { pts -= 4; cons.push('You show few of the skills they list'); }
    }
    // place
    var home = p.country || '';
    var place = '';
    if (job.remote) {
      if (job.world) { pts += 5; place = 'Remote from anywhere'; }
      else if (job.unclear) { cons.push('Remote, but the ad does not say which countries they hire from'); }
      else if (home && ((job.countries || []).indexOf(home) > -1 || (job.areas || []).some(function (a) { return inArea(home, a); }))) { pts += 5; place = 'Remote, open to people in ' + home; }
      else { pts -= 25; cap = 'Long shot'; cons.unshift('Remote, but only for people in ' + ((job.countries || []).concat(job.areas || []).join(', ') || 'another region')); }
    } else if (!(job.countries || []).length) {
      // place not stated: neutral
    } else if (home && job.countries.indexOf(home) > -1) { pts += 5; place = 'In your country'; }
    else if (p.relocate !== 'yes') { pts -= 25; cap = 'Long shot'; cons.unshift('On-site in ' + job.countries[0] + ', and you prefer to stay in ' + (home || 'your country')); }
    else if (job.visa) { pts += 2; pros.push('Mentions visa or relocation support'); }
    else if (job.region === 'Gulf') { pts -= 6; cap = 'Good'; }
    else { pts -= 18; cap = 'Stretch'; cons.unshift('On-site in ' + job.countries[0] + ' with no visa support mentioned: few employers hire from abroad without it'); }
    if (job.noVisa && job.countries && job.countries.length && job.countries.indexOf(home) < 0 && !job.remote) { pts -= 6; cap = cap || 'Stretch'; }
    if (place) pros.push(place);
    // languages
    var langs = (p.languages || []).map(function (x) { return String(x).toLowerCase(); });
    var need = (job.langs || []).filter(function (l) { return langs.indexOf(l) < 0; });
    if (need.length) { pts -= 18; cons.unshift('Asks for ' + need.map(function (l) { return l.charAt(0).toUpperCase() + l.slice(1); }).join(' and ')); }
    if (job.big) pts -= 4;

    var chance = pts >= 68 ? 'Strong' : pts >= 56 ? 'Good' : pts >= 40 ? 'Stretch' : 'Long shot';
    if (job.thin && chance === 'Strong') chance = 'Good';
    if (cap && BANDS.indexOf(chance) < BANDS.indexOf(cap)) chance = cap;

    // match score: how close the job is to your profile, 0-100
    var m = { own: 35, second: 26, near: 18, other: 5 }[rel];
    m += asked.length >= 3 ? Math.round(cov * 45) : 20;
    m += gap === 0 ? 12 : gap === 1 ? 9 : gap === -1 ? 7 : gap === 2 ? 2 : gap <= -2 ? 3 : 0;
    if (job.yrsLo != null && p.years != null) m += (p.years >= job.yrsLo - 1) ? 8 : 0; else m += 4;
    m = Math.max(0, Math.min(100, m));

    var proof = [];
    if (have.length >= 2) proof.push('You bring ' + listWords(have.slice(0, 3)) + ', which this ad asks for.');
    else if (rel === 'own') proof.push('This is your main field.');
    var gaps = cons.slice();
    if (miss.length && asked.length >= 3) gaps.push('Not in your skills: ' + listWords(miss.slice(0, 3)));
    var top = have.length ? have.slice(0, 3) : (p.skills || []).slice(0, 3);
    var summary = (HEADLINE[p.field] || 'Professional') + ' with ' + (p.years != null ? p.years + '+ years’ experience' : 'hands-on experience') +
      (top.length ? ' in ' + listWords(top) : '') + '.';
    var why = ['Field: ' + job.field + (rel === 'own' ? ' (your field)' : ''), 'Level: ' + (LEVEL_NAMES[job.level] || ''),
      asked.length ? 'Skills: ' + asked.slice(0, 6).join(', ') : 'Few skills listed',
      job.yrsLo != null ? 'Asks ' + yrsText(job.yrsLo, job.yrsHi) : '', job.pay ? 'Pay ' + job.pay : ''].filter(Boolean).join(' · ');
    return {
      score: m, chance: chance, pts: pts, rel: rel, thin: !!job.thin, level: LEVEL_NAMES[job.level] || '',
      why: pros.slice(0, 3), gaps: gaps.slice(0, 3), proof: proof, have: have, miss: miss.slice(0, 8), total: asked.length,
      summary: summary, whyLine: why
    };
  }

  var NC = {
    matchText: matchText, has: has, titleText: titleText, FIELDS: FIELDS, ADJACENT: ADJACENT, fieldOf: fieldOf, isFullStackTitle: isFullStackTitle,
    LEVEL_NAMES: LEVEL_NAMES, levelOf: levelOf, yearsAsked: yearsAsked, languagesAsked: languagesAsked, VISA_RE: VISA_RE, NO_VISA_RE: NO_VISA_RE,
    COUNTRIES: COUNTRIES.map(function (c) { return c.name; }), COUNTRY_REGION: COUNTRY_REGION, countriesIn: countriesIn, placeOf: placeOf, inArea: inArea,
    SKILLS: SKILLS, skillsIn: skillsIn, fieldSkills: fieldSkills, cvYears: cvYears, readCv: readCv, CV_LANGS: CV_LANGS,
    sampleProfile: sampleProfile, BANDS: BANDS, score: score
  };
  root.NC = NC;
  if (typeof module !== 'undefined' && module.exports) module.exports = NC;
})(typeof globalThis !== 'undefined' ? globalThis : this);
