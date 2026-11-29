/**
 * Server-side copy for the rule-based advisor (English, Hindi, Marathi).
 * Placeholders use {name}. Keeping this offline means the app still gives useful,
 * translated advice when the GenAI service is unavailable.
 */

export const DEFAULT_LANG = 'en';

export const CATEGORY_LABELS = {
  en: { good: 'Good', satisfactory: 'Satisfactory', moderate: 'Moderate', poor: 'Poor', very_poor: 'Very poor', severe: 'Severe' },
  hi: { good: 'अच्छा', satisfactory: 'संतोषजनक', moderate: 'मध्यम', poor: 'खराब', very_poor: 'बहुत खराब', severe: 'गंभीर' },
  mr: { good: 'चांगली', satisfactory: 'समाधानकारक', moderate: 'मध्यम', poor: 'खराब', very_poor: 'अतिशय खराब', severe: 'गंभीर' },
};

export const MODE_LABELS = {
  en: { car: 'car', two_wheeler: 'two-wheeler', auto_rickshaw: 'auto-rickshaw', bus: 'bus', metro: 'metro', walk: 'walking', cycle: 'cycling', wfh: 'work from home' },
  hi: { car: 'कार', two_wheeler: 'दोपहिया', auto_rickshaw: 'ऑटो-रिक्शा', bus: 'बस', metro: 'मेट्रो', walk: 'पैदल', cycle: 'साइकिल', wfh: 'घर से काम' },
  mr: { car: 'कार', two_wheeler: 'दुचाकी', auto_rickshaw: 'ऑटो-रिक्शा', bus: 'बस', metro: 'मेट्रो', walk: 'चालत', cycle: 'सायकल', wfh: 'घरून काम' },
};

export const WORDS = {
  en: { midday: 'around midday', altTransit: 'metro or bus' },
  hi: { midday: 'दोपहर के आसपास', altTransit: 'मेट्रो या बस' },
  mr: { midday: 'दुपारच्या सुमारास', altTransit: 'मेट्रो किंवा बस' },
};

export const HEADLINES = {
  en: {
    ok: 'Air is fine for most routines today.',
    caution: 'Air is moderately polluted. Sensitive family members should take care.',
    avoid: 'Air is unhealthy. Cut outdoor exposure and protect your indoor air.',
  },
  hi: {
    ok: 'आज की हवा ज़्यादातर कामों के लिए ठीक है।',
    caution: 'हवा मध्यम रूप से प्रदूषित है। संवेदनशील सदस्य सावधानी रखें।',
    avoid: 'हवा अस्वास्थ्यकर है। बाहर कम निकलें और घर की हवा साफ़ रखें।',
  },
  mr: {
    ok: 'आजची हवा बहुतेक कामांसाठी ठीक आहे.',
    caution: 'हवा मध्यम प्रदूषित आहे. संवेदनशील सदस्यांनी काळजी घ्यावी.',
    avoid: 'हवा अस्वास्थ्यकर आहे. बाहेर कमी जा आणि घरातील हवा स्वच्छ ठेवा.',
  },
};

export const BRIEF = {
  en: "{headline} Right now PM2.5 is {pm25} µg/m³ (AQI {aqi}), roughly {cigs} cigarettes' worth over a full day. Start with: {top}. Your full plan could cut estimated exposure by about {pct}%.",
  hi: '{headline} अभी PM2.5 {pm25} µg/m³ है (AQI {aqi}), जो पूरे दिन में लगभग {cigs} सिगरेट के बराबर है। शुरुआत करें: {top}। पूरी योजना से अनुमानित संपर्क लगभग {pct}% घट सकता है।',
  mr: '{headline} सध्या PM2.5 {pm25} µg/m³ आहे (AQI {aqi}), जे दिवसभरात सुमारे {cigs} सिगारेटच्या बरोबर आहे. सुरुवात करा: {top}. पूर्ण योजनेने अंदाजे संपर्क सुमारे {pct}% कमी होऊ शकतो.',
};

export const DISCLAIMER = {
  en: 'Indicative guidance from modelled data, not medical advice. Impact figures are estimates built on simple assumptions.',
  hi: 'यह मॉडल डेटा पर आधारित सांकेतिक मार्गदर्शन है, चिकित्सकीय सलाह नहीं। प्रभाव के आँकड़े सरल मान्यताओं पर आधारित अनुमान हैं।',
  mr: 'हे मॉडेल डेटावर आधारित सूचक मार्गदर्शन आहे, वैद्यकीय सल्ला नाही. परिणामाचे आकडे साध्या गृहितकांवर आधारित अंदाज आहेत.',
};

export const DAY_PLAN = {
  en: {
    morning: {
      ok: 'Good time for outdoor errands and exercise.',
      caution: 'Keep outdoor effort light; move longer walks to midday.',
      avoid: 'Stay in. Keep windows shut and run the purifier.',
    },
    midday: {
      ok: 'Open windows for 10 minutes to refresh the home.',
      caution: 'Best slot for outdoor tasks if you need to go out.',
      avoid: 'If you must go out, wear an N95 and keep it short.',
    },
    evening: {
      ok: 'Enjoy outdoor time, then close windows at dusk.',
      caution: 'Wrap up outdoor tasks before dusk, then close windows.',
      avoid: 'Keep children and elders indoors; cook with the exhaust on.',
    },
  },
  hi: {
    morning: {
      ok: 'बाहर के काम और व्यायाम के लिए अच्छा समय।',
      caution: 'बाहर हल्का ही श्रम करें; लंबी सैर दोपहर में करें।',
      avoid: 'घर में रहें। खिड़कियाँ बंद रखें और प्यूरीफ़ायर चलाएँ।',
    },
    midday: {
      ok: '10 मिनट खिड़कियाँ खोलकर घर में ताज़ी हवा आने दें।',
      caution: 'बाहर जाना हो तो यही सबसे बेहतर समय है।',
      avoid: 'बाहर जाना ज़रूरी हो तो N95 पहनें और थोड़ी देर में लौटें।',
    },
    evening: {
      ok: 'बाहर समय बिताएँ, फिर शाम ढलते ही खिड़कियाँ बंद करें।',
      caution: 'शाम ढलने से पहले बाहर के काम निपटाएँ, फिर खिड़कियाँ बंद करें।',
      avoid: 'बच्चों और बुज़ुर्गों को घर में रखें; एग्ज़ॉस्ट चलाकर खाना पकाएँ।',
    },
  },
  mr: {
    morning: {
      ok: 'बाहेरची कामे आणि व्यायामासाठी चांगली वेळ.',
      caution: 'बाहेर हलकेच श्रम करा; लांब चालणे दुपारी करा.',
      avoid: 'घरातच थांबा. खिडक्या बंद ठेवा आणि प्युरिफायर चालवा.',
    },
    midday: {
      ok: '10 मिनिटे खिडक्या उघडून घरात ताजी हवा येऊ द्या.',
      caution: 'बाहेर जायचे असल्यास हीच सर्वात चांगली वेळ.',
      avoid: 'बाहेर जाणे आवश्यक असल्यास N95 वापरा आणि थोड्याच वेळात परत या.',
    },
    evening: {
      ok: 'बाहेर वेळ घालवा, मग संध्याकाळी खिडक्या बंद करा.',
      caution: 'संध्याकाळ होण्याआधी बाहेरची कामे संपवा, मग खिडक्या बंद करा.',
      avoid: 'मुले आणि ज्येष्ठांना घरात ठेवा; एक्झॉस्ट चालवून स्वयंपाक करा.',
    },
  },
};

export const ACTIONS = {
  shift_exercise: {
    en: { title: 'Move exercise to the cleanest window', tip: 'Exercise outdoors between {start} and {end} (forecast PM2.5 about {avg} µg/m³) instead of now. Harder breathing means a larger dose of pollution.' },
    hi: { title: 'व्यायाम सबसे साफ़ समय पर करें', tip: 'बाहर व्यायाम {start}–{end} के बीच करें (अनुमानित PM2.5 लगभग {avg} µg/m³)। तेज़ साँसों में प्रदूषण की मात्रा ज़्यादा जाती है।' },
    mr: { title: 'व्यायाम सर्वात स्वच्छ वेळेत करा', tip: 'बाहेरचा व्यायाम {start}–{end} दरम्यान करा (अंदाजे PM2.5 सुमारे {avg} µg/m³). जोरात श्वास घेतल्याने प्रदूषणाचा डोस जास्त जातो.' },
  },
  exercise_indoors: {
    en: { title: 'Exercise indoors today', tip: 'Pollution is too high for outdoor workouts. Try yoga, stairs or a home routine with the windows closed.' },
    hi: { title: 'आज व्यायाम घर के अंदर करें', tip: 'बाहर व्यायाम के लिए प्रदूषण बहुत ज़्यादा है। खिड़कियाँ बंद रखकर योग या घरेलू व्यायाम करें।' },
    mr: { title: 'आज व्यायाम घरात करा', tip: 'बाहेर व्यायामासाठी प्रदूषण खूप जास्त आहे. खिडक्या बंद ठेवून योग किंवा घरगुती व्यायाम करा.' },
  },
  n95_mask: {
    en: { title: 'Wear a well-fitted N95/FFP2 mask outdoors', tip: 'Cloth and surgical masks stop little PM2.5. Choose a snug N95/FFP2 with no gaps at the nose and cheeks, and a child-sized one for kids.' },
    hi: { title: 'बाहर निकलते समय फिट N95/FFP2 मास्क पहनें', tip: 'कपड़े और सर्जिकल मास्क PM2.5 को बहुत कम रोकते हैं। नाक और गालों पर बिना गैप वाला N95/FFP2 चुनें, बच्चों के लिए बच्चों के साइज़ का।' },
    mr: { title: 'बाहेर पडताना व्यवस्थित बसणारा N95/FFP2 मास्क वापरा', tip: 'कापडी आणि सर्जिकल मास्क PM2.5 फारसे रोखत नाहीत. नाक आणि गालांवर फट नसलेला N95/FFP2 निवडा; मुलांसाठी त्यांच्या मापाचा.' },
  },
  switch_commute: {
    en: { title: 'Swap some {mode} trips for {alt}', tip: 'Switching a {days}-day-a-week, {km} km (each way) commute from {mode} to {alt} avoids about {co2} kg of CO₂ a week. Fewer private vehicles also means less street-level PM and NO₂ for everyone.' },
    hi: { title: '{mode} की कुछ यात्राएँ {alt} से करें', tip: 'हफ़्ते में {days} दिन, {km} किमी (एक तरफ़) की यात्रा {mode} की जगह {alt} से करने पर लगभग {co2} किग्रा CO₂ कम होती है। निजी वाहन कम होने से सड़क पर PM और NO₂ भी घटता है।' },
    mr: { title: '{mode} च्या काही फेऱ्या {alt} ने करा', tip: 'आठवड्यात {days} दिवस, {km} किमी (एकेरी) प्रवास {mode} ऐवजी {alt} ने केल्यास सुमारे {co2} किग्रॅ CO₂ कमी होते. खासगी वाहने कमी झाल्याने रस्त्यावरील PM आणि NO₂ही कमी होतो.' },
  },
  run_purifier: {
    en: { title: 'Run an air purifier in the room you sleep in', tip: 'A HEPA purifier (or a DIY box fan with a MERV 13 filter) can cut indoor PM2.5 by roughly 60%. Keep doors and windows closed while it runs.' },
    hi: { title: 'जिस कमरे में सोते हैं वहाँ एयर प्यूरीफ़ायर चलाएँ', tip: 'HEPA प्यूरीफ़ायर (या MERV 13 फ़िल्टर वाला DIY बॉक्स फ़ैन) घर के अंदर PM2.5 लगभग 60% घटा सकता है। चलाते समय दरवाज़े-खिड़कियाँ बंद रखें।' },
    mr: { title: 'झोपण्याच्या खोलीत एअर प्युरिफायर चालवा', tip: 'HEPA प्युरिफायर (किंवा MERV 13 फिल्टर असलेला DIY बॉक्स फॅन) घरातील PM2.5 सुमारे 60% कमी करू शकतो. चालू असताना दारे-खिडक्या बंद ठेवा.' },
  },
  purifier_care: {
    en: { title: 'Keep your purifier working at full strength', tip: 'Check the filter every month in smog season, keep the unit a few inches from walls, and run it on high when outdoor air is Poor or worse.' },
    hi: { title: 'अपने प्यूरीफ़ायर को पूरी क्षमता पर रखें', tip: 'स्मॉग के मौसम में हर महीने फ़िल्टर जाँचें, उसे दीवार से कुछ इंच दूर रखें और बाहर की हवा खराब या उससे बदतर हो तो तेज़ गति पर चलाएँ।' },
    mr: { title: 'तुमचा प्युरिफायर पूर्ण क्षमतेने चालू ठेवा', tip: 'स्मॉगच्या हंगामात दर महिन्याला फिल्टर तपासा, भिंतीपासून काही इंच दूर ठेवा आणि बाहेरची हवा खराब किंवा त्याहून वाईट असेल तर जास्त वेगावर चालवा.' },
  },
  seal_gaps: {
    en: { title: 'Seal the leaks in your home', tip: 'Door sweeps, weather-strip tape on window gaps and a damp cloth along sills keep smog out. Cheap and quick.' },
    hi: { title: 'घर की दरारें बंद करें', tip: 'दरवाज़े के नीचे स्वीप, खिड़की की दरारों पर वेदर-स्ट्रिप टेप और चौखट पर गीला कपड़ा स्मॉग को अंदर आने से रोकते हैं। सस्ता और तुरंत हो जाने वाला उपाय।' },
    mr: { title: 'घरातील फटी बंद करा', tip: 'दाराखाली स्वीप, खिडकीच्या फटींवर वेदर-स्ट्रिप टेप आणि चौकटीवर ओले कापड स्मॉग आत येण्यापासून रोखतात. स्वस्त आणि झटपट उपाय.' },
  },
  smart_ventilation: {
    en: { title: 'Ventilate at the cleanest hour, not the coldest', tip: 'Keep windows shut when air is Poor or worse. If you must air the house, do it {window} for about 10 minutes; early morning and late evening are often when smog is thickest.' },
    hi: { title: 'सबसे साफ़ घंटे में हवा आने दें', tip: 'हवा खराब या उससे बदतर हो तो खिड़कियाँ बंद रखें। घर में हवा बदलनी हो तो {window} लगभग 10 मिनट करें; सुबह तड़के और देर शाम अक्सर स्मॉग सबसे घना होता है।' },
    mr: { title: 'सर्वात स्वच्छ वेळी हवा खेळती करा', tip: 'हवा खराब किंवा त्याहून वाईट असताना खिडक्या बंद ठेवा. घरात हवा हवी असल्यास {window} सुमारे 10 मिनिटे करा; पहाटे आणि उशिरा संध्याकाळी स्मॉग अनेकदा सर्वात दाट असतो.' },
  },
  clean_cooking: {
    en: { title: 'Cook with cleaner fuel and vent the kitchen', tip: 'Biomass cooking can add tens of µg/m³ indoors. Switch to LPG, PNG or induction when you can, and run the chimney or exhaust fan while cooking.' },
    hi: { title: 'साफ़ ईंधन में पकाएँ और रसोई में हवा निकासी रखें', tip: 'बायोमास पर खाना पकाने से घर के अंदर PM कई µg/m³ बढ़ सकता है। संभव हो तो LPG, PNG या इंडक्शन अपनाएँ और पकाते समय चिमनी या एग्ज़ॉस्ट फ़ैन चलाएँ।' },
    mr: { title: 'स्वच्छ इंधनावर स्वयंपाक करा आणि स्वयंपाकघरात हवा बाहेर काढा', tip: 'बायोमासवर स्वयंपाक केल्याने घरातील PM अनेक µg/m³ ने वाढू शकतो. शक्य असेल तर LPG, PNG किंवा इंडक्शन वापरा आणि स्वयंपाक करताना चिमणी किंवा एक्झॉस्ट फॅन चालवा.' },
  },
  kitchen_vent: {
    en: { title: 'Use the exhaust fan while cooking', tip: 'Gas stoves also release fine particles and NO₂. A chimney or exhaust fan sends them outside instead of into the rest of the house.' },
    hi: { title: 'पकाते समय एग्ज़ॉस्ट फ़ैन चलाएँ', tip: 'गैस चूल्हा भी बारीक कण और NO₂ छोड़ता है। चिमनी या एग्ज़ॉस्ट फ़ैन उन्हें घर के बाकी हिस्सों की जगह बाहर भेजता है।' },
    mr: { title: 'स्वयंपाक करताना एक्झॉस्ट फॅन चालवा', tip: 'गॅस शेगडीही सूक्ष्म कण आणि NO₂ सोडते. चिमणी किंवा एक्झॉस्ट फॅन ते घराच्या इतर भागात न जाता बाहेर पाठवते.' },
  },
  warm_without_burning: {
    en: { title: 'Stay warm without burning coal or wood', tip: 'Indoor coal and wood fires add PM2.5 and carbon monoxide. Use layers, hot water bottles, an electric heater or a blanket instead.' },
    hi: { title: 'कोयला या लकड़ी जलाए बिना गर्म रहें', tip: 'घर में कोयला-लकड़ी जलाने से PM2.5 और कार्बन मोनोऑक्साइड बढ़ता है। परतों में कपड़े, गर्म पानी की बोतल, इलेक्ट्रिक हीटर या कंबल अपनाएँ।' },
    mr: { title: 'कोळसा किंवा लाकूड न जाळता उबदार राहा', tip: 'घरात कोळसा-लाकूड जाळल्याने PM2.5 आणि कार्बन मोनोऑक्साइड वाढतो. कपड्यांचे थर, गरम पाण्याची पिशवी, इलेक्ट्रिक हीटर किंवा गोधडी वापरा.' },
  },
  stop_waste_burning: {
    en: { title: "Don't burn waste, and report burning in your area", tip: 'Burning leaves, plastic or garbage is a major local PM source in winter. Compost leaves, and report burning to your municipal helpline or society committee.' },
    hi: { title: 'कचरा न जलाएँ और अपने इलाके में जलाने की सूचना दें', tip: 'पत्ते, प्लास्टिक या कचरा जलाना सर्दियों में स्थानीय PM का बड़ा स्रोत है। पत्तों से खाद बनाएँ और जलाने की शिकायत नगर निगम हेल्पलाइन या सोसायटी समिति को दें।' },
    mr: { title: 'कचरा जाळू नका आणि परिसरातील जाळपोळीची तक्रार करा', tip: 'पाने, प्लास्टिक किंवा कचरा जाळणे हिवाळ्यात स्थानिक PM चा मोठा स्रोत आहे. पानांपासून खत करा आणि जाळपोळीची तक्रार महापालिका हेल्पलाइन किंवा सोसायटी समितीकडे करा.' },
  },
  wet_clean: {
    en: { title: 'Wet-mop instead of dry sweeping', tip: 'Dry sweeping lifts settled dust back into the air. Use a damp mop or cloth, and a HEPA-filter vacuum if you have one.' },
    hi: { title: 'सूखी झाड़ू की जगह गीला पोंछा लगाएँ', tip: 'सूखी झाड़ू जमी धूल को फिर हवा में उड़ा देती है। गीला पोंछा या कपड़ा इस्तेमाल करें और HEPA फ़िल्टर वाला वैक्यूम हो तो वही चलाएँ।' },
    mr: { title: 'कोरड्या झाडूऐवजी ओला फरशी पुसा', tip: 'कोरडा झाडू बसलेली धूळ पुन्हा हवेत उडवतो. ओला पुसणी किंवा कापड वापरा आणि HEPA फिल्टरचा व्हॅक्यूम असेल तर तोच वापरा.' },
  },
  protect_children: {
    en: { title: 'Keep outdoor play indoors on bad days', tip: 'Children breathe faster and their lungs are still growing. On Poor or worse days, swap outdoor play for indoor games.' },
    hi: { title: 'खराब दिनों में बच्चों का खेल घर के अंदर रखें', tip: 'बच्चे तेज़ साँस लेते हैं और उनके फेफड़े अभी विकसित हो रहे हैं। खराब या उससे बदतर दिनों में बाहर का खेल घर के अंदर के खेलों में बदलें।' },
    mr: { title: 'खराब दिवसांत मुलांचे खेळ घरात ठेवा', tip: 'मुले वेगाने श्वास घेतात आणि त्यांची फुफ्फुसे अजून वाढत असतात. खराब किंवा त्याहून वाईट दिवशी बाहेरचे खेळ घरातील खेळांमध्ये बदला.' },
  },
  protect_elderly: {
    en: { title: 'Plan gentle indoor routines for older family members', tip: 'Skip early-morning walks on smoggy days, keep regular medicines at hand and check in by phone if they live alone.' },
    hi: { title: 'बुज़ुर्गों के लिए घर के अंदर हल्की दिनचर्या रखें', tip: 'स्मॉग वाले दिनों में सुबह की सैर टालें, नियमित दवाइयाँ पास रखें और अकेले रहते हों तो फ़ोन पर हाल पूछें।' },
    mr: { title: 'ज्येष्ठ सदस्यांसाठी घरातील हलकी दिनचर्या ठेवा', tip: 'स्मॉगच्या दिवशी सकाळची फेरी टाळा, नियमित औषधे जवळ ठेवा आणि एकटे राहत असतील तर फोनवर विचारपूस करा.' },
  },
  protect_respiratory: {
    en: { title: 'Have your care plan ready', tip: "If anyone has asthma or another lung or heart condition, keep prescribed inhalers and medicines ready, follow your doctor's plan, and seek medical care if breathing gets worse." },
    hi: { title: 'अपनी देखभाल योजना तैयार रखें', tip: 'अगर किसी को अस्थमा या फेफड़े-हृदय की समस्या है, तो डॉक्टर द्वारा बताए इन्हेलर और दवाइयाँ तैयार रखें, डॉक्टर की योजना मानें और साँस बिगड़े तो तुरंत चिकित्सा लें।' },
    mr: { title: 'तुमची काळजी योजना तयार ठेवा', tip: 'कोणाला दमा किंवा फुफ्फुस-हृदयाचा त्रास असेल तर डॉक्टरांनी सांगितलेले इन्हेलर व औषधे तयार ठेवा, डॉक्टरांच्या योजनेचे पालन करा आणि श्वास बिघडला तर तातडीने वैद्यकीय मदत घ्या.' },
  },
  protect_pregnancy: {
    en: { title: 'Limit time outside while pregnant', tip: 'Choose indoor errands on Poor or worse days, wear a fitted N95 if you must go out, and ask your doctor about any symptoms.' },
    hi: { title: 'गर्भावस्था में बाहर कम समय बिताएँ', tip: 'खराब या उससे बदतर दिनों में काम घर से निपटाएँ, बाहर जाना ज़रूरी हो तो फिट N95 पहनें और कोई लक्षण हो तो डॉक्टर से पूछें।' },
    mr: { title: 'गरोदरपणात बाहेर कमी वेळ घालवा', tip: 'खराब किंवा त्याहून वाईट दिवशी कामे घरातून करा, बाहेर जावे लागल्यास व्यवस्थित बसणारा N95 वापरा आणि काही लक्षणे असल्यास डॉक्टरांना विचारा.' },
  },
  community_share: {
    en: { title: "Share today's air card with neighbours", tip: 'Post the daily plan in your family or society group. Shared habits like staggered school runs, carpooling and no waste burning cut the local load for everyone.' },
    hi: { title: 'आज का एयर कार्ड पड़ोसियों से साझा करें', tip: 'रोज़ की योजना परिवार या सोसायटी ग्रुप में भेजें। बारी-बारी से स्कूल छोड़ना, कारपूलिंग और कचरा न जलाने जैसी साझा आदतें सबके आसपास का प्रदूषण घटाती हैं।' },
    mr: { title: 'आजचे हवा कार्ड शेजाऱ्यांसोबत शेअर करा', tip: 'रोजची योजना कुटुंब किंवा सोसायटीच्या ग्रुपमध्ये टाका. आळीपाळीने शाळेत सोडणे, कारपूलिंग आणि कचरा न जाळणे या सामायिक सवयी सर्वांच्या आसपासचे प्रदूषण कमी करतात.' },
  },
  myth_plants: {
    en: { title: "Skip the 'air-cleaning' plant and steam myths", tip: "Houseplants, steam and home remedies don't remove smog particles in a meaningful way. Sealing, filtering and avoiding exposure do." },
    hi: { title: "पौधों और भाप वाले 'हवा साफ़' मिथकों से बचें", tip: 'गमले के पौधे, भाप और घरेलू नुस्खे स्मॉग के कणों को असरदार तरीक़े से नहीं हटाते। घर सील करना, फ़िल्टर और कम संपर्क असली उपाय हैं।' },
    mr: { title: "'हवा शुद्ध करणाऱ्या' झाडांच्या आणि वाफेच्या समजुती टाळा", tip: 'कुंडीतील झाडे, वाफ आणि घरगुती उपाय स्मॉगचे कण प्रभावीपणे काढत नाहीत. घर सील करणे, फिल्टर आणि कमी संपर्क हेच खरे उपाय.' },
  },
};

/**
 * Formats a localized template string by replacing `{key}` placeholders.
 * Unmatched placeholders are preserved as-is.
 *
 * @param {string} template Template string with placeholder tokens
 * @param {Record<string, string|number>} [params={}] Values to interpolate
 * @returns {string} Interpolated result
 */
export function fmt(template, params = {}) {
  return String(template).replace(/\{(\w+)\}/g, (m, k) => (k in params ? String(params[k]) : m));
}

/**
 * Validates and falls back to default language ('en') if language is unsupported.
 *
 * @param {string} [lang] Language code to validate
 * @returns {'en'|'hi'|'mr'} Sanitized language code
 */
export const pickLang = (lang) => (['en', 'hi', 'mr'].includes(lang) ? lang : DEFAULT_LANG);
