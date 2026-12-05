'use strict';

const MOOD_SIGNAL = {
  great: 15, happy: 15, excited: 20, relaxed: 18, calm: 20,
  good: 30, neutral: 45, okay: 50, confused: 58, tired: 62,
  low: 72, sad: 76, lonely: 78, anxious: 82, stressed: 86,
  angry: 88, rough: 92
};

const average = values => {
  const valid = values.filter(Number.isFinite);
  return valid.length ? Math.round(valid.reduce((sum, value) => sum + value, 0) / valid.length) : null;
};

const moodSignal = item => {
  const key = String(item.moodLabel || item.mood || '').toLowerCase();
  return Object.prototype.hasOwnProperty.call(MOOD_SIGNAL, key) ? MOOD_SIGNAL[key] : null;
};

const pearson = pairs => {
  if (pairs.length < 3) return null;
  const xs = pairs.map(pair => pair[0]), ys = pairs.map(pair => pair[1]);
  const mx = xs.reduce((a,b)=>a+b,0)/xs.length, my = ys.reduce((a,b)=>a+b,0)/ys.length;
  const numerator = pairs.reduce((sum,p)=>sum+(p[0]-mx)*(p[1]-my),0);
  const dx = Math.sqrt(xs.reduce((sum,x)=>sum+(x-mx)**2,0));
  const dy = Math.sqrt(ys.reduce((sum,y)=>sum+(y-my)**2,0));
  return dx && dy ? Number((numerator/(dx*dy)).toFixed(2)) : null;
};

const buildAnalytics = ({ assessments, rangeDays, now = new Date() }) => {
  const start = new Date(now);
  start.setHours(0,0,0,0);
  start.setDate(start.getDate() - (rangeDays - 1));
  const previousStart = new Date(start);
  previousStart.setDate(previousStart.getDate() - rangeDays);
  const current = assessments.filter(row => new Date(row.createdAt) >= start && new Date(row.createdAt) <= now);
  const previous = assessments.filter(row => new Date(row.createdAt) >= previousStart && new Date(row.createdAt) < start);
  const stress = row => Number.isFinite(row.weightedStressIndex) ? row.weightedStressIndex : row.reflectionScore;
  const stressValues = current.map(stress).filter(Number.isFinite);
  const previousStress = previous.map(stress).filter(Number.isFinite);
  const moodValues = current.map(moodSignal).filter(Number.isFinite);
  const previousMood = previous.map(moodSignal).filter(Number.isFinite);
  const daily = Array.from({length:rangeDays},(_,index)=>{
    const date = new Date(start); date.setDate(start.getDate()+index);
    const key = [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
    const rows = current.filter(row => new Date(row.createdAt).toDateString() === date.toDateString());
    return { date:key, count:rows.length, stress:average(rows.map(stress).filter(Number.isFinite)), mood:average(rows.map(moodSignal).filter(Number.isFinite)) };
  });
  const sleepRows = current.filter(row => Number.isFinite(row.sleepHours));
  const sleepPairs = current.filter(row => Number.isFinite(row.sleepHours) && Number.isFinite(stress(row))).map(row=>[row.sleepHours,stress(row)]);
  const shortSleep = sleepRows.filter(row=>row.sleepHours<7);
  const sleepQuality = current.map(row=>row.sleepQuality).filter(Number.isFinite);
  const triggers = {};
  current.forEach(row=>{
    if(row.mainStressor && row.mainStressor!=='not-sure') triggers[row.mainStressor]=(triggers[row.mainStressor]||0)+1;
    (row.moodTriggers||[]).forEach(trigger=>triggers[trigger]=(triggers[trigger]||0)+1);
  });
  const topTriggers = Object.entries(triggers).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([trigger,count])=>({trigger,count}));
  const stressDelta = average(stressValues) == null || average(previousStress) == null ? null : average(stressValues)-average(previousStress);
  const moodDelta = average(moodValues) == null || average(previousMood) == null ? null : average(moodValues)-average(previousMood);
  const plan = [];
  if (shortSleep.length >= 2) plan.push({
    title:'Protect a steadier sleep window', action:'Choose a realistic, consistent wind-down time and reduce stimulating screen use before bed.',
    reason: shortSleep.length+' of '+sleepRows.length+' recorded nights in this period were under 7 hours. Short sleep also appeared alongside your self-reported stress data.',
    priority:'high', evidenceCount:shortSleep.length, category:'sleep'
  });
  if (stressValues.length && average(stressValues)>=60) plan.push({
    title:'Add a short daily reset', action:'Try 3–5 minutes of comfortable paced breathing or a grounding exercise, then choose one manageable next task.',
    reason:'Your average stress reflection indicator was '+average(stressValues)+'/100 across '+stressValues.length+' check-ins.',
    priority:'high', evidenceCount:stressValues.length, category:'stress'
  });
  if (topTriggers.length && topTriggers[0].count>=2) plan.push({
    title:'Make space for your recurring pressure point', action:'Break the most repeated pressure point into one small next step and schedule a brief pause around it.',
    reason:'“'+topTriggers[0].trigger+'” appeared '+topTriggers[0].count+' times in your recorded check-ins.',
    priority:'medium', evidenceCount:topTriggers[0].count, category:'triggers'
  });
  if (moodValues.length>=3 && average(moodValues)>=60) plan.push({
    title:'Create one supportive connection', action:'Consider checking in with someone you trust or writing down what felt difficult and what support would help.',
    reason:'Your mood entries leaned toward the more difficult end of the reflection scale across '+moodValues.length+' check-ins.',
    priority:'medium', evidenceCount:moodValues.length, category:'mood'
  });
  if (plan.length===0) plan.push({
    title:'Keep building a useful check-in rhythm', action:'Record a brief mood, stress and sleep check-in a few times this week; choose one relaxation activity that feels comfortable.',
    reason:current.length<3?'There are not yet enough recent check-ins to identify a reliable personal pattern.':'Your current records do not show a repeated signal that warrants a more targeted plan.',
    priority:'low', evidenceCount:current.length, category:'consistency'
  });
  return {
    rangeDays, period:{from:start.toISOString(),to:now.toISOString()},
    totals:{checkIns:current.length,previousCheckIns:previous.length},
    averages:{stress:average(stressValues),previousStress:average(previousStress),moodSignal:average(moodValues),previousMoodSignal:average(previousMood),sleepHours:sleepRows.length?Number((sleepRows.reduce((sum,row)=>sum+row.sleepHours,0)/sleepRows.length).toFixed(1)):null,sleepQuality:average(sleepQuality)},
    changes:{stressPoints:stressDelta,moodSignalPoints:moodDelta},
    dailyTrend:daily,
    moodDistribution:Object.entries(current.reduce((counts,row)=>{const key=String(row.moodLabel||row.mood||'unknown');counts[key]=(counts[key]||0)+1;return counts;},{})).map(([mood,count])=>({mood,count})).sort((a,b)=>b.count-a.count),
    sleep:{sampleSize:sleepRows.length,underSevenHours:shortSleep.length,underSevenPercent:sleepRows.length?Math.round(shortSleep.length/sleepRows.length*100):null,averageHours:sleepRows.length?Number((sleepRows.reduce((sum,row)=>sum+row.sleepHours,0)/sleepRows.length).toFixed(1)):null,averageQuality:average(sleepQuality),stressCorrelation:pearson(sleepPairs),pairedRecords:sleepPairs.length},
    topTriggers, personalizedPlan:plan,
    dataQuality:{minimumForTrend:3,hasEnoughForTrend:current.length>=3,comparisonAvailable:previous.length>0},
    disclaimer:'These insights describe patterns in your self-reported records. Mood signal and stress index are reflection aids, not validated clinical scores. Associations do not establish cause.'
  };
};

module.exports = { buildAnalytics, moodSignal, pearson };
