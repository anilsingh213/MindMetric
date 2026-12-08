'use strict';

const EMOTIONS = ['happy','sad','anxious','angry','frustrated','overwhelmed','lonely','calm','irritated','emotionally-exhausted','motivated','neutral'];
const PHYSICAL = ['fatigue','headaches','muscle-tension','sleep-disturbances','restlessness','low-energy','appetite-changes','difficulty-concentrating'];
const TRIGGERS = ['academic-pressure','workload','financial-concerns','family-problems','relationship-issues','career-uncertainty','health-concerns','social-pressure','personal-challenges'];
const COGNITIVE = ['overthinking','racing-thoughts','forgetfulness','difficulty-concentrating','decision-making-difficulties','mental-exhaustion','lack-of-motivation'];
const FREQUENCIES = ['rarely','sometimes','often','very-often'];

function boundedInt(value, min, max, label) {
  if (!Number.isInteger(value) || value < min || value > max) throw new Error(label + ' must be a whole number from ' + min + ' to ' + max + '.');
  return value;
}
function list(value, allowed, label, max=allowed.length) {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > max || value.some(item => !allowed.includes(item)) || new Set(value).size !== value.length) {
    throw new Error('Invalid ' + label + ' selection.');
  }
  return value;
}
function optionalRating(value, min, max, label) {
  if (value === undefined || value === null || value === '') return null;
  return boundedInt(value, min, max, label);
}
function scorePss4(answers) {
  if (!Array.isArray(answers) || answers.length !== 4 || answers.some(x => !Number.isInteger(x) || x < 0 || x > 4)) throw new Error('PSS-4 requires four responses from 0 to 4.');
  return answers[0] + (4-answers[1]) + (4-answers[2]) + answers[3];
}
function scorePss10(answers) {
  if (!Array.isArray(answers) || answers.length !== 10 || answers.some(x => !Number.isInteger(x) || x < 0 || x > 4)) throw new Error('PSS-10 requires ten responses from 0 to 4.');
  return answers.reduce((sum, value, index) => sum + ([3,4,6,7].includes(index) ? 4-value : value), 0);
}
function normalizeAssessment(input={}) {
  const emotionItems = Array.isArray(input.emotional?.items) ? input.emotional.items : [];
  if (emotionItems.length > EMOTIONS.length || emotionItems.some(item => !item || !EMOTIONS.includes(item.emotion) || !FREQUENCIES.includes(item.frequency))) throw new Error('Invalid emotional assessment responses.');
  const emotional = { items: emotionItems.map(item => ({emotion:item.emotion,intensity:boundedInt(item.intensity,1,10,'Emotional intensity'),frequency:item.frequency})) };
  const physicalItems = Array.isArray(input.physical?.items) ? input.physical.items : [];
  if (physicalItems.length > PHYSICAL.length || physicalItems.some(item => !item || !PHYSICAL.includes(item.symptom))) throw new Error('Invalid physical symptom selections.');
  const physical = { items: physicalItems.map(item => ({symptom:item.symptom,intensity:boundedInt(item.intensity,1,10,'Symptom intensity'),frequency:FREQUENCIES.includes(item.frequency)?item.frequency:'sometimes'})) };
  const lifestyleIn = input.sleepLifestyle || {};
  const sleepLifestyle = {
    sleepHours: optionalRating(lifestyleIn.sleepHours,0,24,'Sleep duration'),
    sleepQuality: optionalRating(lifestyleIn.sleepQuality,1,5,'Sleep quality'),
    dailyEnergy: optionalRating(lifestyleIn.dailyEnergy,1,5,'Daily energy'),
    activityMinutes: optionalRating(lifestyleIn.activityMinutes,0,1440,'Activity minutes'),
    screenTimeMinutes: optionalRating(lifestyleIn.screenTimeMinutes,0,1440,'Screen time'),
    sleepDifficulty: typeof lifestyleIn.sleepDifficulty === 'string' ? lifestyleIn.sleepDifficulty.slice(0,80) : '',
    academicPressure: optionalRating(lifestyleIn.academicPressure,1,5,'Academic pressure'),
    workload: optionalRating(lifestyleIn.workload,1,5,'Workload'),
    socialInteraction: optionalRating(lifestyleIn.socialInteraction,1,5,'Social interaction')
  };
  const triggers = list(input.triggers?.selected,TRIGGERS,'stress trigger');
  const triggerDescription = typeof input.triggers?.description === 'string' ? input.triggers.description.trim() : '';
  if (triggerDescription.length > 1000) throw new Error('Personal stressor description must be 1,000 characters or fewer.');
  const cognitiveIn = input.cognitive || {};
  const cognitive = {};
  for (const key of COGNITIVE) cognitive[key] = optionalRating(cognitiveIn[key],1,5,'Cognitive response');
  const instrumentIn = input.psychological || {};
  let psychological = { instrument:null, answers:[], score:null, scoringVersion:null };
  if (instrumentIn.instrument) {
    if (!['PSS-4','PSS-10'].includes(instrumentIn.instrument)) throw new Error('Unsupported perceived-stress instrument.');
    const answers = instrumentIn.instrument === 'PSS-4' ? instrumentIn.answers : instrumentIn.answers;
    const score = instrumentIn.instrument === 'PSS-4' ? scorePss4(answers) : scorePss10(answers);
    psychological = {instrument:instrumentIn.instrument,answers:answers.slice(),score,scoringVersion:instrumentIn.instrument+'-standard-reverse-items-v1'};
  }
  const reflection = typeof input.reflection === 'string' ? input.reflection.trim() : '';
  if (reflection.length > 2000) throw new Error('Personal reflection must be 2,000 characters or fewer.');
  return {
    assessmentVersion:2,
    psychological,
    emotional,
    physical,
    sleepLifestyle,
    triggers:{selected:triggers,description:triggerDescription},
    cognitive,
    reflection,
    availableDimensions:[
      ...(psychological.instrument?['psychological']:[]),
      ...(emotional.items.length?['emotional']:[]),
      ...(physical.items.length?['physical']:[]),
      ...(Object.values(sleepLifestyle).some(v=>v!==null)?['sleepLifestyle']:[]),
      ...(triggers.length||triggerDescription?['triggers']:[]),
      ...(Object.values(cognitive).some(v=>v!==null)?['cognitive']:[]),
      ...(reflection?['reflection']:[])
    ]
  };
}
function buildSummary(data) {
  const present=data.availableDimensions||[];
  const missing=['psychological','emotional','physical','sleepLifestyle','triggers','cognitive','reflection'].filter(x=>!present.includes(x));
  const p=data.psychological?.score;
  return {
    availableDimensions:present,
    missingDimensions:missing,
    psychological:data.psychological?.instrument?{
      instrument:data.psychological.instrument,score:p,max:data.psychological.instrument==='PSS-10'?40:16,
      interpretation:'A questionnaire score describing perceived stress over the stated period. It is not a diagnosis; no universal clinical cut-off is applied.'
    }:null,
    indicatorNotice:'Emotional, physical, lifestyle, trigger and cognitive responses are self-reported indicators. They are not combined into a validated overall stress score.',
    confidence:'Completeness only: '+present.length+' of 7 dimensions supplied. This is not diagnostic confidence.'
  };
}
module.exports={normalizeAssessment,buildSummary,scorePss4,scorePss10,EMOTIONS,PHYSICAL,TRIGGERS,COGNITIVE,FREQUENCIES};
