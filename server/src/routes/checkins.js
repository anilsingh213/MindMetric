const express = require('express');
const mongoose = require('mongoose');
const StressAssessment = require('../models/StressAssessment');
const requireAuth = require('../middleware/auth');
const { normalizeAssessment, buildSummary } = require('../services/multiDimensionalAssessment');

const router = express.Router();
router.use(requireAuth);

const moods = ['great', 'good', 'okay', 'low', 'rough', 'happy', 'relaxed', 'calm', 'neutral', 'sad', 'lonely', 'angry', 'anxious', 'stressed', 'tired', 'excited', 'confused'];
const stressors = ['not-sure', 'work-study', 'relationships', 'money', 'health', 'future', 'other'];

function isRating(value) {
  return Number.isInteger(value) && value >= 1 && value <= 5;
}

function calculateReflectionScore({ mood, sleepQuality, workloadLevel, energyLevel, tensionLevel }) {
  // Legacy 0–100 reflection indicator only; mood aliases must never produce NaN.
  const moodFactor = {
    great:1, happy:1, excited:1, relaxed:1, calm:1,
    good:2, neutral:3, okay:3, confused:3, tired:4,
    low:4, sad:4, lonely:4, anxious:5, stressed:5,
    angry:5, rough:5
  }[mood] ?? 3;
  const raw = moodFactor * 30 + sleepQuality * 20 + workloadLevel * 20
    + (6 - energyLevel) * 15 + tensionLevel * 15;
  return Math.max(0, Math.min(100, Math.round((raw - 100) / 4)));
}

// Version 2 assessment endpoints reuse the existing StressAssessment collection and auth.
router.post('/multidimensional', async (req, res, next) => {
  try {
    const idempotencyKey = String(req.get('Idempotency-Key') || req.body.idempotencyKey || '').trim();
    if (!idempotencyKey || idempotencyKey.length > 100) return res.status(400).json({message:'A valid Idempotency-Key is required.'});
    const existing = await StressAssessment.findOne({user:req.user._id,idempotencyKey}).select('-__v');
    if (existing) return res.status(200).json({assessment:existing,duplicate:true});
    let multidimensional;
    try { multidimensional = normalizeAssessment(req.body); }
    catch(validationError) { return res.status(400).json({message:validationError.message}); }
    if (!multidimensional.availableDimensions.length) return res.status(400).json({message:'Complete at least one assessment section before saving.'});
    const assessmentSummary = buildSummary(multidimensional);
    const record = await StressAssessment.create({
      user:req.user._id,
      sleepQuality:multidimensional.sleepLifestyle.sleepQuality,
      workloadLevel:multidimensional.sleepLifestyle.workload,
      energyLevel:multidimensional.sleepLifestyle.dailyEnergy,
      tensionLevel:null,
      sleepHours:multidimensional.sleepLifestyle.sleepHours,
      reflectionScore:null,
      assessmentVersion:2,
      idempotencyKey,
      multidimensional,
      assessmentSummary
    });
    return res.status(201).json({assessment:record,summary:assessmentSummary});
  } catch(error) {
    if (error.code === 11000) {
      const existing = await StressAssessment.findOne({user:req.user._id,idempotencyKey:String(req.get('Idempotency-Key') || req.body.idempotencyKey || '')}).select('-__v');
      if (existing) return res.status(200).json({assessment:existing,duplicate:true});
    }
    return next(error);
  }
});

router.get('/multidimensional/history', async (req,res,next) => {
  try {
    const limit=Math.min(Math.max(Number.parseInt(req.query.limit,10)||30,1),100);
    const records=await StressAssessment.find({user:req.user._id,assessmentVersion:2}).sort({createdAt:-1}).limit(limit).select('-__v');
    res.json({assessments:records});
  } catch(error){next(error);}
});

router.get('/multidimensional/summary', async (req,res,next) => {
  try {
    const days=Number.parseInt(req.query.range,10)||30;
    if(![7,30,90].includes(days))return res.status(400).json({message:'Choose a summary range of 7, 30 or 90 days.'});
    const since=new Date(Date.now()-days*86400000);
    const rows=await StressAssessment.find({user:req.user._id,assessmentVersion:2,createdAt:{$gte:since}})
      .sort({createdAt:1}).select('multidimensional assessmentSummary createdAt').lean();
    const triggerCounts={},emotionCounts={},symptomCounts={},instrumentScores={};
    rows.forEach(row=>{
      const data=row.multidimensional||{};
      (data.triggers?.selected||[]).forEach(key=>triggerCounts[key]=(triggerCounts[key]||0)+1);
      (data.emotional?.items||[]).forEach(item=>emotionCounts[item.emotion]=(emotionCounts[item.emotion]||0)+1);
      (data.physical?.items||[]).forEach(item=>symptomCounts[item.symptom]=(symptomCounts[item.symptom]||0)+1);
      const psych=data.psychological||{};
      if(psych.instrument&&Number.isFinite(psych.score)){
        instrumentScores[psych.instrument]=instrumentScores[psych.instrument]||[];
        instrumentScores[psych.instrument].push({score:psych.score,date:row.createdAt});
      }
    });
    const rank=counts=>Object.entries(counts).sort((a,b)=>b[1]-a[1]).map(([name,count])=>({name,count}));
    const questionnaireTrends=Object.fromEntries(Object.entries(instrumentScores).map(([name,values])=>[name,{count:values.length,averageScore:Math.round(values.reduce((sum,x)=>sum+x.score,0)/values.length),latest:values.at(-1),previous:values.length>1?values.at(-2):null}]));
    res.json({rangeDays:days,totalAssessments:rows.length,recurringTriggers:rank(triggerCounts),recurringEmotions:rank(emotionCounts),recurringPhysicalExperiences:rank(symptomCounts),questionnaireTrends,disclaimer:'Summaries describe the records you chose to enter. They are not a diagnosis or a clinical interpretation.'});
  } catch(error){next(error);}
});

router.post('/', async (req, res, next) => {
  try {
    const { mood } = req.body;
    if (!moods.includes(mood)) {
      return res.status(400).json({ message: 'Choose a valid mood.' });
    }

    // Defaults preserve compatibility with older clients that submit only mood and note.
    const ratings = {
      sleepQuality: req.body.sleepQuality ?? 3,
      workloadLevel: req.body.workloadLevel ?? 3,
      energyLevel: req.body.energyLevel ?? 3,
      tensionLevel: req.body.tensionLevel ?? 3
    };
    if (!Object.values(ratings).every(isRating)) {
      return res.status(400).json({ message: 'Assessment ratings must be whole numbers from 1 to 5.' });
    }

    const mainStressor = req.body.mainStressor ?? 'not-sure';
    if (!stressors.includes(mainStressor)) {
      return res.status(400).json({ message: 'Choose a valid main stressor.' });
    }

    const note = typeof req.body.note === 'string' ? req.body.note.trim() : '';
    if (note.length > 500) {
      return res.status(400).json({ message: 'Note must be 500 characters or fewer.' });
    }

    const optionalNumber = (value, min, max) => {
      if (value === '' || value === null || value === undefined) return null;
      const number = Number(value);
      return Number.isFinite(number) && number >= min && number <= max ? number : NaN;
    };
    const sleepHours = optionalNumber(req.body.sleepHours, 0, 24);
    const activityMinutes = optionalNumber(req.body.activityMinutes, 0, 1440);
    const screenTimeMinutes = optionalNumber(req.body.screenTimeMinutes, 0, 1440);
    const hydrationMl = optionalNumber(req.body.hydrationMl, 0, 10000);
    const foodQuality = optionalNumber(req.body.foodQuality, 1, 5);
    const workLifeBalance = optionalNumber(req.body.workLifeBalance, 1, 5);
    const dailyRoutine = optionalNumber(req.body.dailyRoutine, 1, 5);
    const bedtime = req.body.bedtime == null || req.body.bedtime === '' ? null : String(req.body.bedtime);
    const wakeTime = req.body.wakeTime == null || req.body.wakeTime === '' ? null : String(req.body.wakeTime);
    const validTime = value => value === null || /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
    if (!validTime(bedtime) || !validTime(wakeTime)) return res.status(400).json({ message: 'Bedtime and wake-up time must use HH:MM.' });
    if ([sleepHours, activityMinutes, screenTimeMinutes, hydrationMl, foodQuality, workLifeBalance, dailyRoutine].some(Number.isNaN)) {
      return res.status(400).json({ message: 'Check sleep, activity and food values.' });
    }
    const moodIntensity = req.body.moodIntensity == null ? null : Number(req.body.moodIntensity);
    if (moodIntensity !== null && (!Number.isInteger(moodIntensity) || moodIntensity < 1 || moodIntensity > 10)) return res.status(400).json({ message: 'Mood intensity must be a whole number from 1 to 10.' });
    const stressIntensity = req.body.stressIntensity == null ? null : Number(req.body.stressIntensity);
    if (stressIntensity !== null && (!Number.isInteger(stressIntensity) || stressIntensity < 1 || stressIntensity > 10)) return res.status(400).json({ message: 'Stress intensity must be a whole number from 1 to 10.' });
    const dailyPeriod = req.body.dailyPeriod == null ? null : String(req.body.dailyPeriod);
    if (dailyPeriod !== null && !['Morning', 'Afternoon', 'Evening'].includes(dailyPeriod)) return res.status(400).json({ message: 'Choose a valid check-in period.' });
    const currentActivity = typeof req.body.currentActivity === 'string' ? req.body.currentActivity.trim() : '';
    const thoughtText = typeof req.body.thoughtText === 'string' ? req.body.thoughtText.trim() : '';
    if (currentActivity.length > 100 || thoughtText.length > 1000) return res.status(400).json({ message: 'Activity or thoughts exceed the allowed length.' });
    const allowedIndicators = ['anxious', 'sad', 'angry', 'stressed', 'lonely', 'tired', 'happy', 'excited'];
    const nlpIndicators = req.body.nlpIndicators == null ? [] : req.body.nlpIndicators;
    if (!Array.isArray(nlpIndicators) || nlpIndicators.length > 8 || nlpIndicators.some(x => !allowedIndicators.includes(x))) return res.status(400).json({ message: 'Invalid text-analysis indicators.' });
    const moodEnergy = req.body.moodEnergy == null ? null : String(req.body.moodEnergy);
    if (moodEnergy !== null && !['Low', 'Medium', 'High'].includes(moodEnergy)) return res.status(400).json({ message: 'Choose a valid mood energy level.' });
    const allowedMoodTriggers = ['Academic Pressure', 'Workload', 'Family Issues', 'Relationship Problems', 'Financial Problems', 'Lack of Sleep', 'Personal Problems'];
    const moodTriggers = req.body.moodTriggers == null ? [] : req.body.moodTriggers;
    if (!Array.isArray(moodTriggers) || moodTriggers.some(x => !allowedMoodTriggers.includes(x))) return res.status(400).json({ message: 'Choose valid mood triggers.' });
    const allowedMoodLabels = ['happy', 'relaxed', 'calm', 'neutral', 'sad', 'lonely', 'angry', 'anxious', 'stressed', 'tired', 'excited', 'confused'];
    const moodLabel = req.body.moodLabel == null ? null : String(req.body.moodLabel);
    if (moodLabel !== null && !allowedMoodLabels.includes(moodLabel)) return res.status(400).json({ message: 'Choose a valid mood label.' });
    const moodSessionId = req.body.moodSessionId == null ? null : String(req.body.moodSessionId);
    if (moodSessionId !== null && moodSessionId.length > 80) return res.status(400).json({ message: 'Invalid mood session identifier.' });
    if (req.body.completedActivities != null && !Array.isArray(req.body.completedActivities)) return res.status(400).json({ message: 'Completed activities must be a list.' });
    const moodPhase = req.body.moodPhase == null ? null : String(req.body.moodPhase);
    if (moodPhase !== null && !['before', 'after'].includes(moodPhase)) return res.status(400).json({ message: 'Invalid mood check-in phase.' });
    const pss4Answers = req.body.pss4Answers == null ? [] : req.body.pss4Answers;
    if (!Array.isArray(pss4Answers) || (pss4Answers.length && (pss4Answers.length !== 4 || pss4Answers.some(x => !Number.isInteger(x) || x < 0 || x > 4)))) {
      return res.status(400).json({ message: 'PSS-4 answers must contain four whole-number responses from 0 to 4.' });
    }
    // PSS-4 items 2 and 3 are positively worded and reverse-scored.
    const pss4Score = pss4Answers.length === 4
      ? pss4Answers[0] + (4 - pss4Answers[1]) + (4 - pss4Answers[2]) + pss4Answers[3]
      : null;
    const stressSignal = stressIntensity == null ? null : stressIntensity * 10;
    const weightedParts = [
      [stressSignal, 0.40],
      [((ratings.workloadLevel - 1) / 4) * 100, 0.20],
      [((ratings.tensionLevel - 1) / 4) * 100, 0.15],
      [((5 - ratings.sleepQuality) / 4) * 100, 0.15],
      [((5 - ratings.energyLevel) / 4) * 100, 0.10]
    ].filter(([value]) => value !== null);
    const weightedStressIndex = Math.round(weightedParts.reduce((sum, [value, weight]) => sum + value * weight, 0) / weightedParts.reduce((sum, [, weight]) => sum + weight, 0));
    const assessmentData = { mood, ...ratings, moodIntensity, stressIntensity, pss4Answers, pss4Score, weightedStressIndex, dailyPeriod, currentActivity, thoughtText, nlpIndicators, moodEnergy, moodTriggers, moodLabel, moodSessionId, moodPhase, completedActivities: Array.isArray(req.body.completedActivities) ? req.body.completedActivities.slice(0, 10).map(x => String(x).slice(0, 160)) : [] };
    const assessment = await StressAssessment.create({
      user: req.user._id,
      ...assessmentData,
      mainStressor,
      sleepHours,
      bedtime,
      wakeTime,
      activityMinutes,
      screenTimeMinutes,
      hydrationMl,
      workLifeBalance,
      dailyRoutine,
      foodQuality,
      note,
      reflectionScore: calculateReflectionScore(assessmentData)
    });

    // Keep the existing /api/checkins contract so existing clients do not break.
    res.status(201).json({ checkIn: assessment, assessment });
  } catch (error) { next(error); }
});

router.get('/', async (req, res, next) => {
  try {
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 30, 1), 100);
    const checkIns = await StressAssessment.find({ user: req.user._id, assessmentVersion: { $ne: 2 } })
      .sort({ createdAt: -1 }).limit(limit).select('-__v');
    res.json({ checkIns, assessments: checkIns });
  } catch (error) { next(error); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid resource identifier.' });
    }
    const result = await StressAssessment.deleteOne({ _id: req.params.id, user: req.user._id });
    if (!result.deletedCount) return res.status(404).json({ message: 'Check-in not found.' });
    res.status(204).end();
  } catch (error) { next(error); }
});

module.exports = router;
