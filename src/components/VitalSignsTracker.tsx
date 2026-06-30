// src/components/VitalSignsTracker.tsx
import React, { useState, useMemo } from 'react';
import { VitalSign, AIAdviceLog, DatabaseState } from '../types';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { Activity, Heart, Droplet, TrendingUp, Save, Brain, Sparkles, Volume2, ShieldAlert, CheckCircle2, ChevronRight, VolumeX } from 'lucide-react';

interface VitalSignsTrackerProps {
  patientId: string;
  existingVitals: VitalSign[];
  existingAdviceLogs: AIAdviceLog[];
  onSave: (vital: VitalSign) => void;
  onUpdateDatabase: (updated: DatabaseState) => void;
}

export default function VitalSignsTracker({ 
  patientId, 
  existingVitals, 
  existingAdviceLogs, 
  onSave, 
  onUpdateDatabase 
}: VitalSignsTrackerProps) {
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [systolic, setSystolic] = useState<number>(120);
  const [diastolic, setDiastolic] = useState<number>(80);
  const [bloodSugar, setBloodSugar] = useState<number>(100);
  const [cholesterol, setCholesterol] = useState<number>(180);
  const [triglyceride, setTriglyceride] = useState<number>(150);
  const [notes, setNotes] = useState('');

  // Loading states for AI actions
  const [loadingAi, setLoadingAi] = useState(false);
  const [speakingLogId, setSpeakingLogId] = useState<string | null>(null);

  const patientVitals = existingVitals
    .filter(v => v.patientId === patientId)
    .sort((a,b) => a.date.localeCompare(b.date));

  const patientAdviceLogs = existingAdviceLogs
    .filter(log => log.patientId === patientId)
    .sort((a,b) => b.createdAt.localeCompare(a.createdAt)); // ล่าสุดอยู่บนสุด

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const newVital: VitalSign = {
      patientId,
      date,
      systolic,
      diastolic,
      bloodSugar,
      cholesterol,
      triglyceride: triglyceride || undefined,
      notes: notes || undefined,
    };
    onSave(newVital);
    
    // Reset form
    setDate(new Date().toISOString().split('T')[0]);
    setSystolic(120);
    setDiastolic(80);
    setBloodSugar(100);
    setCholesterol(180);
    setTriglyceride(150);
    setNotes('');
  };

  // ดึงระดับความเตือนภัยและแนวโน้มปัจจุบัน (Real-time Rules checking)
  const currentWarnings = useMemo(() => {
    if (patientVitals.length === 0) return [];
    const latest = patientVitals[patientVitals.length - 1];
    const warnings = [];

    if (latest.systolic >= 140 || latest.diastolic >= 90) {
      warnings.push({
        label: '🚨 ความดันโลหิตสูงกว่าเกณฑ์',
        desc: `ล่าสุดวัดได้ ${latest.systolic}/${latest.diastolic} mmHg (ควรค่าต่ำกว่า 120/80)`,
        color: 'text-red-500 bg-red-50'
      });
    } else if (latest.systolic < 90 || latest.diastolic < 60) {
      warnings.push({
        label: '⚠️ ความดันโลหิตต่ำเกินเกณฑ์',
        desc: `ค่าวัด ${latest.systolic}/${latest.diastolic} mmHg เสี่ยงอาการมึนหัวหรือหน้ามืด`,
        color: 'text-amber-500 bg-amber-50'
      });
    }

    if (latest.bloodSugar > 100) {
      warnings.push({
        label: latest.bloodSugar >= 126 ? '🚨 น้ำตาลในกระแสเลือดสูงสะสม (เสี่ยงเบาหวาน)' : '⚠️ ระดับน้ำตาลในกระแสเลือดปริ่มเกณฑ์',
        desc: `วัดได้ ${latest.bloodSugar} mg/dL (คนปกติหลังงดอาหารควรอยู่ระหว่าง 70-100 mg/dL)`,
        color: latest.bloodSugar >= 126 ? 'text-red-500 bg-red-50' : 'text-amber-500 bg-amber-50'
      });
    } else if (latest.bloodSugar < 70) {
      warnings.push({
        label: '🚨 ภาวะน้ำตาลในเลือfต่ำเกินเกณฑ์ (Hypoglycemia)',
        desc: `วัดได้ ${latest.bloodSugar} mg/dL อาจก่อให้เกิดใจสั่น เหงื่อออก และเหนื่อยล้าด่วน`,
        color: 'text-blue-500 bg-blue-50'
      });
    }

    if (latest.cholesterol >= 200) {
      warnings.push({
        label: '🚨 คอเลสเตอรอลเกินระดับปกติ',
        desc: `ล่าสุดคอเลสเตอรอลสูงถึง ${latest.cholesterol} mg/dL (ระดับที่ปลอดภัยคือต่ำกว่า 200)`,
        color: 'text-red-500 bg-red-50'
      });
    }

    return warnings;
  }, [patientVitals]);

  // ฟังก์ชันยิงประเมินพยากรณ์โรคด้วย AI ร่วมกับข้อมูลสุขภาพ
  const handleRunAiProphecy = async () => {
    try {
      setLoadingAi(true);
      const res = await fetch('/api/gemini/analyze-health-prophecy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ patientId })
      });
      const data = await res.json();
      if (data.success && data.state) {
        onUpdateDatabase(data.state);
      }
    } catch(err) {
      console.error(err);
    } finally {
      setLoadingAi(false);
    }
  };

  // สั่งอ่านออกเสียงคำแนะนำภาษาไทยอัจฉริยะ (TTS)
  const handleSpeak = (logId: string, text: string) => {
    if (!window.speechSynthesis) return;

    if (speakingLogId === logId) {
      window.speechSynthesis.cancel();
      setSpeakingLogId(null);
      return;
    }

    window.speechSynthesis.cancel();
    setSpeakingLogId(logId);

    // ทำความสะอาดมาร์กดาวน์เพื่อให้อ่านไหลรื่น
    const cleanText = text
      .replace(/\*\*/g, '')
      .replace(/#/g, '')
      .replace(/•/g, ', ')
      .replace(/-/g, ', ')
      .slice(0, 1500); // จำกัดความยาวเพื่อความปลอดภัยในการออกเสียง

    const chunks = cleanText.split(/[。\n.，,]/).filter(c => c.trim().length > 0);
    let chunkIdx = 0;

    const speakNextChunk = () => {
      if (chunkIdx >= chunks.length || speakingLogId !== logId) {
        setSpeakingLogId(null);
        return;
      }
      const utterance = new SpeechSynthesisUtterance(chunks[chunkIdx]);
      utterance.lang = 'th-TH';
      utterance.rate = 1.0;
      utterance.pitch = 1.0;
      utterance.onend = () => {
        chunkIdx++;
        speakNextChunk();
      };
      utterance.onerror = () => {
        setSpeakingLogId(null);
      };
      window.speechSynthesis.speak(utterance);
    };

    speakNextChunk();
  };

  const chartData = patientVitals.map(v => ({
    date: v.date.slice(5), // MM-DD
    systolic: v.systolic,
    diastolic: v.diastolic,
    bloodSugar: v.bloodSugar,
    cholesterol: v.cholesterol,
  })).slice(-10);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl md:text-3xl font-semibold text-sleep-blue-900 flex items-center gap-2">
            <Activity className="w-7 h-7 text-sleep-gold-500" />
            บันทึกสัญญาณชีพและสุขภาพกาย (Vital Signs)
          </h2>
          <p className="text-sm text-sleep-blue-600">วิเคราะห์ปฏิสัมพันธ์ความดันโลหิต น้ำตาล คอเลสเตอรอล เพื่อพยากรณ์หลอดเลือดล่วงหน้า</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* คอลัมน์ซ้าย: ฟอร์มกรอกข้อมูลและระบบแจ้งเตือนแบบเรียลไทม์ */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white rounded-3xl p-6 shadow-sm border border-sleep-blue-100">
            <h3 className="font-bold text-lg text-sleep-blue-900 mb-4 flex items-center gap-2">
              <Heart className="w-5 h-5 text-red-500" /> 
              บันทึกสัญญาณชีพสมาชิก
            </h3>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-sleep-blue-700 mb-1">วันที่ประเมิน</label>
                <input type="date" value={date} onChange={e => setDate(e.target.value)} className="w-full border rounded-xl p-2.5 text-sm" required />
              </div>
              
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-sleep-blue-700 mb-1">ความดันตัวบน (Systolic)</label>
                  <input type="number" value={systolic} onChange={e => setSystolic(Number(e.target.value))} className="w-full border rounded-xl p-2.5" min="70" max="250" required />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-sleep-blue-700 mb-1">ความดันตัวล่าง (Diastolic)</label>
                  <input type="number" value={diastolic} onChange={e => setDiastolic(Number(e.target.value))} className="w-full border rounded-xl p-2.5" min="40" max="150" required />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-sleep-blue-700 mb-1">ระดับน้ำตาลในเลือด (mg/dL)</label>
                  <input type="number" value={bloodSugar} onChange={e => setBloodSugar(Number(e.target.value))} className="w-full border rounded-xl p-2.5" min="50" max="500" required />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-sleep-blue-700 mb-1">คอเลสเตอรอลรวม (mg/dL)</label>
                  <input type="number" value={cholesterol} onChange={e => setCholesterol(Number(e.target.value))} className="w-full border rounded-xl p-2.5" min="100" max="500" required />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-sleep-blue-700 mb-1">ไตรกลีเซอไรด์ (mg/dL, ตัวเลือก)</label>
                <input type="number" value={triglyceride} onChange={e => setTriglyceride(Number(e.target.value))} className="w-full border rounded-xl p-2.5" min="50" max="800" />
              </div>

              <div>
                <label className="block text-xs font-semibold text-sleep-blue-700 mb-1">หมายเหตุเพิ่มเติม</label>
                <input type="text" value={notes} onChange={e => setNotes(e.target.value)} className="w-full border rounded-xl p-2.5" placeholder="เช่น หลังอาหาร 2 ชั่วโมง, ก่อนนอน" />
              </div>

              <button type="submit" className="w-full bg-sleep-gold-500 hover:bg-sleep-gold-400 text-sleep-blue-950 font-bold py-3 rounded-xl flex items-center justify-center gap-2 transition cursor-pointer">
                <Save className="w-4 h-4" /> บันทึกสถิตินี้เข้าคลังสมุดบันทึก
              </button>
            </form>
          </div>

          {/* สัญญาณไฟฉุกเฉิน / รายการแจ้งเตือนค่าผิดปกติล่าสุดของวันนี้ */}
          <div className="bg-white rounded-3xl p-6 shadow-sm border border-sleep-blue-100">
            <h3 className="font-bold text-md text-sleep-blue-900 mb-3 flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-red-500 animate-pulse" /> 
              สถานะสรีรวิทยาเฉียบพลันล่าสุด (Warning Radar)
            </h3>
            {currentWarnings.length === 0 ? (
              <div className="bg-green-50 p-4 rounded-2xl flex items-start gap-3 border border-green-200">
                <CheckCircle2 className="w-5 h-5 text-green-600 shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-semibold text-green-800 text-sm">การจัดลำดับสัญญาณชีพปลอดภัยสมบูรณ์</h4>
                  <p className="text-[11px] text-green-700 mt-1">ค่าวัดความดันโลหิต น้ำตาล คอเลสเตอรอลที่สะสมล่าสุดอยู่ในเขตแดนความปลอดภัยสากล รักษากระบวนการกินดีนอนเด่นต่อไปครับ</p>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-red-500 font-semibold mb-1">⚠️ ตรวจพบลักษณะแล็บและค่าสัญญาณสรีระก้ำกึ่งผิดปกติเร่งด่วน:</p>
                {currentWarnings.map((w, idx) => (
                  <div key={idx} className={`p-3 rounded-2xl border ${w.color} flex flex-col gap-1`}>
                    <p className="text-xs font-bold leading-none">{w.label}</p>
                    <p className="text-[11px] leading-tight text-sleep-blue-900 mt-1">{w.desc}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* คอลัมน์ขวา: กราฟ เทรนด์ไลน์ ตาราง และระบบประวัติ AI Prophecy Timeline */}
        <div className="lg:col-span-7 space-y-6">
          {/* กราฟความสัมพันธ์และแนวโน้มสะสม */}
          <div className="bg-white rounded-3xl p-5 shadow-sm border border-sleep-blue-100">
            <div className="flex justify-between items-center mb-4">
              <h3 className="font-semibold text-md text-sleep-blue-900 flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-sleep-gold-500" /> 
                แนวโน้มแล็บและการสะสมความดันโลหิต 10 วันล่าสุด
              </h3>
            </div>
            {chartData.length === 0 ? (
              <div className="text-center py-10 text-sleep-blue-400 text-sm">ยังไม่พบข้อมูลการบันทึก กรุณาทำบันทึกด้านซ้ายมือ</div>
            ) : (
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 15, right: 10, left: -10, bottom: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                    <XAxis dataKey="date" tick={{ fontSize: 9 }} />
                    <YAxis yAxisId="left" domain={[50, 220]} tick={{ fontSize: 9 }} label={{ value: 'ความดัน (mmHg)', angle: -90, position: 'insideLeft', style: { fill: '#ef4444', fontSize: 9 } }} />
                    <YAxis yAxisId="right" orientation="right" domain={[50, 420]} tick={{ fontSize: 9 }} label={{ value: 'แล็บ (mg/dL)', angle: 90, position: 'insideRight', style: { fill: '#3b82f6', fontSize: 9 } }} />
                    <Tooltip formatter={(v, n) => [`${v}`, n]} />
                    <Legend wrapperStyle={{ fontSize: '10px' }} />
                    <Line yAxisId="left" type="monotone" dataKey="systolic" stroke="#ef4444" name="ความดันบน" strokeWidth={2} dot={{ r: 3 }} />
                    <Line yAxisId="left" type="monotone" dataKey="diastolic" stroke="#f97316" name="ความดันล่าง" strokeWidth={1.5} />
                    <Line yAxisId="right" type="monotone" dataKey="bloodSugar" stroke="#3b82f6" name="น้ำตาลในเลือด" strokeWidth={2} />
                    <Line yAxisId="right" type="monotone" dataKey="cholesterol" stroke="#10b981" name="คอเลสเตอรอล" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* ตารางประวัติ */}
          <div className="bg-white rounded-3xl p-5 shadow-sm border border-sleep-blue-100 max-h-[250px] overflow-y-auto">
            <h3 className="font-semibold text-sm mb-3 text-sleep-blue-900 flex items-center gap-2">
              <Droplet className="w-4 h-4 text-cyan-500" /> ประวัติค่าวัดสัญญาณชีพทางกายศาสตร์
            </h3>
            {patientVitals.length === 0 ? (
              <div className="text-center py-6 text-sleep-blue-400 text-xs">ยังไม่มีสถิติสะสม</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-sleep-blue-800">
                  <thead className="bg-sleep-blue-50 text-sleep-blue-900 font-bold">
                    <tr>
                      <th className="p-2 border-b">วันที่</th>
                      <th className="border-b">ความดัน (bp)</th>
                      <th className="border-b">น้ำตาล (bs)</th>
                      <th className="border-b">คอเลสเตอรอล</th>
                      <th className="border-b">ไตรกลีเซอไรด์</th>
                      <th className="border-b">หมายเหตุ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {patientVitals.slice().reverse().map((v, idx) => (
                      <tr key={idx} className="border-b border-sleep-blue-50/70 hover:bg-sleep-blue-50/40">
                        <td className="p-2 font-mono">{v.date}</td>
                        <td className="font-semibold text-red-600">{v.systolic}/{v.diastolic}</td>
                        <td className="font-semibold text-blue-600">{v.bloodSugar}</td>
                        <td className="font-semibold text-emerald-600">{v.cholesterol}</td>
                        <td>{v.triglyceride || '-'}</td>
                        <td className="truncate max-w-[120px] text-[11px] text-sleep-blue-500" title={v.notes}>{v.notes || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* 🌟 AI Predictions, Warnings & Clinical Prescriptions Platform (บอร์ดทำนายสุขภาพและประวัติการเตือนภัย) */}
          <div className="bg-gradient-to-br from-sleep-blue-900 via-[#131a42] to-sleep-blue-955 text-white rounded-3xl p-6 shadow-xl border border-sleep-gold-400/30">
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 pb-4 border-b border-white/10 mb-4">
              <div>
                <h3 className="font-bold text-md text-sleep-gold-400 flex items-center gap-2">
                  <Brain className="w-5 h-5 animate-pulse text-sleep-gold-400" /> 
                  ระบบพยากรณ์ภาวะโรคและให้คำแนะนำด้วย Cozmos AI
                </h3>
                <p className="text-[11px] text-sleep-blue-100 mt-0.5">ใช้โมเดลวิเคราะห์ความเชื่อมโยงสัญญาณชีพกับลักษณะการนอนหลับเพื่อเตือนภัยล่วงหน้า</p>
              </div>
              <button 
                onClick={handleRunAiProphecy}
                disabled={loadingAi}
                className="bg-sleep-gold-500 hover:bg-sleep-gold-400 text-sleep-blue-950 font-bold px-4 py-2 rounded-2xl text-xs flex items-center justify-center gap-1.5 transition duration-150 shrink-0 cursor-pointer disabled:opacity-55"
              >
                {loadingAi ? (
                  <>
                    <span className="w-3.5 h-3.5 rounded-full border-2 border-sleep-blue-950/20 border-t-sleep-blue-950 animate-spin"></span>
                    วิเคราะห์ผลสุขภาพลึก...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    ประมวลผลพยากรณ์ AI
                  </>
                )}
              </button>
            </div>

            {/* List of generated logs */}
            <h4 className="font-semibold text-xs text-sleep-blue-200 tracking-wider mb-3 flex items-center gap-1 uppercase">
              📋 แฟ้มประวัติการแจ้งเตือนและความเห็นทางเวชศาสตร์ป้องกัน ({patientAdviceLogs.length})
            </h4>
            
            {patientAdviceLogs.length === 0 ? (
              <div className="text-center py-8 text-sleep-blue-300 text-xs bg-white/5 rounded-2xl border border-white/5">
                ยังไม่มีการบันทึกคำแนะนำเชิงพยาการณ์ กดปุ่มด้านบนเพื่อเชื่อมโยงระเบียนและพยากรณ์โรคด้วย AI ดึกสุภาพได้ทันที!
              </div>
            ) : (
              <div className="space-y-4 max-h-[350px] overflow-y-auto pr-1">
                {patientAdviceLogs.map((log) => {
                  const isClinical = log.category === 'clinical_guidance';
                  const isSpeakingThis = speakingLogId === log.id;
                  
                  return (
                    <div 
                      key={log.id} 
                      className={`p-4 rounded-2xl border transition-all ${
                        isClinical 
                          ? 'bg-blue-950/50 border-blue-500/40 text-blue-50' 
                          : 'bg-red-950/40 border-red-500/30 text-red-50'
                      }`}
                    >
                      <div className="flex justify-between items-start gap-3 mb-2">
                        <div>
                          <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${
                            isClinical ? 'bg-blue-500/20 text-blue-300' : 'bg-red-500/20 text-red-300'
                          }`}>
                            {isClinical ? '🩺 คำแนะนำคลินิก / พยากรณ์' : '⚠️ สัญญาณเตือนภัยสุขภาพ'}
                          </span>
                          <h5 className="font-bold text-xs mt-1.5 text-white">{log.title}</h5>
                          <p className="text-[10px] text-sleep-blue-300 font-mono mt-0.5">พิกัดบันทึก: {log.date} | ตัวแปร: {log.metricDetails}</p>
                        </div>
                        {/* ปุ่มออกเสียงคำแนะนำ */}
                        <button 
                          onClick={() => handleSpeak(log.id, log.adviceText)}
                          className={`p-1.5 rounded-xl border transition ${
                            isSpeakingThis 
                              ? 'bg-red-500 border-red-400 text-white animate-pulse' 
                              : 'bg-white/10 border-white/10 hover:bg-white/20 text-white'
                          }`}
                          title={isSpeakingThis ? "กดเพื่อหยุดเสียง" : "ฟังเนื้อหาคำแนะนำด้วยเสียง"}
                        >
                          {isSpeakingThis ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                        </button>
                      </div>

                      {/* รายละเอียดคำแนะนำ */}
                      <div className="text-xs leading-relaxed text-sleep-blue-100 whitespace-pre-line border-t border-white/5 pt-2 mt-2 font-light">
                        {log.adviceText}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="text-[11px] text-sleep-blue-500 bg-sleep-cream p-3.5 rounded-2xl border border-sleep-blue-100 leading-snug">
        🛡️ <strong>ข้อสงวนสิทธิ์ความปลอดภัย:</strong> บอร์ดประเมินสุขภาพสะสมเป็นระบบสังเคราะห์วิจัยจากพฤติกรรมและความรู้ แนะนำเพื่อส่งเสริมการเฝ้าระวังป้องกันโรค ไม่ใช่ผลวินิจฉัยเพื่อจ่ายยารักษาโรคโดยตรง หากมีคะแนนสูงหรืออาการผิดปกติรังควานอย่างต่อเนื่อง ควรพักสายตา ปรึกษาผู้เชี่ยวชาญหรือเข้าพบแพทย์ผู้ทรงคุณวุฒิระดับคลินิกโดยตรง
      </div>
    </div>
  );
}
