const express = require('express');
const StressAssessment = require('../models/StressAssessment');
const JournalEntry = require('../models/JournalEntry');
const requireAuth = require('../middleware/auth');
const { buildAnalytics } = require('../services/analytics');

const router = express.Router();
router.use(requireAuth);

const pearson = pairs => {
  if (pairs.length < 3) return null;
  const xs = pairs.map(x => x[0]), ys = pairs.map(x => x[1]);
  const mx = xs.reduce((a,b)=>a+b,0)/xs.length, my = ys.reduce((a,b)=>a+b,0)/ys.length;
  const numerator = pairs.reduce((s,p)=>s+(p[0]-mx)*(p[1]-my),0);
  const dx = Math.sqrt(xs.reduce((s,x)=>s+(x-mx)**2,0));
  const dy = Math.sqrt(ys.reduce((s,y)=>s+(y-my)**2,0));
  return dx && dy ? Number((numerator/(dx*dy)).toFixed(3)) : null;
};

router.get('/analytics', async (req,res,next)=>{
  try {
    const rangeDays = Number.parseInt(req.query.range,10) || 30;
    if (![7,30,90].includes(rangeDays)) return res.status(400).json({message:'Choose an analytics range of 7, 30 or 90 days.'});
    const since = new Date();
    since.setHours(0,0,0,0);
    since.setDate(since.getDate()-(rangeDays*2));
    const assessments = await StressAssessment.find({user:req.user._id,assessmentVersion:{$ne:2},createdAt:{$gte:since}})
      .sort({createdAt:1})
      .select('mood moodLabel reflectionScore weightedStressIndex pss4Score sleepQuality workloadLevel energyLevel tensionLevel sleepHours bedtime wakeTime moodTriggers mainStressor createdAt');
    res.json(buildAnalytics({assessments,rangeDays}));
  } catch(error){next(error);}
});

router.get('/weekly', async (req, res, next) => {
  try {
    const since = new Date();
    since.setDate(since.getDate() - 6);
    since.setHours(0, 0, 0, 0);
    const assessments = await StressAssessment.find({ user: req.user._id, assessmentVersion: { $ne: 2 }, createdAt: { $gte: since } })
      .sort({ createdAt: 1 })
      .select('mood reflectionScore weightedStressIndex pss4Score sleepQuality workloadLevel energyLevel tensionLevel sleepHours bedtime wakeTime activityMinutes screenTimeMinutes hydrationMl workLifeBalance dailyRoutine foodQuality moodIntensity stressIntensity moodTriggers moodLabel mainStressor createdAt');
    const avg = values => values.length ? Math.round(values.reduce((a,b)=>a+b,0)/values.length) : null;
    const daily = Array.from({length:7},(_,i)=>{
      const date = new Date(since); date.setDate(since.getDate()+i);
      const rows = assessments.filter(x=>x.createdAt.toDateString()===date.toDateString());
      return { date: date.toISOString().slice(0,10), count: rows.length, stressIndex: avg(rows.map(x=>x.weightedStressIndex ?? x.reflectionScore).filter(Number.isFinite)) };
    });
    const sleepPairs = assessments.filter(x=>Number.isFinite(x.sleepHours) && Number.isFinite(x.weightedStressIndex)).map(x=>[x.sleepHours,x.weightedStressIndex]);
    const triggerCounts = {};
    assessments.forEach(x=>(x.moodTriggers||[]).forEach(t=>triggerCounts[t]=(triggerCounts[t]||0)+1));
    const repeatedTriggers = Object.entries(triggerCounts).filter(([,n])=>n>=2).sort((a,b)=>b[1]-a[1]).map(([trigger,count])=>({trigger,count}));
    const journalEntries = await JournalEntry.find({user:req.user._id,createdAt:{$gte:since}}).sort({createdAt:1}).select('body createdAt');
    const negativeWords = ['sad','anxious','anxiety','worried','worry','angry','stress','stressed','overwhelmed','hopeless','lonely','tired','exhausted','afraid','panic'];
    const journalSignals = journalEntries.map(entry=>{
      const text=entry.body.toLowerCase(), words=text.match(/[a-z']+/g)||[];
      const hits=negativeWords.reduce((n,w)=>n+(text.match(new RegExp('\\b'+w+'\\b','g'))||[]).length,0);
      const firstPerson=(text.match(/\\b(i|me|my|mine|myself)\\b/g)||[]).length;
      return {createdAt:entry.createdAt,negativeTermCount:hits,negativeTermRate:words.length?Number((hits/words.length*100).toFixed(1)):0,firstPersonCount:firstPerson};
    });
    res.json({
      period:{from:since,to:new Date()},
      totalCheckIns:assessments.length,
      averageReflectionScore:avg(assessments.map(x=>x.reflectionScore)),
      averageWeightedStressIndex:avg(assessments.map(x=>x.weightedStressIndex).filter(Number.isFinite)),
      pss4Average:avg(assessments.map(x=>x.pss4Score).filter(Number.isFinite)),
      dailyTrend:daily,
      sleepStressCorrelation:{sampleSize:sleepPairs.length,pearson:pearson(sleepPairs),message:sleepPairs.length<3?'At least 3 paired sleep and stress records are needed.':'Correlation describes association, not cause.'},
      repeatedTriggers,journalSignals,checkIns:assessments,assessments,
      disclaimer:'MindMetric uses self-reported wellness signals and simple text heuristics. It is not a validated clinical assessment, diagnosis, or substitute for professional care.'
    });
  } catch(error) { next(error); }
});

module.exports = router;
