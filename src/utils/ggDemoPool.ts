import {
  CustomerChatPeer,
  GgDemoGender,
  GgFeedComment,
  GgFeedPost,
  GgReactionType,
  GgStory,
} from '../types/business';

export const DEMO_MALE_COUNT = 253;
export const DEMO_FEMALE_COUNT = 323;
export const DEMO_TOTAL_COUNT = DEMO_MALE_COUNT + DEMO_FEMALE_COUNT; // 576 unique Indian profiles

const MALE_PORTRAITS: readonly string[] = Array.from(
  { length: DEMO_MALE_COUNT },
  (_, idx) => `/assets/demo/avatars/m_${String(idx + 1).padStart(3, '0')}.jpg`
);

const FEMALE_PORTRAITS: readonly string[] = Array.from(
  { length: DEMO_FEMALE_COUNT },
  (_, idx) => `/assets/demo/avatars/f_${String(idx + 1).padStart(3, '0')}.jpg`
);

const EVERYDAY_SCENES = [
  '/assets/demo/scene_01.jpg',
  '/assets/demo/scene_02.jpg',
  '/assets/demo/scene_03.jpg',
  '/assets/demo/scene_04.jpg',
] as const;

// 23 Indian male first names * 11 Indian surnames = 253 unique male names
const MALE_FIRST_NAMES = [
  'Aarav',
  'Arjun',
  'Subhajit',
  'Rohan',
  'Aditya',
  'Anirban',
  'Sourav',
  'Vikram',
  'Karthik',
  'Siddharth',
  'Pranav',
  'Nikhil',
  'Kunal',
  'Gaurav',
  'Harsh',
  'Manish',
  'Deepak',
  'Rajesh',
  'Vivek',
  'Pritam',
  'Sayan',
  'Abhishek',
  'Varun',
] as const;

const MALE_SURNAMES = [
  'Sharma',
  'Verma',
  'Patel',
  'Nair',
  'Reddy',
  'Iyer',
  'Kulkarni',
  'Chatterjee',
  'Das',
  'Gupta',
  'Singh',
] as const;

// 17 Indian female first names * 19 Indian surnames = 323 unique female names
const FEMALE_FIRST_NAMES = [
  'Ananya',
  'Priya',
  'Kavya',
  'Shreya',
  'Diya',
  'Neha',
  'Sneha',
  'Pooja',
  'Meera',
  'Aarti',
  'Divya',
  'Nandini',
  'Ishita',
  'Ritika',
  'Riya',
  'Swati',
  'Pallavi',
] as const;

const FEMALE_SURNAMES = [
  'Sharma',
  'Patel',
  'Nair',
  'Reddy',
  'Iyer',
  'Kulkarni',
  'Joshi',
  'Mehta',
  'Agarwal',
  'Banerjee',
  'Mukherjee',
  'Ghosh',
  'Sen',
  'Deshmukh',
  'Rao',
  'Pillai',
  'Kapoor',
  'Malhotra',
  'Tiwari',
] as const;

interface DemoLocation {
  country: 'India';
  district: string;
  state: string;
}

const INDIA_LOCATIONS: readonly DemoLocation[] = [
  { country: 'India', district: 'Kolkata', state: 'West Bengal' },
  { country: 'India', district: 'Howrah', state: 'West Bengal' },
  { country: 'India', district: 'Siliguri', state: 'West Bengal' },
  { country: 'India', district: 'Durgapur', state: 'West Bengal' },
  { country: 'India', district: 'Mumbai', state: 'Maharashtra' },
  { country: 'India', district: 'Pune', state: 'Maharashtra' },
  { country: 'India', district: 'Nagpur', state: 'Maharashtra' },
  { country: 'India', district: 'Nashik', state: 'Maharashtra' },
  { country: 'India', district: 'Bengaluru', state: 'Karnataka' },
  { country: 'India', district: 'Mysuru', state: 'Karnataka' },
  { country: 'India', district: 'Mangaluru', state: 'Karnataka' },
  { country: 'India', district: 'Chennai', state: 'Tamil Nadu' },
  { country: 'India', district: 'Coimbatore', state: 'Tamil Nadu' },
  { country: 'India', district: 'Madurai', state: 'Tamil Nadu' },
  { country: 'India', district: 'Kochi', state: 'Kerala' },
  { country: 'India', district: 'Thiruvananthapuram', state: 'Kerala' },
  { country: 'India', district: 'Hyderabad', state: 'Telangana' },
  { country: 'India', district: 'Warangal', state: 'Telangana' },
  { country: 'India', district: 'Ahmedabad', state: 'Gujarat' },
  { country: 'India', district: 'Surat', state: 'Gujarat' },
  { country: 'India', district: 'Vadodara', state: 'Gujarat' },
  { country: 'India', district: 'New Delhi', state: 'Delhi' },
  { country: 'India', district: 'Gurugram', state: 'Haryana' },
  { country: 'India', district: 'Noida', state: 'Uttar Pradesh' },
  { country: 'India', district: 'Lucknow', state: 'Uttar Pradesh' },
  { country: 'India', district: 'Varanasi', state: 'Uttar Pradesh' },
  { country: 'India', district: 'Jaipur', state: 'Rajasthan' },
  { country: 'India', district: 'Udaipur', state: 'Rajasthan' },
  { country: 'India', district: 'Chandigarh', state: 'Chandigarh' },
  { country: 'India', district: 'Bhubaneswar', state: 'Odisha' },
  { country: 'India', district: 'Guwahati', state: 'Assam' },
  { country: 'India', district: 'Patna', state: 'Bihar' },
  { country: 'India', district: 'Ranchi', state: 'Jharkhand' },
  { country: 'India', district: 'Indore', state: 'Madhya Pradesh' },
  { country: 'India', district: 'Bhopal', state: 'Madhya Pradesh' },
  { country: 'India', district: 'Visakhapatnam', state: 'Andhra Pradesh' },
];

const INDIA_COLLEGES = [
  'University of Calcutta',
  'University of Delhi',
  'University of Mumbai',
  'Anna University, Chennai',
  'Savitribai Phule Pune University',
  'Bangalore University',
  'Osmania University, Hyderabad',
  'Jadavpur University',
  'Banaras Hindu University',
  'Cochin University of Science and Technology',
  'Gujarat University, Ahmedabad',
  'Panjab University, Chandigarh',
  'Utkal University, Bhubaneswar',
  'Patna University',
  'Gauhati University',
  'Devi Ahilya Vishwavidyalaya, Indore',
] as const;

const WORKING_TITLES = [
  'Boutique Owner',
  'School Teacher',
  'Graphic Designer',
  'Accountant',
  'Software Engineer',
  'Home Baker & Pastry Artist',
  'Makeup & Saree Stylist',
  'Staff Nurse at City Clinic',
  'Bank Executive',
  'Digital Content Creator',
  'Freelance Photographer',
  'Retail Store Manager',
  'Interior Designer',
  'Academic Tutor',
  'Fashion Merchandiser',
  'Pharmacist',
] as const;

const DEMO_BIOS = [
  'Simple life, masala chai, and evening walks.',
  'Loves books, monsoon music, and weekend family time.',
  'Chasing small dreams with quiet patience.',
  'Filter coffee, street photography, and rooftop sunsets.',
  'Passionate about Indian handlooms and ethnic fashion.',
  'Music lover. Always learning something new.',
  'Weekend traveler exploring hills and heritage towns.',
  'Happiness is good homemade food and honest friends.',
  'Positive vibes, warm heart, everyday gratitude.',
  'Sketches, plants, and morning balcony sunlight.',
  'Proudly rooted in culture with modern dreams.',
  'Keeping life peaceful, kind, and meaningful.',
] as const;

const DEMO_POST_CAPTIONS = [
  'Evening kulhad chai and quiet terrace breeze — best part of the day.',
  'Morning sunlight on balcony plants makes every weekday feel lighter.',
  'Monsoon clouds from home with hot tea and classic melodies.',
  'Warm evening lights and marigold garlands bringing festive joy home.',
  'Caught up with college friends after classes today. Simple moments matter!',
  'Trying out a fresh casual look for the weekend family dinner.',
  'Nothing beats a peaceful morning walk before the city wakes up.',
  'Picked up fresh bangles and cotton kurtis today — feeling festive already!',
  'Grateful for calm evenings, home-cooked food, and genuine people around.',
  'Early morning local market visit done! Wishing everyone a bright Sunday.',
  'A cup of filter coffee by the window and a long reading list for the week.',
  'Sunset colours looked unreal from the rooftop today.',
] as const;

const DEMO_STORY_CAPTIONS = [
  'Morning sunlight & good vibes',
  'Evening chai time!',
  'Weekend walk outdoors',
  'Campus courtyard today',
  'Quiet rooftop sunset',
  'Monsoon afternoon tea',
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

// Bijective 1-to-1 global index table interleaving all 253 males & 323 females without duplicates
const GLOBAL_SLOT_MAP: readonly { gender: GgDemoGender; slot: number }[] = (() => {
  const arr: Array<{ gender: GgDemoGender; slot: number }> = [];
  let m = 0;
  let f = 0;
  while (m < DEMO_MALE_COUNT || f < DEMO_FEMALE_COUNT) {
    if (f < DEMO_FEMALE_COUNT) {
      arr.push({ gender: 'female', slot: f });
      f += 1;
    }
    if (f < DEMO_FEMALE_COUNT && arr.length % 4 !== 0) {
      arr.push({ gender: 'female', slot: f });
      f += 1;
    }
    if (m < DEMO_MALE_COUNT) {
      arr.push({ gender: 'male', slot: m });
      m += 1;
    }
  }
  return arr;
})();

const MALE_GLOBAL_POSITIONS: readonly number[] = (() => {
  const lookup = new Array<number>(DEMO_MALE_COUNT).fill(0);
  GLOBAL_SLOT_MAP.forEach((entry, idx) => {
    if (entry.gender === 'male') lookup[entry.slot] = idx;
  });
  return lookup;
})();

const FEMALE_GLOBAL_POSITIONS: readonly number[] = (() => {
  const lookup = new Array<number>(DEMO_FEMALE_COUNT).fill(0);
  GLOBAL_SLOT_MAP.forEach((entry, idx) => {
    if (entry.gender === 'female') lookup[entry.slot] = idx;
  });
  return lookup;
})();

/**
 * Deterministic bijection across all 253 male (`0..252`) and 323 female (`0..322`) Indian profiles.
 * Every slot receives a distinct Indian name, distinct `@xxxxx.gg` handle, and a strictly unique portrait photo.
 */
export function buildDemoProfileAt(
  gender: GgDemoGender,
  slotIndex: number
): CustomerChatPeer {
  const totalForGender = gender === 'male' ? DEMO_MALE_COUNT : DEMO_FEMALE_COUNT;
  const safeSlot =
    ((Math.floor(slotIndex) % totalForGender) + totalForGender) % totalForGender;
  const padded = String(safeSlot + 1).padStart(4, '0');
  const id = `demo-${gender === 'male' ? 'm' : 'f'}-${padded}`;

  // Coprime bijective permutations (101 coprime to 253, 137 coprime to 323)
  const permuted =
    gender === 'male'
      ? (safeSlot * 101 + 17) % DEMO_MALE_COUNT
      : (safeSlot * 137 + 29) % DEMO_FEMALE_COUNT;

  const firstList = gender === 'male' ? MALE_FIRST_NAMES : FEMALE_FIRST_NAMES;
  const surnameList = gender === 'male' ? MALE_SURNAMES : FEMALE_SURNAMES;
  const firstIdx = Math.floor(permuted / surnameList.length);
  const surnameIdx = permuted % surnameList.length;
  const firstName = firstList[firstIdx];
  const surname = surnameList[surnameIdx];
  const name = `${firstName} ${surname}`;

  const loc = INDIA_LOCATIONS[(safeSlot * 7 + surnameIdx) % INDIA_LOCATIONS.length];

  // Strict 1-to-1 unique portrait per account (never repeated across two accounts)
  const avatarUrl =
    gender === 'male' ? MALE_PORTRAITS[safeSlot] : FEMALE_PORTRAITS[safeSlot];
  const coverUrl =
    EVERYDAY_SCENES[(safeSlot * 3 + surnameIdx) % EVERYDAY_SCENES.length];

  const age = 19 + ((safeSlot * 5 + firstIdx) % 18); // 19..36
  const birthYear = 2026 - age;
  const birthMonth = 1 + ((safeSlot + firstIdx) % 12);
  const birthDay = 1 + ((safeSlot * 3 + surnameIdx) % 28);
  const birthday = `${birthYear}-${String(birthMonth).padStart(2, '0')}-${String(birthDay).padStart(2, '0')}`;

  const isStudent = age <= 23 || (age <= 26 && safeSlot % 2 === 0);
  const schoolName = isStudent
    ? INDIA_COLLEGES[(safeSlot + surnameIdx) % INDIA_COLLEGES.length]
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
    ggHandle: `@${cleanSlug}.gg`,
    profilePhotoDataUrl: avatarUrl,
    coverPhotoDataUrl: coverUrl,
    bio: DEMO_BIOS[(safeSlot + firstIdx + surnameIdx) % DEMO_BIOS.length],
    age,
    birthday,
    country: 'India',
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
    // Strictly hide fullPhone / normalizedPhone / phoneTail for demo accounts
    fullPhone: undefined,
    normalizedPhone: undefined,
    phoneTail: undefined,
    isSavedContact: false,
  };
}

/**
 * Resolves global interleaved index `0..575` bijectively across all 576 Indian demo profiles.
 */
export function buildDemoProfileByGlobalIndex(
  globalIndex: number
): CustomerChatPeer {
  const safe =
    ((Math.floor(globalIndex) % DEMO_TOTAL_COUNT) + DEMO_TOTAL_COUNT) %
    DEMO_TOTAL_COUNT;
  const entry = GLOBAL_SLOT_MAP[safe];
  return buildDemoProfileAt(entry.gender, entry.slot);
}

/**
 * O(1) lookup by demo profile ID (`demo-m-0001`..`demo-m-0253` or `demo-f-0001`..`demo-f-0323`).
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
 * Search across all 576 Indian demo profiles by name, `@xxxxx.gg` handle, or city/state.
 * Returns up to `limit` matching demo profiles without touching Firestore.
 */
export function searchDemoProfiles(
  rawQuery: string,
  opts?: { limit?: number; excludeIds?: Set<string> }
): CustomerChatPeer[] {
  const raw = String(rawQuery || '').trim().toLowerCase();
  if (raw.length < 2) return [];
  const normalizedHandleQ = raw
    .replace(/^@+/, '')
    .replace(/\.(gg|top)$/, '');
  const safeLimit = Math.min(24, Math.max(1, Math.floor(opts?.limit ?? 12)));
  const matches: CustomerChatPeer[] = [];

  for (let i = 0; i < DEMO_TOTAL_COUNT; i += 1) {
    const peer = buildDemoProfileByGlobalIndex(i);
    if (opts?.excludeIds?.has(peer.id)) continue;
    const handleLower = String(peer.ggHandle || '').toLowerCase();
    const cityLower = String(peer.city || '').toLowerCase();
    const stateLower = String(peer.state || '').toLowerCase();
    if (
      peer.name.toLowerCase().includes(raw) ||
      handleLower.includes(raw) ||
      (normalizedHandleQ.length >= 2 && handleLower.includes(normalizedHandleQ)) ||
      cityLower.includes(raw) ||
      stateLower.includes(raw)
    ) {
      matches.push(peer);
      if (matches.length >= safeLimit) break;
    }
  }

  return matches;
}

/**
 * Bounded paginated query over the Indian demo profiles.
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
    // 17 is coprime to 576 so stories spread smoothly across all 576 Indian profiles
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
    // 13 is coprime to 576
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

    const mediaUrl = isTextOnly
      ? undefined
      : seq % 2 === 0
        ? EVERYDAY_SCENES[seq % EVERYDAY_SCENES.length]
        : author.profilePhotoDataUrl;

    const likesCount = 18 + ((seq * 19 + globalIdx) % 140);
    const commentsCount = 2 + ((seq * 5) % 19);
    const sharesCount = (seq * 3) % 9;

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
    ? MALE_GLOBAL_POSITIONS[slot]
    : FEMALE_GLOBAL_POSITIONS[slot];
}

/**
 * Generates a deterministic set of linked demo friends (`<= 12`) for any Indian demo profile.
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
 * Returns the 1 distinct realistic Feed post belonging to any Indian demo profile.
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
 * Generates deterministic sample comments for a demo Feed post.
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
