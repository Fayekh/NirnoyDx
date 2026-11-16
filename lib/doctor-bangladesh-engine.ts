import type {
  BangladeshDivision,
  ClinicDirectoryItem,
  ClinicRosterDoctorItem,
  DoctorBangladeshCitySlug,
  DoctorChamberEntry,
  SpecialistDoctorItem,
  SpecialtyKey,
} from '@/types/clinical-case-sheet';
import { computeHaversineDistanceMeters } from '@/lib/pharmacy-radar-engine';

export interface CityHubMetadata {
  slug: DoctorBangladeshCitySlug;
  labelEn: string;
  labelBn: string;
  division: BangladeshDivision;
  isDivision: boolean;
  centerLat: number;
  centerLng: number;
  urlSlugsToTry: string[];
  medicalHubHintEn: string;
  medicalHubHintBn: string;
  aliases?: string[];
}

export const DOCTOR_BANGLADESH_CITIES: CityHubMetadata[] = [
  // ── Major Medical Hubs & Divisional Headquarters First (for quick access) ──
  {
    slug: 'dhaka',
    labelEn: 'Dhaka',
    labelBn: 'ঢাকা',
    division: 'Dhaka',
    isDivision: true,
    centerLat: 23.7515,
    centerLng: 90.386,
    urlSlugsToTry: ['dhaka'],
    medicalHubHintEn: 'DMCH · BSMMU · Square · Dhanmondi',
    medicalHubHintBn: 'ঢামেক · বিএসএমএমইউ · ধানমন্ডি',
  },
  {
    slug: 'chittagong',
    labelEn: 'Chattogram',
    labelBn: 'চট্টগ্রাম',
    division: 'Chattogram',
    isDivision: true,
    centerLat: 22.3596,
    centerLng: 91.8278,
    urlSlugsToTry: ['chittagong'],
    medicalHubHintEn: 'CMCH · Panchlaish · OR Nizam Rd',
    medicalHubHintBn: 'চমেক · পাঁচলাইশ · ওআর নিজাম রোড',
    aliases: ['chittagong', 'chattogram'],
  },
  {
    slug: 'rajshahi',
    labelEn: 'Rajshahi',
    labelBn: 'রাজশাহী',
    division: 'Rajshahi',
    isDivision: true,
    centerLat: 24.372,
    centerLng: 88.5842,
    urlSlugsToTry: ['rajshahi'],
    medicalHubHintEn: 'RMCH · Laxmipur · Shaheb Bazar',
    medicalHubHintBn: 'রামেক · লক্ষ্মীপুর · সাহেব বাজার',
  },
  {
    slug: 'khulna',
    labelEn: 'Khulna',
    labelBn: 'খুলনা',
    division: 'Khulna',
    isDivision: true,
    centerLat: 22.8156,
    centerLng: 89.5612,
    urlSlugsToTry: ['khulna'],
    medicalHubHintEn: 'KMCH · Royal Mor · Babu Khan Rd',
    medicalHubHintBn: 'খুমেক · রয়েল মোড় · বাবু খান রোড',
  },
  {
    slug: 'sylhet',
    labelEn: 'Sylhet',
    labelBn: 'সিলেট',
    division: 'Sylhet',
    isDivision: true,
    centerLat: 24.8949,
    centerLng: 91.8687,
    urlSlugsToTry: ['sylhet'],
    medicalHubHintEn: 'MAG Osmani · Stadium Market · Subhanighat',
    medicalHubHintBn: 'ওসমানী মেডিকেল · সুবিদবাজার · সোবহানীঘাট',
  },
  {
    slug: 'rangpur',
    labelEn: 'Rangpur',
    labelBn: 'রংপুর',
    division: 'Rangpur',
    isDivision: true,
    centerLat: 25.7618,
    centerLng: 89.2344,
    urlSlugsToTry: ['rangpur'],
    medicalHubHintEn: 'RpMCH · Dhap · Jail Road',
    medicalHubHintBn: 'রংপুর মেডিকেল · ধাপ · জেল রোড',
  },
  {
    slug: 'barisal',
    labelEn: 'Barishal',
    labelBn: 'বরিশাল',
    division: 'Barishal',
    isDivision: true,
    centerLat: 22.701,
    centerLng: 90.3535,
    urlSlugsToTry: ['barisal'],
    medicalHubHintEn: 'SBMCH · Sadar Road · Band Road',
    medicalHubHintBn: 'শের-ই-বাংলা মেডিকেল · সদর রোড',
    aliases: ['barisal', 'barishal'],
  },
  {
    slug: 'mymensingh',
    labelEn: 'Mymensingh',
    labelBn: 'ময়মনসিংহ',
    division: 'Mymensingh',
    isDivision: true,
    centerLat: 24.7471,
    centerLng: 90.4072,
    urlSlugsToTry: ['mymensingh'],
    medicalHubHintEn: 'MMCH · Charpara · Medical Gate',
    medicalHubHintBn: 'ময়মনসিংহ মেডিকেল · চরপাড়া মোড়',
  },
  {
    slug: 'comilla',
    labelEn: 'Cumilla',
    labelBn: 'কুমিল্লা',
    division: 'Chattogram',
    isDivision: false,
    centerLat: 23.4607,
    centerLng: 91.1809,
    urlSlugsToTry: ['cumilla', 'comilla', 'chittagong'],
    medicalHubHintEn: 'CuMCH · Jhautala · Kandirpar',
    medicalHubHintBn: 'কুমিল্লা মেডিকেল · ঝাউতলা · কান্দিরপাড়',
    aliases: ['comilla', 'cumilla'],
  },
  {
    slug: 'bogra',
    labelEn: 'Bogura',
    labelBn: 'বগুড়া',
    division: 'Rajshahi',
    isDivision: false,
    centerLat: 24.8481,
    centerLng: 89.373,
    urlSlugsToTry: ['bogura', 'bogra', 'rajshahi'],
    medicalHubHintEn: 'SZMCH · Sherpur Rd · Thanthania',
    medicalHubHintBn: 'শহীদ জিয়া মেডিকেল · শেরপুর রোড',
    aliases: ['bogra', 'bogura'],
  },
  {
    slug: 'narayanganj',
    labelEn: 'Narayanganj',
    labelBn: 'নারায়ণগঞ্জ',
    division: 'Dhaka',
    isDivision: false,
    centerLat: 23.6238,
    centerLng: 90.5,
    urlSlugsToTry: ['narayanganj', 'dhaka'],
    medicalHubHintEn: 'Chashara · Khanpur Hospital Rd',
    medicalHubHintBn: 'চাষাড়া · খানপুর হাসপাতাল রোড',
  },
  {
    slug: 'pabna',
    labelEn: 'Pabna',
    labelBn: 'পাবনা',
    division: 'Rajshahi',
    isDivision: false,
    centerLat: 24.0064,
    centerLng: 89.2372,
    urlSlugsToTry: ['pabna', 'rajshahi'],
    medicalHubHintEn: 'Pabna Medical · Hospital Road',
    medicalHubHintBn: 'পাবনা মেডিকেল · হাসপাতাল রোড',
  },
  {
    slug: 'kushtia',
    labelEn: 'Kushtia',
    labelBn: 'কুষ্টিয়া',
    division: 'Khulna',
    isDivision: false,
    centerLat: 23.9013,
    centerLng: 89.1204,
    urlSlugsToTry: ['kushtia', 'khulna'],
    medicalHubHintEn: 'Kushtia Medical · Court Para',
    medicalHubHintBn: 'কুষ্টিয়া মেডিকেল · কোর্ট পাড়া',
  },

  // ── Remaining 51 Districts of Bangladesh (Completing all 64 Districts) ──
  {
    slug: 'gazipur',
    labelEn: 'Gazipur',
    labelBn: 'গাজীপুর',
    division: 'Dhaka',
    isDivision: false,
    centerLat: 23.9999,
    centerLng: 90.4203,
    urlSlugsToTry: ['gazipur', 'dhaka'],
    medicalHubHintEn: 'STSMCH · Joydebpur · Tongi',
    medicalHubHintBn: 'শহীদ তাজউদ্দীন মেডিকেল · গাজীপুর',
  },
  {
    slug: 'tangail',
    labelEn: 'Tangail',
    labelBn: 'টাঙ্গাইল',
    division: 'Dhaka',
    isDivision: false,
    centerLat: 24.2513,
    centerLng: 89.9167,
    urlSlugsToTry: ['tangail', 'dhaka'],
    medicalHubHintEn: 'Tangail Medical · Sabalia',
    medicalHubHintBn: 'টাঙ্গাইল মেডিকেল · সাবালিয়া',
  },
  {
    slug: 'narsingdi',
    labelEn: 'Narsingdi',
    labelBn: 'নরসিংদী',
    division: 'Dhaka',
    isDivision: false,
    centerLat: 23.9322,
    centerLng: 90.7151,
    urlSlugsToTry: ['narsingdi', 'dhaka'],
    medicalHubHintEn: 'Narsingdi Sadar · Basuail',
    medicalHubHintBn: 'নরসিংদী সদর হাসপাতাল',
  },
  {
    slug: 'faridpur',
    labelEn: 'Faridpur',
    labelBn: 'ফরিদপুর',
    division: 'Dhaka',
    isDivision: false,
    centerLat: 23.607,
    centerLng: 89.8429,
    urlSlugsToTry: ['faridpur', 'dhaka'],
    medicalHubHintEn: 'Faridpur Medical College · West Khabaspur',
    medicalHubHintBn: 'ফরিদপুর মেডিকেল কলেজ হাসপাতাল',
  },
  {
    slug: 'kishoreganj',
    labelEn: 'Kishoreganj',
    labelBn: 'কিশোরগঞ্জ',
    division: 'Dhaka',
    isDivision: false,
    centerLat: 24.4449,
    centerLng: 90.7766,
    urlSlugsToTry: ['kishoreganj', 'dhaka'],
    medicalHubHintEn: 'SSNIMCH · Station Road',
    medicalHubHintBn: 'শহীদ সৈয়দ নজরুল ইসলাম মেডিকেল',
  },
  {
    slug: 'manikganj',
    labelEn: 'Manikganj',
    labelBn: 'মানিকগঞ্জ',
    division: 'Dhaka',
    isDivision: false,
    centerLat: 23.8644,
    centerLng: 90.0047,
    urlSlugsToTry: ['manikganj', 'dhaka'],
    medicalHubHintEn: 'Manikganj Medical College',
    medicalHubHintBn: 'মানিকগঞ্জ মেডিকেল কলেজ',
  },
  {
    slug: 'munshiganj',
    labelEn: 'Munshiganj',
    labelBn: 'মুন্সিগঞ্জ',
    division: 'Dhaka',
    isDivision: false,
    centerLat: 23.5422,
    centerLng: 90.5305,
    urlSlugsToTry: ['munshiganj', 'dhaka'],
    medicalHubHintEn: 'Munshiganj General Hospital',
    medicalHubHintBn: 'মুন্সিগঞ্জ জেনারেল হাসপাতাল',
  },
  {
    slug: 'gopalganj',
    labelEn: 'Gopalganj',
    labelBn: 'গোপালগঞ্জ',
    division: 'Dhaka',
    isDivision: false,
    centerLat: 23.0051,
    centerLng: 89.8266,
    urlSlugsToTry: ['gopalganj', 'khulna', 'dhaka'],
    medicalHubHintEn: 'Gopalganj Medical College',
    medicalHubHintBn: 'গোপালগঞ্জ মেডিকেল কলেজ',
  },
  {
    slug: 'madaripur',
    labelEn: 'Madaripur',
    labelBn: 'মাদারীপুর',
    division: 'Dhaka',
    isDivision: false,
    centerLat: 23.1641,
    centerLng: 90.1897,
    urlSlugsToTry: ['madaripur', 'faridpur', 'dhaka'],
    medicalHubHintEn: 'Madaripur Sadar Hospital',
    medicalHubHintBn: 'মাদারীপুর সদর হাসপাতাল',
  },
  {
    slug: 'rajbari',
    labelEn: 'Rajbari',
    labelBn: 'রাজবাড়ী',
    division: 'Dhaka',
    isDivision: false,
    centerLat: 23.7574,
    centerLng: 89.6445,
    urlSlugsToTry: ['rajbari', 'faridpur', 'dhaka'],
    medicalHubHintEn: 'Rajbari Sadar Hospital',
    medicalHubHintBn: 'রাজবাড়ী সদর হাসপাতাল',
  },
  {
    slug: 'shariatpur',
    labelEn: 'Shariatpur',
    labelBn: 'শরীয়তপুর',
    division: 'Dhaka',
    isDivision: false,
    centerLat: 23.2423,
    centerLng: 90.4348,
    urlSlugsToTry: ['shariatpur', 'dhaka'],
    medicalHubHintEn: 'Shariatpur Sadar Hospital',
    medicalHubHintBn: 'শরীয়তপুর সদর হাসপাতাল',
  },
  {
    slug: 'noakhali',
    labelEn: 'Noakhali',
    labelBn: 'নোয়াখালী',
    division: 'Chattogram',
    isDivision: false,
    centerLat: 22.8696,
    centerLng: 91.0995,
    urlSlugsToTry: ['noakhali', 'cumilla', 'chittagong'],
    medicalHubHintEn: 'Noakhali Medical College · Maijdee',
    medicalHubHintBn: 'নোয়াখালী মেডিকেল কলেজ · মাইজদী',
  },
  {
    slug: 'brahmanbaria',
    labelEn: 'Brahmanbaria',
    labelBn: 'ব্রাহ্মণবাড়িয়া',
    division: 'Chattogram',
    isDivision: false,
    centerLat: 23.9571,
    centerLng: 91.1119,
    urlSlugsToTry: ['brahmanbaria', 'cumilla', 'dhaka'],
    medicalHubHintEn: 'Brahmanbaria Medical · Kumarshil More',
    medicalHubHintBn: 'ব্রাহ্মণবাড়িয়া মেডিকেল · কুমারশীল মোড়',
  },
  {
    slug: 'feni',
    labelEn: 'Feni',
    labelBn: 'ফেনী',
    division: 'Chattogram',
    isDivision: false,
    centerLat: 23.0159,
    centerLng: 91.3976,
    urlSlugsToTry: ['feni', 'cumilla', 'chittagong'],
    medicalHubHintEn: 'Feni General Hospital · SSK Road',
    medicalHubHintBn: 'ফেনী সদর হাসপাতাল · এসএসকে রোড',
  },
  {
    slug: 'chandpur',
    labelEn: 'Chandpur',
    labelBn: 'চাঁদপুর',
    division: 'Chattogram',
    isDivision: false,
    centerLat: 23.2333,
    centerLng: 90.6713,
    urlSlugsToTry: ['chandpur', 'cumilla', 'dhaka'],
    medicalHubHintEn: 'Chandpur Medical College · Kalibari',
    medicalHubHintBn: 'চাঁদপুর মেডিকেল কলেজ',
  },
  {
    slug: 'coxsbazar',
    labelEn: "Cox's Bazar",
    labelBn: 'কক্সবাজার',
    division: 'Chattogram',
    isDivision: false,
    centerLat: 21.4272,
    centerLng: 92.0058,
    urlSlugsToTry: ['coxsbazar', 'coxs-bazar', 'chittagong'],
    medicalHubHintEn: "Cox's Bazar Medical College · Hospital Rd",
    medicalHubHintBn: 'কক্সবাজার মেডিকেল কলেজ',
    aliases: ['coxsbazar', 'coxs bazar', "cox's bazar"],
  },
  {
    slug: 'lakshmipur',
    labelEn: 'Lakshmipur',
    labelBn: 'লক্ষ্মীপুর',
    division: 'Chattogram',
    isDivision: false,
    centerLat: 22.9425,
    centerLng: 90.8412,
    urlSlugsToTry: ['lakshmipur', 'noakhali', 'cumilla'],
    medicalHubHintEn: 'Lakshmipur Sadar Hospital',
    medicalHubHintBn: 'লক্ষ্মীপুর সদর হাসপাতাল',
  },
  {
    slug: 'rangamati',
    labelEn: 'Rangamati',
    labelBn: 'রাঙ্গামাটি',
    division: 'Chattogram',
    isDivision: false,
    centerLat: 22.6556,
    centerLng: 92.1754,
    urlSlugsToTry: ['rangamati', 'chittagong'],
    medicalHubHintEn: 'Rangamati Medical College',
    medicalHubHintBn: 'রাঙ্গামাটি মেডিকেল কলেজ',
  },
  {
    slug: 'khagrachhari',
    labelEn: 'Khagrachhari',
    labelBn: 'খাগড়াছড়ি',
    division: 'Chattogram',
    isDivision: false,
    centerLat: 23.1193,
    centerLng: 91.9847,
    urlSlugsToTry: ['khagrachhari', 'chittagong'],
    medicalHubHintEn: 'Khagrachhari Sadar Hospital',
    medicalHubHintBn: 'খাগড়াছড়ি সদর হাসপাতাল',
  },
  {
    slug: 'bandarban',
    labelEn: 'Bandarban',
    labelBn: 'বান্দরবান',
    division: 'Chattogram',
    isDivision: false,
    centerLat: 22.1953,
    centerLng: 92.2184,
    urlSlugsToTry: ['bandarban', 'chittagong'],
    medicalHubHintEn: 'Bandarban Sadar Hospital',
    medicalHubHintBn: 'বান্দরবান সদর হাসপাতাল',
  },
  {
    slug: 'sirajganj',
    labelEn: 'Sirajganj',
    labelBn: 'সিরাজগঞ্জ',
    division: 'Rajshahi',
    isDivision: false,
    centerLat: 24.4534,
    centerLng: 89.7007,
    urlSlugsToTry: ['sirajganj', 'bogura', 'rajshahi'],
    medicalHubHintEn: 'Sirajganj Medical College · Enayetpur',
    medicalHubHintBn: 'সিরাজগঞ্জ মেডিকেল কলেজ · এনায়েতপুর',
  },
  {
    slug: 'naogaon',
    labelEn: 'Naogaon',
    labelBn: 'নওগাঁ',
    division: 'Rajshahi',
    isDivision: false,
    centerLat: 24.7936,
    centerLng: 88.9318,
    urlSlugsToTry: ['naogaon', 'rajshahi', 'bogura'],
    medicalHubHintEn: 'Naogaon Medical College · Hospital Road',
    medicalHubHintBn: 'নওগাঁ মেডিকেল কলেজ হাসপাতাল',
  },
  {
    slug: 'natore',
    labelEn: 'Natore',
    labelBn: 'নাটোর',
    division: 'Rajshahi',
    isDivision: false,
    centerLat: 24.4206,
    centerLng: 89.0006,
    urlSlugsToTry: ['natore', 'rajshahi'],
    medicalHubHintEn: 'Natore Sadar Hospital · Madrasa More',
    medicalHubHintBn: 'নাটোর সদর হাসপাতাল',
  },
  {
    slug: 'chapainawabganj',
    labelEn: 'Chapainawabganj',
    labelBn: 'চাঁপাইনবাবগঞ্জ',
    division: 'Rajshahi',
    isDivision: false,
    centerLat: 24.5965,
    centerLng: 88.2775,
    urlSlugsToTry: ['chapainawabganj', 'rajshahi'],
    medicalHubHintEn: 'Chapainawabganj District Hospital',
    medicalHubHintBn: 'চাঁপাইনবাবগঞ্জ জেলা হাসপাতাল',
    aliases: ['chapainawabganj', 'nawabganj'],
  },
  {
    slug: 'joypurhat',
    labelEn: 'Joypurhat',
    labelBn: 'জয়পুরহাট',
    division: 'Rajshahi',
    isDivision: false,
    centerLat: 25.0968,
    centerLng: 89.0227,
    urlSlugsToTry: ['joypurhat', 'bogura', 'rajshahi'],
    medicalHubHintEn: 'Joypurhat District Hospital',
    medicalHubHintBn: 'জয়পুরহাট জেলা হাসপাতাল',
  },
  {
    slug: 'jashore',
    labelEn: 'Jashore',
    labelBn: 'যশোর',
    division: 'Khulna',
    isDivision: false,
    centerLat: 23.1664,
    centerLng: 89.2081,
    urlSlugsToTry: ['jessore', 'jashore', 'khulna'],
    medicalHubHintEn: 'Jashore Medical College · Jail Road',
    medicalHubHintBn: 'যশোর মেডিকেল কলেজ · জেল রোড',
    aliases: ['jashore', 'jessore'],
  },
  {
    slug: 'satkhira',
    labelEn: 'Satkhira',
    labelBn: 'সাতক্ষীরা',
    division: 'Khulna',
    isDivision: false,
    centerLat: 22.7185,
    centerLng: 89.0705,
    urlSlugsToTry: ['satkhira', 'khulna'],
    medicalHubHintEn: 'Satkhira Medical College',
    medicalHubHintBn: 'সাতক্ষীরা মেডিকেল কলেজ হাসপাতাল',
  },
  {
    slug: 'bagerhat',
    labelEn: 'Bagerhat',
    labelBn: 'বাগেরহাট',
    division: 'Khulna',
    isDivision: false,
    centerLat: 22.6516,
    centerLng: 89.7859,
    urlSlugsToTry: ['bagerhat', 'khulna'],
    medicalHubHintEn: 'Bagerhat District Hospital',
    medicalHubHintBn: 'বাগেরহাট জেলা হাসপাতাল',
  },
  {
    slug: 'jhenaidah',
    labelEn: 'Jhenaidah',
    labelBn: 'ঝিনাইদহ',
    division: 'Khulna',
    isDivision: false,
    centerLat: 23.545,
    centerLng: 89.1726,
    urlSlugsToTry: ['jhenaidah', 'kushtia', 'khulna'],
    medicalHubHintEn: 'Jhenaidah Sadar Hospital',
    medicalHubHintBn: 'ঝিনাইদহ সদর হাসপাতাল',
  },
  {
    slug: 'chuadanga',
    labelEn: 'Chuadanga',
    labelBn: 'চুয়াডাঙ্গা',
    division: 'Khulna',
    isDivision: false,
    centerLat: 23.6402,
    centerLng: 88.8418,
    urlSlugsToTry: ['chuadanga', 'kushtia', 'khulna'],
    medicalHubHintEn: 'Chuadanga Sadar Hospital',
    medicalHubHintBn: 'চুয়াডাঙ্গা সদর হাসপাতাল',
  },
  {
    slug: 'magura',
    labelEn: 'Magura',
    labelBn: 'মাগুরা',
    division: 'Khulna',
    isDivision: false,
    centerLat: 23.4873,
    centerLng: 89.4199,
    urlSlugsToTry: ['magura', 'kushtia', 'khulna'],
    medicalHubHintEn: 'Magura Medical College',
    medicalHubHintBn: 'মাগুরা মেডিকেল কলেজ',
  },
  {
    slug: 'narail',
    labelEn: 'Narail',
    labelBn: 'নড়াইল',
    division: 'Khulna',
    isDivision: false,
    centerLat: 23.1725,
    centerLng: 89.5127,
    urlSlugsToTry: ['narail', 'khulna'],
    medicalHubHintEn: 'Narail Sadar Hospital',
    medicalHubHintBn: 'নড়াইল সদর হাসপাতাল',
  },
  {
    slug: 'meherpur',
    labelEn: 'Meherpur',
    labelBn: 'মেহেরপুর',
    division: 'Khulna',
    isDivision: false,
    centerLat: 23.7622,
    centerLng: 88.6318,
    urlSlugsToTry: ['meherpur', 'kushtia', 'khulna'],
    medicalHubHintEn: 'Meherpur General Hospital',
    medicalHubHintBn: 'মেহেরপুর জেনারেল হাসপাতাল',
  },
  {
    slug: 'patuakhali',
    labelEn: 'Patuakhali',
    labelBn: 'পটুয়াখালী',
    division: 'Barishal',
    isDivision: false,
    centerLat: 22.3596,
    centerLng: 90.3299,
    urlSlugsToTry: ['patuakhali', 'barisal'],
    medicalHubHintEn: 'Patuakhali Medical College',
    medicalHubHintBn: 'পটুয়াখালী মেডিকেল কলেজ',
  },
  {
    slug: 'bhola',
    labelEn: 'Bhola',
    labelBn: 'ভোলা',
    division: 'Barishal',
    isDivision: false,
    centerLat: 22.6859,
    centerLng: 90.6482,
    urlSlugsToTry: ['bhola', 'barisal'],
    medicalHubHintEn: 'Bhola 250-Bed District Hospital',
    medicalHubHintBn: 'ভোলা সদর হাসপাতাল',
  },
  {
    slug: 'pirojpur',
    labelEn: 'Pirojpur',
    labelBn: 'পিরোজপুর',
    division: 'Barishal',
    isDivision: false,
    centerLat: 22.5841,
    centerLng: 89.972,
    urlSlugsToTry: ['pirojpur', 'barisal', 'khulna'],
    medicalHubHintEn: 'Pirojpur District Hospital',
    medicalHubHintBn: 'পিরোজপুর জেলা হাসপাতাল',
  },
  {
    slug: 'barguna',
    labelEn: 'Barguna',
    labelBn: 'বরগুনা',
    division: 'Barishal',
    isDivision: false,
    centerLat: 22.1592,
    centerLng: 90.1266,
    urlSlugsToTry: ['barguna', 'barisal'],
    medicalHubHintEn: 'Barguna District Hospital',
    medicalHubHintBn: 'বরগুনা জেলা হাসপাতাল',
  },
  {
    slug: 'jhalokati',
    labelEn: 'Jhalokati',
    labelBn: 'ঝালকাঠি',
    division: 'Barishal',
    isDivision: false,
    centerLat: 22.6406,
    centerLng: 90.1987,
    urlSlugsToTry: ['jhalokati', 'barisal'],
    medicalHubHintEn: 'Jhalokati Sadar Hospital',
    medicalHubHintBn: 'ঝালকাঠি সদর হাসপাতাল',
  },
  {
    slug: 'moulvibazar',
    labelEn: 'Moulvibazar',
    labelBn: 'মৌলভীবাজার',
    division: 'Sylhet',
    isDivision: false,
    centerLat: 24.4829,
    centerLng: 91.7774,
    urlSlugsToTry: ['moulvibazar', 'sylhet'],
    medicalHubHintEn: 'Moulvibazar 250-Bed Hospital',
    medicalHubHintBn: 'মৌলভীবাজার সদর হাসপাতাল',
  },
  {
    slug: 'habiganj',
    labelEn: 'Habiganj',
    labelBn: 'হবিগঞ্জ',
    division: 'Sylhet',
    isDivision: false,
    centerLat: 24.3749,
    centerLng: 91.4155,
    urlSlugsToTry: ['habiganj', 'sylhet'],
    medicalHubHintEn: 'Habiganj Medical College',
    medicalHubHintBn: 'হবিগঞ্জ মেডিকেল কলেজ',
  },
  {
    slug: 'sunamganj',
    labelEn: 'Sunamganj',
    labelBn: 'সুনামগঞ্জ',
    division: 'Sylhet',
    isDivision: false,
    centerLat: 25.0658,
    centerLng: 91.395,
    urlSlugsToTry: ['sunamganj', 'sylhet'],
    medicalHubHintEn: 'Sunamganj Medical College',
    medicalHubHintBn: 'সুনামগঞ্জ মেডিকেল কলেজ',
  },
  {
    slug: 'dinajpur',
    labelEn: 'Dinajpur',
    labelBn: 'দিনাজপুর',
    division: 'Rangpur',
    isDivision: false,
    centerLat: 25.6279,
    centerLng: 88.6332,
    urlSlugsToTry: ['dinajpur', 'rangpur'],
    medicalHubHintEn: 'Dinajpur Medical College · Medical More',
    medicalHubHintBn: 'দিনাজপুর মেডিকেল কলেজ হাসপাতাল',
  },
  {
    slug: 'nilphamari',
    labelEn: 'Nilphamari',
    labelBn: 'নীলফামারী',
    division: 'Rangpur',
    isDivision: false,
    centerLat: 25.9317,
    centerLng: 88.856,
    urlSlugsToTry: ['nilphamari', 'rangpur'],
    medicalHubHintEn: 'Nilphamari Medical College · Saidpur',
    medicalHubHintBn: 'নীলফামারী মেডিকেল কলেজ',
  },
  {
    slug: 'gaibandha',
    labelEn: 'Gaibandha',
    labelBn: 'গাইবান্ধা',
    division: 'Rangpur',
    isDivision: false,
    centerLat: 25.3288,
    centerLng: 89.5281,
    urlSlugsToTry: ['gaibandha', 'rangpur', 'bogura'],
    medicalHubHintEn: 'Gaibandha District Hospital',
    medicalHubHintBn: 'গাইবান্ধা জেলা হাসপাতাল',
  },
  {
    slug: 'kurigram',
    labelEn: 'Kurigram',
    labelBn: 'কুড়িগ্রাম',
    division: 'Rangpur',
    isDivision: false,
    centerLat: 25.8054,
    centerLng: 89.6362,
    urlSlugsToTry: ['kurigram', 'rangpur'],
    medicalHubHintEn: 'Kurigram General Hospital',
    medicalHubHintBn: 'কুড়িগ্রাম জেনারেল হাসপাতাল',
  },
  {
    slug: 'thakurgaon',
    labelEn: 'Thakurgaon',
    labelBn: 'ঠাকুরগাঁও',
    division: 'Rangpur',
    isDivision: false,
    centerLat: 26.0337,
    centerLng: 88.4617,
    urlSlugsToTry: ['thakurgaon', 'dinajpur', 'rangpur'],
    medicalHubHintEn: 'Thakurgaon 250-Bed General Hospital',
    medicalHubHintBn: 'ঠাকুরগাঁও আধুনিক সদর হাসপাতাল',
  },
  {
    slug: 'lalmonirhat',
    labelEn: 'Lalmonirhat',
    labelBn: 'লালমনিরহাট',
    division: 'Rangpur',
    isDivision: false,
    centerLat: 25.9165,
    centerLng: 89.4532,
    urlSlugsToTry: ['lalmonirhat', 'rangpur'],
    medicalHubHintEn: 'Lalmonirhat Sadar Hospital',
    medicalHubHintBn: 'লালমনিরহাট সদর হাসপাতাল',
  },
  {
    slug: 'panchagarh',
    labelEn: 'Panchagarh',
    labelBn: 'পঞ্চগড়',
    division: 'Rangpur',
    isDivision: false,
    centerLat: 26.3411,
    centerLng: 88.5542,
    urlSlugsToTry: ['panchagarh', 'dinajpur', 'rangpur'],
    medicalHubHintEn: 'Panchagarh Modern Sadar Hospital',
    medicalHubHintBn: 'পঞ্চগড় আধুনিক সদর হাসপাতাল',
  },
  {
    slug: 'jamalpur',
    labelEn: 'Jamalpur',
    labelBn: 'জামালপুর',
    division: 'Mymensingh',
    isDivision: false,
    centerLat: 24.9375,
    centerLng: 89.9378,
    urlSlugsToTry: ['jamalpur', 'mymensingh'],
    medicalHubHintEn: 'Jamalpur Medical College',
    medicalHubHintBn: 'জামালপুর মেডিকেল কলেজ হাসপাতাল',
  },
  {
    slug: 'netrokona',
    labelEn: 'Netrokona',
    labelBn: 'নেত্রকোনা',
    division: 'Mymensingh',
    isDivision: false,
    centerLat: 24.871,
    centerLng: 90.7279,
    urlSlugsToTry: ['netrokona', 'mymensingh'],
    medicalHubHintEn: 'Netrokona Medical College',
    medicalHubHintBn: 'নেত্রকোনা মেডিকেল কলেজ',
  },
  {
    slug: 'sherpur',
    labelEn: 'Sherpur',
    labelBn: 'শেরপুর',
    division: 'Mymensingh',
    isDivision: false,
    centerLat: 25.0205,
    centerLng: 90.0153,
    urlSlugsToTry: ['sherpur', 'mymensingh'],
    medicalHubHintEn: 'Sherpur District Hospital',
    medicalHubHintBn: 'শেরপুর জেলা হাসপাতাল',
  },
];

export const SPECIALTY_TO_DOCTOR_BANGLADESH_SLUG: Record<
  SpecialtyKey,
  {
    slug: string;
    titleEn: string;
    titleBn: string;
  }
> = {
  INTERNAL_MEDICINE: {
    slug: 'medicine-specialist',
    titleEn: 'Medicine Specialist',
    titleBn: 'মেডিসিন বিশেষজ্ঞ',
  },
  CARDIOLOGY: {
    slug: 'cardiologist',
    titleEn: 'Cardiologist',
    titleBn: 'হৃদরোগ বিশেষজ্ঞ (Cardiology)',
  },
  GASTROENTEROLOGY: {
    slug: 'gastroenterologist',
    titleEn: 'Gastroenterologist',
    titleBn: 'গ্যাস্ট্রোএন্টারোলজি ও লিভার বিশেষজ্ঞ',
  },
  HEPATOBILIARY_SURGERY: {
    slug: 'hepatobiliary-surgeon',
    titleEn: 'Hepatobiliary Surgeon',
    titleBn: 'হেপাটোবিলিয়ারি ও পিত্তথলি সার্জন',
  },
  HEPATOLOGY: {
    slug: 'hepatologist',
    titleEn: 'Hepatologist (Liver Specialist)',
    titleBn: 'লিভার বিশেষজ্ঞ (Hepatology)',
  },
  GENERAL_SURGERY: {
    slug: 'general-surgeon',
    titleEn: 'General & Laparoscopic Surgeon',
    titleBn: 'জেনারেল ও ল্যাপারোস্কোপিক সার্জন',
  },
  COLORECTAL_SURGERY: {
    slug: 'colorectal-surgeon',
    titleEn: 'Colorectal Surgeon',
    titleBn: 'কলোরেক্টাল ও পাইলস সার্জন',
  },
  GYNECOLOGY: {
    slug: 'gynecologist',
    titleEn: 'Gynecologist & Obstetrician',
    titleBn: 'প্রসূতি ও স্ত্রীরোগ বিশেষজ্ঞ (Gynae & Obs)',
  },
  PEDIATRICS: {
    slug: 'pediatrician',
    titleEn: 'Pediatrician (Child Specialist)',
    titleBn: 'শিশু রোগ বিশেষজ্ঞ',
  },
  ORTHOPEDICS: {
    slug: 'orthopedic-specialist',
    titleEn: 'Orthopedic Specialist & Trauma Surgeon',
    titleBn: 'হাড় ও জয়েন্ট বিশেষজ্ঞ (Orthopedics)',
  },
  ENT: {
    slug: 'otolaryngologist',
    titleEn: 'ENT (Ear, Nose & Throat) Specialist',
    titleBn: 'নাক, কান ও গলা বিশেষজ্ঞ (ENT)',
  },
  OPHTHALMOLOGY: {
    slug: 'ophthalmologist',
    titleEn: 'Ophthalmologist (Eye Specialist)',
    titleBn: 'চক্ষু বিশেষজ্ঞ',
  },
  DERMATOLOGY: {
    slug: 'dermatologist',
    titleEn: 'Dermatologist (Skin & VD)',
    titleBn: 'চর্ম ও যৌনরোগ বিশেষজ্ঞ',
  },
  NEUROMEDICINE: {
    slug: 'neurologist',
    titleEn: 'Neurologist (Neuromedicine)',
    titleBn: 'নিউরোমেডিসিন ও ব্রেইন বিশেষজ্ঞ',
  },
  NEUROSURGERY: {
    slug: 'neurosurgeon',
    titleEn: 'Neurosurgeon',
    titleBn: 'নিউরোসার্জন (ব্রেইন ও স্পাইন সার্জারি)',
  },
  NEPHROLOGY: {
    slug: 'nephrologist',
    titleEn: 'Nephrologist (Kidney Specialist)',
    titleBn: 'কিডনি রোগ বিশেষজ্ঞ (Nephrology)',
  },
  UROLOGY: {
    slug: 'urologist',
    titleEn: 'Urologist',
    titleBn: 'ইউরোলজি বিশেষজ্ঞ',
  },
  PULMONOLOGY: {
    slug: 'pulmonologist',
    titleEn: 'Pulmonologist (Chest & Asthma)',
    titleBn: 'বক্ষব্যাধি ও অ্যাজমা বিশেষজ্ঞ',
  },
  ENDOCRINOLOGY: {
    slug: 'endocrinologist',
    titleEn: 'Endocrinologist (Diabetes & Hormone)',
    titleBn: 'ডায়াবেটিস ও হরমোন বিশেষজ্ঞ',
  },
  PHYSICAL_MEDICINE: {
    slug: 'physical-medicine-specialist',
    titleEn: 'Physical Medicine & Rehabilitation',
    titleBn: 'ফিজিক্যাল মেডিসিন ও বাত-ব্যথা বিশেষজ্ঞ',
  },
  ONCOLOGY: {
    slug: 'oncologist',
    titleEn: 'Oncologist (Cancer Specialist)',
    titleBn: 'ক্যান্সার ও অনকোলজি বিশেষজ্ঞ',
  },
  PSYCHIATRY: {
    slug: 'psychiatrist',
    titleEn: 'Psychiatrist (Mental Health)',
    titleBn: 'মানসিক রোগ বিশেষজ্ঞ',
  },
  DENTISTRY: {
    slug: 'dentist',
    titleEn: 'Dental Surgeon',
    titleBn: 'ডেন্টাল সার্জন ও দন্ত বিশেষজ্ঞ',
  },
};

export function normalizeDoctorBangladeshCitySlug(
  rawCity?: string | null
): DoctorBangladeshCitySlug {
  const clean = (rawCity || '').trim().toLowerCase();
  if (!clean) return 'rajshahi';

  const exactMatch = DOCTOR_BANGLADESH_CITIES.find(
    (c) =>
      c.slug === clean ||
      c.labelEn.toLowerCase() === clean ||
      c.labelBn === clean ||
      (c.aliases && c.aliases.some((a) => a.toLowerCase() === clean))
  );
  if (exactMatch) return exactMatch.slug;

  const partialMatch = DOCTOR_BANGLADESH_CITIES.find(
    (c) =>
      clean.includes(c.slug) ||
      clean.includes(c.labelEn.toLowerCase()) ||
      clean.includes(c.labelBn) ||
      (c.aliases && c.aliases.some((a) => clean.includes(a.toLowerCase())))
  );
  if (partialMatch) return partialMatch.slug;

  return 'rajshahi';
}

export function getCityHubMetadata(
  rawCity?: string | null
): CityHubMetadata {
  const slug = normalizeDoctorBangladeshCitySlug(rawCity);
  return (
    DOCTOR_BANGLADESH_CITIES.find((c) => c.slug === slug) ||
    DOCTOR_BANGLADESH_CITIES[2]
  );
}

/**
 * Given any GPS latitude & longitude, finds the closest Bangladesh District (out of all 64 districts).
 */
export function resolveNearestDoctorBangladeshCity(
  lat: number,
  lng: number,
  divisionsOnly = false
): CityHubMetadata {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return DOCTOR_BANGLADESH_CITIES[0]; // Dhaka
  }

  const candidates = divisionsOnly
    ? DOCTOR_BANGLADESH_CITIES.filter((c) => c.isDivision)
    : DOCTOR_BANGLADESH_CITIES;

  let bestCity = candidates[0] || DOCTOR_BANGLADESH_CITIES[0];
  let minDistance = Number.POSITIVE_INFINITY;

  for (const city of candidates) {
    const d = computeHaversineDistanceMeters(
      lat,
      lng,
      city.centerLat,
      city.centerLng
    );
    if (d < minDistance) {
      minDistance = d;
      bestCity = city;
    }
  }

  return bestCity;
}

export interface DetectedUserDivisionResult {
  coords: { lat: number; lng: number };
  cityMeta: CityHubMetadata;
  areaLabelEn: string;
  areaLabelBn: string;
  source: 'gps' | 'ip' | 'fallback';
}

function isWithinBangladeshBounds(lat: number, lng: number): boolean {
  return lat >= 20.3 && lat <= 26.8 && lng >= 87.8 && lng <= 92.8;
}

/**
 * Automatically detects the user's current coordinates & resolves the matching Bangladesh District (out of 64 districts).
 * 1. Tries Browser Geolocation (high accuracy -> standard accuracy)
 * 2. Falls back to IP Geolocation + Nominatim reverse geocoding
 * 3. Resolves the closest Bangladesh District
 */
export async function detectLiveUserDivisionAndCoords(
  fallbackSlug: DoctorBangladeshCitySlug = 'dhaka',
  divisionsOnly = false
): Promise<DetectedUserDivisionResult> {
  let detectedLat: number | null = null;
  let detectedLng: number | null = null;
  let detectedAreaEn = '';
  let detectedSource: 'gps' | 'ip' | 'fallback' = 'fallback';

  // Stage 1: Browser Geolocation API
  if (typeof navigator !== 'undefined' && navigator.geolocation) {
    const getPos = (highAccuracy: boolean, timeoutMs: number) =>
      new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: highAccuracy,
          timeout: timeoutMs,
          maximumAge: 60000,
        });
      });

    try {
      const pos = await getPos(true, 3200);
      detectedLat = Number(pos.coords.latitude.toFixed(6));
      detectedLng = Number(pos.coords.longitude.toFixed(6));
      detectedSource = 'gps';
    } catch {
      try {
        const pos = await getPos(false, 2500);
        detectedLat = Number(pos.coords.latitude.toFixed(6));
        detectedLng = Number(pos.coords.longitude.toFixed(6));
        detectedSource = 'gps';
      } catch {
        // Proceed to Stage 2 (IP geolocation)
      }
    }
  }

  // Stage 2: IP-based geolocation fallback
  if (detectedLat === null || detectedLng === null) {
    try {
      const res = await fetch('https://ipwho.is/', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (
          typeof data?.latitude === 'number' &&
          typeof data?.longitude === 'number' &&
          isWithinBangladeshBounds(data.latitude, data.longitude)
        ) {
          detectedLat = Number(data.latitude.toFixed(6));
          detectedLng = Number(data.longitude.toFixed(6));
          detectedAreaEn = [data.city, data.region]
            .filter(Boolean)
            .slice(0, 2)
            .join(', ');
          detectedSource = 'ip';
        }
      }
    } catch {
      // Ignore IP lookup failure
    }
  }

  // Stage 3: Reverse geocode if we have coordinates in Bangladesh
  if (
    detectedLat !== null &&
    detectedLng !== null &&
    isWithinBangladeshBounds(detectedLat, detectedLng)
  ) {
    const nearestCity = resolveNearestDoctorBangladeshCity(
      detectedLat,
      detectedLng,
      divisionsOnly
    );

    if (!detectedAreaEn) {
      try {
        const nomRes = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${detectedLat}&lon=${detectedLng}&zoom=14&accept-language=en`,
          { headers: { Accept: 'application/json' } }
        );
        if (nomRes.ok) {
          const nomData = await nomRes.json();
          const addr = nomData?.address || {};
          const suburb =
            addr.suburb ||
            addr.neighbourhood ||
            addr.quarter ||
            addr.town ||
            addr.city_district ||
            '';
          const city =
            addr.city ||
            addr.state_district ||
            addr.county ||
            nearestCity.labelEn;
          detectedAreaEn = [suburb, city].filter(Boolean).join(', ');
        }
      } catch {
        // Ignore reverse geocode error
      }
    }

    return {
      coords: { lat: detectedLat, lng: detectedLng },
      cityMeta: nearestCity,
      areaLabelEn: detectedAreaEn || `${nearestCity.labelEn} District`,
      areaLabelBn: `${nearestCity.labelBn} জেলা`,
      source: detectedSource,
    };
  }

  // Stage 4: Fallback if browser/IP is outside Bangladesh (e.g., cloud preview server)
  const fallbackCity = getCityHubMetadata(fallbackSlug);
  return {
    coords: { lat: fallbackCity.centerLat, lng: fallbackCity.centerLng },
    cityMeta: fallbackCity,
    areaLabelEn: fallbackCity.labelEn,
    areaLabelBn: fallbackCity.labelBn,
    source: 'fallback',
  };
}

export function normalizeSpecialtyKey(rawKey?: string | null): SpecialtyKey {
  const clean = (rawKey || '').trim().toUpperCase() as SpecialtyKey;
  if (clean && SPECIALTY_TO_DOCTOR_BANGLADESH_SLUG[clean]) {
    return clean;
  }
  return 'INTERNAL_MEDICINE';
}

export function buildDoctorBangladeshSpecialtyUrls(
  specialtyKey: SpecialtyKey,
  citySlug: DoctorBangladeshCitySlug
): string[] {
  const specMeta =
    SPECIALTY_TO_DOCTOR_BANGLADESH_SLUG[specialtyKey] ||
    SPECIALTY_TO_DOCTOR_BANGLADESH_SLUG.INTERNAL_MEDICINE;
  const cityMeta = getCityHubMetadata(citySlug);
  return cityMeta.urlSlugsToTry.map(
    (uSlug) => `https://www.doctorbangladesh.com/${specMeta.slug}-${uSlug}/`
  );
}

export function buildDoctorBangladeshHospitalsUrls(
  citySlug: DoctorBangladeshCitySlug
): string[] {
  const cityMeta = getCityHubMetadata(citySlug);
  return cityMeta.urlSlugsToTry.map(
    (uSlug) => `https://www.doctorbangladesh.com/hospitals-${uSlug}/`
  );
}

export function decodeHtmlEntities(input: string): string {
  if (!input) return '';
  return input
    .replace(/&#038;|&amp;/g, '&')
    .replace(/&#8211;|&ndash;/g, '–')
    .replace(/&#8212;|&mdash;/g, '—')
    .replace(/&#8217;|&rsquo;/g, "'")
    .replace(/&#8220;|&#8221;|&ldquo;|&rdquo;|&quot;/g, '"')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripHtmlTags(input: string): string {
  if (!input) return '';
  return decodeHtmlEntities(input.replace(/<[^>]+>/g, ' '));
}

export function parseStarRatingAndReviews(blockHtml: string): {
  rating?: number;
  reviewCount?: number;
} {
  let reviewCount: number | undefined;
  const revMatch = blockHtml.match(/\((\d{1,5})\)\s*<\/span>/);
  if (revMatch) {
    reviewCount = Number.parseInt(revMatch[1], 10);
  }

  // Count full stars (`color: #ffb100;`) + fractional gradient star (`#ffb100 54%`)
  const fullStarMatches = blockHtml.match(
    /style="color:\s*#ffb100;\s*"[^>]*>&#9733;/gi
  );
  const fullStars = fullStarMatches ? fullStarMatches.length : 0;

  let fraction = 0;
  const gradMatch = blockHtml.match(
    /linear-gradient\(90deg,\s*#ffb100\s+(\d+(?:\.\d+)?)%/i
  );
  if (gradMatch) {
    fraction = Number.parseFloat(gradMatch[1]) / 100;
  }

  if (fullStars > 0 || fraction > 0) {
    const computed = Math.min(5, Math.round((fullStars + fraction) * 10) / 10);
    return {
      rating: computed > 0 ? computed : undefined,
      reviewCount,
    };
  }

  return { rating: undefined, reviewCount };
}

/**
 * Parses `<div class="doctor">` blocks from `https://www.doctorbangladesh.com/${specialtySlug}-${citySlug}/`
 */
export function parseDoctorBangladeshListingHtml(
  html: string,
  citySlug: DoctorBangladeshCitySlug,
  specialtyKey: SpecialtyKey,
  maxDoctors = 12
): SpecialistDoctorItem[] {
  if (!html) return [];

  const cityMeta = getCityHubMetadata(citySlug);
  const specMeta =
    SPECIALTY_TO_DOCTOR_BANGLADESH_SLUG[specialtyKey] ||
    SPECIALTY_TO_DOCTOR_BANGLADESH_SLUG.INTERNAL_MEDICINE;

  // Split by `<div class="doctor"` or `<li class="doctor"`
  const chunks = html.split(/<(?:div|li)\s+class=["']doctor["'][^>]*>/i).slice(1);
  const results: SpecialistDoctorItem[] = [];

  for (let i = 0; i < chunks.length && results.length < maxDoctors; i++) {
    const rawChunk = chunks[i];
    // Bound chunk up to closing doctor card or next section
    const chunk = rawChunk.slice(0, 4500);

    // Extract profile_url and doctor_name from `<h3 class="title"><a href="...">...</a></h3>`
    const titleMatch = chunk.match(
      /<h3[^>]*class=["'][^"']*title[^"']*["'][^>]*>\s*<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i
    );
    const fallbackLinkMatch =
      titleMatch ||
      chunk.match(
        /<a[^>]*href=["'](https:\/\/www\.doctorbangladesh\.com\/dr-[^"']+)["'][^>]*>([\s\S]*?)<\/a>/i
      );

    if (!fallbackLinkMatch) continue;

    const profileUrl = fallbackLinkMatch[1].trim();
    const doctorName = stripHtmlTags(fallbackLinkMatch[2]);
    if (!doctorName || doctorName.length < 3) continue;

    // Extract photo_url
    const imgMatch = chunk.match(/<img[^>]*src=["']([^"']+)["'][^>]*>/i);
    const photoUrl = imgMatch ? imgMatch[1].trim() : undefined;

    // Extract qualifications (`<li title="Degree">...</li>`)
    const degreeMatch = chunk.match(
      /<li[^>]*title=["']Degree["'][^>]*>([\s\S]*?)<\/li>/i
    );
    const qualifications = degreeMatch
      ? stripHtmlTags(degreeMatch[1])
      : 'MBBS, FCPS';

    // Extract BMDC Reg. No if explicitly present in card
    const bmdcMatch = chunk.match(
      /BMDC\s*(?:Reg\.?|Registration)?\s*(?:No\.?)?\s*[:#-]?\s*([A-Z0-9-]{3,14})/i
    );
    const bmdcRegNo = bmdcMatch ? `A-${bmdcMatch[1].replace(/^A-/i, '')}` : undefined;

    // Extract experience (`<li class="experience" ...>`)
    const expMatch = chunk.match(
      /<li[^>]*class=["'][^"']*experience[^"']*["'][^>]*>([\s\S]*?)<\/li>/i
    );
    const experienceYears = expMatch
      ? stripHtmlTags(expMatch[1]) || undefined
      : undefined;

    // Extract specialty summary (`<li class="speciality" ...>`)
    const specMatch = chunk.match(
      /<li[^>]*class=["'][^"']*speciality[^"']*["'][^>]*>([\s\S]*?)<\/li>/i
    );
    const specialtySummary = specMatch
      ? stripHtmlTags(specMatch[1])
      : specMeta.titleEn;

    // Extract designation (`<li title="Designation">...</li>`)
    const desigMatch = chunk.match(
      /<li[^>]*title=["']Designation["'][^>]*>([\s\S]*?)<\/li>/i
    );
    const designation = desigMatch
      ? stripHtmlTags(desigMatch[1])
      : 'Consultant Specialist';

    // Extract institute (`<li title="Workplace">...</li>`)
    const workplaceMatch = chunk.match(
      /<li[^>]*title=["']Workplace["'][^>]*>([\s\S]*?)<\/li>/i
    );
    let institute = `${cityMeta.labelEn} Medical College & Hospital`;
    if (workplaceMatch) {
      const firstWorkplaceLine = workplaceMatch[1].split(/<br\s*\/?>/i)[0];
      const cleanedWp = stripHtmlTags(firstWorkplaceLine);
      if (cleanedWp) {
        institute = cleanedWp;
      }
    }

    const { rating, reviewCount } = parseStarRatingAndReviews(chunk);

    const combinedDesigEn = institute
      ? `${designation} · ${institute}`
      : designation;

    results.push({
      id: `db-${citySlug}-${specialtyKey.toLowerCase()}-${i + 1}`,
      doctor_name: doctorName,
      nameEn: doctorName,
      nameBn: doctorName,
      bmdc_reg_no: bmdcRegNo,
      qualifications,
      experience_years: experienceYears,
      specialty_summary: specialtySummary,
      specialtyKey,
      specialty_key: specialtyKey,
      specialtyTitleEn: specMeta.titleEn,
      specialtyTitleBn: specMeta.titleBn,
      designation,
      institute,
      designationAndHospitalEn: combinedDesigEn,
      designationAndHospitalBn: combinedDesigEn,
      rating,
      review_count: reviewCount,
      profile_url: profileUrl,
      photo_url: photoUrl,
      chamber_name: `Verified Chamber (${cityMeta.labelEn})`,
      chamber_address: cityMeta.labelEn,
      chamberNameAndAddressEn: `${cityMeta.labelEn}`,
      chamberNameAndAddressBn: `${cityMeta.labelBn}`,
      city: cityMeta.labelEn,
      city_slug: citySlug,
      division: cityMeta.division,
      visiting_hours: 'See chamber schedule',
      visitingHoursEn: 'See chamber schedule',
      visitingHoursBn: 'চেম্বার সময়সূচী দেখুন',
      appointment_phone: '',
      serialPhone: '',
      source_url: profileUrl,
      chambers: [],
    });
  }

  return results;
}

/**
 * Extracts all "Chamber & Appointment" blocks, BMDC Reg. No, and ratings from an individual
 * doctor profile page (`https://www.doctorbangladesh.com/dr-.../`).
 */
export function parseDoctorBangladeshProfileHtml(html: string): {
  chambers: DoctorChamberEntry[];
  bmdcRegNo?: string;
  experienceYears?: string;
  rating?: number;
  reviewCount?: number;
} {
  if (!html) {
    return { chambers: [] };
  }

  const bmdcMatch = html.match(
    /BMDC\s*(?:Reg\.?|Registration)?\s*(?:No\.?)?\s*[:#-]?\s*([A-Z0-9-]{3,14})/i
  );
  const bmdcRegNo = bmdcMatch
    ? `A-${bmdcMatch[1].replace(/^A-/i, '')}`
    : undefined;

  const expMatch = html.match(
    /<li[^>]*class=["'][^"']*experience[^"']*["'][^>]*>([\s\S]*?)<\/li>/i
  );
  const expText = expMatch ? stripHtmlTags(expMatch[1]) : '';

  const { rating, reviewCount } = parseStarRatingAndReviews(html);

  // Locate the section starting at `<h2>Chamber & Appointment</h2>` or `<h2>Chamber &amp; Appointment</h2>`
  const chamberHeaderMatch = html.match(
    /<h2[^>]*>\s*Chamber\s*(?:&amp;|&)\s*Appointment\s*<\/h2>([\s\S]*?)(?:<h2|<footer|<div\s+id=["']respond)/i
  );
  const chamberSectionHtml = chamberHeaderMatch ? chamberHeaderMatch[1] : html;

  const pMatches = chamberSectionHtml.match(/<p[^>]*>([\s\S]*?)<\/p>/gi) || [];
  const chambers: DoctorChamberEntry[] = [];

  for (const pBlock of pMatches) {
    if (
      !/Address\s*:/i.test(pBlock) &&
      !/Appointment\s*:|Contact\s*(?:Number)?\s*:|tel:/i.test(pBlock)
    ) {
      continue;
    }

    // Extract clinic URL if present inside `<strong><a href="...">`
    const clinicLinkMatch = pBlock.match(
      /<a[^>]*href=["'](https:\/\/www\.doctorbangladesh\.com\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/i
    );
    const clinicUrl =
      clinicLinkMatch && !clinicLinkMatch[1].includes('tel:')
        ? clinicLinkMatch[1].trim()
        : undefined;

    // Split paragraph by `<br>`, `</br>`, `<br/>`, or newlines
    const rawLines = pBlock
      .split(/<\/?br\s*\/?>|\r?\n/i)
      .map((l) => stripHtmlTags(l))
      .filter(Boolean);

    if (rawLines.length === 0) continue;

    let chamberName = rawLines[0] || 'Consultation Chamber';
    let address = '';
    let visitingHours = '';
    let appointmentPhone = '';

    for (const line of rawLines) {
      if (/^Address\s*:/i.test(line)) {
        address = line.replace(/^Address\s*:\s*/i, '').trim();
      } else if (/^Visiting\s*Hours?\s*:/i.test(line)) {
        visitingHours = line.replace(/^Visiting\s*Hours?\s*:\s*/i, '').trim();
      } else if (/^(?:Appointment|Contact(?:\s*Number)?|Serial)\s*:/i.test(line)) {
        appointmentPhone = line
          .replace(/^(?:Appointment|Contact(?:\s*Number)?|Serial)\s*:\s*/i, '')
          .trim();
      }
    }

    // Fallback phone extraction from `<a href="tel:...">`
    if (!appointmentPhone) {
      const telMatch = pBlock.match(/href=["']tel:([^"']+)["']/i);
      if (telMatch) {
        appointmentPhone = telMatch[1].trim();
      }
    }

    if (chamberName.toLowerCase().startsWith('address:')) {
      chamberName = 'Consultation Chamber';
    }

    chambers.push({
      chamberName,
      address: address || chamberName,
      visitingHours: visitingHours || '5:00 PM – 9:00 PM (Call to confirm)',
      appointmentPhone: appointmentPhone || '',
      clinicUrl,
    });
  }

  return {
    chambers,
    bmdcRegNo,
    experienceYears: expText || undefined,
    rating,
    reviewCount,
  };
}

/**
 * Parses `https://www.doctorbangladesh.com/hospitals-${citySlug}/` HTML
 */
export function parseDoctorBangladeshHospitalsListHtml(
  html: string,
  citySlug: DoctorBangladeshCitySlug
): ClinicDirectoryItem[] {
  if (!html) return [];
  const cityMeta = getCityHubMetadata(citySlug);

  const items: ClinicDirectoryItem[] = [];
  const seenUrls = new Set<string>();

  const regex =
    /<li[^>]*class=["'][^"']*hospital-item[^"']*["'][^>]*>\s*<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>\s*<\/li>/gi;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(html)) !== null) {
    const clinicUrl = match[1].trim();
    const rawName = stripHtmlTags(match[2]);
    if (!clinicUrl || !rawName || seenUrls.has(clinicUrl)) continue;
    seenUrls.add(clinicUrl);

    items.push({
      id: `clinic-${citySlug}-${items.length + 1}`,
      name: rawName,
      city_slug: citySlug,
      city_label_en: cityMeta.labelEn,
      city_label_bn: cityMeta.labelBn,
      clinic_url: clinicUrl,
      address: `${rawName}, ${cityMeta.labelEn}`,
      contact_phone: '',
      lat: cityMeta.centerLat,
      lng: cityMeta.centerLng,
    });
  }

  return items;
}

/**
 * Parses a single clinic page on `doctorbangladesh.com` (e.g., `/popular-rajshahi-doctor-list-contact/`)
 * to extract exact Address, Contact number, and the full `doctors_roster` sitting at that clinic.
 */
export function parseDoctorBangladeshSingleClinicHtml(
  html: string,
  clinicUrl: string,
  citySlug: DoctorBangladeshCitySlug
): {
  name: string;
  address: string;
  contact_phone: string;
  doctors_roster: ClinicRosterDoctorItem[];
} {
  const cityMeta = getCityHubMetadata(citySlug);
  let name = `${cityMeta.labelEn} Diagnostic & Hospital`;
  let address = cityMeta.labelEn;
  let contactPhone = '';

  const h1Match = html.match(
    /<h1[^>]*class=["'][^"']*entry-title[^"']*["'][^>]*>([\s\S]*?)<\/h1>/i
  );
  if (h1Match) {
    name = stripHtmlTags(h1Match[1])
      .replace(/Doctor List\s*(?:&\s*Contact)?/i, '')
      .trim();
  }

  // Extract from `<h2>Address & Contact</h2>`
  const addrSectionMatch = html.match(
    /<h2[^>]*>\s*Address\s*(?:&amp;|&)\s*Contact\s*<\/h2>\s*<p[^>]*>([\s\S]*?)<\/p>/i
  );
  if (addrSectionMatch) {
    const pBlock = addrSectionMatch[1];
    const lines = pBlock
      .split(/<\/?br\s*\/?>|\r?\n/i)
      .map((l) => stripHtmlTags(l))
      .filter(Boolean);

    if (lines[0] && !/^Address\s*:/i.test(lines[0])) {
      name = lines[0];
    }
    for (const line of lines) {
      if (/^Address\s*:/i.test(line)) {
        address = line.replace(/^Address\s*:\s*/i, '').trim();
      } else if (/^(?:Contact|Appointment|Phone|Hotline)\s*:/i.test(line)) {
        contactPhone = line
          .replace(/^(?:Contact|Appointment|Phone|Hotline)\s*:\s*/i, '')
          .trim();
      }
    }
    if (!contactPhone) {
      const telMatch = pBlock.match(/href=["']tel:([^"']+)["']/i);
      if (telMatch) {
        contactPhone = telMatch[1].trim();
      }
    }
  }

  // Extract doctors sitting at this clinic (`<div class="doctor">`)
  const parsedDoctors = parseDoctorBangladeshListingHtml(
    html,
    citySlug,
    'INTERNAL_MEDICINE',
    40
  );

  const doctorsRoster: ClinicRosterDoctorItem[] = parsedDoctors.map((doc) => ({
    doctor_name: doc.doctor_name || doc.nameEn,
    qualifications: doc.qualifications,
    specialty_summary: doc.specialty_summary,
    designation: doc.designation,
    institute: doc.institute,
    experience_years: doc.experience_years,
    profile_url: doc.profile_url,
    photo_url: doc.photo_url,
  }));

  return {
    name,
    address,
    contact_phone: contactPhone,
    doctors_roster: doctorsRoster,
  };
}

export interface OsmAmenityNode {
  name: string;
  lat: number;
  lng: number;
  address?: string;
}

export function buildOverpassAmenityQuery(
  lat: number,
  lng: number,
  radiusMeters = 5000
): string {
  return `[out:json][timeout:8];(node["amenity"~"hospital|clinic|doctors"](around:${radiusMeters},${lat},${lng});way["amenity"~"hospital|clinic|doctors"](around:${radiusMeters},${lat},${lng}););out center;`;
}

export function parseOverpassResponseNodes(osmJson: any): OsmAmenityNode[] {
  if (!osmJson || !Array.isArray(osmJson.elements)) return [];
  const results: OsmAmenityNode[] = [];
  for (const el of osmJson.elements) {
    const lat =
      typeof el.lat === 'number'
        ? el.lat
        : typeof el.center?.lat === 'number'
          ? el.center.lat
          : null;
    const lng =
      typeof el.lon === 'number'
        ? el.lon
        : typeof el.center?.lon === 'number'
          ? el.center.lon
          : null;
    const name = String(
      el.tags?.['name:en'] || el.tags?.name || el.tags?.operator || ''
    ).trim();
    if (lat !== null && lng !== null && name) {
      results.push({
        name,
        lat,
        lng,
        address: el.tags?.['addr:full'] || el.tags?.['addr:street'] || undefined,
      });
    }
  }
  return results;
}

/**
 * Known medical hub neighborhood coordinates across Bangladesh's 13 major cities/divisions
 * so every chamber and diagnostic center gets realistic GPS coordinates and distance calculation.
 */
const NEIGHBORHOOD_COORDS: {
  keywords: string[];
  citySlug?: DoctorBangladeshCitySlug;
  lat: number;
  lng: number;
}[] = [
  // Rajshahi neighborhoods
  { keywords: ['laxmipur', 'লক্ষ্মীপুর', 'chowdhury tower', 'jhautola'], citySlug: 'rajshahi', lat: 24.3724, lng: 88.5838 },
  { keywords: ['medical college road', 'rmch', 'রাজশাহী মেডিকেল'], citySlug: 'rajshahi', lat: 24.3736, lng: 88.5861 },
  { keywords: ['shaheb bazar', ' সাহেব বাজার', 'zero point'], citySlug: 'rajshahi', lat: 24.3652, lng: 88.5998 },
  { keywords: ['greater road', 'kazihata', 'কাজীহাটা'], citySlug: 'rajshahi', lat: 24.3709, lng: 88.5892 },
  // Dhaka neighborhoods
  { keywords: ['dhanmondi', 'ধানমন্ডি', 'satmasjid', 'mirpur road'], citySlug: 'dhaka', lat: 23.7432, lng: 90.3782 },
  { keywords: ['green road', 'panthapath', 'পান্থপথ', 'square hospital', 'brb'], citySlug: 'dhaka', lat: 23.7528, lng: 90.3854 },
  { keywords: ['shahbag', 'bsmmu', 'pg hospital', 'dmch', 'dhaka medical'], citySlug: 'dhaka', lat: 23.7389, lng: 90.3958 },
  { keywords: ['mirpur', 'মিরপুর', 'kallyanpur', 'shyamoli', 'শ্যামলী'], citySlug: 'dhaka', lat: 23.7766, lng: 90.3654 },
  { keywords: ['uttara', 'উত্তরা'], citySlug: 'dhaka', lat: 23.8728, lng: 90.3984 },
  { keywords: ['gulshan', 'banani', 'united hospital'], citySlug: 'dhaka', lat: 23.7985, lng: 90.4148 },
  { keywords: ['bashundhara', 'evercare'], citySlug: 'dhaka', lat: 23.8103, lng: 90.4314 },
  { keywords: ['malibagh', 'mouchak', 'kakrail', 'shantinagar', 'badda'], citySlug: 'dhaka', lat: 23.7458, lng: 90.4126 },
  // Chattogram neighborhoods
  { keywords: ['panchlaish', 'পাঁচলাইশ', 'probartak', 'cmc', 'chittagong medical'], citySlug: 'chittagong', lat: 22.3612, lng: 91.8304 },
  { keywords: ['mehedibag', 'মেহেদীবাগ', 'max hospital', 'national hospital'], citySlug: 'chittagong', lat: 22.3548, lng: 91.8256 },
  { keywords: ['gec', 'o.r. nizam', 'or nizam', 'golpahar'], citySlug: 'chittagong', lat: 22.3591, lng: 91.8219 },
  { keywords: ['agrabad', 'আগ্রাবাদ'], citySlug: 'chittagong', lat: 22.3264, lng: 91.8125 },
  // Khulna neighborhoods
  { keywords: ['moylapota', 'ময়লাপোতা', 'kda avenue', 'shibbari'], citySlug: 'khulna', lat: 22.8142, lng: 89.5588 },
  { keywords: ['sonadanga', 'সোনাডাঙ্গা', 'boyra', 'khulna medical'], citySlug: 'khulna', lat: 22.8235, lng: 89.5419 },
  // Sylhet neighborhoods
  { keywords: ['subhanighat', 'সোবহানীঘাট', 'ibn sina sylhet', 'oasis'], citySlug: 'sylhet', lat: 24.8902, lng: 91.8768 },
  { keywords: ['rikabi bazar', 'রিকাবীবাজার', 'stadium market', 'osmani medical', 'kajalshah'], citySlug: 'sylhet', lat: 24.8994, lng: 91.8602 },
  { keywords: ['zindabazar', 'জিন্দাবাজার', 'mount adora', 'akhalia'], citySlug: 'sylhet', lat: 24.9045, lng: 91.8531 },
  // Rangpur neighborhoods
  { keywords: ['dhap', 'ধাপ', 'jail road', 'medical more', 'rangpur medical'], citySlug: 'rangpur', lat: 25.7634, lng: 89.2358 },
  // Barishal neighborhoods
  { keywords: ['bogra road', 'বগুড়া রোড', 'sadar road', 'band road', 'sher-e-bangla'], citySlug: 'barisal', lat: 22.7024, lng: 90.3562 },
  // Mymensingh neighborhoods
  { keywords: ['charpara', 'চরপাড়া', 'sehda', 'mymensingh medical'], citySlug: 'mymensingh', lat: 24.7465, lng: 90.4091 },
  // Cumilla neighborhoods
  { keywords: ['kandirpar', 'কান্দিরপাড়', 'racecourse', 'jhawtola', 'tomsom bridge'], citySlug: 'comilla', lat: 23.4622, lng: 91.1818 },
  // Bogura neighborhoods
  { keywords: ['sherpur road', 'শেরপুর রোড', 'thana mor', 'satmatha', 'mohammad ali'], citySlug: 'bogra', lat: 24.8468, lng: 89.3742 },
  // Narayanganj neighborhoods
  { keywords: ['chashara', 'চাষাড়া', 'bangabandhu road', 'khanpur'], citySlug: 'narayanganj', lat: 23.6226, lng: 90.4995 },
  // Pabna neighborhoods
  { keywords: ['hospital road', 'shalgaria', 'abdul hamid road'], citySlug: 'pabna', lat: 24.0072, lng: 89.2385 },
  // Kushtia neighborhoods
  { keywords: ['court para', 'hospital more', 'ns road', 'majampur'], citySlug: 'kushtia', lat: 23.9022, lng: 89.1215 },
];

function deterministicCoordinateOffset(seedText: string): {
  dLat: number;
  dLng: number;
} {
  let hash = 0;
  for (let i = 0; i < seedText.length; i++) {
    hash = (hash * 31 + seedText.charCodeAt(i)) | 0;
  }
  const norm1 = ((Math.abs(hash) % 1000) - 500) / 150000; // ~ +/- 0.0033 deg (~350m)
  const norm2 = ((Math.abs(hash >> 5) % 1000) - 500) / 150000;
  return { dLat: norm1, dLng: norm2 };
}

export function resolveLocationCoordinatesAndDistance(
  name: string,
  address: string,
  citySlug: DoctorBangladeshCitySlug,
  osmNodes: OsmAmenityNode[],
  patientLat?: number | null,
  patientLng?: number | null
): {
  lat: number;
  lng: number;
  distanceMeters?: number;
  osmMatched: boolean;
} {
  const cityMeta = getCityHubMetadata(citySlug);
  const combinedLower = `${name} ${address}`.toLowerCase();

  // 1. Check OpenStreetMap Overpass nodes for a strong token match
  const significantTokens = name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(
      (w) =>
        w.length >= 4 &&
        ![
          'hospital',
          'clinic',
          'diagnostic',
          'center',
          'centre',
          'medical',
          'general',
          'private',
          'limited',
          'rajshahi',
          'dhaka',
          'chittagong',
          'khulna',
          'sylhet',
          'rangpur',
          'barisal',
          'mymensingh',
        ].includes(w)
    );

  if (osmNodes.length > 0 && significantTokens.length > 0) {
    for (const node of osmNodes) {
      const osmNameLower = node.name.toLowerCase();
      const matched = significantTokens.some((tok) => osmNameLower.includes(tok));
      if (matched) {
        const dist =
          typeof patientLat === 'number' && typeof patientLng === 'number'
            ? computeHaversineDistanceMeters(
                patientLat,
                patientLng,
                node.lat,
                node.lng
              )
            : undefined;
        return {
          lat: node.lat,
          lng: node.lng,
          distanceMeters: dist,
          osmMatched: true,
        };
      }
    }
  }

  // 2. Check neighborhood coordinate dictionary
  let baseLat = cityMeta.centerLat;
  let baseLng = cityMeta.centerLng;
  for (const nb of NEIGHBORHOOD_COORDS) {
    if (nb.citySlug && nb.citySlug !== citySlug) continue;
    if (nb.keywords.some((kw) => combinedLower.includes(kw))) {
      baseLat = nb.lat;
      baseLng = nb.lng;
      break;
    }
  }

  const offset = deterministicCoordinateOffset(`${name}-${address}`);
  const finalLat = Number((baseLat + offset.dLat).toFixed(6));
  const finalLng = Number((baseLng + offset.dLng).toFixed(6));

  const distanceMeters =
    typeof patientLat === 'number' &&
    typeof patientLng === 'number' &&
    Number.isFinite(patientLat) &&
    Number.isFinite(patientLng)
      ? computeHaversineDistanceMeters(patientLat, patientLng, finalLat, finalLng)
      : undefined;

  return {
    lat: finalLat,
    lng: finalLng,
    distanceMeters:
      typeof distanceMeters === 'number' && Number.isFinite(distanceMeters)
        ? distanceMeters
        : undefined,
    osmMatched: false,
  };
}

/**
 * Returns the parent specialty fallback (`GENERAL_SURGERY` for surgical subspecialties,
 * `INTERNAL_MEDICINE` for medical subspecialties) when a specific `{specialtySlug}-{citySlug}`
 * page on `doctorbangladesh.com` returns 404 or zero doctors in smaller districts.
 */
export function getParentSpecialtyFallbackKey(
  specialtyKey: SpecialtyKey
): SpecialtyKey {
  const surgicalSpecialties: SpecialtyKey[] = [
    'GENERAL_SURGERY',
    'HEPATOBILIARY_SURGERY',
    'COLORECTAL_SURGERY',
    'ORTHOPEDICS',
    'ENT',
    'OPHTHALMOLOGY',
    'NEUROSURGERY',
    'UROLOGY',
    'GYNECOLOGY',
    'DENTISTRY',
  ];
  if (surgicalSpecialties.includes(specialtyKey)) {
    return 'GENERAL_SURGERY';
  }
  return 'INTERNAL_MEDICINE';
}

/**
 * Builds the multi-step fallback URL list for `doctorbangladesh.com` when a smaller district
 * returns 404 or zero doctors for `{specialtySlug}-{citySlug}`:
 * 1. Parent specialty in the same city/district (`medicine-specialist-{citySlug}` or `general-surgeon-{citySlug}`)
 * 2. Requested specialty in `dhaka` (`{specialtySlug}-dhaka`)
 */
export function buildDoctorBangladeshFallbackUrls(
  specialtyKey: SpecialtyKey,
  citySlug: DoctorBangladeshCitySlug
): {
  parentSpecialtyKey: SpecialtyKey;
  parentCityUrls: string[];
  dhakaSpecialtyUrl: string;
} {
  const parentSpecialtyKey = getParentSpecialtyFallbackKey(specialtyKey);
  const parentSpecMeta =
    SPECIALTY_TO_DOCTOR_BANGLADESH_SLUG[parentSpecialtyKey] ||
    SPECIALTY_TO_DOCTOR_BANGLADESH_SLUG.INTERNAL_MEDICINE;
  const requestedSpecMeta =
    SPECIALTY_TO_DOCTOR_BANGLADESH_SLUG[specialtyKey] ||
    SPECIALTY_TO_DOCTOR_BANGLADESH_SLUG.INTERNAL_MEDICINE;
  const cityMeta = getCityHubMetadata(citySlug);

  const parentCityUrls =
    parentSpecialtyKey !== specialtyKey
      ? cityMeta.urlSlugsToTry.map(
          (uSlug) =>
            `https://www.doctorbangladesh.com/${parentSpecMeta.slug}-${uSlug}/`
        )
      : [];

  const dhakaSpecialtyUrl = `https://www.doctorbangladesh.com/${requestedSpecMeta.slug}-dhaka/`;

  return {
    parentSpecialtyKey,
    parentCityUrls,
    dhakaSpecialtyUrl,
  };
}

