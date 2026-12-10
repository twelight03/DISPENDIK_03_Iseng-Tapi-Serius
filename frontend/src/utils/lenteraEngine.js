import { CHANNELS, SCHOOL_REFERENCES, SURABAYA_KECAMATAN } from '../data/referenceData';

const SLANG_MAP = {
  gak: 'tidak',
  ga: 'tidak',
  nggak: 'tidak',
  tdk: 'tidak',
  yg: 'yang',
  dgn: 'dengan',
  jd: 'menjadi',
  jg: 'juga',
  sdh: 'sudah',
  blm: 'belum',
  utk: 'untuk',
  sby: 'surabaya',
  smpn: 'smp negeri',
  sdn: 'sd negeri',
  telat: 'terlambat',
  bully: 'perundungan',
  bullying: 'perundungan',
  pungli: 'pungutan tidak resmi',
};

const STOPWORDS = new Set([
  'dan',
  'di',
  'ke',
  'dari',
  'yang',
  'ini',
  'itu',
  'ada',
  'pada',
  'untuk',
  'dengan',
  'saya',
  'kami',
  'mohon',
  'segera',
  'sudah',
  'sangat',
  'karena',
  'sehingga',
  'adalah',
  'atau',
  'oleh',
  'para',
  'dalam',
]);

const CATEGORY_RULES = [
  {
    category: 'Kekerasan dan Perundungan',
    subcategory: 'Perundungan',
    keywords: ['perundungan', 'rundung', 'bully', 'kekerasan', 'dipukul', 'ejek', 'pengucilan', 'diskriminasi', 'intimidasi'],
    baseUrgency: 96,
    baseImpact: 94,
    authorityLabel: 'Dispendik + Koordinasi DP3APPKB',
    crossAgency: true,
    assignedUnit: 'Tim TPPK & Koordinasi DP3APPKB',
  },
  {
    category: 'Pungutan Pendidikan',
    subcategory: 'Pungutan tidak resmi',
    keywords: ['pungutan', 'pungli', 'iuran', 'tarikan', 'bayar', 'biaya', 'uang', 'sumbangan', 'komite', 'wajib'],
    baseUrgency: 92,
    baseImpact: 90,
    authorityLabel: 'Dispendik + Koordinasi Inspektorat',
    crossAgency: true,
    assignedUnit: 'Bidang Pembinaan & Inspektorat',
  },
  {
    category: 'Sarana dan Prasarana',
    subcategory: 'Toilet/sanitasi',
    keywords: ['toilet', 'kamar mandi', 'sanitasi', 'air', 'bocor', 'atap', 'plafon', 'kelas', 'rusak', 'bangku', 'lab', 'perpustakaan'],
    baseUrgency: 86,
    baseImpact: 84,
    authorityLabel: 'Dinas Pendidikan Kota Surabaya',
    crossAgency: false,
    assignedUnit: 'Bidang Sarana dan Prasarana',
  },
  {
    category: 'Penerimaan Siswa',
    subcategory: 'Zonasi',
    keywords: ['zonasi', 'ppdb', 'spmb', 'pendaftaran', 'seleksi', 'kuota', 'daftar', 'siswa baru', 'murid baru'],
    baseUrgency: 78,
    baseImpact: 82,
    authorityLabel: 'Dinas Pendidikan Kota Surabaya',
    crossAgency: false,
    assignedUnit: 'Tim SPMB Dispendik',
  },
  {
    category: 'Tenaga Pendidik',
    subcategory: 'Kedisiplinan',
    keywords: ['guru', 'kepala sekolah', 'pendidik', 'terlambat', 'absen', 'tidak masuk', 'disiplin', 'mengajar'],
    baseUrgency: 72,
    baseImpact: 76,
    authorityLabel: 'Dinas Pendidikan Kota Surabaya',
    crossAgency: false,
    assignedUnit: 'Bidang GTK Dispendik',
  },
  {
    category: 'Bantuan Pendidikan',
    subcategory: 'Beasiswa',
    keywords: ['beasiswa', 'bantuan', 'seragam', 'kip', 'kurang mampu', 'pencairan', 'subsidi'],
    baseUrgency: 74,
    baseImpact: 76,
    authorityLabel: 'Dispendik + Koordinasi Dinas Sosial',
    crossAgency: true,
    assignedUnit: 'Tim Bantuan Pendidikan & Dinsos',
  },
  {
    category: 'Administrasi Pendidikan',
    subcategory: 'Pelayanan administrasi',
    keywords: ['rapor', 'ijazah', 'mutasi', 'pindah', 'legalisir', 'dokumen', 'surat', 'tata usaha', 'administrasi'],
    baseUrgency: 60,
    baseImpact: 58,
    authorityLabel: 'Dinas Pendidikan Kota Surabaya',
    crossAgency: false,
    assignedUnit: 'Sekretariat & Layanan Umum',
  },
  {
    category: 'Pembelajaran',
    subcategory: 'Proses belajar mengajar',
    keywords: ['jadwal', 'kurikulum', 'pelajaran', 'tugas', 'ujian', 'asesmen', 'belajar', 'kokurikuler'],
    baseUrgency: 62,
    baseImpact: 66,
    authorityLabel: 'Dinas Pendidikan Kota Surabaya',
    crossAgency: false,
    assignedUnit: 'Bidang Kurikulum Dispendik',
  },
];

function simpleStem(word) {
  if (word.length <= 4) return word;
  return word
    .replace(/^(meng|meny|mem|men|me|peng|peny|pem|pen|ber|ter|di|ke)/, '')
    .replace(/(kan|an|i|nya)$/, '') || word;
}

function preprocessText(rawText) {
  const caseFolded = rawText
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const normalizedWords = caseFolded
    .split(' ')
    .filter(Boolean)
    .map((w) => SLANG_MAP[w] || w);

  const normalized = normalizedWords.join(' ');
  const tokens = normalized
    .split(' ')
    .filter((w) => w.length > 1 && (!STOPWORDS.has(w) || w === 'tidak' || w === 'belum' || w === 'bukan'));

  const stemmed = tokens.map(simpleStem);

  return { caseFolded, normalized, tokens, stemmed };
}

function matchSchool(rawText, normalizedText, explicitNpsn, explicitSchoolName, sourceLocationText) {
  if (explicitNpsn) {
    const byNpsn = SCHOOL_REFERENCES.find((s) => s.npsn === String(explicitNpsn).trim());
    if (byNpsn) return { school: byNpsn, similarity: 1.0 };
  }

  const haystack = `${rawText} ${normalizedText} ${explicitSchoolName || ''} ${
    sourceLocationText || ''
  }`.toLowerCase();

  for (const school of SCHOOL_REFERENCES) {
    if (haystack.includes(school.npsn)) {
      return { school, similarity: 1.0 };
    }
    if (haystack.includes(school.schoolName.toLowerCase())) {
      return { school, similarity: 0.985 };
    }
    for (const alias of school.aliases) {
      if (haystack.includes(alias.toLowerCase())) {
        return { school, similarity: 0.89 };
      }
    }
  }

  return { school: null, similarity: 0 };
}

function detectDistrictFromText(rawText, sourceLocationText) {
  const haystack = `${rawText || ''} ${sourceLocationText || ''}`.toLowerCase();
  return SURABAYA_KECAMATAN.find((kec) => haystack.includes(kec.toLowerCase())) || null;
}

function detectCategory(normalizedText, tokens, { hasSchool = false } = {}) {
  const scored = CATEGORY_RULES.map((rule) => {
    const hits = rule.keywords.filter((kw) => normalizedText.includes(kw));
    return { rule, hits, score: hits.length };
  }).sort((a, b) => b.score - a.score);

  const top = scored[0];
  if (!top || top.score === 0) {
    return {
      category: 'Lainnya',
      subcategory: 'Permasalahan di luar kategori yang tersedia',
      confidenceScore: 0.52,
      confidenceTier: 'Rendah',
      competingCategories: [],
      hasAmbiguityCue: true,
      svmProbabilities: [
        { category: 'Lainnya', score: 0.52 },
        { category: 'Administrasi Pendidikan', score: 0.28 },
        { category: 'Pembelajaran', score: 0.20 },
      ],
      rule: {
        baseUrgency: 55,
        baseImpact: 55,
        authorityLabel: 'Perlu klarifikasi kewenangan (Operator)',
        crossAgency: false,
        assignedUnit: 'Sekretariat & Layanan Umum',
      },
      matchedKeywords: tokens.slice(0, 3),
    };
  }

  // Subkategori spesifik untuk Sarana dan Prasarana
  let subcategory = top.rule.subcategory;
  if (top.rule.category === 'Sarana dan Prasarana') {
    if (normalizedText.includes('kelas') || normalizedText.includes('atap') || normalizedText.includes('plafon')) {
      subcategory = 'Ruang kelas';
    } else if (normalizedText.includes('perpustakaan')) {
      subcategory = 'Perpustakaan';
    } else if (normalizedText.includes('lab')) {
      subcategory = 'Laboratorium';
    }
  }

  const competingCategories = scored
    .slice(1)
    .filter((entry) => entry.score > 0)
    .map((entry) => entry.rule.category);

  const hasAmbiguityCue =
    normalizedText.includes('belum tahu') ||
    normalizedText.includes('pihak lain') ||
    normalizedText.includes('tidak ada kejelasan') ||
    normalizedText.includes('tidak jelas');

  let rawConf = 0.58 + top.score * 0.14;
  if (competingCategories.length > 0) {
    rawConf -= Math.min(0.24, competingCategories.length * 0.12);
  }
  if (!hasSchool) {
    rawConf -= 0.06;
  }
  if (hasAmbiguityCue) {
    rawConf -= 0.08;
  }
  rawConf = Math.max(0.45, Math.min(0.96, rawConf));

  const confidenceScore = Number(rawConf.toFixed(3));
  const confidenceTier =
    confidenceScore >= 0.8 ? 'Tinggi' : confidenceScore >= 0.6 ? 'Sedang' : 'Rendah';

  const secondCat = scored[1]?.rule?.category || 'Lainnya';
  const remainder = Number((1 - confidenceScore).toFixed(3));
  const secondScore = Number((remainder * 0.65).toFixed(3));
  const thirdScore = Number(Math.max(0.01, remainder - secondScore).toFixed(3));

  return {
    category: top.rule.category,
    subcategory,
    confidenceScore,
    confidenceTier,
    competingCategories,
    hasAmbiguityCue,
    svmProbabilities: [
      { category: top.rule.category, score: confidenceScore },
      { category: secondCat, score: secondScore },
      { category: 'Lainnya', score: thirdScore },
    ],
    rule: top.rule,
    matchedKeywords: top.hits.length > 0 ? top.hits.slice(0, 3) : tokens.slice(0, 3),
  };
}

function generateNextId(existingComplaints) {
  let maxNum = 918;
  existingComplaints.forEach((c) => {
    const match = String(c.id || '').match(/(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  });
  return `AD-2026-${String(maxNum + 1).padStart(4, '0')}`;
}

export function processComplaintLocal(payload, existingComplaints = []) {
  const channel = CHANNELS.includes(payload.channel) ? payload.channel : 'WargaKu';
  const rawText = String(payload.rawText || '').trim();
  const reportedAt = payload.reportedAt || new Date().toISOString();

  const prep = preprocessText(rawText);
  const { school, similarity } = matchSchool(
    rawText,
    prep.normalized,
    payload.npsn,
    payload.schoolName,
    payload.sourceLocationText
  );
  const detectedKecamatan = school
    ? school.kecamatan
    : detectDistrictFromText(rawText, payload.sourceLocationText);
  const cls = detectCategory(prep.normalized, prep.tokens, { hasSchool: Boolean(school) });

  const id = generateNextId(existingComplaints);

  // Deteksi indikasi laporan ganda (tanpa menggabungkan otomatis)
  const potentialDup = existingComplaints.find((existing) => {
    const sameSchool = school && existing.npsn && existing.npsn === school.npsn;
    const sameCategory = existing.category === cls.category;
    if (sameSchool && sameCategory) return true;
    // Cek kesamaan kata kunci bila tanpa sekolah
    if (!school && sameCategory) {
      const existingLower = existing.rawText.toLowerCase();
      const overlap = cls.matchedKeywords.filter((kw) => existingLower.includes(kw));
      return overlap.length >= 2;
    }
    return false;
  });

  // Hitung frekuensi dari jumlah laporan di sekolah & kategori yang sama
  const relatedCount = existingComplaints.filter(
    (c) => (school && c.npsn === school.npsn) || c.category === cls.category
  ).length;
  const freqScore = Math.min(95, 55 + relatedCount * 10);
  const authorityScore = cls.rule.crossAgency ? 92 : 90;

  const priorityScore = Number(
    (
      0.35 * cls.rule.baseUrgency +
      0.30 * cls.rule.baseImpact +
      0.20 * freqScore +
      0.15 * authorityScore
    ).toFixed(1)
  );
  const priority = priorityScore >= 82 ? 'Tinggi' : priorityScore >= 65 ? 'Sedang' : 'Rendah';

  const objectScope = school
    ? 'Sekolah Spesifik'
    : !cls.hasAmbiguityCue &&
        (prep.normalized.includes('kota') || prep.normalized.includes('kebijakan'))
      ? 'Tingkat Kota atau Kebijakan'
      : detectedKecamatan || prep.normalized.includes('wilayah') || prep.normalized.includes('kecamatan')
        ? 'Tingkat Wilayah'
        : 'Belum Teridentifikasi';

  const needsOperatorVerification =
    cls.confidenceTier !== 'Tinggi' || !school || cls.hasAmbiguityCue;
  const resolvedAuthorityLabel =
    !school && cls.hasAmbiguityCue
      ? 'Perlu klarifikasi kewenangan (Operator)'
      : cls.rule.authorityLabel;

  const tfidfTopTerms = cls.matchedKeywords.map((term, idx) => ({
    term: simpleStem(term),
    weight: Number((0.46 - idx * 0.07).toFixed(2)),
  }));

  return {
    id,
    originalChannelId: payload.originalChannelId?.trim() || null,
    channel,
    reportedAt,
    rawText,
    reporterName: payload.reporterName || null,
    sourceCategory: payload.sourceCategory || null,
    sourceLocationText: payload.sourceLocationText || null,
    sourceTargetAgency: payload.sourceTargetAgency || null,
    attachments: Array.isArray(payload.attachments) ? payload.attachments : [],
    sourceStatus: payload.sourceStatus || null,
    rawPayload: payload.rawPayload || null,
    category: cls.category,
    subcategory: cls.subcategory,
    confidenceScore: cls.confidenceScore,
    confidenceTier: cls.confidenceTier,
    verificationStatus: needsOperatorVerification ? 'Perlu Tinjauan' : 'Menunggu Verifikasi',
    objectScope,
    schoolName: school ? school.schoolName : null,
    npsn: school ? school.npsn : null,
    kecamatan: detectedKecamatan,
    kelurahan: school ? school.kelurahan : null,
    lat: school ? school.lat : null,
    lng: school ? school.lng : null,
    priority,
    priorityScore,
    priorityBreakdown: {
      formula: '0.35 * urgensi + 0.30 * dampak + 0.20 * frekuensi + 0.15 * kewenangan',
      authorityLabel: resolvedAuthorityLabel,
      crossAgency: cls.rule.crossAgency,
      factors: [
        {
          key: 'urgensi',
          weight: 0.35,
          score: cls.rule.baseUrgency,
          reason: `Tingkat urgensi awal untuk kategori ${cls.category}.`,
        },
        {
          key: 'dampak',
          weight: 0.30,
          score: cls.rule.baseImpact,
          reason: `Estimasi dampak terhadap peserta didik dan layanan pendidikan.`,
        },
        {
          key: 'frekuensi',
          weight: 0.20,
          score: freqScore,
          reason:
            relatedCount > 0
              ? `Terdapat ${relatedCount} laporan terkait pada sekolah atau kategori serupa.`
              : 'Laporan baru tanpa pola berulang sebelumnya.',
        },
        {
          key: 'kewenangan',
          weight: 0.15,
          score: authorityScore,
          reason:
            !school && cls.hasAmbiguityCue
              ? 'Kewenangan penanganan belum dapat dipastikan, membutuhkan klarifikasi operator.'
              : cls.rule.crossAgency
                ? `Memerlukan koordinasi ${cls.rule.authorityLabel}.`
                : 'Berada di bawah kewenangan Dinas Pendidikan Kota Surabaya.',
        },
      ],
    },
    status: 'Belum Ditindaklanjuti',
    assignedUnit: cls.rule.assignedUnit,
    responseHours: null,
    potentialDuplicateOf: potentialDup ? potentialDup.id : null,
    completionVerification: {
      verified: false,
      note: '',
      verifiedBy: null,
      verifiedAt: null,
    },
    nlpTrace: {
      calibrationMethod: 'CalibratedClassifierCV (sigmoid)',
      caseFolded: prep.caseFolded,
      normalized: prep.normalized,
      tokens: prep.tokens.slice(0, 12),
      stemmed: prep.stemmed.slice(0, 12),
      tfidfTopTerms,
      svmProbabilities: cls.svmProbabilities,
      npsnMatchSimilarity: similarity,
    },
    history: [
      {
        time: new Date().toISOString(),
        actor: 'Sistem LENTERA (Simulasi)',
        action: potentialDup
          ? `Laporan dihimpun dari kanal ${channel}. Ditandai diduga mirip ${potentialDup.id} untuk tinjauan operator.`
          : `Laporan dihimpun dari kanal ${channel} dan diproses otomatis oleh modul NLP.`,
      },
    ],
  };
}
