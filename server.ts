/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import path from 'path';
import fs from 'fs';
import {GoogleGenAI, Type} from '@google/genai';
import {createServer as createViteServer} from 'vite';
import dotenv from 'dotenv';
import { DatabaseState, User, SleepDiary, DailyFactors, Assessment, WellnessUsage, Journal, VitalSign, AIAdviceLog } from './src/types';

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Initialize Gemini Client safely
let ai: GoogleGenAI | null = null;
try {
  if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY') {
    ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
    console.log("Successfully initialized Gemini Client.");
  } else {
    console.log("GEMINI_API_KEY not supplied. Gemini calls will simulate responses.");
  }
} catch (error) {
  console.error("Error setting up Gemini Client:", error);
}

const DB_FILE_PATH = path.join(process.cwd(), 'sleep_data_store.json');

// Prepopulate data with realistic clinical logs for 3 patient personas to ensure beautiful dashboards
const INITIAL_DATABASE: DatabaseState = {
  users: [
    {
      patientId: "CZ-1001",
      age: 28,
      gender: "ชาย",
      birthDate: "1998-05-15",
      weight: 85,
      height: 175,
      bmi: 27.8, // Overweight
      chronicDiseases: "ภูมิแพ้อากาศ"
    },
    {
      patientId: "CZ-1002",
      age: 63,
      gender: "หญิง",
      birthDate: "1963-11-20",
      weight: 54,
      height: 158,
      bmi: 21.6, // Normal
      chronicDiseases: "ความดันโลหิตสูง"
    },
    {
      patientId: "CZ-1003",
      age: 35,
      gender: "ชาย",
      birthDate: "1991-02-10",
      weight: 68,
      height: 172,
      bmi: 23.0, // Normal
      chronicDiseases: "ไม่มี"
    }
  ],
  sleepDiary: [
    // CZ-1001: 5 days of sleep logs
    { patientId: "CZ-1001", date: "2026-06-05", bedTime: "23:45", wakeTime: "06:30", sleepDuration: 6.0, sleepEfficiency: 85.0, awakenings: 2 },
    { patientId: "CZ-1001", date: "2026-06-06", bedTime: "00:15", wakeTime: "06:00", sleepDuration: 5.2, sleepEfficiency: 79.0, awakenings: 3 },
    { patientId: "CZ-1001", date: "2026-06-07", bedTime: "01:30", wakeTime: "07:00", sleepDuration: 5.0, sleepEfficiency: 75.0, awakenings: 4 },
    { patientId: "CZ-1001", date: "2026-06-08", bedTime: "23:50", wakeTime: "06:30", sleepDuration: 6.2, sleepEfficiency: 87.0, awakenings: 1 },
    { patientId: "CZ-1001", date: "2026-06-09", bedTime: "01:10", wakeTime: "06:45", sleepDuration: 5.1, sleepEfficiency: 78.0, awakenings: 3 },

    // CZ-1002: 5 days of sleep logs
    { patientId: "CZ-1002", date: "2026-06-05", bedTime: "22:00", wakeTime: "05:15", sleepDuration: 6.5, sleepEfficiency: 88.0, awakenings: 2 },
    { patientId: "CZ-1002", date: "2026-06-06", bedTime: "22:30", wakeTime: "05:00", sleepDuration: 6.0, sleepEfficiency: 84.0, awakenings: 3 },
    { patientId: "CZ-1002", date: "2026-06-07", bedTime: "23:15", wakeTime: "06:00", sleepDuration: 6.2, sleepEfficiency: 81.0, awakenings: 4 },
    { patientId: "CZ-1002", date: "2026-06-08", bedTime: "21:45", wakeTime: "05:30", sleepDuration: 7.2, sleepEfficiency: 91.0, awakenings: 1 },
    { patientId: "CZ-1002", date: "2026-06-09", bedTime: "22:15", wakeTime: "05:00", sleepDuration: 6.1, sleepEfficiency: 85.0, awakenings: 3 },

    // CZ-1003: 5 days of sleep logs
    { patientId: "CZ-1003", date: "2026-06-05", bedTime: "23:00", wakeTime: "07:00", sleepDuration: 7.5, sleepEfficiency: 93.0, awakenings: 1 },
    { patientId: "CZ-1003", date: "2026-06-06", bedTime: "23:30", wakeTime: "07:30", sleepDuration: 7.2, sleepEfficiency: 90.0, awakenings: 1 },
    { patientId: "CZ-1003", date: "2026-06-07", bedTime: "22:30", wakeTime: "06:30", sleepDuration: 7.5, sleepEfficiency: 94.0, awakenings: 0 },
    { patientId: "CZ-1003", date: "2026-06-08", bedTime: "22:45", wakeTime: "06:45", sleepDuration: 7.5, sleepEfficiency: 94.0, awakenings: 0 },
    { patientId: "CZ-1003", date: "2026-06-09", bedTime: "23:15", wakeTime: "07:00", sleepDuration: 7.2, sleepEfficiency: 91.0, awakenings: 2 }
  ],
  dailyFactors: [
    // CZ-1001
    { patientId: "CZ-1001", date: "2026-06-05", stressScore: 7, caffeine: 3, exercise: 0, screenTime: 4.5, napDuration: 0 },
    { patientId: "CZ-1001", date: "2026-06-06", stressScore: 8, caffeine: 4, exercise: 0, screenTime: 5.0, napDuration: 30 },
    { patientId: "CZ-1001", date: "2026-06-07", stressScore: 9, caffeine: 3, exercise: 0, screenTime: 6.0, napDuration: 20 },
    { patientId: "CZ-1001", date: "2026-06-08", stressScore: 5, caffeine: 2, exercise: 30, screenTime: 2.5, napDuration: 0 },
    { patientId: "CZ-1001", date: "2026-06-09", stressScore: 8, caffeine: 4, exercise: 0, screenTime: 4.8, napDuration: 40 },

    // CZ-1002
    { patientId: "CZ-1002", date: "2026-06-05", stressScore: 4, caffeine: 1, exercise: 20, screenTime: 1.5, napDuration: 15 },
    { patientId: "CZ-1002", date: "2026-06-06", stressScore: 5, caffeine: 2, exercise: 15, screenTime: 2.0, napDuration: 20 },
    { patientId: "CZ-1002", date: "2026-06-07", stressScore: 6, caffeine: 2, exercise: 0, screenTime: 3.5, napDuration: 45 },
    { patientId: "CZ-1002", date: "2026-06-08", stressScore: 2, caffeine: 1, exercise: 30, screenTime: 1.0, napDuration: 0 },
    { patientId: "CZ-1002", date: "2026-06-09", stressScore: 5, caffeine: 3, exercise: 10, screenTime: 2.2, napDuration: 30 },

    // CZ-1003
    { patientId: "CZ-1003", date: "2026-06-05", stressScore: 3, caffeine: 1, exercise: 45, screenTime: 2.0, napDuration: 0 },
    { patientId: "CZ-1003", date: "2026-06-06", stressScore: 4, caffeine: 2, exercise: 50, screenTime: 1.8, napDuration: 0 },
    { patientId: "CZ-1003", date: "2026-06-07", stressScore: 2, caffeine: 1, exercise: 60, screenTime: 1.5, napDuration: 0 },
    { patientId: "CZ-1003", date: "2026-06-08", stressScore: 3, caffeine: 1, exercise: 40, screenTime: 2.0, napDuration: 0 },
    { patientId: "CZ-1003", date: "2026-06-09", stressScore: 4, caffeine: 1, exercise: 30, screenTime: 2.5, napDuration: 0 }
  ],
  assessments: [
    { patientId: "CZ-1001", date: "2026-06-05", isi: 16, ess: 13, stopBang: 4, riskLevel: "ปานกลาง" },
    { patientId: "CZ-1002", date: "2026-06-05", isi: 19, ess: 8, stopBang: 2, riskLevel: "เล็กน้อย" },
    { patientId: "CZ-1003", date: "2026-06-05", isi: 6, ess: 5, stopBang: 1, riskLevel: "ปกติ" }
  ],
  wellnessUsage: [
    // CZ-1001
    { patientId: "CZ-1001", date: "2026-06-05", zodiacType: "ไฟ", whiteNoise: 0, rainSound: 0, oceanSound: 0, forestSound: 0, breathingSession: 1, brainDump: 1 },
    { patientId: "CZ-1001", date: "2026-06-06", zodiacType: "ไฟ", whiteNoise: 15, rainSound: 0, oceanSound: 0, forestSound: 0, breathingSession: 0, brainDump: 1 },
    { patientId: "CZ-1001", date: "2026-06-07", zodiacType: "ไฟ", whiteNoise: 20, rainSound: 0, oceanSound: 5, forestSound: 0, breathingSession: 2, brainDump: 1 },
    { patientId: "CZ-1001", date: "2026-06-08", zodiacType: "ไฟ", whiteNoise: 0, rainSound: 0, oceanSound: 0, forestSound: 0, breathingSession: 1, brainDump: 0 },
    { patientId: "CZ-1001", date: "2026-06-09", zodiacType: "ไฟ", whiteNoise: 10, rainSound: 0, oceanSound: 0, forestSound: 0, breathingSession: 1, brainDump: 1 },

    // CZ-1002
    { patientId: "CZ-1002", date: "2026-06-05", zodiacType: "ดิน", whiteNoise: 30, rainSound: 0, oceanSound: 0, forestSound: 0, breathingSession: 1, brainDump: 0 },
    { patientId: "CZ-1002", date: "2026-06-06", zodiacType: "ดิน", whiteNoise: 45, rainSound: 0, oceanSound: 0, forestSound: 0, breathingSession: 0, brainDump: 0 },
    { patientId: "CZ-1002", date: "2026-06-07", zodiacType: "ดิน", whiteNoise: 30, rainSound: 0, oceanSound: 0, forestSound: 0, breathingSession: 1, brainDump: 1 },
    { patientId: "CZ-1002", date: "2026-06-08", zodiacType: "ดิน", whiteNoise: 20, rainSound: 0, oceanSound: 0, forestSound: 0, breathingSession: 0, brainDump: 0 },
    { patientId: "CZ-1002", date: "2026-06-09", zodiacType: "ดิน", whiteNoise: 40, rainSound: 0, oceanSound: 0, forestSound: 0, breathingSession: 1, brainDump: 0 },

    // CZ-1003
    { patientId: "CZ-1003", date: "2026-06-05", zodiacType: "น้ำ", whiteNoise: 0, rainSound: 10, oceanSound: 15, forestSound: 0, breathingSession: 0, brainDump: 0 },
    { patientId: "CZ-1003", date: "2026-06-06", zodiacType: "น้ำ", whiteNoise: 0, rainSound: 20, oceanSound: 20, forestSound: 10, breathingSession: 1, brainDump: 0 },
    { patientId: "CZ-1003", date: "2026-06-07", zodiacType: "น้ำ", whiteNoise: 0, rainSound: 0, oceanSound: 10, forestSound: 0, breathingSession: 0, brainDump: 0 },
    { patientId: "CZ-1003", date: "2026-06-08", zodiacType: "น้ำ", whiteNoise: 0, rainSound: 10, oceanSound: 10, forestSound: 0, breathingSession: 1, brainDump: 0 },
    { patientId: "CZ-1003", date: "2026-06-09", zodiacType: "น้ำ", whiteNoise: 0, rainSound: 15, oceanSound: 15, forestSound: 0, breathingSession: 0, brainDump: 0 }
  ],
  journals: [
    // CZ-1001
    { patientId: "CZ-1001", date: "2026-06-05", mood: "Stress", journalText: "วันนี้เครียดเรื่องงานมาก สมองไม่ยอมหยุดคิด พยายามข่มตานอนแล้วก็ตื่นบ่อย", voiceJournal: false, aiInsight: "จากการวิเคราะห์ความเครียดสูงสัมพันธ์กับการจดจ่อความคิด แนะนำให้ระบายความคิด Brain Dump ก่อนนอน" },
    { patientId: "CZ-1001", date: "2026-06-06", mood: "Stress", journalText: "ทำงานด่วนถึงดึก ดื่มกาแฟตอนทุ่มนึง นอนไม่หลับเลย หลับได้แปปเดียวตื่นอีก", voiceJournal: true, aiInsight: "การดื่มคาเฟอีนหลังบ่ายสองส่งผลต่อระยะเวลาและการเข้าสู่ช่วงหลับลึกอย่างเห็นได้ชัด" },
    { patientId: "CZ-1001", date: "2026-06-07", mood: "Sad", journalText: "รู้สึกเหนื่อยล้าสะสมจากหลายวันที่นอนน้อย สุขภาพเริ่มแย่ลง มีตื่นกลางดึกบ่อยมาก", voiceJournal: false, aiInsight: "สภาวะอารมณ์ดิ่งอาจเชื่อมโยงกับการอดนอนสะสม หลีกเลี่ยงการดูหน้าจอสมาร์ทโฟนก่อนนอน" },
    { patientId: "CZ-1001", date: "2026-06-08", mood: "Neutral", journalText: "หลังจากไปเตะบอลและลดการจับมือถือ รู้สึกนอนได้ลึกขึ้น ตื่นน้อยลงนิดนึง ดีกว่าวันก่อนๆ", voiceJournal: false, aiInsight: "การออกกำลังกายช่วยผ่อนคลายกล้ามเนื้อและลดความเครียดสะสมได้อย่างยอดเยี่ยม" },
    { patientId: "CZ-1001", date: "2026-06-09", mood: "Stress", journalText: "นอนไม่หลับอีกแล้ว เครียดเรื่องประชุมสัปดาห์หน้า เล่นทวิตเตอร์ในที่มืดนานเกินไป", voiceJournal: true, aiInsight: "Screen time ในที่มืดลดการผลิตสารเมลาโทนิน แนะนำให้งดใช้อุปกรณ์ก่อนนอน 1 ชั่วโมง" },

    // CZ-1002
    { patientId: "CZ-1002", date: "2026-06-05", mood: "Sad", journalText: "ตื่นมาตอนตีสองเพราะปวดฉี่และเริ่มใจสั่น นอนต่อยาวลำบาก รู้สึกอึดอัด", voiceJournal: false, aiInsight: "กลุ่มอายุสูงวัยมักพบการตื่นกลางดึกได้บ่อย พยายามลดของเหลวก่อนเข้านอน 2 ชั่วโมง" },
    { patientId: "CZ-1002", date: "2026-06-06", mood: "Neutral", journalText: "ดื่มชาช่วงบ่ายไปสองแก้ว นอนหลับยากขึ้นนิดหน่อย แต่พอลืมตามาก็สว่างแล้ว", voiceJournal: true, aiInsight: "ชาและเครื่องดื่มคาเฟอีนกระตุ้นประสาททำให้สมองสูงวัยตระหนักถึงสัญญาณรบกวนง่ายขึ้น" },
    { patientId: "CZ-1002", date: "2026-06-07", mood: "Neutral", journalText: "วันนี้ทำบุญช่วงเช้า อารมณ์แจ่มใสดี แต่มีงีบช่วงบ่ายไปเกือบชั่วโมง ตกกลางคืนเลยนอนไม่ค่อยหลับ", voiceJournal: false, aiInsight: "การงีบหลับกลางวันที่นานเกิน 30 นาทีจะรบกวน Sleep Drive หรือความง่วงในช่วงเวลากลางคืน" },
    { patientId: "CZ-1002", date: "2026-06-08", mood: "Positive", journalText: "ได้คุยกับหลานๆ นอนหลับฝันดี อุ่นใจ สบายใจขึ้นมาก ไม่ค่อยตื่นกลางดึกเลย", voiceJournal: true, aiInsight: "ความรู้สึกผ่อนคลายและอุ่นใจมีผลเชิงบวกโดยตรงต่อระบบประสาทพาราซิมพาเธติกทำให้การนอนเสถียร" },
    { patientId: "CZ-1002", date: "2026-06-09", mood: "Neutral", journalText: "รู้สึกปวดไหล่นิดหน่อยตอนนอน นอนพลิกตัวบ่อย มีเสียงรบกวนจากภายนอกค่อนข้างบ่อย", voiceJournal: false, aiInsight: "สภาวะปวดเมื่อยทางกายกระตุ้นการรับรู้เสียงรบกวน แนะนำให้เปิด White Noise เพื่อบดบังเสียงรบกวนดีขึ้น" },

    // CZ-1003
    { patientId: "CZ-1003", date: "2026-06-05", mood: "Positive", journalText: "วันนี้ซ้อมวิ่งมินิมาราธอนล้าพอดี นอนหลับรวดเดียวถึงเช้า รู้สึกสดชื่นมากๆ", voiceJournal: false, aiInsight: "การออกกำลังกายที่เหมาะสมเพิ่มอัตราส่วนการหลับลึกและเพิ่มประสิทธิภาพการฟื้นฟูของสมอง" }
  ],
  vitalSigns: [],
  aiAdviceLogs: []
};

// Ensure database file is initialized
const loadDatabase = (): DatabaseState => {
  try {
    if (fs.existsSync(DB_FILE_PATH)) {
      const data = fs.readFileSync(DB_FILE_PATH, 'utf-8');
      const parsed = JSON.parse(data);
      if (parsed) {
        if (!parsed.vitalSigns) {
          parsed.vitalSigns = [];
        }
        if (!parsed.aiAdviceLogs) {
          parsed.aiAdviceLogs = [];
        }
      }
      return parsed;
    }
  } catch (error) {
    console.error("Error loading database file, using fallback:", error);
  }
  return INITIAL_DATABASE;
};

const saveDatabase = (state: DatabaseState) => {
  try {
    fs.writeFileSync(DB_FILE_PATH, JSON.stringify(state, null, 2), 'utf-8');
  } catch (error) {
    console.error("Error saving database file:", error);
  }
};

let databaseStore = loadDatabase();
saveDatabase(databaseStore);

// Get whole store or discrete portions
app.get('/api/store', (req, res) => {
  res.json(databaseStore);
});

// Update standard sheets
app.post('/api/store/update', (req, res) => {
  try {
    const { key, value } = req.body;
    if (key in databaseStore) {
      (databaseStore as any)[key] = value;
      saveDatabase(databaseStore);
      res.json({ success: true, message: `Updated database key: ${key}` });
    } else {
      res.status(400).json({ error: `Invalid storage key: ${key}` });
    }
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Sync entire database store from client (Local Storage master)
app.post('/api/store/sync-full', (req, res) => {
  try {
    const fullState = req.body as DatabaseState;
    if (fullState && Array.isArray(fullState.users)) {
      databaseStore = fullState;
      saveDatabase(databaseStore);
      res.json({ success: true, message: "Synchronized entire database state successfully" });
    } else {
      res.status(400).json({ error: "Invalid state payload structure" });
    }
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Create/Update user
app.post('/api/store/user', (req, res) => {
  try {
    const user: User = req.body;
    const existingIndex = databaseStore.users.findIndex(u => u.patientId === user.patientId);
    if (existingIndex !== -1) {
      databaseStore.users[existingIndex] = user;
    } else {
      databaseStore.users.push(user);
    }
    saveDatabase(databaseStore);
    res.json({ success: true, user });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Delete user and associated data
app.delete('/api/store/user/:patientId', (req, res) => {
  try {
    const { patientId } = req.params;
    databaseStore.users = databaseStore.users.filter(u => u.patientId !== patientId);
    databaseStore.sleepDiary = databaseStore.sleepDiary.filter(d => d.patientId !== patientId);
    databaseStore.dailyFactors = databaseStore.dailyFactors.filter(f => f.patientId !== patientId);
    databaseStore.assessments = databaseStore.assessments.filter(a => a.patientId !== patientId);
    databaseStore.wellnessUsage = databaseStore.wellnessUsage.filter(w => w.patientId !== patientId);
    databaseStore.journals = databaseStore.journals.filter(j => j.patientId !== patientId);
    if (databaseStore.vitalSigns) {
      databaseStore.vitalSigns = databaseStore.vitalSigns.filter(v => v.patientId !== patientId);
    }
    saveDatabase(databaseStore);
    res.json({ success: true, message: `Deleted user and assoc data: ${patientId}` });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Helper function to run clinical rule-making on Patient Health & Habits
function runRuleBasedHealthAnalysis(patientId: string): AIAdviceLog[] {
  const vitals = (databaseStore.vitalSigns || []).filter(v => v.patientId === patientId).sort((a,b) => a.date.localeCompare(b.date));
  const diaries = (databaseStore.sleepDiary || []).filter(d => d.patientId === patientId).sort((a,b) => a.date.localeCompare(b.date));
  const factors = (databaseStore.dailyFactors || []).filter(f => f.patientId === patientId).sort((a,b) => a.date.localeCompare(b.date));

  const newLogs: AIAdviceLog[] = [];

  // 1. Analyze Vitals
  if (vitals.length > 0) {
    const latest = vitals[vitals.length - 1];
    let bpAbnormal = (latest.systolic >= 140 || latest.systolic < 90 || latest.diastolic >= 90 || latest.diastolic < 60);
    let sugarAbnormal = (latest.bloodSugar > 100 || latest.bloodSugar < 70);
    let cholAbnormal = (latest.cholesterol >= 200);

    if (bpAbnormal) {
      newLogs.push({
        id: `adv-bp-${latest.date}-${Date.now()}`,
        patientId,
        date: latest.date,
        type: 'vital',
        title: '⚠️ แจ้งเตือน: ค่าความดันโลหิตปกติไม่อยู่ในเกณฑ์มาตรฐาน',
        category: 'warning_alert',
        severity: 'warning',
        metricDetails: `ความดันโลหิต: ${latest.systolic}/${latest.diastolic} mmHg`,
        adviceText: `ค่าความดันโลหิตล่าสุดของคุณอยู่ที่ ${latest.systolic}/${latest.diastolic} mmHg ซึ่งไม่อยู่ในเกณฑ์เหมาะสมเพื่อสุขภาพหัวใจที่ดี (<120/80 mmHg) กรุณาจำกัดโซเดียม เลี่ยงของเค็ม คุมอารมณ์ และงดสูบบุหรี่หรือสารกระตุ้นชั่วคราว`,
        createdAt: new Date().toISOString()
      });
    }

    if (sugarAbnormal) {
      const condition = latest.bloodSugar >= 126 ? 'เข้าข่ายความเสี่ยงเบาหวานปานกลางถึงสูง' : 'เริ่มสูงกว่าปกติชั่วคราว';
      newLogs.push({
        id: `adv-sugar-${latest.date}-${Date.now()}`,
        patientId,
        date: latest.date,
        type: 'vital',
        title: '⚠️ แจ้งเตือน: ระดับน้ำตาลในเลือดนอกเกณฑ์ปกติ',
        category: 'warning_alert',
        severity: 'warning',
        metricDetails: `น้ำตาลในเลือด: ${latest.bloodSugar} mg/dL`,
        adviceText: `ระดับน้ำตาลในเลือดล่าสุดของคุณอยู่ที่ ${latest.bloodSugar} mg/dL ซึ่งสูงกว่าเกณฑ์ทั่วไป (เกณฑ์ปกติกระเพาะว่าง: 70-100 mg/dL) มีลักษณะ${condition} แนะนำให้หลีกเลี่ยงน้ำหวาน ของเชื่อม แป้งขัดขาว และเน้นการดื่มน้ำเปล่าให้มากขึ้นเพื่อปรับความเข้มข้นทางสรีรวิทยา`,
        createdAt: new Date().toISOString()
      });
    }

    if (cholAbnormal) {
      newLogs.push({
        id: `adv-chol-${latest.date}-${Date.now()}`,
        patientId,
        date: latest.date,
        type: 'vital',
        title: '⚠️ แจ้งเตือน: ค่าคอเลสเตอรอลในเลือดสูงกว่าระดับปกติ',
        category: 'warning_alert',
        severity: 'warning',
        metricDetails: `คอเลสเตอรอลรวม: ${latest.cholesterol} mg/dL`,
        adviceText: `ไขมันคอเลสเตอรอลรวมล่าสุดสะสมอยู่ที่ ${latest.cholesterol} mg/dL ซึ่งสูงกว่าค่าเหมาะสม (<200 mg/dL) แนะนำให้ปรับพฤติกรรมด่วนโดยเลี่ยงอาหารที่มีไขมันอิ่มตัวสูง แกงกะทิ ของทอด และทดแทนด้วยกากใยผักผลไม้ดิบหรือน้ำมันปลาธรรมชาติ`,
        createdAt: new Date().toISOString()
      });
    }

    // Checking Consecutive Abnormal Days (e.g. 2+ logs)
    if (vitals.length >= 2) {
      const recentVitals = vitals.slice(-3);
      const bpContinuous = recentVitals.every(v => v.systolic >= 140 || v.diastolic >= 90);
      const sugarContinuous = recentVitals.every(v => v.bloodSugar > 100);
      const cholContinuous = recentVitals.every(v => v.cholesterol >= 200);

      if (bpContinuous) {
        newLogs.push({
          id: `adv-bp-consec-${latest.date}-${Date.now()}`,
          patientId,
          date: latest.date,
          type: 'vital',
          title: '🩺 คำแนะนำทางการแพทย์: ตรวจพบภาวะความดันโลหิตสูงติดต่อกันต่อเนื่อง',
          category: 'clinical_guidance',
          severity: 'clinical',
          metricDetails: `ความดันตัวบน/ตัวล่างเกินมาตรฐานสะสมติดต่อกันหลายวัน`,
          adviceText: `[คำแนะนำทางการแพทย์คลินิก] ตรวจพบค่านัยหลักความดันโลหิตสูงสะสมต่อเนื่อง ${recentVitals.length} วันตรวจบันทึก ซึ่งอาจชี้ชัดถึงภาวะโรคความดันโลหิตสูงถาวร (Clinical Hypertension) ซึ่งส่งผลกระทบสะสมต่อระบบไหลเวียนโลหิตและหลอดเลือดหัวใจ แนะนำให้คุณงดเกลือ/โซเดียมเด็ดขาด ทำอารมณ์ให้ผ่อนคลาย พักผ่อนให้พอ และควรเข้าพบอายุรแพทย์เพื่อรับการประเมินทางคลินิกอย่างละเอียด`,
          createdAt: new Date().toISOString()
        });
      }

      if (sugarContinuous) {
        newLogs.push({
          id: `adv-sugar-consec-${latest.date}-${Date.now()}`,
          patientId,
          date: latest.date,
          type: 'vital',
          title: '🩺 คำแนะนำทางการแพทย์: ตรวจพบระดับน้ำตาลในเลือดสูงสะสมต่อเนื่องข้ามวัน',
          category: 'clinical_guidance',
          severity: 'clinical',
          metricDetails: `น้ำตาลในเลือดเกิน 100 mg/dL สะสมติดต่อกันหลายวัน`,
          adviceText: `[คำแนะนำทางการแพทย์คลินิก] พบบันทึกน้ำตาลในโลหิตสูงเกินเกณฑ์ 100 mg/dL ติดต่อกันต่อเนื่อง มีความเสี่ยงต่อภาวะต้านอินซูลินและโรคเบาหวาน แนะนำให้ออกกำลังกายประเภทคาร์ดิโอ (เช่น เดินเร็ว) 15-20 นาทีหลังอาหารหลัก ลดแป้งและสารเพิ่มความหวานเชิงเดี่ยวทุกชนิด และสลักตารางเพื่อเข้าพบแพทย์รับการตรวจค่าน้ำตาลสะสม (HbA1c) เพิ่มความปลอดภัยสูงสุดครับ`,
          createdAt: new Date().toISOString()
        });
      }

      if (cholContinuous) {
        newLogs.push({
          id: `adv-chol-consec-${latest.date}-${Date.now()}`,
          patientId,
          date: latest.date,
          type: 'vital',
          title: '🩺 คำแนะนำทางการแพทย์: ตรวจพบความเสี่ยงภาวะไขมันอุดตันและคอเลสเตอรอลสูงสะสม',
          category: 'clinical_guidance',
          severity: 'clinical',
          metricDetails: `คอเลสเตอรอลรวมเกิน 200 mg/dL สะสมติดต่อกันหลายวัน`,
          adviceText: `[คำแนะนำทางการแพทย์คลินิก] ตรวจพบระดับคอเลสเตอรอลในเลือดรวมสูงต่อเนื่องสะสม มีแนวโน้มเพิ่มระดับตะกอนสะสมในผนังหลอดเลือดแดง แนะนำหันมารับประทานกรดไขมันดีโอเมก้า 3 (จากปลา ทู ผักกาดหอม) เมล็ดแฟลกซ์ คุมแคลอรี่รวม และปรึกษาแพทย์ตรวจเช็คไขมันความหนาแน่นต่ำ (LDL) เพื่อพยากรณ์โรคหลอดเลือดสะสม`,
          createdAt: new Date().toISOString()
        });
      }
    }
  }

  // 2. Analyze Sleep and Behavior Trends
  if (diaries.length > 0) {
    const latestDiary = diaries[diaries.length - 1];
    const latestFactor = factors.find(f => f.date === latestDiary.date) || factors[factors.length - 1];

    let shortSleep = latestDiary.sleepDuration < 6;
    let longSleep = latestDiary.sleepDuration > 9;
    let lowEfficiency = latestDiary.sleepEfficiency < 85;
    let highStress = latestFactor ? latestFactor.stressScore >= 7 : false;
    let highScreenTime = latestFactor ? latestFactor.screenTime >= 4 : false;
    let highCaffeine = latestFactor ? latestFactor.caffeine >= 3 : false;

    if (shortSleep) {
      newLogs.push({
        id: `adv-shortsleep-${latestDiary.date}-${Date.now()}`,
        patientId,
        date: latestDiary.date,
        type: 'tracking',
        title: '⚠️ เฝ้าระวัง: ชั่วโมงการนอนน้อยกว่าความต้องการพื้นฐานขั้นต่ำ',
        category: 'warning_alert',
        severity: 'warning',
        metricDetails: `เวลานอนหลับ: ${latestDiary.sleepDuration} ชั่วโมง (ต่ำกว่าเกณฑ์ 6-8 ชม.)`,
        adviceText: `ชั่วโมงนอนหลับต่ำเกินไป อาจทำให้ร่างกายหลั่งฮอร์โมนกระตุ้นเครียดคอร์ติซอลคั่งค้าง มีอัตราเสถียรภาพอารมณ์ต่ำ แนะนำให้เข้านอนเร็วขึ้นเพื่อทดแทนช่วงเวลา และงดกิจกรรมกระตุ้นสายตา`,
        createdAt: new Date().toISOString()
      });
    }

    if (lowEfficiency) {
      newLogs.push({
        id: `adv-loweff-${latestDiary.date}-${Date.now()}`,
        patientId,
        date: latestDiary.date,
        type: 'tracking',
        title: '⚠️ เฝ้าระวัง: ประสิทธิภาพการนอนหลับเฉลี่ยลดต่ำผิดสังเกต',
        category: 'warning_alert',
        severity: 'warning',
        metricDetails: `ประสิทธิภาพการนอนหลับ: ${latestDiary.sleepEfficiency}% (ปกติควร >85%)`,
        adviceText: `ประสิทธิภาพต่ำสะท้อนถึงการสะดุ้งตื่นกลืนตื้น หรือมีเวลาตื่นแช่คาตัว แนะนำให้งดน้ำก่อนนอน 2 ชั่วโมง ปรับตำแหน่งหมอนหนุนไม่ให้หงายเงยเกินไป และใช้เสียงดนตรีบำบัดกลบเสียงรบกวนภายนอก`,
        createdAt: new Date().toISOString()
      });
    }

    if (highStress) {
      newLogs.push({
        id: `adv-stress-${latestDiary.date}-${Date.now()}`,
        patientId,
        date: latestDiary.date,
        type: 'tracking',
        title: '📈 สรุปแนวโน้ม: ปัญหาร่างกายตื่นตัวจากระดับความเครียดในเกณฑ์เร่งร้อน',
        category: 'warning_alert',
        severity: 'warning',
        metricDetails: `ดัชนีแรงกดดันประสาท: ${latestFactor.stressScore}/10`,
        adviceText: `ตรวจพบค่าความเครียดสะสมเด่นชัดชั่ววัน แนะนำให้กระตุ้นวงจรผ่อนคลายเวกัสระบบพาราซิมพาเธติก โดยฝึกเกร็ง-เหยียดกล้ามเนื้อ หรือใช้วิธี Zodiac Sleep Sync ประจำวัน นาน 5-10 นาทีก่อนนอนด้วยระบบ Cozmos`,
        createdAt: new Date().toISOString()
      });
    }

    // Checking Consecutive Behavioral Trends over last 3 days
    if (diaries.length >= 2) {
      const recentSleep = diaries.slice(-3);
      const isConsecSleepDeprived = recentSleep.every(s => s.sleepDuration < 6);
      const isConsecStressGroup = factors.slice(-3).every(f => f.stressScore >= 6);

      if (isConsecSleepDeprived) {
        newLogs.push({
          id: `adv-tracking-consec-${latestDiary.date}-${Date.now()}`,
          patientId,
          date: latestDiary.date,
          type: 'tracking',
          title: '🩺 คำแนะนำสุขภาพและการปรับพฤติกรรม: ตรวจพบภาวะอดนอนสะสมและนอนติดขัดสะสม',
          category: 'clinical_guidance',
          severity: 'clinical',
          metricDetails: `นอนต่ำกว่า 6 ชั่วโมงสะสมต่อเนื่องติดต่อกันหลายวัน`,
          adviceText: `[คำแนะนำการปรับตัวพฤติกรรมสะสม] ระบบพบว่าคุณมีลักษณะการนอนไม่พอสะสมติดต่อกันหลายวัน ซึ่งส่งผลอย่างมีนัยสำคัญต่อสมองส่วนหน้าชะลอการตอบสนอง ฮอร์โมนเบาหวล และความต้านทานภูมิคุ้มกันร่างกายลดลง แนะนำให้แก้ปัญหาด่วนโดยตั้งโปรแกรม Sleep Buffer Zone: งดใช้โทรศัพท์ในท่อนอนอย่างต่ำ 1 ชม. ปิดสวิตช์อุปกรณ์ไฟส่อง ปรับแอร์ที่ 25 องศา และดื่มนมจืดอุ่นๆ เล็กน้อยเพื่อให้สมดุลทริปโตเฟนทำงานสมบูรณ์`,
          createdAt: new Date().toISOString()
        });
      }
    }
  }

  return newLogs;
}

// Log sleep diary & factors together
app.post('/api/store/log-daily', (req, res) => {
  try {
    const { diary, factors, wellness, journal, vital } = req.body;
    
    // Add or update sleep diary
    if (diary) {
      const idx = databaseStore.sleepDiary.findIndex(d => d.patientId === diary.patientId && d.date === diary.date);
      if (idx !== -1) databaseStore.sleepDiary[idx] = diary;
      else databaseStore.sleepDiary.push(diary);
    }

    // Add or update daily factors
    if (factors) {
      const idx = databaseStore.dailyFactors.findIndex(f => f.patientId === factors.patientId && f.date === factors.date);
      if (idx !== -1) databaseStore.dailyFactors[idx] = factors;
      else databaseStore.dailyFactors.push(factors);
    }

    // Add or update assessment
    if (req.body.assessment) {
      const ass = req.body.assessment;
      const idx = databaseStore.assessments.findIndex(a => a.patientId === ass.patientId && a.date === ass.date);
      if (idx !== -1) databaseStore.assessments[idx] = ass;
      else databaseStore.assessments.push(ass);
    }

    // Add or update wellness usage
    if (wellness) {
      const idx = databaseStore.wellnessUsage.findIndex(w => w.patientId === wellness.patientId && w.date === wellness.date);
      if (idx !== -1) databaseStore.wellnessUsage[idx] = wellness;
      else databaseStore.wellnessUsage.push(wellness);
    }

    // Add or update journals
    if (journal) {
      const idx = databaseStore.journals.findIndex(j => j.patientId === journal.patientId && j.date === journal.date);
      if (idx !== -1) databaseStore.journals[idx] = journal;
      else databaseStore.journals.push(journal);
    }

    // Add or update vital signs
    if (vital) {
      if (!databaseStore.vitalSigns) {
        databaseStore.vitalSigns = [];
      }
      const idx = databaseStore.vitalSigns.findIndex(v => v.patientId === vital.patientId && v.date === vital.date);
      if (idx !== -1) databaseStore.vitalSigns[idx] = vital;
      else databaseStore.vitalSigns.push(vital);
    }

    // Run rules engine check and automatically logs generated warnings into database Store
    const activePatientId = diary?.patientId || factors?.patientId || vital?.patientId || req.body.assessment?.patientId || wellness?.patientId || journal?.patientId;
    if (activePatientId) {
      const analysisLogs = runRuleBasedHealthAnalysis(activePatientId);
      if (!databaseStore.aiAdviceLogs) {
        databaseStore.aiAdviceLogs = [];
      }
      for (const log of analysisLogs) {
        const dup = databaseStore.aiAdviceLogs.some(existing => 
          existing.patientId === log.patientId && 
          existing.date === log.date && 
          existing.title === log.title
        );
        if (!dup) {
          databaseStore.aiAdviceLogs.push(log);
        }
      }
    }

    saveDatabase(databaseStore);
    res.json({ success: true, state: databaseStore });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Gemini AI Mood Analysis and Insight generation
app.post('/api/gemini/analyze-journal', async (req, res) => {
  const { journalText, dailyFactorsText } = req.body;
  
  if (!journalText) {
    return res.status(400).json({ error: "No journal context provided" });
  }

  // Fallback dynamic generator if API client isn't active
  const runFallbackSimulation = () => {
    const textLower = journalText.toLowerCase();
    let mood: 'Positive' | 'Neutral' | 'Sad' | 'Stress' = 'Neutral';
    let aiInsight = 'จากการสัมภาษณ์อารมณ์ของคุณอยู่ในเกณฑ์ดี ควรรักษาสุขอนามัยที่ดีต่อไป';

    if (textLower.includes('เครียด') || textLower.includes('กังวล') || textLower.includes('งาน') || textLower.includes('หลับยาก') || textLower.includes('stress') || textLower.includes('worry')) {
      mood = 'Stress';
      aiInsight = 'อารมณ์สัญจรไปอยู่ที่ความตึงเครียด แนะนำการฝึกหายใจ Box Breathing 4-4-4-4 เพื่อปรับระดับความนิ่งของอัตราการเต้นของใจก่อนนอน ร่วมกับการระบายความคิด Brain Dump ครับ';
    } else if (textLower.includes('เศร้า') || textLower.includes('ท้อ') || textLower.includes('เหนื่อย') || textLower.includes('แย่') || textLower.includes('sad') || textLower.includes('depressed')) {
      mood = 'Sad';
      aiInsight = 'พบความรู้สึกหม่นหมองและความรู้สึกเหนื่อยล้าสะสม การนอนไม่หลับสะสมอาจรบกวนสารเคมีแห่งความสุขในสมอง ลองปรับเวลาฟังเสียงโอบอุ้มของธรรมชาติฝนตกหรือคลื่นทะเล และรักษาเวลาเข้านอนให้มั่นคง';
    } else if (textLower.includes('ดี') || textLower.includes('สดชื่น') || textLower.includes('สุข') || textLower.includes('ออกกำลัง') || textLower.includes('happy') || textLower.includes('good')) {
      mood = 'Positive';
      aiInsight = 'ยอดเยี่ยมเลยครับ! การนอนหลับที่เชื่อมโยงกับสภาวะอารมณ์บวกและความสุขจะช่วยฟื้นฟูร่างกายได้ดีขึ้น การออกกำลังกายสม่ำเสมอเป็นตัวเร่งให้การนอนหลับมีเสถียรภาพและเปี่ยมพลัง';
    } else {
      mood = 'Neutral';
      aiInsight = 'สภาวะอารมณ์ปกติและสมดุล เพื่อการนอนที่มีรสนิยมล้ำลึก แนะนำให้นอนในห้องมืดที่เย็นสบาย (ประมาณ 25 องศาเซลเซียส) และหลีกเลี่ยงแสงสีฟ้าจากสกรีนก่อนนอนอย่างน้อย 30 นาที';
    }

    if (dailyFactorsText) {
      aiInsight += ` (วิเคราะห์เปรียบเทียบปัจจัยพฤติกรรม: ${dailyFactorsText})`;
    }

    return { mood, aiInsight };
  };

  if (!ai) {
    console.log("Gemini client not initialized, running simulated local analysis.");
    return res.json(runFallbackSimulation());
  }

  try {
    const prompt = `ช่วยวิเคราะห์อารมณ์และให้ความเห็นเชิงลึกเกี่ยวกับการนอน (Sleep Insight) เป็นภาษาไทยอย่างสว่างอบอุ่นและเข้าใจง่าย (โทนเป็นกันเอง ไม่เป็นราชการหรือวิชาการจนเกินไป) จากบันทึกไดอารี่การนอนดังต่อไปนี้:
บันทึกผู้ใช้: "${journalText}"
${dailyFactorsText ? `ข้อมูลเสริมวิถีชีวิต: ${dailyFactorsText}` : ''}

ความต้องการผลลัพธ์เป็น JSON เท่านั้นที่มีโครงสร้างตรงนี้:
{
  "mood": "หนึ่งในสี่คำนี้เท่านั้น: Positive, Neutral, Sad, Stress",
  "aiInsight": "ความเห็นเชิงลึกและการแนะนำช่วยเหลือสั้นๆ อบอุ่น 2-3 ประโยคในภาษาไทย"
}`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            mood: {
              type: Type.STRING,
              description: "The identified mood: Positive, Neutral, Sad, or Stress"
            },
            aiInsight: {
              type: Type.STRING,
              description: "A kind, warm, helpful Thai sentence summarizing sleep guidance"
            }
          },
          required: ["mood", "aiInsight"]
        }
      }
    });

    let cleanedText = (response.text || '{}').trim();
    if (cleanedText.includes('```json')) {
      cleanedText = cleanedText.split('```json')[1].split('```')[0].trim();
    } else if (cleanedText.includes('```')) {
      cleanedText = cleanedText.split('```')[1].split('```')[0].trim();
    }

    const parsedData = JSON.parse(cleanedText);
    console.log("Gemini API parsed analysis output:", parsedData);
    res.json({
      mood: parsedData.mood || 'Neutral',
      aiInsight: parsedData.aiInsight || 'จากการประเมินเบื้องต้น แนะนำให้จัดสิ่งแวดล้อมที่เงียบสงบ หลีกเลี่ยงหน้าจอ 1 ชั่วโมงก่อนนอน และฝึกควบคุมลมหายใจสม่ำเสมอ'
    });
  } catch (err: any) {
    console.error("Gemini runtime error, executing fallback simulation.", err);
    res.json(runFallbackSimulation());
  }
});

// Gemini AI Sleep Screening Advisor
app.post('/api/gemini/analyze-screening', async (req, res) => {
  const { patientId, isi, ess, stopBang, riskLevel, isiAnswers, essAnswers, stopBangAnswers } = req.body;

  const formatIsiDetail = () => {
    if (!isiAnswers || !isiAnswers.length) return "ไม่มีข้อมูลคำตอบแยกรายข้อ";
    const questions = [
      "การหลับยาก (Sleep Onset Latency)",
      "การตื่นกลางดึก (WASO)",
      "การตื่นเช้ามืด (Early Morning Awakening)",
      "ความพึงพอใจต่อการนอนหลับโดยรวม",
      "การรบกวนประสิทธิภาพการใช้ชีวิตกลางวัน",
      "ความวิตกกังวลสะสมในสภาวะการนอนหลับ",
      "คนรอบข้างสังเกตเห็นปัญหาในการนอน"
    ];
    return isiAnswers.map((val: number, i: number) => {
      const scaleText = ["ไม่มีปัญหา (0)", "ระดับเล็กน้อย (1)", "ระดับปานกลาง (2)", "ระดับรุนแรง (3)", "ระดับรุนแรงมากที่สุด (4)"];
      return `- ${questions[i]}: ${scaleText[val] || val}`;
    }).join("\n");
  };

  const formatEssDetail = () => {
    if (!essAnswers || !essAnswers.length) return "ไม่มีข้อมูลคำตอบแยกรายข้อ";
    const questions = [
      "นั่งอ่านหนังสือเงียบๆ ในห้องส่วนตัว",
      "นั่งดูโทรทัศน์ หรือภาพยนตร์ยาวๆ",
      "นั่งเฉยๆ ในสถานที่สาธารณะ (เช่น ห้องประชุม)",
      "นั่งโดยสารในรถยนต์ นั่งเฉยๆ เป็นเวลา 1 ชั่วโมง",
      "นอนราบเพื่อพักผ่อนในเวลากลางวัน หรือบ่าย",
      "นั่งพูดคุยสนทนากับเพื่อนหรือครอบครัว",
      "นั่งอยู่อย่างเงียบสงบหลังจากรับประทานอาหารกลางวัน (ไม่มีแอลกอฮอล์)",
      "นั่งอยู่ในรถยนต์ขณะที่จราจรติดขัดหรือหยุดรอสัญญาณไฟ"
    ];
    return essAnswers.map((val: number, i: number) => {
      const scaleText = ["ไม่มีโอกาสง่วง (0)", "โอกาสง่วงเล็กน้อย (1)", "โอกาสง่วงปานกลาง (2)", "โอกาสง่วงสูงมาก (3)"];
      return `- สถานการณ์ [${questions[i]}]: ${scaleText[val] || val}`;
    }).join("\n");
  };

  const formatStopBangDetail = () => {
    if (!stopBangAnswers || !stopBangAnswers.length) return "ไม่มีข้อมูลคำตอบแยกรายข้อ";
    const questions = [
      "นอนกรนเสียงดังกระแทก (Snoring)",
      "รู้สึกหมดพลัง เหนื่อยล้าสะสม หรือร่วงง่วงระหว่างวันบ่อยๆ (Tired)",
      "มีผู้สังเกตเห็นว่าหยุดหายใจ หรือสะดุ้งเฮือกกลางดึก (Observed apnea)",
      "มีภาวะความดันโลหิตสูง หรือต้องกินยาควบคุมอยู่ (Pressure)",
      "ดัชนีมวลกาย BMI เกิน 35 (BMI)",
      "อายุ 50 ปีบริบูรณ์ขึ้นไป (Age)",
      "รอบลำคอใหญ่ (ชายรอบคอ >= 43 ซม., หญิง >= 40 ซม.) (Neck)",
      "เพศสรีระชาย (Gender)"
    ];
    return stopBangAnswers.map((val: number, i: number) => {
      return `- ${questions[i]}: ${val === 1 ? 'ใช่ (มีสัญญานเสี่ยง)' : 'ไม่ใช่'}`;
    }).join("\n");
  };

  const runFallbackSimulation = () => {
    let advice = `### 🩺 บทสรุปผลการประเมินและการแนะแนวเฉพาะข้อสำหรับคุณ (${patientId})\n\n`;
    advice += `#### 1. คะแนนสุทธิรวม\n`;
    advice += `* **ดัชนีอาการนอนไม่หลับ (ISI):** **${isi}** คะแนน (${isi <= 7 ? 'ปกติ' : isi <= 14 ? 'เริ่มต้นรบกวนบางคืน' : isi <= 21 ? 'ระดับปานกลาง' : 'รุนแรงสูง'})\n`;
    advice += `* **ความง่วงกลางวันสะสม (ESS):** **${ess}** คะแนน (${ess <= 9 ? 'ปกติ' : 'ง่วงนอนในระดับล่อแหลม เสี่ยงหนี้การนอนลึก'})\n`;
    advice += `* **ความเสี่ยงกายภาพหยุดหายใจ (STOP-BANG):** **${stopBang}** คะแนน (ระเบียบความเสี่ยงภาพรวม: **${riskLevel}**)\n\n`;

    advice += `#### 2. ผลการประเมินคำตอบแต่ละข้อและแนวทางแก้ไข (Tailored Item Evaluation)\n`;

    // ISI items
    if (isiAnswers && isiAnswers.length) {
      advice += `##### [ชุดภาวะตื่นตัวและการนอนไม่หลับ (ISI Analysis)]\n`;
      let flaggedIsi = false;
      if (isiAnswers[0] >= 2) {
        advice += `* **ปัญหากล่อมตัวเองหลากเข้านอนช้า (หลับยาก):** คุณมีอาการหลับยากสะสม แนะนำให้บังคับใช้กฎ **CBT-I Stimulus Control** หากล้มตัว 20 นาทียังไม่นอน ให้รีบก้าวออกจากเตียงทันทีเพื่อปรับสมดุลสมองไม่ให้ดื้อยาธรรมชาติ\n`;
        flaggedIsi = true;
      }
      if (isiAnswers[1] >= 2) {
        advice += `* **อาการตื่นสว่างสะดุ้งถี่กลางคืน:** คุณมีปัญหาการนอนไม่ต่อเนื่อง แนะนำให้คุมเสถียรภาพอุณหภูมิห้องนอนที่ 24-25 องศาเซลเซียส งดของเหลวก่อนนอน 2.5 ชั่วโมง และลดอุณหภูมิแกนกายด้วยอาบน้ำอุ่นก่อนนอน 90 นาที\n`;
        flaggedIsi = true;
      }
      if (isiAnswers[2] >= 2) {
        advice += `* **การสะดุ้งเฮือกตื่นเช้ามืดก่อนเวลาเดิม:** อาจสัมพันธ์กับนาฬิกาชีวิตเหวี่ยง แนะนำให้หลีกเลี่ยงการเปิดสกรีนมือถือเช็กเมลหรือแชทเด็ดขาดเมื่อลืมตา ให้รอผ่อนคลายในห้องมืดจนตะวันฉายแสงธรรมชาติเพื่อให้ระดับเมลาโทนินหมุนเวียนปกติ\n`;
        flaggedIsi = true;
      }
      if (isiAnswers[5] >= 2) {
        advice += `* **สภาวะจิตใจคิดกังวลฟุ้งซ่านรบกวนก่อนนอน:** แนะนำบำบัดด้วยการเขียน **Brain Dump** (สมุดบันทึกสลัดอารมณ์เปลือยใจระบายความกังวล) 15 นาทีก่อนนอน ผสานเสียงคลื่น Zodiac เพื่อตัดสัญญาณรบกวนคอร์เท็กซ์\n`;
        flaggedIsi = true;
      }
      if (!flaggedIsi) {
        advice += `* สภาพจิตใจและแรงต้านการหลับในชุดคัดกรอง ISI อยู่ในเกณฑ์ดีและสมดุลไม่มีแรงรั้งพฤติกรรมบกพร่องที่ต้องแก้เร่งด่วน\n`;
      }
    }

    // ESS items
    if (essAnswers && essAnswers.length) {
      advice += `\n##### [ชุดความง่วงงีบสะสมกลางวัน (Daytime Sleepiness Analysis)]\n`;
      let flaggedEss = false;
      const essTriggers = [];
      if (essAnswers[1] >= 2) essTriggers.push("ดูทีวี/ซีรีส์ยาวๆ");
      if (essAnswers[3] >= 2) essTriggers.push("นั่งโดยสารรถยนต์ 1 ชั่วโมง");
      if (essAnswers[4] >= 2) essTriggers.push("นอนราบพักช่วงกลางวัน");
      if (essAnswers[6] >= 2) essTriggers.push("นั่งคุยเงียบๆ หลังอาหารกลางวัน");

      if (essTriggers.length > 0) {
        advice += `* **ความเสี่ยงงีบหลับหล่นร่วงง่ายในสถานการณ์:** คุณพบคลิปง่วงในขณะ **${essTriggers.join(" และ ")}** บ่งชี้ว่าระยะหลับลึกกลางคืน (Slow-wave sleep) ถูกบั่นทอนทำให้สมองขาดการดีท็อกซ์ของเสีย ส่งผลให้สมองเรียกร้องการชดเชยระหว่างวัน แนะนำให้งดงีบหลับกลางวันที่ยาวเกิน 25 นาทีเด็ดขาดเพื่อปกป้องแรงขับนอนหลัก (Sleep Drive) คืนนี้ครับ\n`;
        flaggedEss = true;
      }
      if (!flaggedEss) {
        advice += `* คุณควบคุมระดับความสว่างใสและพลังงานกลางวันได้ดี สมองไม่มีการสะสมกรดอะดีโนซีน (Adenosine) ในสัดส่วนที่เป็นอันตราย\n`;
      }
    }

    // STOP-BANG items
    if (stopBangAnswers && stopBangAnswers.length) {
      advice += `\n##### [ชุดดัชนีโครงสร้างและลมหายใจเสี่ยงหยุดหายใจ (Airway Comfort & STOP-BANG Analysis)]\n`;
      let flaggedStopBang = false;
      if (stopBangAnswers[0] === 1) {
        advice += `* ⚠️ **อาการนอนกรนเสียงกระแทกดังทลาย:** มีความเสี่ยงช่องทางเดินหายใจส่วนบนยุบตัวหย่อนคล้อยขณะหลับกล้ามเนื้อคลายตัว **วิธีพฤติกรรมแก้ไข:** ควรปรับมาฝึก **"นอนตะแคงข้าง"** โดยกอดหมอนข้างทรงแน่น หรือใช้หมอนรองคอปรับระนาบ เพื่อกันเนื้อโคนลิ้นไหลย้อนตกไปอุดหลอดลม\n`;
        flaggedStopBang = true;
      }
      if (stopBangAnswers[2] === 1) {
        advice += `* ⚠️ **อาการมีคนพบลักษณะสะดุ้งตื่นสำลักขาดลมหายใจ:** สัญญาณเตือนสะท้อนเตือนภาวะอุดกั้นหลอดลมวิกฤต **คำแนะนำทางการแพทย์:** เรื่องนี้สำคัญสูงสุด ควรติดต่อโรงพยาบาลเพื่อส่งตรวจทำโปรแกรมตรวจสภาพสมดุลการหายใจ (Polysomnography / Sleep Test) และเลี่ยงแอลกอฮอล์มื้อดึกโดยเด็ดขาดเพราะจะคลายตัวกล้ามเนื้อมารัดกุมทางเดินลมหายใจหนักขึ้น\n`;
        flaggedStopBang = true;
      }
      if (stopBangAnswers[3] === 1) {
        advice += `* ⚠️ **ภาวะความดันโลหิตสูงและทานยาบำรุง:** สัมพันธ์โดยตรงกับการกระตุ้นสารเคมีความเครียดในหลอดเลือดเมื่อร่างกายขาดออกซิเจนกลางคืนเป็นช่วงๆ ควรตรวจเช็กค่าความดันสม่ำเสมอช่วงหลังตื่นนอนทันที\n`;
        flaggedStopBang = true;
      }
      if (stopBangAnswers[6] === 1) {
        advice += `* **รอบลำคอที่อวบใหญ่กว่าเกณฑ์ปกติ:** เนื้อเยื่อรอบรอบคอกระตุ้นแรงกดท่อลมเพิ่มขึ้น วิธีลดความเสี่ยงคือการคุมน้ำหนักและนอนเตียงปรับองศาหัวสูงขึ้นเล็กน้อย\n`;
        flaggedStopBang = true;
      }
      if (!flaggedStopBang) {
        advice += `* สภาพทางเดินลมหายใจและโครงสร้างภายนอกไม่มีความเด่นชัดของภาวะหยุดหายใจ ปลอดภัยดีในระดับใช้ชีวิตทั่วไป\n`;
      }
    }

    advice += `\n#### 3. สรุปโปรแกรมบำบัด Cozmos Sleep Sync สำหรับใช้ในบ้าน\n`;
    advice += `- **สารอาหารกระตุ้นการผ่อนคลายบำบัด:** เสริมด้วยถั่วอัลมอนด์ กล้วยหอม หรือนมอุ่นที่มีทริปโตเฟนธรรมชาติ และงดอาหารมื้อใหญ่ทับซ้อนก่อนเวลานอนอย่างน้อย 3 ชั่วโมง\n`;
    advice += `- **อุณหภูมิและทิศทางลมในห้องนอน:** คุมอุณหภูมิให้อยู่ที่ 24-25 องศา และตั้งทิศทางลมพัดไหลเวียนไม่พัดโดนจมูกหรือศีรษะคนไข้โดยตรงเพื่อคลายเกร็งประสาทสัมผัสซิมพาเธติก\n`;
    advice += `- **เสียงบำบัดความถี่คงที่:** เปิดเสียง White Noise หรือ Rain Sound ต่อเนื่องนาน 45 นาทีด้วยลำโพงในระดับเสียงสลัวต่ำกว่า 40 เดซิเบลเพื่อกลบเกลื่อนเสียงรบกวนสะดุ้งตื่นในบ้านครับ`;

    return advice;
  };

  if (!ai) {
    console.log("No Gemini key. Returning simulated screening evaluation.");
    return res.json({ advice: runFallbackSimulation() });
  }

  try {
    const user = databaseStore.users.find(u => u.patientId === patientId);
    const prompt = `คุณคือโค้ชผู้เชี่ยวชาญการนอนหลับส่วนบุคคลระดับครอบครัวประจำบ้าน (Warm Personal Family Sleep Coach) 
สมาชิกในบ้าน เพศ ${user?.gender || 'ไม่ระบุ'} อายุ ${user?.age || 'ไม่ระบุ'} ปี ค่าน้ำหนักตัว ${user?.weight || 'ไม่ระบุ'} กก. ส่วนสูง ${user?.height || 'ไม่ระบุ'} ซม. มีผลการประเมินคัดกรองการนอนดังนี้:
- ดัชนีภาวะนอนไม่หลับ (ISI): ${isi}/28 คะแนน
- ระดับง่วงนอนสะสมกลางวัน (ESS): ${ess}/24 คะแนน
- ความเสี่ยงต่อภาวะหยุดหายใจขณะหลับ (STOP-BANG): ${stopBang}/8 คะแนน
- ระดับความเสี่ยงภาพรวม: ${riskLevel}

รายละเอียดการตอบคำถามแต่ละข้อของผู้ใช้มีดังนี้:
[รายงานผลคำตอบแยกรายข้อของผู้ใช้]
* แบบประเมินภาวะนอนไม่หลับ (INSOMNIA SEVERITY INDEX - ISI):
${formatIsiDetail()}

* แบบประเมินความง่วงนอนกลางวัน (EPWORTH SLEEPINESS SCALE - ESS):
${formatEssDetail()}

* แบบประเมินโครงสร้างทางเดินลมหายใจที่บกพร่อง (STOP-BANG):
${formatStopBangDetail()}

ช่วยวิเคราะห์ผลและประเมินแบบประเมินและ "ผลคำตอบแต่ละข้อและแนวทางแก้ไข (Tailored Item Evaluation)" เหล่านี้อย่างละเอียด ถี่ถ้วน ลึกซึ้ง และอบอุ่นเป็นกันเองในแบบภาษาไทยที่อ่านง่ายมากสำหรับนำไปปฏิบัติดูแลกันในบ้าน
กรุณาเจาะลึกวิเคราะห์คำตอบรายข้อที่ผู้ใช้ทำคะแนนสูงหรือเลือกเป็น "ใช่" หรือตอบในระดับที่มีความรบกวน:
1. อธิบายเชิงสรีรวิทยาและพฤติกรรมบำบัดธรรมชาติ (CBT-I) ว่า ทำไมอาการในคำตอบข้อเหล่านั้นจึงเกิดขึ้น (เช่น กรนเสียงดังเกิดจากอะไร, ง่วงในรถยนต์บอกถึงสมาธิหรือคุณภาพส่วนลึกอย่างไร, กังวลก่อนนอนกระตุ้นสมองส่วนไหน)
2. บอกวิธีตอบรับ รับมือ และแก้ไขเชิงปรับพฤติกรรมในบ้าน (Lifestyle & Environmental change) ทีละจุดที่ตรงประเด็น เป๊ะๆ สอดรับกับผลตรวจรายข้อ
3. แนะนำสารอาหาร เครื่องดื่มก่อนนอนที่เหมาะสม และการจัดสภาพแวดล้อมที่นอน (เช่น อุณหภูมิ คลื่นเสียง ทิศทางลม ท่านอน) ที่ช่วยแก้ปัญหากลุ่มความเสี่ยงดังกล่าว

จัดเนื้อหาออกมาในรูปแบบหัวข้อที่อ่านง่าย สวยงาม มีสัญลักษณ์ไอคอนผ่อนคลายน่ารัก เพื่อให้อ่านเข้าใจได้ในครอบครัว`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash',
      contents: prompt,
    });

    res.json({ advice: response.text || runFallbackSimulation() });
  } catch (err) {
    console.error("Gemini screening analysis failed, fallback applied:", err);
    res.json({ advice: runFallbackSimulation() });
  }
});

// Gemini AI Diagnostics & Prophetic Health Forecasting
app.post('/api/gemini/analyze-health-prophecy', async (req, res) => {
  const { patientId } = req.body;
  if (!patientId) {
    return res.status(400).json({ error: "Patient ID is required" });
  }

  const user = databaseStore.users.find(u => u.patientId === patientId);
  const vitals = (databaseStore.vitalSigns || []).filter(v => v.patientId === patientId).sort((a,b) => a.date.localeCompare(b.date));
  const diaries = (databaseStore.sleepDiary || []).filter(d => d.patientId === patientId).sort((a,b) => a.date.localeCompare(b.date));
  const factors = (databaseStore.dailyFactors || []).filter(f => f.patientId === patientId).sort((a,b) => a.date.localeCompare(b.date));
  const assessments = (databaseStore.assessments || []).filter(a => a.patientId === patientId);

  // Compile latest measurements for prompt
  const latestVital = vitals[vitals.length - 1] || null;
  const latestDiary = diaries[diaries.length - 1] || null;
  const latestFactor = factors.find(f => f.date === latestDiary?.date) || factors[factors.length - 1] || null;
  const latestAssessment = assessments[assessments.length - 1] || null;

  const ruleAlarms = runRuleBasedHealthAnalysis(patientId);

  const formatVitalsText = () => {
    if (vitals.length === 0) return "ไม่มีบันทึกข้อมูลทางสุขภาพกาย";
    return vitals.slice(-5).map(v => `- วันที่ ${v.date}: ความดัน ${v.systolic}/${v.diastolic} mmHg, น้ำตาล ${v.bloodSugar} mg/dL, คอเลสเตอรอล ${v.cholesterol} mg/dL, ไตรกลีเซอไรด์ ${v.triglyceride || '-'} mg/dL`).join("\n");
  };

  const formatSleepText = () => {
    if (diaries.length === 0) return "ไม่มีบันทึกข้อมูลการนอนหลับ";
    return diaries.slice(-5).map(d => {
      const f = factors.find(fac => fac.date === d.date);
      return `- วันที่ ${d.date}: นอน ${d.sleepDuration} ชั่วโมง (ประสิทธิภาพ ${d.sleepEfficiency}%), ตื่นกลางดึก ${d.awakenings} ครั้ง, ความเครียด ${f?.stressScore || 0}/10, คาเฟอีน ${f?.caffeine || 0} แก้ว, เวลาจอ ${f?.screenTime || 0} ชม.`;
    }).join("\n");
  };

  const prompt = `คุณคืออายุรแพทย์ผู้เชี่ยวชาญด้านเวชศาสตร์การนอนหลับและชีวเคมีคลินิก (Sleep Medicine & Clinical Biochemistry Specialist) ของแพลตฟอร์ม Cozmos 
กรุณาทำหน้าที่วิเคราะห์เชิงพยากรณ์ล่วงหน้า (Predictive Preventive Health Forecasting) และจำแนกความเสี่ยงให้กับสมาชิกครอบครัวคนนี้:
ข้อมูลพื้นฐานสมาชิก:
- เพศ: ${user?.gender || 'ไม่ระบุ'}
- อายุ: ${user?.age || 'ไม่ระบุ'} ปี
- ดัชนีมวลกาย (BMI): ${user?.bmi || 'ยังไม่ได้ระบุ'}
- โรคประจำตัว: ${user?.chronicDiseases || 'ปฏิเสธโรคประจำตัวหรือยังไม่ได้กรอก'}

ข้อมููลผลการวัดสัญญาณชีพและผลแล็บล่าสุด 5 ครั้งย้อนหลัง:
${formatVitalsText()}

ข้อมูลประวัติบันทึกสุขภาวะและการนอนหลับ 5 คืนย้อนหลัง:
${formatSleepText()}

ผลการวินิจฉัยแจ้งเตือนเบื้องต้นจากระบบกึ่งอัตโนมัติ:
${ruleAlarms.map(a => `- [${a.type}] ${a.title}: ${a.adviceText}`).join("\n") || "ไม่พบสัญญาณเตือนวิกฤตเฉียบพลันในรอบสัปดาห์"}

จงจัดสัดส่วนการเขียนพยากรณ์และแผนปฏิบัติตามโครงสร้างหัวข้อทางการแพทยต่อไปนี้ และอธิบายในน้ำเสียงที่อุ่นใจ สุภาพ และเปี่ยมด้วยความหวังและข้อมูลเชิงวิทยาศาสตร์ระดับสากล (ภาษาไทย):

1. 🩺 การสืบประสานและอธิบายเชิงสรีรวิทยา (Integrated Physiological Analysis):
   อธิบายกลไกตามหลักวิทยาศาสตร์แพทย์ว่า อาหารการกิน ความเครียด เวลาในการใช้อุปกรณ์อิเล็กทรอนิกส์ หรือชั่วโมงการนอนหลับ ส่งผลกระทบเชิงชีวเคมีต่อระดับความดันโลหิต น้ำตาลในเลือด และคอเลสเตอรอลสะสมของคนๆ นี้อย่างไร (ยกตัวอย่างเช่น ความผิดปกติของการนอนหลับและการลดหลั่งเมลาโทนินกระตุ้นความตึงตัวระบบประสาทอัตโนมัติซิมพาเธติก ส่งผลให้แรงต้านผนังหลอดเลือดแดงเพิ่มและตับหลั่งกลูโคสเพิ่มขึ้นอย่างไร)

2. 🔮 การพยากรณ์สุขภาวะควบคู่ความเสี่ยงใน 30 วันข้างหน้า (Predictive Health Forecast & Prophecy):
   ใช้ข้อมูลพฤติกรรมสะสม พยากรณ์ถึงแนวโน้มความเสี่ยงโรคหัวใจเมตาบอลิก (Cardiometabolic Syndrome) ความดันโลหิตสูงเรื้อรัง หรือเบาหวานอย่างตรงไปตรงมาหากพฤติกรรมและสารเคมียังดำเนินไปในทิศทางปกติหรือทิศทางที่คลาดเคลื่อน และชี้ปัจจัยบวกหากคนไข้ปรับเปลี่ยนความสม่ำเสมอ

3. 🧭 บัญญัติแผนการรักษาเชิงปรับเปลี่ยนด้วยตนเอง (Actionable Clinical & Lifestyle Prescriptions):
   ระบุขั้นตอนฟื้นฟูด่วนที่ทำในสภาวะบ้านได้ทันที เช่น อาหารบำบัดลดอักเสบหลอดเลือด (DASH Diet หรือ Mediterranean Diet), การจัดตารางสัมผัสแสงแดดยามเช้าเพื่อตั้งปุ่มเมลาโทนินใหม่, สมุนไพรหรือชาคลายเครียดธรรมชาติ, แผนสุขอนามัยการนอนหลับ (CBT-I sleep architecture), และสัญญาณชีพเชิงลึกที่ต้องนัดแพทย์เจาะโลหิตติดตามผล

กรุณาเขียนคำแนะนำให้ออกมาเป็นภาษาไทยที่สวยงาม มีลำดับเนื้อหาและโครงสร้างชัดเจน และหลีกเลี่ยงการใช้รหัสหรือโค้ดโปรแกรมใดๆ`;

  const runFallbackForecast = () => {
    let text = `**1. 🩺 การประเมินกลไกกายศาสตร์และเสถียรภาพสรีรวิทยาเฉียบพลัน**\n`;
    const bp = latestVital?.systolic || 120;
    const bs = latestVital?.bloodSugar || 100;
    const sd = latestDiary?.sleepDuration || 7;
    
    text += `จากการตรวจสอบระดับเชิงลึก พบว่ามีปฏิสัมพันธ์กันโดยตรงระหว่างความดันโลหิตสูงขึ้น (${bp} mmHg) และระดับน้ำตาล (${bs} mg/dL) กับความขัดข้องของการนอนหลับผันแปร (${sd} ชั่วโมง) ร่างกายในระยะเวลาที่นอนไม่เต็มกระบวนการฟลูอิดเซลล์ จะทำงานหนักขึ้นจากแรงกระตุ้นประสาทซิมพาเธติก ทำให้หลอดเลือดเกร็งบีบตัว\n\n`;
    text += `**2. 🔮 การพยากรณ์โรคและแนวโน้มการเปลี่ยนแปลงล่วงหน้า (30 วันข้างหน้า)**\n`;
    if (bp > 140 || bs > 100) {
      text += `• หากยังมีข้อมูลความดันหรือระดับน้ำตาลสะสมและไม่ได้ควบคุมอย่างเข้มงวด ในระยะ 30 วันข้างหน้า ร่างกายมีความเสี่ยงเพิ่มขึ้น 25% ต่อการก้าวเข้าสู่ภาวะโรคความดันโลหิตสูงถาวรและการตอบสนองต่ออินซูลินบกพร่องชั่วคราว\n• หากควบคุมโซเดียมให้เสถียร และเข้านอนตรงเวลาตั้งเขตแดนหลับลึก สถิติวัดสุ่มสัญญาณทางเคมีหลอดเลือดจะปรับลดคืนสู่สภาพอุดมคติได้ปกติใน 2 สัปดาห์\n\n`;
    } else {
      text += `• แนวโน้มพยากรณ์โรคชีวเคมีหัวใจหลอดเลือดจัดอยู่ในขอบเขตปลอดภัยค่อนข้างสมบูรณ์ แต่อาจพบความอ่อนล้าทดแอลกอฮอล์หรือสารเคมีชาคาเฟอีนชั่วครู่ แนะนำรักษาวลีสม่ำเสมอ\n\n`;
    }
    text += `**3. 🧭 บัญญัติสูตรแผนการดูแลสุขอนามัยธรรมชาติกู้ความปลอดภัย**\n`;
    text += `• อาหาร: ปรับแนวทางรับประทานอาหาร DASH Diet ลดโซเดียมเหลือน้อยกว่า 1,500 mg ต่อวัน เน้นผักใบที่มีโพแทสเซียมสูงเพื่อผ่อนหลอดเลือดบีบคลี่\n`;
    text += `• สุขอนามัยการนอนหลับ: ทำเกณฑ์กระดานตารางปรับเวลาเข้านอนที่คงที่ ปิดไฟดึก ห้ามใช้งานเครื่องมือหน้าจอภายในรัศมีสัมผัส 45 นาทีก่อนล้มตัวลงนอน เพื่อชักนำประสิทธิภาพหลับลึก คืนสภาพระบบภูมิคุ้มกันระดับโมเลกุลในครอบครัว`;
    return text;
  };

  try {
    let finalAdvice = "";
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash',
        contents: prompt,
      });
      finalAdvice = response.text || runFallbackForecast();
    } catch(err) {
      console.warn("Gemini query error for prophecy, calling fallback:", err);
      finalAdvice = runFallbackForecast();
    }

    // Save generated Advice log into Database Store permanently
    const todayStr = new Date().toISOString().split('T')[0];
    const newProphecyLog: AIAdviceLog = {
      id: `adv-prophecy-${todayStr}-${Date.now()}`,
      patientId,
      date: latestVital?.date || todayStr,
      type: latestVital ? 'vital' : 'tracking',
      title: '🔮 ผลประเมินเชิงพยากรณ์สุขภาพประจำฤดูกาลและคำแนะนำทางคลินิกอัจฉริยะด้วย AI',
      category: 'clinical_guidance',
      severity: 'clinical',
      metricDetails: latestVital ? `วัดผลสุขภาพสังเคราะห์: ความดัน ${latestVital.systolic}/${latestVital.diastolic} mmHg, น้ำตาล ${latestVital.bloodSugar} mg/dL` : 'พยากรณ์อิงจากแนวโน้มพฤติกรรมการนอนและปัจจัยสะสม',
      adviceText: finalAdvice,
      createdAt: new Date().toISOString()
    };

    if (!databaseStore.aiAdviceLogs) {
      databaseStore.aiAdviceLogs = [];
    }
    databaseStore.aiAdviceLogs.push(newProphecyLog);
    saveDatabase(databaseStore);

    res.json({ success: true, adviceLog: newProphecyLog, state: databaseStore });
  } catch(err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Gemini AI Weekly summary report
app.post('/api/gemini/generate-weekly-report', async (req, res) => {
  const { patientId } = req.body;
  
  if (!patientId) {
    return res.status(400).json({ error: "Patient ID is required" });
  }

  const diaries = databaseStore.sleepDiary.filter(d => d.patientId === patientId);
  const factors = databaseStore.dailyFactors.filter(f => f.patientId === patientId);
  const assessments = databaseStore.assessments.filter(a => a.patientId === patientId);
  const wellness = databaseStore.wellnessUsage.filter(w => w.patientId === patientId);
  const user = databaseStore.users.find(u => u.patientId === patientId);

  // Compile correlation summaries
  const promptData = {
    user,
    assessmentsCount: assessments.length,
    diariesCount: diaries.length,
    averageDuration: diaries.length ? diaries.reduce((acc, d) => acc + d.sleepDuration, 0) / diaries.length : 0,
    averageStress: factors.length ? factors.reduce((acc, d) => acc + d.stressScore, 0) / factors.length : 0,
    averageScreenTime: factors.length ? factors.reduce((acc, d) => acc + d.screenTime, 0) / factors.length : 0,
    averageCaffeine: factors.length ? factors.reduce((acc, d) => acc + d.caffeine, 0) / factors.length : 0,
    recentJournals: databaseStore.journals.filter(j => j.patientId === patientId).slice(-3)
  };

  const fallbackReport = () => {
    let text = `การประเมินสัปดาห์สำหรับสมาชิกครอบครัว ${user?.gender === 'หญิง' ? 'คุณแม่/หญิงสาว' : 'คุณชาย'} อายุ ${user?.age || 'ไม่ระบุ'} ปี:\n`;
    text += `• ชั่วโมงการนอนเฉลี่ยอยู่ที่ประมาณ ${promptData.averageDuration.toFixed(1)} ชั่วโมง อยู่ในเกณฑ์ปานกลาง\n`;
    if (promptData.averageStress > 6) {
      text += `• ตรวจพบว่าความเครียดสะสมเฉลี่ยสูง (${promptData.averageStress.toFixed(1)}/10) ส่งผลให้ตื่นกลางดึกบ่อยขึ้น แนะนำให้ทำกิจกรรมผ่อนคลายอย่าง Zodiac Sleep Sync ธาตุ${wellness[0]?.zodiacType || 'ไฟ'} และการเตปอดขยายลมหายใจ\n`;
    }
    if (promptData.averageScreenTime > 4.0) {
      text += `• สกรีนไทม์เฉลี่ยถึง ${promptData.averageScreenTime.toFixed(1)} ชั่วโมงต่อวัน มีนัยสัมพันธ์ทำให้ระยะเวลาการนอนสะท้อนว่าน้อยลงในวันที่มีเวลาหน้าจอเกิน 4 ชั่วโมง\n`;
    }
    text += `• แนะนำเพิ่มเติม: พยายามคุมปริมาณคาเฟอีนไม่ให้เกิน 2 แก้วต่อวัน และรักษาสมดุลความอบอุ่นในห้องนอนเพื่อลดการตื่นกลางดึกครับ`;
    return text;
  };

  if (!ai) {
    console.log("No Gemini key. Returning simulated weekly insight.");
    return res.json({ report: fallbackReport() });
  }

  try {
    const prompt = `คุณคือผู้เชี่ยวชาญด้านสุขอนามัยการนอนหลับ (Sleep Coach) สำหรับทุกคนในครอบครัวประจำบ้าน
สมาชิกในบ้านต้องการคำแนะนำสรุปความสัมพันธ์ของข้อมูลพฤติกรรมเพื่อปรับเปลี่ยนวิถีชีวิต อธิบายสั้นๆ อบอุ่น สุภาพ ไม่เป็นทางการ เป็นกันเองและไม่มีศัพท์วิชาการยากๆ
ข้อมูลของสมาชิกครอบครัวรหัส ${patientId}:
${JSON.stringify(promptData, null, 2)}

วิเคราะห์เชิงอิทธิพลและสุขภาพ (Correlation Analysis) ให้สมาชิกรายสัปดาห์ในประเด็น:
1. ความเครียด (Stress Score) ส่งผลถึงความขัดข้องในการนอนหลับหรือการระบายความคิดอย่างไรบ้าง
2. คาเฟอีนการบริโภคส่งผลต่อระยะเวลานอนในภาพรวมหรือไม่
3. สกรีนไทม์ส่งผลต่อประสิทธิภาพการหลับ (Sleep Efficiency)
กรุณาเขียนสรุปจุดสังเกต 3 ข้อหลักที่สมาชิกครอบครัวควรปรับปรุงเป็นภาษาไทยที่สุภาพอบอุ่น เข้าใจง่าย เหมาะกับการใช้ทุกวัย`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash',
      contents: prompt,
    });

    res.json({ report: response.text || fallbackReport() });
  } catch (err) {
    console.error("Gemini report generation failed, fallback applied:", err);
    res.json({ report: fallbackReport() });
  }
});

// Vite middleware for dev or regular static server for production
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    console.log("Dev Mode: Mounted Vite middleware.");
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
    console.log("Production Mode: Serving static assets from " + distPath);
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

// Only run the server listening loop if we are not in a Vercel serverless function environment
if (!process.env.VERCEL) {
  startServer();
}

export default app;

