import {
  CustomerChatPeer,
  GgDemoGender,
  GgFeedComment,
  GgFeedPost,
  GgReactionType,
  GgStory,
} from '../types/business';

export const DEMO_MALE_COUNT = 1000;
export const DEMO_FEMALE_COUNT = 2000;
export const DEMO_TOTAL_COUNT = DEMO_MALE_COUNT + DEMO_FEMALE_COUNT; // 3,000

const MALE_PORTRAITS = [
  '/assets/demo/m_01.jpg',
  '/assets/demo/m_02.jpg',
  '/assets/demo/m_03.jpg',
  '/assets/demo/m_04.jpg',
  '/assets/demo/m_05.jpg',
] as const;

const FEMALE_PORTRAITS = [
  '/assets/demo/f_01.jpg',
  '/assets/demo/f_02.jpg',
  '/assets/demo/f_03.jpg',
  '/assets/demo/f_04.jpg',
  '/assets/demo/f_05.jpg',
  '/assets/demo/f_06.jpg',
  '/assets/demo/f_07.jpg',
  '/assets/demo/f_08.jpg',
] as const;

const EVERYDAY_SCENES = [
  '/assets/demo/scene_01.jpg',
  '/assets/demo/scene_02.jpg',
  '/assets/demo/scene_03.jpg',
  '/assets/demo/scene_04.jpg',
] as const;

// 40 distinct ordinary Indian & Bangladeshi male first names (40 * 25 surnames = 1,000 unique names)
const MALE_FIRST_NAMES = [
  'Arjun',
  'Subhajit',
  'Tanmay',
  'Anirban',
  'Sourav',
  'Rohan',
  'Pritam',
  'Sayan',
  'Arnab',
  'Debashis',
  'Bikram',
  'Koushik',
  'Joydeep',
  'Avishek',
  'Sujoy',
  'Rajdeep',
  'Dipankar',
  'Ritwik',
  'Indranil',
  'Amit',
  'Vivek',
  'Gourav',
  'Pradip',
  'Prosenjit',
  'Mainak',
  'Tariqul',
  'Rakibul',
  'Shakib',
  'Farhan',
  'Nafis',
  'Imtiaz',
  'Tanvir',
  'Mahfuz',
  'Ashik',
  'Sabbir',
  'Sajib',
  'Naimur',
  'Mehedi',
  'Kamrul',
  'Rafiq',
] as const;

// 80 distinct ordinary Indian & Bangladeshi female first names (80 * 25 surnames = 2,000 unique names)
const FEMALE_FIRST_NAMES = [
  'Ananya',
  'Moumita',
  'Sreoshi',
  'Puja',
  'Trisha',
  'Riya',
  'Priyanka',
  'Shreya',
  'Arpita',
  'Susmita',
  'Rituparna',
  'Debolina',
  'Payel',
  'Koyel',
  'Sohini',
  'Bristi',
  'Meghna',
  'Sayantika',
  'Ankita',
  'Tanushree',
  'Subhashree',
  'Oindrila',
  'Sudeshna',
  'Gargi',
  'Adrija',
  'Nibedita',
  'Piyali',
  'Madhurima',
  'Sampa',
  'Barnali',
  'Keya',
  'Taniya',
  'Laboni',
  'Sumona',
  'Rupsha',
  'Nandini',
  'Ishita',
  'Debarati',
  'Swagata',
  'Poulomi',
  'Kavita',
  'Neha',
  'Sneha',
  'Roshni',
  'Aarti',
  'Pallavi',
  'Dipika',
  'Monika',
  'Sunita',
  'Kiran',
  'Shalini',
  'Komal',
  'Divya',
  'Sakshi',
  'Bhavna',
  'Nisha',
  'Aditi',
  'Ritika',
  'Shruti',
  'Mousumi',
  'Nusrat',
  'Tasnim',
  'Farhana',
  'Jannatul',
  'Lamia',
  'Mim',
  'Sumaiya',
  'Sadia',
  'Samira',
  'Afrin',
  'Maliha',
  'Tanjina',
  'Sabrina',
  'Sharmin',
  'Tahmina',
  'Farzana',
  'Nabila',
  'Raisa',
  'Humayra',
  'Nadia',
] as const;

// 25 ordinary Indian & Bangladeshi surnames
const SURNAMES = [
  'Haldar',
  'Chatterjee',
  'Mukherjee',
  'Roy',
  'Das',
  'Mondal',
  'Sen',
  'Saha',
  'Biswas',
  'Ghosh',
  'Banerjee',
  'Sarkar',
  'Chakraborty',
  'Paul',
  'Bose',
  'Dutta',
  'Adhikary',
  'Barman',
  'Mollah',
  'Rahman',
  'Islam',
  'Ahmed',
  'Hossain',
  'Hasan',
  'Chowdhury',
] as const;

interface DemoLocation {
  country: 'India' | 'Bangladesh';
  district: string;
  state: string;
}

const INDIA_LOCATIONS: readonly DemoLocation[] = [
  { country: 'India', district: 'Kolkata', state: 'West Bengal' },
  { country: 'India', district: 'Howrah', state: 'West Bengal' },
  { country: 'India', district: 'Hooghly', state: 'West Bengal' },
  { country: 'India', district: 'Nadia', state: 'West Bengal' },
  { country: 'India', district: 'Barasat', state: 'West Bengal' },
  { country: 'India', district: 'Siliguri', state: 'West Bengal' },
  { country: 'India', district: 'Durgapur', state: 'West Bengal' },
  { country: 'India', district: 'Bardhaman', state: 'West Bengal' },
  { country: 'India', district: 'Murshidabad', state: 'West Bengal' },
  { country: 'India', district: 'Malda', state: 'West Bengal' },
  { country: 'India', district: 'Asansol', state: 'West Bengal' },
  { country: 'India', district: 'Medinipur', state: 'West Bengal' },
  { country: 'India', district: 'Guwahati', state: 'Assam' },
  { country: 'India', district: 'Agartala', state: 'Tripura' },
  { country: 'India', district: 'Patna', state: 'Bihar' },
  { country: 'India', district: 'Ranchi', state: 'Jharkhand' },
  { country: 'India', district: 'Bhubaneswar', state: 'Odisha' },
  { country: 'India', district: 'Pune', state: 'Maharashtra' },
  { country: 'India', district: 'Bengaluru', state: 'Karnataka' },
  { country: 'India', district: 'Lucknow', state: 'Uttar Pradesh' },
];

const BANGLADESH_LOCATIONS: readonly DemoLocation[] = [
  { country: 'Bangladesh', district: 'Dhaka', state: 'Dhaka' },
  { country: 'Bangladesh', district: 'Chattogram', state: 'Chattogram' },
  { country: 'Bangladesh', district: 'Sylhet', state: 'Sylhet' },
  { country: 'Bangladesh', district: 'Rajshahi', state: 'Rajshahi' },
  { country: 'Bangladesh', district: 'Khulna', state: 'Khulna' },
  { country: 'Bangladesh', district: 'Cumilla', state: 'Chattogram' },
  { country: 'Bangladesh', district: 'Gazipur', state: 'Dhaka' },
  { country: 'Bangladesh', district: 'Narayanganj', state: 'Dhaka' },
  { country: 'Bangladesh', district: 'Rangpur', state: 'Rangpur' },
  { country: 'Bangladesh', district: 'Mymensingh', state: 'Mymensingh' },
  { country: 'Bangladesh', district: 'Barishal', state: 'Barishal' },
  { country: 'Bangladesh', district: 'Bogura', state: 'Rajshahi' },
  { country: 'Bangladesh', district: "Cox's Bazar", state: 'Chattogram' },
  { country: 'Bangladesh', district: 'Jashore', state: 'Khulna' },
];

const INDIA_COLLEGES = [
  'Calcutta University',
  'Jadavpur University',
  'Presidency College',
  'Scottish Church College',
  'North Bengal University',
  'Burdwan University',
  'Kalyani University',
  'Vidyasagar College',
  'Asutosh College',
  'St. Xavier’s College, Kolkata',
  'Gauhati University',
  'Patna College',
] as const;

const BANGLADESH_COLLEGES = [
  'University of Dhaka',
  'Jahangirnagar University',
  'University of Chittagong',
  'Rajshahi University',
  'Khulna University',
  'Sylhet MC College',
  'Eden Mohila College',
  'BRAC University',
  'North South University',
  'Comilla Victoria College',
] as const;

const WORKING_TITLES = [
  'Boutique Owner',
  'School Teacher',
  'Graphic Designer',
  'Accountant at Local Firm',
  'Software Developer',
  'Home Baker & Pastry Artist',
  'Makeup & Saree Stylist',
  'Staff Nurse at City Clinic',
  'Bank Executive',
  'Digital Content Creator',
  'Freelance Photographer',
  'Retail Store Manager',
  'Interior Decorator',
  'Tuition Educator',
  'Fashion Merchandiser',
  'Pharmacist',
] as const;

const DEMO_BIOS = [
  'Simple life, good tea, and evening walks.',
  'Loves books, rain songs, and weekend family time.',
  'Chasing small dreams with big patience.',
  'Coffee, photography, and quiet rooftop evenings.',
  'Passionate about ethnic fashion and handmade crafts.',
  'Music lover. Always learning something new.',
  'Weekend traveler exploring Bengal & nearby hills.',
  'Happiness is good food and honest friends.',
  'Positive vibes, warm heart, everyday gratitude.',
  'Art, sketches, and morning balcony sunlight.',
  'Proudly rooted in culture and modern dreams.',
  'Keeping life peaceful, kind, and meaningful.',
] as const;

const DEMO_POST_CAPTIONS = [
  'Evening kulhad chai and quiet rooftop breeze — the best part of the day.',
  'Morning sunlight on balcony flowers makes every weekday feel lighter.',
  'Rainy afternoon views from home with hot tea and old Bengali songs.',
  'Warm evening lights and marigold garlands bringing festive joy home.',
  'Caught up with college friends after classes today. Simple moments matter most!',
  'Trying out a new casual look for the weekend family dinner.',
  'Nothing beats a quiet morning walk before the city wakes up.',
  'Picked up fresh bangles and cotton kurtis today — feeling festive already!',
  'Grateful for peaceful evenings, warm food, and genuine people around.',
  'Weekend market visit done early! Wishing everyone a bright Sunday.',
  'A good cup of coffee by the window and a long reading list for the week.',
  'Sunset skies looked unreal from the terrace today.',
] as const;

const DEMO_STORY_CAPTIONS = [
  'Morning sunlight & good vibes',
  'Evening chai time!',
  'Weekend walk outdoors',
  'Campus courtyard today',
  'Quiet rooftop sunset',
  'Rainy afternoon tea',
  'Festive home corners',
  'Coffee break by the window',
] as const;

const DEMO_REACTIONS_SAMPLE: readonly GgReactionType[] = [
  'like',
  'love',
  'like',
  'love',
  'haha',
  'wow',
];

function isBangladeshiWeightedName(firstName: string, surname: string): boolean {
  const bdFirsts = new Set([
    'Tariqul',
    'Rakibul',
    'Shakib',
    'Farhan',
    'Nafis',
    'Imtiaz',
    'Tanvir',
    'Mahfuz',
    'Ashik',
    'Sabbir',
    'Sajib',
    'Naimur',
    'Mehedi',
    'Kamrul',
    'Rafiq',
    'Nusrat',
    'Tasnim',
    'Farhana',
    'Jannatul',
    'Lamia',
    'Mim',
    'Sumaiya',
    'Sadia',
    'Samira',
    'Afrin',
    'Maliha',
    'Tanjina',
    'Sabrina',
    'Sharmin',
    'Tahmina',
    'Farzana',
    'Nabila',
    'Raisa',
    'Humayra',
  ]);
  const bdSurnames = new Set(['Rahman', 'Islam', 'Ahmed', 'Hossain', 'Hasan', 'Mollah']);
  return bdFirsts.has(firstName) || bdSurnames.has(surname);
}

/**
 * Deterministic bijection across 1,000 male slots (`0..999`) or 2,000 female slots (`0..1999`).
 * Since 373 is coprime to 1000 and 617 is coprime to 2000, every slot maps to a unique (firstName, surname) pair!
 */
export function buildDemoProfileAt(
  gender: GgDemoGender,
  slotIndex: number
): CustomerChatPeer {
  const totalForGender = gender === 'male' ? DEMO_MALE_COUNT : DEMO_FEMALE_COUNT;
  const safeSlot = ((Math.floor(slotIndex) % totalForGender) + totalForGender) % totalForGender;
  const padded = String(safeSlot + 1).padStart(4, '0');
  const id = `demo-${gender === 'male' ? 'm' : 'f'}-${padded}`;

  // Bijective permutation so names look completely organic across consecutive IDs
  const permuted =
    gender === 'male'
      ? (safeSlot * 373 + 119) % DEMO_MALE_COUNT
      : (safeSlot * 617 + 347) % DEMO_FEMALE_COUNT;

  const firstList = gender === 'male' ? MALE_FIRST_NAMES : FEMALE_FIRST_NAMES;
  const firstIdx = Math.floor(permuted / SURNAMES.length);
  const surnameIdx = permuted % SURNAMES.length;
  const firstName = firstList[firstIdx];
  const surname = SURNAMES[surnameIdx];
  const name = `${firstName} ${surname}`;

  const bdFlag =
    isBangladeshiWeightedName(firstName, surname) || safeSlot % 3 === 1;
  const locPool = bdFlag ? BANGLADESH_LOCATIONS : INDIA_LOCATIONS;
  const loc = locPool[(safeSlot * 7 + surnameIdx) % locPool.length];

  const portraits = gender === 'male' ? MALE_PORTRAITS : FEMALE_PORTRAITS;
  const avatarUrl = portraits[(safeSlot + firstIdx) % portraits.length];
  const coverUrl = EVERYDAY_SCENES[(safeSlot * 3 + surnameIdx) % EVERYDAY_SCENES.length];

  const age = 19 + ((safeSlot * 5 + firstIdx) % 18); // 19..36
  const birthYear = 2026 - age;
  const birthMonth = 1 + ((safeSlot + firstIdx) % 12);
  const birthDay = 1 + ((safeSlot * 3 + surnameIdx) % 28);
  const birthday = `${birthYear}-${String(birthMonth).padStart(2, '0')}-${String(birthDay).padStart(2, '0')}`;

  const isStudent = age <= 23 || (age <= 26 && safeSlot % 2 === 0);
  const collegePool =
    loc.country === 'Bangladesh' ? BANGLADESH_COLLEGES : INDIA_COLLEGES;
  const schoolName = isStudent
    ? collegePool[(safeSlot + surnameIdx) % collegePool.length]
    : undefined;
  const workTitle = !isStudent
    ? WORKING_TITLES[(safeSlot + firstIdx) % WORKING_TITLES.length]
    : undefined;

  const cleanSlug = `${firstName}_${surname}_${padded}`
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '');

  const kycVerified = (safeSlot + firstIdx) % 3 === 0;
  const isOnline = (safeSlot + surnameIdx) % 7 === 0;
  const lastSeenMinAgo = 6 + ((safeSlot * 11) % 240);

  return {
    id,
    name,
    ggHandle: `@${cleanSlug}.top`,
    profilePhotoDataUrl: avatarUrl,
    coverPhotoDataUrl: coverUrl,
    bio: DEMO_BIOS[(safeSlot + firstIdx + surnameIdx) % DEMO_BIOS.length],
    age,
    birthday,
    country: loc.country,
    district: loc.district,
    city: loc.district,
    state: loc.state,
    roleType: isStudent ? 'student' : 'working',
    schoolName,
    workTitle,
    infoVisibility: 'everyone',
    kycVerified,
    isOnline,
    lastSeen: new Date(Date.now() - lastSeenMinAgo * 60_000).toISOString(),
    isDemo: true,
    demoGender: gender,
    // Strictly hide fullPhone / normalizedPhone / phoneTail for showcase accounts
    fullPhone: undefined,
    normalizedPhone: undefined,
    phoneTail: undefined,
    isSavedContact: false,
  };
}

/**
 * Resolves global interleaved index `0..2999` in a natural 2 female : 1 male ratio
 * matching the 2,000 female + 1,000 male pool without ever instantiating all 3,000 items.
 */
export function buildDemoProfileByGlobalIndex(globalIndex: number): CustomerChatPeer {
  const safe = ((Math.floor(globalIndex) % DEMO_TOTAL_COUNT) + DEMO_TOTAL_COUNT) % DEMO_TOTAL_COUNT;
  const triad = Math.floor(safe / 3); // 0..999
  const posInTriad = safe % 3;
  if (posInTriad === 2) {
    return buildDemoProfileAt('male', triad);
  }
  const femaleSlot = triad * 2 + posInTriad;
  return buildDemoProfileAt('female', femaleSlot);
}

/**
 * O(1) lookup by demo profile ID (`demo-m-0001`..`demo-m-1000` or `demo-f-0001`..`demo-f-2000`).
 */
export function getDemoProfileById(id: string): CustomerChatPeer | null {
  const clean = String(id || '').trim();
  const match = /^demo-(m|f)-(\d{4})$/.exec(clean);
  if (!match) return null;
  const gender: GgDemoGender = match[1] === 'm' ? 'male' : 'female';
  const num = Number(match[2]);
  const max = gender === 'male' ? DEMO_MALE_COUNT : DEMO_FEMALE_COUNT;
  if (!Number.isInteger(num) || num < 1 || num > max) return null;
  return buildDemoProfileAt(gender, num - 1);
}

export function isDemoEntityId(id?: string | null): boolean {
  return /^demo-(m|f)-\d{4}$/.test(String(id || '').trim());
}

/**
 * Bounded paginated query over the 3,000 demo profiles. Never materializes all 3,000 profiles.
 */
export function getDemoProfilesPage(params: {
  offset?: number;
  limit?: number;
  gender?: GgDemoGender | 'all';
  excludeIds?: Set<string>;
}): {
  items: CustomerChatPeer[];
  nextOffset: number | null;
  hasMore: boolean;
} {
  const safeLimit = Math.min(30, Math.max(1, Math.floor(params.limit ?? 12)));
  const start = Math.max(0, Math.floor(params.offset ?? 0));
  const genderFilter = params.gender || 'all';
  const totalCap =
    genderFilter === 'male'
      ? DEMO_MALE_COUNT
      : genderFilter === 'female'
        ? DEMO_FEMALE_COUNT
        : DEMO_TOTAL_COUNT;

  const items: CustomerChatPeer[] = [];
  let cursor = start;
  let scanned = 0;

  while (cursor < totalCap && items.length < safeLimit && scanned < safeLimit * 4) {
    const peer =
      genderFilter === 'all'
        ? buildDemoProfileByGlobalIndex(cursor)
        : buildDemoProfileAt(genderFilter, cursor);
    cursor += 1;
    scanned += 1;
    if (params.excludeIds?.has(peer.id)) continue;
    items.push(peer);
  }

  const hasMore = cursor < totalCap;
  return {
    items,
    nextOffset: hasMore ? cursor : null,
    hasMore,
  };
}

/**
 * Returns a bounded slice of active 24h demo stories (`<= 15`).
 */
export function getDemoStoriesSlice(params?: {
  limit?: number;
  offset?: number;
  excludeIds?: Set<string>;
}): GgStory[] {
  const safeLimit = Math.min(18, Math.max(1, Math.floor(params?.limit ?? 12)));
  const start = Math.max(0, Math.floor(params?.offset ?? 0));
  const nowMs = Date.now();
  const stories: GgStory[] = [];
  let cursor = start;

  while (cursor < DEMO_TOTAL_COUNT && stories.length < safeLimit) {
    // Spread across the pool smoothly
    const globalIdx = (cursor * 17 + 5) % DEMO_TOTAL_COUNT;
    cursor += 1;
    const author = buildDemoProfileByGlobalIndex(globalIdx);
    if (params?.excludeIds?.has(author.id)) continue;

    const ageMinutes = 18 + stories.length * 47;
    const createdAtMs = nowMs - ageMinutes * 60_000;
    const expiresAtMs = createdAtMs + 24 * 60 * 60 * 1000;
    const useScene = stories.length % 3 === 1;
    const mediaUrl = useScene
      ? EVERYDAY_SCENES[stories.length % EVERYDAY_SCENES.length]
      : author.profilePhotoDataUrl || EVERYDAY_SCENES[0];

    stories.push({
      id: `demo-st-${author.id}`,
      authorId: author.id,
      authorName: author.name,
      authorAvatar: author.profilePhotoDataUrl,
      isDemo: true,
      demoGender: author.demoGender,
      mediaType: 'image',
      mediaUrl,
      caption: DEMO_STORY_CAPTIONS[stories.length % DEMO_STORY_CAPTIONS.length],
      durationSec: 5,
      viewedByIds: [],
      viewCount: 14 + ((globalIdx * 7) % 95),
      createdAt: new Date(createdAtMs).toISOString(),
      expiresAt: new Date(expiresAtMs).toISOString(),
    });
  }

  return stories;
}

/**
 * Returns a bounded page of demo Feed posts (`limit` items per page) + their author peers.
 */
export function getDemoFeedPostsPage(params: {
  cursorIndex?: number;
  limit?: number;
  excludeIds?: Set<string>;
}): {
  posts: GgFeedPost[];
  authors: CustomerChatPeer[];
  nextCursor: number | null;
  hasMore: boolean;
} {
  const safeLimit = Math.min(20, Math.max(1, Math.floor(params.limit ?? 10)));
  const start = Math.max(0, Math.floor(params.cursorIndex ?? 0));
  const nowMs = Date.now();
  const posts: GgFeedPost[] = [];
  const authors: CustomerChatPeer[] = [];
  const seenAuthorIds = new Set<string>();

  let cursor = start;
  let scanned = 0;

  while (cursor < DEMO_TOTAL_COUNT && posts.length < safeLimit && scanned < safeLimit * 3) {
    const globalIdx = (cursor * 13 + 3) % DEMO_TOTAL_COUNT;
    const seq = cursor;
    cursor += 1;
    scanned += 1;

    const author = buildDemoProfileByGlobalIndex(globalIdx);
    if (params.excludeIds?.has(author.id)) continue;

    if (!seenAuthorIds.has(author.id)) {
      seenAuthorIds.add(author.id);
      authors.push(author);
    }

    const minutesAgo = 25 + seq * 73;
    const createdAt = new Date(nowMs - minutesAgo * 60_000).toISOString();
    const isTextOnly = seq % 5 === 3;
    const kind: GgFeedPost['kind'] = isTextOnly ? 'text' : 'photo';

    // Alternate natural everyday scenes and candid portraits
    const mediaUrl = isTextOnly
      ? undefined
      : seq % 2 === 0
        ? EVERYDAY_SCENES[seq % EVERYDAY_SCENES.length]
        : author.profilePhotoDataUrl;

    const likesCount = 18 + ((seq * 19 + globalIdx) % 140);
    const commentsCount = 2 + ((seq * 5) % 19);
    const sharesCount = (seq * 3) % 9;

    // Include 2 sample liker IDs from the demo pool so "Liked by <Name> and N others" renders naturally
    const likerA = buildDemoProfileByGlobalIndex((globalIdx + 11) % DEMO_TOTAL_COUNT);
    const likerB = buildDemoProfileByGlobalIndex((globalIdx + 29) % DEMO_TOTAL_COUNT);
    if (!seenAuthorIds.has(likerA.id)) {
      seenAuthorIds.add(likerA.id);
      authors.push(likerA);
    }
    if (!seenAuthorIds.has(likerB.id)) {
      seenAuthorIds.add(likerB.id);
      authors.push(likerB);
    }

    const reactionsByUser: Record<string, GgReactionType> = {
      [likerA.id]: DEMO_REACTIONS_SAMPLE[seq % DEMO_REACTIONS_SAMPLE.length],
      [likerB.id]: DEMO_REACTIONS_SAMPLE[(seq + 1) % DEMO_REACTIONS_SAMPLE.length],
    };

    const caption = DEMO_POST_CAPTIONS[seq % DEMO_POST_CAPTIONS.length];

    posts.push({
      id: `demo-fdp-${author.id}-${seq}`,
      authorId: author.id,
      authorName: author.name,
      authorAvatar: author.profilePhotoDataUrl,
      isDemo: true,
      demoGender: author.demoGender,
      kind,
      text: caption,
      privacy: seq % 2 === 0 ? 'public' : 'contacts',
      mediaUrl,
      mediaType: mediaUrl ? 'image' : undefined,
      likedByIds: [likerA.id, likerB.id],
      reactionsByUser,
      likesCount,
      commentsCount,
      sharesCount,
      createdAt,
      updatedAt: createdAt,
    });
  }

  const hasMore = cursor < DEMO_TOTAL_COUNT;
  return {
    posts,
    authors,
    nextCursor: hasMore ? cursor : null,
    hasMore,
  };
}

export function demoIdToGlobalIndex(profileId: string): number | null {
  const match = /^demo-(m|f)-(\d{4})$/.exec(String(profileId || '').trim());
  if (!match) return null;
  const gender: GgDemoGender = match[1] === 'm' ? 'male' : 'female';
  const num = Number(match[2]);
  const max = gender === 'male' ? DEMO_MALE_COUNT : DEMO_FEMALE_COUNT;
  if (!Number.isInteger(num) || num < 1 || num > max) return null;
  const slot = num - 1;
  return gender === 'male'
    ? slot * 3 + 2
    : Math.floor(slot / 2) * 3 + (slot % 2);
}

/**
 * Generates a deterministic set of linked demo friends (`<= 12`) for any of the 3,000 demo profiles
 * so visiting any demo profile shows realistic friends and enables multi-hop friend-of-friend browsing.
 */
export function getDemoFriendsPreviewForProfile(
  profileId: string,
  limit = 8
): CustomerChatPeer[] {
  const globalIdx = demoIdToGlobalIndex(profileId);
  if (globalIdx === null) return [];
  const safeLimit = Math.min(12, Math.max(1, limit));
  const out: CustomerChatPeer[] = [];
  const seen = new Set<string>([profileId]);
  let step = 1;
  while (out.length < safeLimit && step <= safeLimit * 3) {
    const peer = buildDemoProfileByGlobalIndex((globalIdx + step * 37) % DEMO_TOTAL_COUNT);
    step += 1;
    if (!seen.has(peer.id)) {
      seen.add(peer.id);
      out.push(peer);
    }
  }
  return out;
}

/**
 * Returns the 1 distinct realistic Feed post belonging to any of the 3,000 demo profiles
 * so visiting any demo profile directly (via Friends, Stories, Likes, Comments, or Friend-of-Friend)
 * displays its own post cleanly without extra Firestore reads.
 */
export function getDemoPostForProfile(profileId: string): GgFeedPost | null {
  const globalIdx = demoIdToGlobalIndex(profileId);
  if (globalIdx === null) return null;
  const author = buildDemoProfileByGlobalIndex(globalIdx);
  const nowMs = Date.now();
  const seq = globalIdx;
  const minutesAgo = 40 + ((seq * 17) % 1440);
  const createdAt = new Date(nowMs - minutesAgo * 60_000).toISOString();
  const isTextOnly = seq % 5 === 3;
  const kind: GgFeedPost['kind'] = isTextOnly ? 'text' : 'photo';
  const mediaUrl = isTextOnly
    ? undefined
    : seq % 2 === 0
      ? EVERYDAY_SCENES[seq % EVERYDAY_SCENES.length]
      : author.profilePhotoDataUrl;

  const likerA = buildDemoProfileByGlobalIndex((globalIdx + 37) % DEMO_TOTAL_COUNT);
  const likerB = buildDemoProfileByGlobalIndex((globalIdx + 74) % DEMO_TOTAL_COUNT);
  const reactionsByUser: Record<string, GgReactionType> = {
    [likerA.id]: DEMO_REACTIONS_SAMPLE[seq % DEMO_REACTIONS_SAMPLE.length],
    [likerB.id]: DEMO_REACTIONS_SAMPLE[(seq + 1) % DEMO_REACTIONS_SAMPLE.length],
  };

  return {
    id: `demo-fdp-${author.id}-p1`,
    authorId: author.id,
    authorName: author.name,
    authorAvatar: author.profilePhotoDataUrl,
    isDemo: true,
    demoGender: author.demoGender,
    kind,
    text: DEMO_POST_CAPTIONS[(seq + 2) % DEMO_POST_CAPTIONS.length],
    privacy: 'public',
    mediaUrl,
    mediaType: mediaUrl ? 'image' : undefined,
    likedByIds: [likerA.id, likerB.id],
    reactionsByUser,
    likesCount: 14 + ((seq * 13) % 120),
    commentsCount: 2,
    sharesCount: (seq * 2) % 6,
    createdAt,
    updatedAt: createdAt,
  };
}

const DEMO_SAMPLE_COMMENT_LINES = [
  'Looking great! Wishing you an awesome day ahead ✨',
  'So nice! Stay blessed and happy always 😊',
  'Love this update! Catch up soon 🙌',
  'Amazing vibe! Hope everything is going well.',
  'Always good seeing your updates on GG MESSAGE ❤️',
] as const;

/**
 * Generates deterministic sample comments for a demo Feed post so users can tap
 * any demo commenter to visit their profile too.
 */
export function getDemoPostSampleComments(post: GgFeedPost): GgFeedComment[] {
  const globalIdx = demoIdToGlobalIndex(post.authorId);
  if (globalIdx === null) return [];
  const friendA = buildDemoProfileByGlobalIndex((globalIdx + 37) % DEMO_TOTAL_COUNT);
  const friendB = buildDemoProfileByGlobalIndex((globalIdx + 74) % DEMO_TOTAL_COUNT);
  const baseMs = Date.parse(post.createdAt) || Date.now() - 3600_000;
  return [
    {
      id: `demo-cmt-${post.id}-1`,
      postId: post.id,
      authorId: friendA.id,
      authorName: friendA.name,
      authorAvatar: friendA.profilePhotoDataUrl,
      kycVerified: friendA.kycVerified,
      text: DEMO_SAMPLE_COMMENT_LINES[globalIdx % DEMO_SAMPLE_COMMENT_LINES.length],
      createdAt: new Date(baseMs + 7 * 60_000).toISOString(),
    },
    {
      id: `demo-cmt-${post.id}-2`,
      postId: post.id,
      authorId: friendB.id,
      authorName: friendB.name,
      authorAvatar: friendB.profilePhotoDataUrl,
      kycVerified: friendB.kycVerified,
      text: DEMO_SAMPLE_COMMENT_LINES[(globalIdx + 2) % DEMO_SAMPLE_COMMENT_LINES.length],
      createdAt: new Date(baseMs + 19 * 60_000).toISOString(),
    },
  ];
}
